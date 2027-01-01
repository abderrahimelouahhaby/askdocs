import 'dotenv/config';
import { GeminiClient } from '../src/server/ai/gemini-client';
import { prisma } from '../src/server/lib/db';
import { uploadDocument } from '../src/server/services/document.service';
import { searchChunks } from '../src/server/services/retrieval.service';

const documents = [
  ['leave.txt', 'Annual leave is 22 working days per year. Ask your manager two weeks before.'],
  ['office.txt', 'The office opens at 08:00 and closes at 18:00 from Monday to Friday.'],
  ['expenses.txt', 'Travel costs are paid back within 30 days if you send the receipts.'],
  ['laptop.txt', 'If your laptop is stolen, call the IT team at once so they can lock it.'],
];

const questions = [
  { text: 'How many vacation days do I get?', expected: 'leave.txt' },
  { text: 'When can I enter the building in the morning?', expected: 'office.txt' },
  { text: 'How do I get my money back for a train ticket?', expected: 'expenses.txt' },
  { text: 'Someone took my computer, what should I do?', expected: 'laptop.txt' },
  { text: 'What is the capital of Peru?', expected: null },
  { text: 'How do I bake sourdough bread?', expected: null },
  { text: 'Who won the football world cup in 1998?', expected: null },
];

async function main() {
  const client = new GeminiClient();
  const userId = crypto.randomUUID();
  await prisma.user.create({
    data: { id: userId, name: 'Search tuning', email: `${userId}@example.com` },
  });

  try {
    for (const [name, content] of documents) {
      const document = await uploadDocument(userId, new File([content], name), client);

      if (document.status !== 'READY') {
        throw new Error(`${name} was not processed. Check your Gemini key`);
      }
    }

    const rows = [];
    for (const question of questions) {
      const [best] = await searchChunks(
        userId,
        question.text,
        { limit: 1, minSimilarity: -1 },
        client,
      );
      rows.push({ ...question, best: best.filename, similarity: best.similarity });
    }
    console.table(rows.map((row) => ({ ...row, similarity: row.similarity.toFixed(3) })));

    const related = rows.filter((row) => row.expected).map((row) => row.similarity);
    const unrelated = rows.filter((row) => !row.expected).map((row) => row.similarity);
    console.log('Lowest score of a related question:', Math.min(...related).toFixed(3));
    console.log('Highest score of an unrelated question:', Math.max(...unrelated).toFixed(3));
    console.log('Current minSimilarity:', client.minSimilarity);
  } finally {
    await prisma.user.delete({ where: { id: userId } });
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
