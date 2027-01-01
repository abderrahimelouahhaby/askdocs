import { google } from '@ai-sdk/google';
import { embed, embedMany } from 'ai';
import { EMBEDDING_DIMENSIONS, type AiClient } from './ai-client';

const model = google.textEmbedding('gemini-embedding-001');

function options(taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY') {
  return { google: { outputDimensionality: EMBEDDING_DIMENSIONS, taskType } };
}

export class GeminiClient implements AiClient {
  readonly minSimilarity = 0.6;

  async embedDocuments(texts: string[]) {
    const { embeddings } = await embedMany({
      model,
      values: texts,
      providerOptions: options('RETRIEVAL_DOCUMENT'),
    });

    return embeddings;
  }

  async embedQuery(text: string) {
    const { embedding } = await embed({
      model,
      value: text,
      providerOptions: options('RETRIEVAL_QUERY'),
    });

    return embedding;
  }
}
