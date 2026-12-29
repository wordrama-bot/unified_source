import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import {
  getDictionaryFiles,
  readDictionary,
} from '../scripts/sortWordPackDictionaries';

const files = getDictionaryFiles();

if (files.length === 0) {
  throw new Error('No shared dictionaries found.');
}

describe('shared dictionary alphabetical ordering', () => {
  for (const file of files) {
    const name = file.split(/[\\/]/).slice(-2).join('/');

    test(`${name} is alphabetized and formatted`, () => {
      const words = readDictionary(file);

      const firstUnsorted = words.findIndex(
        (word, index) => index > 0 && words[index - 1] > word
      );

      expect(firstUnsorted).toBe(-1);

      const actual = readFileSync(file, 'utf8')
        .replace(/\r\n/g, '\n');

      const expected = JSON.stringify(words, null, 2) + '\n';

      expect(actual === expected).toBe(true);
    });
  }
});