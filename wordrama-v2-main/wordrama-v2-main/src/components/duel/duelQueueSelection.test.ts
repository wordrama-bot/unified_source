import { describe, expect, test } from 'bun:test';
import { availableNextDuelPlayers, confirmDuelLineup, createDuelRoster, enqueueDuelPlayer, previewNextDuelLineup, settleDuelRound } from './duelQueue';

const wonBy = (winner: 0 | 1) => ({ winner, tied: false, finished: true });

describe('Duel v1.1 host-selected next match', () => {
  test('automatic winner promotion carries score and streak by unique ID', () => {
    let roster = enqueueDuelPlayer(createDuelRoster(['Alex', 'Jordan']), 'Taylor');
    roster = settleDuelRound(roster, wonBy(1), true);
    const proposed = previewNextDuelLineup(roster, true);
    expect(proposed.map(p => p.name)).toEqual(['Jordan', 'Taylor']);
    const confirmed = confirmDuelLineup(roster, [proposed[0].id, proposed[1].id]);
    expect(confirmed.active[0].id).toBe(roster.active[1].id);
    expect(confirmed.active[0].wins).toBe(1);
    expect(confirmed.active[0].consecutiveWins).toBe(1);
    expect(confirmed.queue).toHaveLength(0);
    expect(confirmed.retired.map(p => p.name)).toEqual(['Alex']);
  });

  test('selection is by ID, not by matching display name', () => {
    let roster = enqueueDuelPlayer(createDuelRoster(['Sam', 'Sam']), 'Sam');
    roster = settleDuelRound(roster, wonBy(0), false);
    const selected = confirmDuelLineup(roster, [roster.active[1].id, roster.queue[0].id]);
    expect(selected.active.map(p => p.id)).toEqual(['duel-2', 'duel-3']);
    expect(selected.retired.map(p => p.id)).toEqual(['duel-1']);
  });

  test('invalid, duplicate, or unfinished selections do not advance', () => {
    let roster = createDuelRoster();
    const ids = roster.active.map(p => p.id) as [string, string];
    expect(confirmDuelLineup(roster, ids)).toBe(roster);
    roster = settleDuelRound(roster, wonBy(0), true);
    expect(confirmDuelLineup(roster, [ids[0], ids[0]])).toBe(roster);
    expect(confirmDuelLineup(roster, [ids[0], 'unknown'])).toBe(roster);
    const next = confirmDuelLineup(roster, ids);
    expect(next.round).toBe(2);
    expect(confirmDuelLineup(next, ids)).toBe(next);
  });

  test('a losing challenger loses their previous streak', () => {
    let roster = createDuelRoster();
    roster = settleDuelRound(roster, wonBy(1), true);
    roster = confirmDuelLineup(roster, [roster.active[0].id, roster.active[1].id]);
    roster = settleDuelRound(roster, wonBy(0), true);
    expect(roster.active[1].consecutiveWins).toBe(0);
  });


  test('Player 2 winning with no queue is promoted, and loser remains selectable', () => {
    let roster = createDuelRoster(['Alex', 'Jordan']);
    roster = settleDuelRound(roster, wonBy(1), true);
    expect(previewNextDuelLineup(roster, true).map(p => p.name)).toEqual(['Jordan', 'Alex']);
    expect(availableNextDuelPlayers(roster, true).map(p => p.name)).toEqual(['Alex', 'Jordan']);
    const proposed = previewNextDuelLineup(roster, true);
    const next = confirmDuelLineup(roster, [proposed[0].id, proposed[1].id]);
    expect(next.active.map(p => p.name)).toEqual(['Jordan', 'Alex']);
    expect(next.retired).toHaveLength(0);
  });

  test('when queue is populated, loser and retired players are hidden', () => {
    let roster = enqueueDuelPlayer(createDuelRoster(['Alex', 'Jordan']), 'Taylor');
    roster = settleDuelRound(roster, wonBy(1), true);
    expect(previewNextDuelLineup(roster, true).map(p => p.name)).toEqual(['Jordan', 'Taylor']);
    expect(availableNextDuelPlayers(roster, true).map(p => p.name)).toEqual(['Jordan', 'Taylor']);
    roster = confirmDuelLineup(roster, [roster.active[1].id, roster.queue[0].id]);
    roster = settleDuelRound(roster, wonBy(0), true);
    roster = enqueueDuelPlayer(roster, 'Morgan');
    expect(availableNextDuelPlayers(roster, true).map(p => p.name)).toEqual(['Jordan', 'Morgan']);
  });
});
