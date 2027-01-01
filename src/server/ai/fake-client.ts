import { EMBEDDING_DIMENSIONS, type AiClient } from './ai-client';

function hashWord(word: string) {
  let hash = 2166136261;

  for (let index = 0; index < word.length; index++) {
    hash ^= word.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return hash >>> 0;
}

export function fakeEmbedding(text: string): number[] {
  const vector = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

  for (const word of words) {
    vector[hashWord(word) % EMBEDDING_DIMENSIONS] += 1;
  }

  const length = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));

  if (length === 0) {
    vector[0] = 1;
    return vector;
  }

  return vector.map((value) => value / length);
}

export class FakeAiClient implements AiClient {
  readonly minSimilarity = 0.2;
  readonly embedCalls: string[][] = [];

  async embedDocuments(texts: string[]) {
    this.embedCalls.push(texts);
    return texts.map(fakeEmbedding);
  }

  async embedQuery(text: string) {
    return fakeEmbedding(text);
  }
}
