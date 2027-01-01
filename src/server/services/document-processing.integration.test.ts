import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createTestUser, deleteTestUsers } from '../../test/users';
import type { AiClient } from '../ai/ai-client';
import { FakeAiClient, fakeEmbedding } from '../ai/fake-client';
import { prisma } from '../lib/db';
import { chunkText } from '../rag/chunker';
import { EMBEDDING_BATCH_SIZE, processDocument } from './document.service';

const text = Array.from(
  { length: 2500 },
  (_, index) => `Sentence number ${index} says hello.`,
).join(' ');

function createDocument(userId: string) {
  return prisma.document.create({
    data: { userId, filename: 'test.txt', sizeBytes: text.length },
  });
}

function countChunks(documentId: string) {
  return prisma.chunk.count({ where: { documentId } });
}

async function countEmbeddedChunks(documentId: string) {
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    SELECT count(*)::int AS count FROM "Chunk"
    WHERE "documentId" = ${documentId} AND embedding IS NOT NULL`;
  return rows[0].count;
}

describe('processDocument', () => {
  let userId: string;

  beforeAll(async () => {
    userId = await createTestUser();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await deleteTestUsers([userId]);
    await prisma.$disconnect();
  });

  it('saves every chunk with an embedding and marks the document ready', async () => {
    const document = await createDocument(userId);

    await processDocument({ documentId: document.id, userId, text }, new FakeAiClient());

    const saved = await prisma.document.findUniqueOrThrow({ where: { id: document.id } });
    const total = await countChunks(document.id);

    expect(saved.status).toBe('READY');
    expect(total).toBe(chunkText(text).length);
    expect(await countEmbeddedChunks(document.id)).toBe(total);
  });

  it('sends the chunks to the AI in batches', async () => {
    const document = await createDocument(userId);
    const client = new FakeAiClient();

    await processDocument({ documentId: document.id, userId, text }, client);

    const chunkCount = chunkText(text).length;
    expect(chunkCount).toBeGreaterThan(EMBEDDING_BATCH_SIZE * 2);
    expect(client.embedCalls).toHaveLength(Math.ceil(chunkCount / EMBEDDING_BATCH_SIZE));
    expect(client.embedCalls.every((call) => call.length <= EMBEDDING_BATCH_SIZE)).toBe(true);
  });

  it('marks the document failed and removes partial chunks when the AI fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const document = await createDocument(userId);
    let calls = 0;
    const flaky: AiClient = {
      minSimilarity: 0,
      async embedDocuments(texts) {
        calls += 1;
        if (calls === 2) {
          throw new Error('The AI service is down');
        }
        return texts.map(fakeEmbedding);
      },
      embedQuery: async (query) => fakeEmbedding(query),
    };

    await processDocument({ documentId: document.id, userId, text }, flaky);

    const saved = await prisma.document.findUniqueOrThrow({ where: { id: document.id } });
    expect(saved.status).toBe('FAILED');
    expect(await countChunks(document.id)).toBe(0);
  });

  it('fails when the AI returns embeddings of the wrong size', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const document = await createDocument(userId);
    const wrongSize: AiClient = {
      minSimilarity: 0,
      embedDocuments: async (texts) => texts.map(() => [0.1, 0.2, 0.3]),
      embedQuery: async () => [0.1, 0.2, 0.3],
    };

    await processDocument({ documentId: document.id, userId, text }, wrongSize);

    const saved = await prisma.document.findUniqueOrThrow({ where: { id: document.id } });
    expect(saved.status).toBe('FAILED');
    expect(await countChunks(document.id)).toBe(0);
  });
});
