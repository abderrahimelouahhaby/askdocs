import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestUser, deleteTestUsers } from '../../test/users';
import { FakeAiClient } from '../ai/fake-client';
import { prisma } from '../lib/db';
import { uploadDocument } from './document.service';
import { searchChunks } from './retrieval.service';

const client = new FakeAiClient();
const QUESTION = 'How many days of annual leave do employees get?';

function upload(userId: string, name: string, content: string) {
  return uploadDocument(userId, new File([content], name, { type: 'text/plain' }), client);
}

describe('searchChunks', () => {
  let alice: string;
  let bob: string;
  let carol: string;

  beforeAll(async () => {
    alice = await createTestUser();
    bob = await createTestUser();
    carol = await createTestUser();

    await upload(alice, 'leave.txt', 'Employees get 22 days of annual leave per year.');
    await upload(alice, 'sick.txt', 'Employees get 10 days of sick leave per year.');
    await upload(alice, 'office.txt', 'Our building closes at 18:00 and opens at 08:00.');
    // Bob's document is the perfect answer to the question, word for word.
    await upload(bob, 'secret.txt', QUESTION);
  });

  afterAll(async () => {
    await deleteTestUsers([alice, bob, carol]);
    await prisma.$disconnect();
  });

  it('returns the most relevant chunk first, with its source', async () => {
    const matches = await searchChunks(alice, QUESTION, {}, client);

    expect(matches[0].filename).toBe('leave.txt');
    expect(matches[0].position).toBe(0);
    expect(matches[0].content).toContain('22 days');
    expect(matches[0].similarity).toBeGreaterThan(client.minSimilarity);
  });

  it('never returns chunks of another user', async () => {
    const options = { limit: 50, minSimilarity: -1 };
    const aliceMatches = await searchChunks(alice, QUESTION, options, client);
    const bobMatches = await searchChunks(bob, QUESTION, options, client);

    expect(aliceMatches.map((match) => match.filename).sort()).toEqual([
      'leave.txt',
      'office.txt',
      'sick.txt',
    ]);
    expect(bobMatches.map((match) => match.filename)).toEqual(['secret.txt']);
    expect(await searchChunks(carol, QUESTION, options, client)).toEqual([]);
  });

  it('returns nothing when no chunk is close enough', async () => {
    const matches = await searchChunks(alice, 'Which football team won yesterday?', {}, client);

    expect(matches).toEqual([]);
  });

  it('respects the limit', async () => {
    const matches = await searchChunks(alice, QUESTION, { limit: 1 }, client);

    expect(matches).toHaveLength(1);
  });

  it('ignores documents that are not ready', async () => {
    const document = await upload(carol, 'draft.txt', QUESTION);
    expect(await searchChunks(carol, QUESTION, {}, client)).toHaveLength(1);

    await prisma.document.update({ where: { id: document.id }, data: { status: 'FAILED' } });

    expect(await searchChunks(carol, QUESTION, {}, client)).toEqual([]);
  });
});
