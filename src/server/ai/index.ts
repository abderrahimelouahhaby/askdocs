import { env } from '../lib/env';
import type { AiClient } from './ai-client';
import { FakeAiClient } from './fake-client';
import { GeminiClient } from './gemini-client';

let client: AiClient | undefined;

export function getAiClient(): AiClient {
  client ??= env.AI_PROVIDER === 'gemini' ? new GeminiClient() : new FakeAiClient();
  return client;
}
