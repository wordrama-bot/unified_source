# Wordrama word pack dictionaries

Daily and Infinite modes share the same solution dictionaries.

## Maintaining dictionaries

- `wordList.json`: Eligible solutions for Daily and Infinite.
- `validGuesses.json`: All accepted guesses, including every solution.

Use JSON arrays of words with the correct length. New solutions
should be lowercase, unique, and present in the accepted guess list.

Daily solutions are selected deterministically using the word pack,
UTC puzzle day, and current solution pool. Infinite mode selects a
random solution from the same pool.

Reordering words does not change the deterministic Daily selection.
Adding or removing words may change a Daily answer, so exercise
care when deploying dictionary changes during an active Daily puzzle.

## Three Letter Crazy

Both three-letter packs share THREE_LETTER/validGuesses.json.
The regular pack uses its curated solution list. Crazy uses the
entire shared master dictionary as its solution list.

## Five Letter Unhinged

The curated Unhinged solution list remains separate. Its accepted
guess dictionary also includes regular five-letter guesses.

## Validation

From the API project directory, run:

    bun test tests/plannedWordPackDictionaries.test.ts
    bun test src/services/game/wordle/daily-selection.test.ts