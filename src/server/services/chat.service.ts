import type { ChatRequest } from '../../schemas/chat';
import type { ChatSource } from '../../types/chat';
import { getAiClient } from '../ai';
import type { AiClient, ChatTurn } from '../ai/ai-client';
import { buildQuestion, CHAT_INSTRUCTIONS, NO_ANSWER_MESSAGE } from '../ai/prompts';
import { AppError } from '../lib/errors';
import type { ChunkMatch } from '../repositories/chunk.repository';
import { conversationRepository } from '../repositories/conversation.repository';
import { searchChunks } from './retrieval.service';
import { consumeMessage } from './usage.service';

const HISTORY_LENGTH = 6;
const TITLE_LENGTH = 50;
const SNIPPET_LENGTH = 200;

function shorten(text: string, length: number) {
  const characters = Array.from(text.replace(/\s+/g, ' ').trim());
  return characters.length > length
    ? `${characters.slice(0, length).join('')}…`
    : characters.join('');
}

function toSource(chunk: ChunkMatch, index: number): ChatSource {
  return {
    number: index + 1,
    filename: chunk.filename,
    position: chunk.position,
    snippet: shorten(chunk.content, SNIPPET_LENGTH),
  };
}

async function findConversation(id: string, userId: string) {
  const conversation = await conversationRepository.findOwned(id, userId);

  if (!conversation) {
    throw new AppError(404, 'Conversation not found');
  }

  return conversation;
}

async function findChunks(userId: string, question: string, history: ChatTurn[], ai: AiClient) {
  const chunks = await searchChunks(userId, question, {}, ai);
  const previousQuestion = history.findLast((turn) => turn.role === 'user');

  if (chunks.length > 0 || !previousQuestion) {
    return chunks;
  }

  return searchChunks(userId, `${previousQuestion.content}\n${question}`, {}, ai);
}

export async function startChat(
  userId: string,
  request: ChatRequest,
  aiClient: AiClient = getAiClient(),
) {
  const askedAt = new Date();
  const question = request.message;
  const existing = request.conversationId
    ? await findConversation(request.conversationId, userId)
    : null;

  await consumeMessage(userId);

  const messages = existing
    ? await conversationRepository.listRecentMessages(existing.id, HISTORY_LENGTH)
    : [];
  const history = messages.map((message): ChatTurn => ({
    role: message.role === 'USER' ? 'user' : 'assistant',
    content: message.content,
  }));

  const chunks = await findChunks(userId, question, history, aiClient);
  const sources = chunks.map(toSource);
  const conversation = existing ?? {
    id: crypto.randomUUID(),
    title: shorten(question, TITLE_LENGTH),
  };

  async function* streamAndSave() {
    let answer = '';

    if (chunks.length === 0) {
      answer = NO_ANSWER_MESSAGE;
      yield answer;
    } else {
      const stream = aiClient.streamAnswer({
        instructions: CHAT_INSTRUCTIONS,
        messages: [...history, { role: 'user', content: buildQuestion(question, chunks) }],
      });

      for await (const text of stream) {
        answer += text;
        yield text;
      }
    }

    if (!answer.trim()) {
      throw new Error('The AI returned an empty answer');
    }

    await conversationRepository.saveExchange({
      conversationId: conversation.id,
      isNew: !existing,
      userId,
      title: conversation.title,
      question,
      askedAt,
      answer,
      sources,
    });
  }

  return { conversation, sources, answer: streamAndSave() };
}
