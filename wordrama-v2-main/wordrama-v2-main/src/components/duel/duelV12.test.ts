import { describe, expect, test } from 'bun:test';
import { createDuelMatch, submitDuelGuess, timeoutDuelGuess, updateDuelDraft } from './duelEngine';
import { createDuelRoster, enqueueDuelPlayer, settleDuelRound, confirmDuelLineup, removePreviousDuelPlayer, availableNextDuelPlayers } from './duelQueue';

const dictionary = new Set(['crane', 'slate', 'trace', 'brave', 'flame', 'grape']);

function attempt(match: ReturnType<typeof createDuelMatch>, side: 0 | 1, guess: string, allowTies = false) {
  const drafted = updateDuelDraft(match, side, guess);
  const result = submitDuelGuess(drafted, side, dictionary, { allowTies });
  expect(result.error).toBeUndefined();
  return result.match;
}

describe('Duel v1.2 timed guesses', () => {
  test('a first-turn timeout records a blank attempt without a win', () => {
    const match = timeoutDuelGuess(createDuelMatch(['CRANE', 'SLATE']), 0);
    expect(match.players[0].guesses).toEqual(['     ']);
    expect(match.players[0].status).toBe('playing');
    expect(match.activeSide).toBe(1);
    expect(match.winner).toBeNull();
  });
  test('a timeout repeats the previous incorrect guess and consumes a turn', () => {
    let match = createDuelMatch(['CRANE', 'SLATE']);
    match = attempt(match, 0, 'TRACE');
    const repeated = timeoutDuelGuess(match, 0);
    expect(repeated.players[0].guesses).toEqual(['TRACE', 'TRACE']);
    expect(repeated.players[0].status).toBe('playing');
    expect(repeated.wins).toEqual([0, 0]);
  });
  test('a timeout consumes Player 2 tie opportunity and awards Player 1 correctly', () => {
    let match = createDuelMatch(['CRANE', 'SLATE']);
    match = attempt(match, 0, 'TRACE', true);
    match = attempt(match, 1, 'GRAPE', true);
    match = attempt(match, 0, 'CRANE', true);
    expect(match.pendingTie).toBe(true);
    match = timeoutDuelGuess(match, 1, { allowTies: true });
    expect(match.finished).toBe(true);
    expect(match.winner).toBe(0);
    expect(match.wins).toEqual([1, 0]);
  });
  test('six missed attempts result in a draw rather than a win', () => {
    let match = createDuelMatch(['CRANE', 'SLATE']);
    for (let turn = 0; turn < 12; turn++) match = timeoutDuelGuess(match, match.activeSide);
    expect(match.finished).toBe(true);
    expect(match.winner).toBeNull();
    expect(match.players[0].status).toBe('lost');
    expect(match.players[1].status).toBe('lost');
  });
});

describe('Duel v1.2 standard-mode previous player removal', () => {
  test('removing a retired player excludes only that entrant from future selections', () => {
    let roster = createDuelRoster(['Alex', 'Bubba']);
    roster = enqueueDuelPlayer(roster, 'Taylor');
    roster = settleDuelRound(roster, { winner: 0, tied: false, finished: true }, false);
    roster = confirmDuelLineup(roster, [roster.active[0].id, roster.queue[0].id]);
    const retiredId = roster.retired[0].id;
    const removed = removePreviousDuelPlayer(roster, retiredId);
    expect(removed.retired.some(p => p.id === retiredId)).toBe(false);
    expect(availableNextDuelPlayers(removed, false).some(p => p.id === retiredId)).toBe(false);
    expect(removed.active).toEqual(roster.active);
    expect(removed.queue).toEqual(roster.queue);
  });
  test('active and queued players cannot be removed through retired-player control', () => {
    const roster = enqueueDuelPlayer(createDuelRoster(['Alex', 'Bubba']), 'Taylor');
    expect(removePreviousDuelPlayer(roster, roster.active[0].id)).toBe(roster);
    expect(removePreviousDuelPlayer(roster, roster.queue[0].id)).toBe(roster);
  });
});
