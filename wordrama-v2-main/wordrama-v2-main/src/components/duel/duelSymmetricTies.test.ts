import { describe, expect, test } from 'bun:test';
import { createDuelMatch, getDuelTieResponder, getTieGuessesRemaining, submitDuelGuess, timeoutDuelGuess, updateDuelDraft, type DuelMatch, type DuelSide } from './duelEngine';
import { createDuelRoster, settleDuelRound } from './duelQueue';
import { isDuelSession } from './duelSessionPersistence';

const allowed = new Set(['apple', 'zebra', 'crane', 'slate', 'brick', 'grape']);
function guess(match: DuelMatch, side: DuelSide, word: string, allowTies = true): DuelMatch {
  const drafted = updateDuelDraft(match, side, word);
  const result = submitDuelGuess(drafted, side, allowed, { allowTies });
  expect(result.error).toBeUndefined();
  return result.match;
}

describe('Duel v1.3.1 symmetric tie opportunities', () => {
  test('Player 2 can solve first and give Player 1 one opportunity to tie', () => {
    let m = createDuelMatch(['APPLE', 'ZEBRA']);
    m = guess(m, 1, 'ZEBRA');
    expect(m.pendingTie).toBe(true);
    expect(m.finished).toBe(false);
    expect(m.activeSide).toBe(0);
    expect(getDuelTieResponder(m)).toBe(0);
    expect(getTieGuessesRemaining(m)).toBe(1);
    m = guess(m, 0, 'APPLE');
    expect(m.finished).toBe(true);
    expect(m.tied).toBe(true);
    expect(m.winner).toBeNull();
    expect(m.wins).toEqual([0, 0]);
  });

  test('Player 2 keeps the win if Player 1 misses the tie attempt', () => {
    let m = createDuelMatch(['APPLE', 'ZEBRA']);
    m = guess(m, 1, 'ZEBRA');
    m = guess(m, 0, 'CRANE');
    expect(m.finished).toBe(true);
    expect(m.winner).toBe(1);
    expect(m.wins).toEqual([0, 1]);
  });

  test('remaining attempts follow first solver count, not player slot', () => {
    let m = createDuelMatch(['APPLE', 'ZEBRA']);
    m = guess(m, 1, 'CRANE');
    m = guess(m, 1, 'SLATE');
    m = guess(m, 1, 'ZEBRA');
    expect(m.pendingTie).toBe(true);
    expect(getTieGuessesRemaining(m)).toBe(3);
    m = guess(m, 0, 'BRICK');
    expect(m.pendingTie).toBe(true);
    expect(getTieGuessesRemaining(m)).toBe(2);
    m = guess(m, 0, 'GRAPE');
    expect(getTieGuessesRemaining(m)).toBe(1);
    m = guess(m, 0, 'APPLE');
    expect(m.tied).toBe(true);
    expect(m.wins).toEqual([0, 0]);
  });

  test('opponent who already used too many guesses cannot earn a tie', () => {
    let m = createDuelMatch(['APPLE', 'ZEBRA']);
    m = guess(m, 0, 'CRANE');
    m = guess(m, 0, 'SLATE');
    m = guess(m, 1, 'ZEBRA');
    expect(m.pendingTie).toBe(false);
    expect(m.winner).toBe(1);
  });

  test('Allow Ties disabled retains first-solver-wins behavior', () => {
    let m = createDuelMatch(['APPLE', 'ZEBRA']);
    m = guess(m, 1, 'ZEBRA', false);
    expect(m.finished).toBe(true);
    expect(m.winner).toBe(1);
  });

  test('other board cannot accept guesses during pending tie', () => {
    let m = createDuelMatch(['APPLE', 'ZEBRA']);
    m = guess(m, 1, 'ZEBRA');
    expect(updateDuelDraft(m, 1, 'CRANE')).toBe(m);
    expect(submitDuelGuess(m, 1, allowed, { allowTies: true }).error).toBeDefined();
    expect(timeoutDuelGuess(m, 1, { allowTies: true })).toBe(m);
  });

  test('timeout on Player 1 tie attempt awards Player 2 the round', () => {
    let m = createDuelMatch(['APPLE', 'ZEBRA']);
    m = guess(m, 1, 'ZEBRA');
    m = timeoutDuelGuess(m, 0, { allowTies: true });
    expect(m.players[0].guesses).toEqual(['     ']);
    expect(m.finished).toBe(true);
    expect(m.winner).toBe(1);
    expect(m.wins).toEqual([0, 1]);
  });

  test('timeout may consume one of several remaining tie opportunities', () => {
    let m = createDuelMatch(['APPLE', 'ZEBRA']);
    m = guess(m, 1, 'CRANE');
    m = guess(m, 1, 'SLATE');
    m = guess(m, 1, 'ZEBRA');
    m = timeoutDuelGuess(m, 0, { allowTies: true });
    expect(m.finished).toBe(false);
    expect(m.pendingTie).toBe(true);
    expect(getTieGuessesRemaining(m)).toBe(2);
  });

  test('pending tie survives session JSON round-trip using existing save schema', () => {
    let m = createDuelMatch(['APPLE', 'ZEBRA']);
    m = guess(m, 1, 'ZEBRA');
    const roster = createDuelRoster(['Player 1', 'Player 2']);
    const session = { match: m, roster, names: ['Player 1', 'Player 2'] as [string, string],
      kingOfTheHill: false, allowTies: true, confettiEnabled: true, timerEnabled: true,
      timerDuration: 90, remaining: [75, 90] as [number, number], showResults: true,
      keyboardStyleId: 'keyboard-style.flat', colorblindMode: false, darkMode: 'light' as const, wordPack: 'FIVE_LETTER', nextWordPack: 'FIVE_LETTER' };
    expect(isDuelSession(session)).toBe(true);
    const restored = JSON.parse(JSON.stringify(session)) as typeof session;
    expect(getDuelTieResponder(restored.match)).toBe(0);
    expect(getTieGuessesRemaining(restored.match)).toBe(1);
    const tied = guess(restored.match, 0, 'APPLE');
    expect(tied.tied).toBe(true);
    expect(settleDuelRound(roster, { winner: tied.winner, tied: tied.tied, finished: tied.finished }, false).lastSettledRound).toBe(1);
  });

  test('original Player 1 first tie flow still works', () => {
    let m = createDuelMatch(['APPLE', 'ZEBRA']);
    m = guess(m, 0, 'CRANE');
    m = guess(m, 1, 'SLATE');
    m = guess(m, 0, 'APPLE');
    expect(m.activeSide).toBe(1);
    expect(getDuelTieResponder(m)).toBe(1);
    m = guess(m, 1, 'ZEBRA');
    expect(m.tied).toBe(true);
  });
});
