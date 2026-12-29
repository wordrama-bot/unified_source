import { describe, expect, test } from 'bun:test';
import {
  advanceDuelRound, createDuelRoster, enqueueDuelPlayer, moveQueuedDuelPlayer,
  previewNextDuelLineup, removeQueuedDuelPlayer, settleDuelRound,
} from './duelQueue';

const win = (side: 0 | 1) => ({ winner: side, tied: false, finished: true });
const tie = { winner: null, tied: true, finished: true };
const draw = { winner: null, tied: false, finished: true };

describe('Duel queue and King of the Hill', () => {
  test('enqueue trims names and assigns distinct stable IDs, even for duplicate names', () => {
    let roster = createDuelRoster(['Alex', 'Jordan']);
    roster = enqueueDuelPlayer(roster, '  Taylor  ');
    roster = enqueueDuelPlayer(roster, 'Taylor');
    roster = enqueueDuelPlayer(roster, '  ');
    expect(roster.queue.map(p => p.name)).toEqual(['Taylor', 'Taylor']);
    expect(new Set(roster.queue.map(p => p.id)).size).toBe(2);
    expect(roster.nextId).toBe(5);
  });

  test('queue reorder and removal target IDs, not duplicated names', () => {
    let roster = enqueueDuelPlayer(enqueueDuelPlayer(createDuelRoster(), 'Sam'), 'Sam');
    const first = roster.queue[0].id;
    const second = roster.queue[1].id;
    roster = moveQueuedDuelPlayer(roster, second, -1);
    expect(roster.queue.map(p => p.id)).toEqual([second, first]);
    roster = removeQueuedDuelPlayer(roster, second);
    expect(roster.queue.map(p => p.id)).toEqual([first]);
    expect(moveQueuedDuelPlayer(roster, first, -1)).toBe(roster);
  });

  test('Player 1 retains the throne and next challenger takes Player 2', () => {
    let roster = enqueueDuelPlayer(createDuelRoster(['Alex', 'Jordan']), 'Taylor');
    const alex = roster.active[0].id;
    roster = settleDuelRound(roster, win(0), true);
    expect(roster.active[0].consecutiveWins).toBe(1);
    expect(previewNextDuelLineup(roster, true).map(p => p.name)).toEqual(['Alex', 'Taylor']);
    expect(roster.queue.length).toBe(1); // Preview must not consume the queue.
    roster = advanceDuelRound(roster, true);
    expect(roster.active[0].id).toBe(alex);
    expect(roster.active[1].name).toBe('Taylor');
    expect(roster.retired.map(p => p.name)).toEqual(['Jordan']);
    expect(roster.queue).toHaveLength(0);
  });

  test('Player 2 winner promotes to Player 1, carrying their score and streak', () => {
    let roster = enqueueDuelPlayer(createDuelRoster(['Alex', 'Jordan']), 'Taylor');
    const jordan = roster.active[1].id;
    roster = settleDuelRound(roster, win(1), true);
    expect(roster.active[1].wins).toBe(1);
    expect(previewNextDuelLineup(roster, true).map(p => p.name)).toEqual(['Jordan', 'Taylor']);
    roster = advanceDuelRound(roster, true);
    expect(roster.active[0].id).toBe(jordan);
    expect(roster.active[0].wins).toBe(1);
    expect(roster.active[0].consecutiveWins).toBe(1);
    roster = settleDuelRound(roster, win(0), true);
    expect(roster.active[0].consecutiveWins).toBe(2);
  });

  test('ties and unsolved draws retain both players and do not alter their streaks', () => {
    for (const outcome of [tie, draw]) {
      let roster = enqueueDuelPlayer(createDuelRoster(), 'Taylor');
      roster = settleDuelRound(roster, win(0), true);
      roster = advanceDuelRound(roster, true);
      roster = settleDuelRound(roster, outcome, true);
      const before = roster.active.map(p => p.id);
      roster = advanceDuelRound(roster, true);
      expect(roster.active.map(p => p.id)).toEqual(before);
      expect(roster.active[0].consecutiveWins).toBe(1);
    }
  });

  test('an empty queue never discards a player or advances to a nonexistent challenger', () => {
    let roster = createDuelRoster(['Alex', 'Jordan']);
    roster = settleDuelRound(roster, win(1), true);
    roster = advanceDuelRound(roster, true);
    expect(roster.active.map(p => p.name)).toEqual(['Jordan', 'Alex']);
    expect(roster.retired).toHaveLength(0);
  });

  test('disabled King of the Hill retains both players and does not consume the queue', () => {
    let roster = enqueueDuelPlayer(createDuelRoster(), 'Taylor');
    roster = settleDuelRound(roster, win(1), false);
    roster = advanceDuelRound(roster, false);
    expect(roster.active.map(p => p.name)).toEqual(['Player 1', 'Player 2']);
    expect(roster.queue[0].name).toBe('Taylor');
    expect(roster.active[1].wins).toBe(1);
    expect(roster.active[1].consecutiveWins).toBe(0);
  });

  test('a round cannot be settled or advanced more than once', () => {
    let roster = enqueueDuelPlayer(createDuelRoster(), 'Taylor');
    expect(advanceDuelRound(roster, true)).toBe(roster);
    roster = settleDuelRound(roster, win(0), true);
    expect(settleDuelRound(roster, win(0), true)).toBe(roster);
    roster = advanceDuelRound(roster, true);
    expect(roster.round).toBe(2);
    expect(advanceDuelRound(roster, true)).toBe(roster);
  });

  test('unfinished outcomes are ignored', () => {
    const roster = createDuelRoster();
    expect(settleDuelRound(roster, { winner: null, tied: false, finished: false }, true)).toBe(roster);
  });
});
