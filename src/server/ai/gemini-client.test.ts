import { simulateReadableStream } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { describe, expect, it, vi } from 'vitest';
import { GeminiClient } from './gemini-client';

vi.mock('../lib/env', () => ({ env: { GEMINI_CHAT_MODEL: 'unused-in-tests' } }));

const input = {
  instructions: 'Be short.',
  messages: [{ role: 'user' as const, content: 'Hello' }],
};

async function collect(stream: AsyncIterable<string>) {
  const parts: string[] = [];

  for await (const part of stream) {
    parts.push(part);
  }

  return parts;
}

describe('GeminiClient.streamAnswer', () => {
  it('streams the text of the model piece by piece', async () => {
    const model = new MockLanguageModelV4({
      doStream: async () => ({
        stream: simulateReadableStream({
          chunks: [
            { type: 'text-start', id: '1' },
            { type: 'text-delta', id: '1', delta: 'Hello ' },
            { type: 'text-delta', id: '1', delta: 'world' },
            { type: 'text-end', id: '1' },
          ],
        }),
      }),
    });

    expect(await collect(new GeminiClient(model).streamAnswer(input))).toEqual(['Hello ', 'world']);
  });

  it('throws when the AI service fails, instead of ending quietly', async () => {
    const model = new MockLanguageModelV4({
      doStream: async () => {
        throw new Error('quota exceeded');
      },
    });

    await expect(collect(new GeminiClient(model).streamAnswer(input))).rejects.toThrow('quota');
  });
});
