import { describe, expect, test } from 'bun:test';
import { createDuelMatch, getTieGuessesRemaining, submitDuelGuess, updateDuelDraft, type DuelMatch, type DuelSide } from './duelEngine';

const allowed = new Set(['crane', 'slate', 'brick', 'grape', 'apple', 'zebra']);
function guess(match: DuelMatch, side: DuelSide, word: string, allowTies = true): DuelMatch {
  const drafted = updateDuelDraft(match, side, word);
  const result = submitDuelGuess(drafted, side, allowed, { allowTies });
  expect(result.error).toBeUndefined();
  return result.match;
}

describe('Duel tie rules', () => {
  test('preserves immediate wins when Allow Ties is disabled', () => {
    let match = createDuelMatch(['APPLE', 'ZEBRA']);
    match = guess(match, 0, 'APPLE', false);
    expect(match.finished).toBe(true);
    expect(match.winner).toBe(0);
    expect(match.wins).toEqual([1, 0]);
  });

  test('Player 1 solve enters a pending tie without awarding a win early', () => {
    let match = createDuelMatch(['APPLE', 'ZEBRA']);
    match = guess(match, 0, 'CRANE');
    match = guess(match, 1, 'SLATE');
    match = guess(match, 0, 'APPLE');
    expect(match.pendingTie).toBe(true);
    expect(match.finished).toBe(false);
    expect(match.activeSide).toBe(1);
    expect(match.wins).toEqual([0, 0]);
    expect(getTieGuessesRemaining(match)).toBe(1);
    expect(submitDuelGuess(match, 0, allowed, { allowTies: true }).error).toBeDefined();
  });

  test('Player 2 matching successful guess count produces a tie and no win', () => {
    let match = createDuelMatch(['APPLE', 'ZEBRA']);
    match = guess(match, 0, 'CRANE');
    match = guess(match, 1, 'SLATE');
    match = guess(match, 0, 'APPLE');
    match = guess(match, 1, 'ZEBRA');
    expect(match.tied).toBe(true);
    expect(match.finished).toBe(true);
    expect(match.winner).toBeNull();
    expect(match.wins).toEqual([0, 0]);
  });

  test('Player 1 wins after Player 2 uses their final matching opportunity', () => {
    let match = createDuelMatch(['APPLE', 'ZEBRA']);
    match = guess(match, 0, 'CRANE');
    match = guess(match, 1, 'SLATE');
    match = guess(match, 0, 'APPLE');
    match = guess(match, 1, 'BRICK');
    expect(match.finished).toBe(true);
    expect(match.pendingTie).toBe(false);
    expect(match.winner).toBe(0);
    expect(match.wins).toEqual([1, 0]);
  });

  test('Player 1 wins immediately if Player 2 already exceeded their guess count', () => {
    let match = createDuelMatch(['APPLE', 'ZEBRA']);
    match = guess(match, 1, 'CRANE');
    match = guess(match, 1, 'SLATE');
    match = guess(match, 0, 'APPLE');
    expect(match.finished).toBe(true);
    expect(match.winner).toBe(0);
  });

  test('Player 2 wins immediately if they solve first with Allow Ties disabled', () => {
    let match = createDuelMatch(['APPLE', 'ZEBRA']);
    match = guess(match, 1, 'ZEBRA', false);
    expect(match.finished).toBe(true);
    expect(match.winner).toBe(1);
    expect(match.wins).toEqual([0, 1]);
  });

  test('both players exhausting six attempts results in a draw, not a tie', () => {
    let match = createDuelMatch(['APPLE', 'ZEBRA']);
    for (let i = 0; i < 6; i++) {
      match = guess(match, 0, 'CRANE');
      match = guess(match, 1, 'SLATE');
    }
    expect(match.finished).toBe(true);
    expect(match.tied).toBe(false);
    expect(match.winner).toBeNull();
  });
});
