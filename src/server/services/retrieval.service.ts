import { getAiClient } from '../ai';
import type { AiClient } from '../ai/ai-client';
import { chunkRepository, type ChunkMatch } from '../repositories/chunk.repository';

export const MAX_SEARCH_RESULTS = 5;

type SearchOptions = { limit?: number; minSimilarity?: number };

export async function searchChunks(
  userId: string,
  question: string,
  options: SearchOptions = {},
  aiClient: AiClient = getAiClient(),
): Promise<ChunkMatch[]> {
  const limit = options.limit ?? MAX_SEARCH_RESULTS;
  const minSimilarity = options.minSimilarity ?? aiClient.minSimilarity;

  const embedding = await aiClient.embedQuery(question);
  const matches = await chunkRepository.searchByUser(userId, embedding, limit);

  return matches.filter((match) => match.similarity >= minSimilarity);
}
