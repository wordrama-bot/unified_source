import { createHash } from 'node:crypto';

export function selectDailySolution(
  wordPack: string,
  dayIndex: number,
  words: readonly string[],
): string {
  let bestWord = '';
  let bestScore = '';

  for (const entry of words) {
    const word = entry.toUpperCase();
    if (!word) continue;

    const score = createHash('sha256')
      .update(JSON.stringify([
        'wordrama-daily-v1',
        wordPack,
        dayIndex,
        word,
      ]))
      .digest('hex');

    if (
      score > bestScore ||
      (score === bestScore && word < bestWord)
    ) {
      bestScore = score;
      bestWord = word;
    }
  }

  return bestWord;
}
