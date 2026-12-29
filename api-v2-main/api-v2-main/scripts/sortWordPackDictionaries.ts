import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join, relative } from 'node:path';
import assert from 'node:assert/strict';

const root = resolve(import.meta.dir, '../src/utils/wordPacks');

export function getDictionaryFiles(): string[] {
  const files: string[] = [];

  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;

    const directory = join(root, entry.name);

    for (const file of readdirSync(directory)) {
      if (file === 'wordList.json' || file === 'validGuesses.json') {
        files.push(join(directory, file));
      }
    }
  }

  return files.sort();
}

export function readDictionary(file: string): string[] {
  const words = JSON.parse(readFileSync(file, 'utf8'));

  if (
    !Array.isArray(words) ||
    !words.every(word => typeof word === 'string')
  ) {
    throw new Error(`Invalid dictionary: ${file}`);
  }

  return words;
}

if (import.meta.main) {
  const files = getDictionaryFiles();

  if (files.length === 0) {
    throw new Error('No dictionary files found.');
  }

  // Validate every dictionary before writing any changes.
  const plans = files.map(file => {
    const original = readDictionary(file);
    const sorted = [...original].sort();

    return {
      file,
      original,
      sorted,
      formatted: JSON.stringify(sorted, null, 2) + '\n',
    };
  });

  let updated = 0;

  for (const plan of plans) {
    if (readFileSync(plan.file, 'utf8') !== plan.formatted) {
      writeFileSync(plan.file, plan.formatted, 'utf8');
      updated++;
    }

    const result = readDictionary(plan.file);

    assert.equal(result.length, plan.original.length);
    assert.deepEqual(result, [...plan.original].sort());

    console.log(
      `PASS ${relative(root, plan.file)} | ${result.length} entries`
    );
  }

  console.log(`\nDictionaries verified: ${files.length}`);
  console.log(`Dictionaries updated: ${updated}`);
  console.log('No dictionary entries were added, removed, or modified.');
}