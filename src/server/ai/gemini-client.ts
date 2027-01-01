import { google } from '@ai-sdk/google';
import { embed, embedMany, streamText, type LanguageModel } from 'ai';
import { env } from '../lib/env';
import { EMBEDDING_DIMENSIONS, type AiClient, type AnswerInput } from './ai-client';

const MAX_OUTPUT_TOKENS = 2048;

const embeddingModel = google.textEmbedding('gemini-embedding-001');

function options(taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY') {
  return { google: { outputDimensionality: EMBEDDING_DIMENSIONS, taskType } };
}

export class GeminiClient implements AiClient {
  readonly minSimilarity = 0.6;

  constructor(private readonly chatModel: LanguageModel = google(env.GEMINI_CHAT_MODEL)) {}

  async embedDocuments(texts: string[]) {
    const { embeddings } = await embedMany({
      model: embeddingModel,
      values: texts,
      providerOptions: options('RETRIEVAL_DOCUMENT'),
    });

    return embeddings;
  }

  async embedQuery(text: string) {
    const { embedding } = await embed({
      model: embeddingModel,
      value: text,
      providerOptions: options('RETRIEVAL_QUERY'),
    });

    return embedding;
  }

  async *streamAnswer({ instructions, messages }: AnswerInput) {
    const result = streamText({
      model: this.chatModel,
      instructions,
      messages,
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      onError: () => {},
    });

    for await (const part of result.stream) {
      if (part.type === 'error') {
        throw part.error;
      }
      if (part.type === 'text-delta') {
        yield part.text;
      }
    }
  }
}
