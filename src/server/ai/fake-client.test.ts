import { describe, expect, it } from 'vitest';
import { EMBEDDING_DIMENSIONS } from './ai-client';
import { fakeEmbedding } from './fake-client';

function similarity(a: number[], b: number[]) {
  return a.reduce((sum, value, index) => sum + value * b[index], 0);
}

describe('fakeEmbedding', () => {
  it('always returns the same vector for the same text', () => {
    expect(fakeEmbedding('annual leave')).toEqual(fakeEmbedding('annual leave'));
  });

  it('returns a unit vector with the right size', () => {
    const vector = fakeEmbedding('annual leave is 22 working days');
    const length = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));

    expect(vector).toHaveLength(EMBEDDING_DIMENSIONS);
    expect(length).toBeCloseTo(1);
  });

  it('puts texts that share words closer than unrelated texts', () => {
    const leave = fakeEmbedding('Annual leave is 22 working days');
    const question = fakeEmbedding('How many days of annual leave do I get');
    const unrelated = fakeEmbedding('The server crashed at midnight');

    expect(similarity(leave, question)).toBeGreaterThan(similarity(leave, unrelated));
  });
});
