import { describe, expect, test } from 'bun:test';
import { readdirSync } from 'node:fs';
import { selectDailySolution } from '../src/services/game/wordle/daily-selection';
import THREE_LETTER from '../src/utils/wordPacks/THREE_LETTER';
import THREE_LETTER_CRAZY from '../src/utils/wordPacks/THREE_LETTER_CRAZY';
import FIVE_LETTER_UNHINGED from '../src/utils/wordPacks/FIVE_LETTER_UNHINGED';

const packNames = readdirSync(
  new URL('../src/utils/wordPacks/', import.meta.url),
  { withFileTypes: true },
)
  .filter(entry => entry.isDirectory() && entry.name !== 'CUSTOM')
  .map(entry => entry.name);

const lengths = [
  'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE',
  'TEN', 'ELEVEN', 'TWELVE', 'THIRTEEN', 'FOURTEEN',
  'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN',
  'NINETEEN', 'TWENTY', 'TWENTYONE', 'TWENTYTWO',
  'TWENTYTHREE',
];

describe('shared word pack dictionaries', () => {
  test('all 25 active packs are present', () => {
    expect(packNames.length).toBe(25);
  });

  for (const name of packNames) {
    test(name + ' has valid shared solutions and guesses', async () => {
      const { default: pack } = await import(
        `../src/utils/wordPacks/${name}/index.ts`
      );

      const length = lengths.indexOf(name.split('_')[0]) + 3;
      const solutions = pack.WORD_LIST;
      const guesses = new Set(pack.VALID_GUESSES);

      expect(solutions.length).toBeGreaterThan(0);
      expect(guesses.size).toBeGreaterThan(0);

      expect(
        new Set(solutions.map((word: string) => word.toLowerCase())).size,
      ).toBe(solutions.length);

      for (const word of solutions) {
        expect(word).toMatch(new RegExp('^[a-zA-Z]{' + length + '}$'));
        expect(guesses.has(word.toLowerCase())).toBe(true);
      }

      if (pack.WORD_LIST_LENGTH !== undefined) {
        expect(pack.WORD_LIST_LENGTH).toBe(solutions.length);
      }

      if (pack.VALID_GUESSES_LENGTH !== undefined) {
        expect(pack.VALID_GUESSES_LENGTH).toBe(pack.VALID_GUESSES.length);
      }

      // Only shared dictionary fields should remain.
      expect(
        Object.keys(pack).every(key =>
          ['WORD_LIST', 'VALID_GUESSES', 'WORD_LIST_LENGTH',
           'VALID_GUESSES_LENGTH'].includes(key),
        ),
      ).toBe(true);

      const answer = selectDailySolution(name, 1000, solutions);

      expect(guesses.has(answer.toLowerCase())).toBe(true);
      expect(solutions.some(
        (word: string) => word.toUpperCase() === answer,
      )).toBe(true);
    });
  }
});

describe('special word pack boundaries', () => {
  test('regular 3-letter solutions are a subset of Crazy solutions', () => {
    for (const word of THREE_LETTER.WORD_LIST) {
      expect(THREE_LETTER_CRAZY.WORD_LIST).toContain(word);
    }

    expect(THREE_LETTER_CRAZY.WORD_LIST).toEqual(
      THREE_LETTER.VALID_GUESSES,
    );
  });

  test('Unhinged accepts all regular 5-letter guesses', async () => {
    const FIVE_LETTER = (
      await import('../src/utils/wordPacks/FIVE_LETTER')
    ).default;

    const guesses = new Set(FIVE_LETTER_UNHINGED.VALID_GUESSES);

    expect(FIVE_LETTER_UNHINGED.WORD_LIST.length).toBeGreaterThan(0);

    for (const word of FIVE_LETTER.VALID_GUESSES) {
      expect(guesses.has(word)).toBe(true);
    }
  });
});