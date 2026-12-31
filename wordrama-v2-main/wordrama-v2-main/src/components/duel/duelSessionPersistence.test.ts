import { describe, expect, test } from 'bun:test';
import { createDuelMatch, updateDuelDraft } from './duelEngine';
import { createDuelRoster, enqueueDuelPlayer, settleDuelRound } from './duelQueue';
import { clearDuelSession, isDuelSession, loadDuelSession, saveDuelSession, type DuelSession } from './duelSessionPersistence';

const makeStorage = () => {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => { items.set(key, value); },
    removeItem: (key: string) => { items.delete(key); },
  };
};
const snapshot = (): DuelSession => ({
  match: updateDuelDraft(createDuelMatch(['CRANE', 'SHOUT'], ['Amy', 'Ben']), 0, 'ST'),
  roster: enqueueDuelPlayer(createDuelRoster(['Amy', 'Ben']), 'Carlos'),
  names: ['Amy', 'Ben'], kingOfTheHill: true, allowTies: true,
  confettiEnabled: false, timerEnabled: true, timerDuration: 90,
  remaining: [37.25, 75.5], showResults: true,
});

describe('Duel browser session recovery', () => {
  test('preserves both answers, drafts, queue, settings, and remaining timer', () => {
    const storage = makeStorage();
    const original = snapshot();
    expect(saveDuelSession(storage, 'host-a', original)).toBe(true);
    expect(loadDuelSession(storage, 'host-a')).toEqual(original);
  });
  test('keeps sessions isolated by signed-in host key', () => {
    const storage = makeStorage();
    saveDuelSession(storage, 'host-a', snapshot());
    expect(loadDuelSession(storage, 'host-b')).toBeNull();
  });
  test('clears saved competition', () => {
    const storage = makeStorage();
    saveDuelSession(storage, 'host-a', snapshot());
    clearDuelSession(storage, 'host-a');
    expect(loadDuelSession(storage, 'host-a')).toBeNull();
  });
  test('rejects stale version and malformed JSON', () => {
    const storage = makeStorage();
    storage.setItem('host-a', '{oops');
    expect(loadDuelSession(storage, 'host-a')).toBeNull();
    storage.setItem('host-a', JSON.stringify({version: 99, session: snapshot()}));
    expect(loadDuelSession(storage, 'host-a')).toBeNull();
  });
  test('rejects invalid match data', () => {
    const original = snapshot();
    expect(isDuelSession({...original, match: {...original.match, answers: ['BAD', 'SHOUT']}})).toBe(false);
    expect(isDuelSession({...original, remaining: [Infinity, 32]})).toBe(false);
  });
  test('retains completed round results and settled roster', () => {
    const storage = makeStorage();
    const original = snapshot();
    original.match = {...original.match, finished: true, winner: 0, wins: [1, 0], players: [
      {...original.match.players[0], status: 'won', guesses: ['CRANE'], draft: ''},
      original.match.players[1],
    ]};
    original.roster = settleDuelRound(original.roster, {winner: 0, tied: false, finished: true}, true);
    expect(saveDuelSession(storage, 'host-a', original)).toBe(true);
    expect(loadDuelSession(storage, 'host-a')?.roster.active[0].wins).toBe(1);
  });
  test('gracefully handles storage failures', () => {
    const failing = { getItem: () => {throw new Error('blocked');}, setItem: () => {throw new Error('blocked');}, removeItem: () => {throw new Error('blocked');} };
    expect(loadDuelSession(failing, 'x')).toBeNull();
    expect(saveDuelSession(failing, 'x', snapshot())).toBe(false);
    expect(() => clearDuelSession(failing, 'x')).not.toThrow();
  });
});
