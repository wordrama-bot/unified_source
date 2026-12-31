import { describe, test, expect } from 'bun:test';
import { createDuelRoster, enqueueDuelPlayer, settleDuelRound, confirmDuelLineup, availableNextDuelPlayers } from './duelQueue';

const finish = (roster: ReturnType<typeof createDuelRoster>) => settleDuelRound(roster, { winner: 0, tied: false, finished: true }, false);

describe('Duel v1.2 standard mode queue recycling', () => {
  test('best of three: same players stay, queue unchanged', () => {
    let roster = enqueueDuelPlayer(createDuelRoster(['Adam','Brian']), 'Steve');
    const previous = roster.queue.map(p => p.id);
    roster = finish(roster);
    const next = confirmDuelLineup(roster, [roster.active[0].id, roster.active[1].id], false);
    expect(next.queue.map(p => p.id)).toEqual(previous);
    expect(next.active.map(p => p.name)).toEqual(['Adam','Brian']);
  });
  test('replace Player 2: outgoing player appended to queue end', () => {
    let roster = enqueueDuelPlayer(createDuelRoster(['Adam','Brian']), 'Steve');
    roster = enqueueDuelPlayer(roster, 'Mike');
    roster = finish(roster);
    roster = confirmDuelLineup(roster, [roster.active[0].id, roster.queue[0].id], false);
    expect(roster.queue.map(p => p.name)).toEqual(['Mike','Brian']);
    expect(roster.active.map(p => p.name)).toEqual(['Adam','Steve']);
    expect(roster.retired).toEqual([]);
  });
  test('replace both players: displaced return to queue in original side order', () => {
    let roster = createDuelRoster(['Adam','Brian']);
    for (const name of ['Steve','Mike','Mary']) roster = enqueueDuelPlayer(roster, name);
    roster = finish(roster);
    roster = confirmDuelLineup(roster, [roster.queue[0].id, roster.queue[1].id], false);
    expect(roster.queue.map(p => p.name)).toEqual(['Mary','Adam','Brian']);
  });
  test('recycled player can later return without a new identity or lost wins', () => {
    let roster = enqueueDuelPlayer(createDuelRoster(['Adam','Brian']), 'Steve');
    const oldBrian = roster.active[1];
    roster = finish(roster);
    roster = confirmDuelLineup(roster, [roster.active[0].id, roster.queue[0].id], false);
    roster = finish(roster);
    roster = confirmDuelLineup(roster, [roster.active[0].id, roster.queue[0].id], false);
    expect(roster.active[1].id).toBe(oldBrian.id);
    expect(roster.active[1].name).toBe(oldBrian.name);
  });
  test('standard mode excludes retired roster from picker; KOTH availability unchanged', () => {
    let roster = enqueueDuelPlayer(createDuelRoster(['Adam','Brian']), 'Steve');
    roster = finish(roster);
    roster = confirmDuelLineup(roster, [roster.active[0].id, roster.queue[0].id], true);
    expect(roster.retired.map(p => p.name)).toEqual(['Brian']);
    expect(availableNextDuelPlayers(roster, false).map(p => p.name)).toEqual(['Adam','Steve']);
    expect(availableNextDuelPlayers(roster, true).some(p => p.name === 'Brian')).toBe(true);
  });
  test('KOTH confirmation never recycles displaced players', () => {
    let roster = enqueueDuelPlayer(createDuelRoster(['Adam','Brian']), 'Steve');
    roster = finish(roster);
    roster = confirmDuelLineup(roster, [roster.active[0].id, roster.queue[0].id], true);
    expect(roster.queue).toEqual([]);
    expect(roster.retired.map(p => p.name)).toEqual(['Brian']);
  });
});
