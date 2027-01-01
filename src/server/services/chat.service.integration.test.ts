import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { catchError } from '../../test/errors';
import { createTestUser, deleteTestUsers } from '../../test/users';
import { FakeAiClient } from '../ai/fake-client';
import { NO_ANSWER_MESSAGE } from '../ai/prompts';
import { prisma } from '../lib/db';
import { startChat } from './chat.service';
import { uploadDocument } from './document.service';
import { consumeMessage, MAX_MESSAGES_PER_DAY } from './usage.service';

const QUESTION = 'How many days of annual leave do employees get?';

describe('startChat', () => {
  let alice: string;
  let bob: string;
  let client: FakeAiClient;

  async function ask(userId: string, message: string, conversationId?: string) {
    const chat = await startChat(userId, { message, conversationId }, client);
    let text = '';

    for await (const part of chat.answer) {
      text += part;
    }

    return { ...chat, text };
  }

  function findMessages(conversationId: string) {
    return prisma.message.findMany({ where: { conversationId }, orderBy: { createdAt: 'asc' } });
  }

  beforeAll(async () => {
    alice = await createTestUser();
    bob = await createTestUser();
    const content = 'Employees get 22 days of annual leave per year.';
    await uploadDocument(alice, new File([content], 'leave.txt'), new FakeAiClient());
  });

  beforeEach(() => {
    client = new FakeAiClient();
  });

  afterAll(async () => {
    await deleteTestUsers([alice, bob]);
    await prisma.$disconnect();
  });

  it('answers from the documents and saves the question, the answer and its sources', async () => {
    const chat = await ask(alice, QUESTION);
    const messages = await findMessages(chat.conversation.id);

    expect(chat.text).toBe('This is a fake answer [1].');
    expect(chat.sources[0]).toMatchObject({ number: 1, filename: 'leave.txt' });
    expect(client.answerCalls[0].messages.at(-1)?.content).toContain('22 days of annual leave');
    expect(messages.map((message) => message.role)).toEqual(['USER', 'ASSISTANT']);
    expect(messages[0].content).toBe(QUESTION);
    expect(messages[1].content).toBe(chat.text);
    expect(messages[1].sources).toEqual(chat.sources);
  });

  it('does not call the AI when no document matches', async () => {
    const chat = await ask(alice, 'Which football team won yesterday?');

    expect(chat.text).toBe(NO_ANSWER_MESSAGE);
    expect(chat.sources).toEqual([]);
    expect(client.answerCalls).toHaveLength(0);
  });

  it('sends the previous messages with a follow-up question', async () => {
    const first = await ask(alice, QUESTION);
    await ask(alice, 'Explain that more simply', first.conversation.id);

    const { messages } = client.answerCalls[1];
    expect(messages).toHaveLength(3);
    expect(messages[0]).toEqual({ role: 'user', content: QUESTION });
    expect(messages[1]).toEqual({ role: 'assistant', content: first.text });
    expect(await findMessages(first.conversation.id)).toHaveLength(4);
  });

  it('refuses the conversation of another user', async () => {
    const { conversation } = await ask(alice, QUESTION);

    const error = await catchError(() => ask(bob, QUESTION, conversation.id));

    expect(error.status).toBe(404);
    expect(await findMessages(conversation.id)).toHaveLength(2);
  });

  it('saves nothing when the AI fails in the middle of an answer', async () => {
    const before = await prisma.conversation.count({ where: { userId: alice } });
    client.streamAnswer = async function* () {
      yield 'Employees get ';
      throw new Error('The AI service is down');
    };

    const error = await catchError(() => ask(alice, QUESTION));

    expect(error.message).toBe('The AI service is down');
    expect(await prisma.conversation.count({ where: { userId: alice } })).toBe(before);
  });

  it('stops at the daily limit, even with many requests at the same time', async () => {
    const carol = await createTestUser();
    const attempts = Array.from({ length: MAX_MESSAGES_PER_DAY + 5 }, () => consumeMessage(carol));
    const results = await Promise.allSettled(attempts);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(
      MAX_MESSAGES_PER_DAY,
    );
    const error = await catchError(() => ask(carol, QUESTION));
    expect(error.status).toBe(429);
    expect(client.answerCalls).toHaveLength(0);
    await deleteTestUsers([carol]);
  });
});
