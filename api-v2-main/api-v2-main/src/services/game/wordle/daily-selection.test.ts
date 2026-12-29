import { describe, expect, test } from 'bun:test';
import { selectDailySolution } from './daily-selection';

const pack = 'FIVE_LETTER';
const words = ['apple', 'crane', 'house', 'plant', 'water'];

describe('Daily solution selection', () => {
  test('same pack and day produce the same answer', () => {
    const first = selectDailySolution(pack, 900, words);
    const second = selectDailySolution(pack, 900, words);

    expect(first).toBe(second);
  });

  test('returns an eligible uppercase solution', () => {
    const result = selectDailySolution(pack, 900, words);

    expect(words.map(word => word.toUpperCase())).toContain(result);
  });

  test('reordering the dictionary does not change the answer', () => {
    expect(
      selectDailySolution(pack, 900, [...words].reverse()),
    ).toBe(
      selectDailySolution(pack, 900, words),
    );
  });

  test('all words can be selected across different days', () => {
    const seen = new Set<string>();

    for (let day = 0; day < 500; day++) {
      seen.add(selectDailySolution(pack, day, words));
    }

    expect(seen.size).toBe(words.length);
  });

  test('adding a word only changes the answer if the new word wins', () => {
    for (let day = 0; day < 100; day++) {
      const before = selectDailySolution(pack, day, words);
      const after = selectDailySolution(pack, day, [...words, 'bread']);

      expect([before, 'BREAD']).toContain(after);
    }
  });

  test('removing non-selected words preserves the answer', () => {
    const selected = selectDailySolution(pack, 900, words);

    const remaining = words.filter(
      word => word.toUpperCase() === selected,
    );

    expect(
      selectDailySolution(pack, 900, remaining),
    ).toBe(selected);
  });

  test('handles empty dictionaries', () => {
    expect(selectDailySolution(pack, 900, [])).toBe('');
  });
});
