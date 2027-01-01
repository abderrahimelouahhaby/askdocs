import { expect, test } from '@playwright/test';
import { newSignedInPage, upload } from './helpers';

const QUESTION = 'How many days of annual leave do employees get?';

test('the chat API refuses visitors and empty questions', async ({ request, browser }) => {
  const visitor = await request.post('/api/chat', { data: { message: QUESTION } });
  expect(visitor.status()).toBe(401);

  const page = await newSignedInPage(browser);
  const empty = await page.request.post('/api/chat', { data: { message: '   ' } });
  expect(empty.status()).toBe(400);

  await page.context().close();
});

test('the chat API streams an answer with its sources', async ({ browser }) => {
  const alice = await newSignedInPage(browser);
  await alice.request.post(
    '/api/documents',
    upload('leave.txt', 'Employees get 22 days of annual leave per year.'),
  );

  const response = await alice.request.post('/api/chat', { data: { message: QUESTION } });
  const body = await response.text();
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('text/event-stream');
  expect(body).toContain('"type":"text-delta"');
  expect(body).toContain('"filename":"leave.txt"');
  expect(body).not.toContain('"type":"error"');

  const conversationId = body.match(/"type":"data-conversation","data":{"id":"([^"]+)"/)?.[1];
  expect(conversationId).toBeTruthy();

  const bob = await newSignedInPage(browser);
  const stolen = await bob.request.post('/api/chat', {
    data: { message: QUESTION, conversationId },
  });
  expect(stolen.status()).toBe(404);

  await alice.context().close();
  await bob.context().close();
});
