import { describe, expect, test } from 'bun:test';
import { createDuelMatch, updateDuelDraft } from './duelEngine';
import { createDuelRoster, enqueueDuelPlayer, settleDuelRound } from './duelQueue';
import { clearDuelSession, isDuelSession, loadDuelSession, saveDuelSession, type DuelSession } from './duelSessionPersistence';
import { KEYBOARD_STYLE_IDS } from '@/config/keyboardStyles';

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
  names: ['Amy', 'Ben'], wordPack: 'FIVE_LETTER', nextWordPack: 'FIVE_LETTER', kingOfTheHill: true, allowTies: true,
  confettiEnabled: false, timerEnabled: true, timerDuration: 90,
  remaining: [37.25, 75.5], showResults: true,
  keyboardStyleId: KEYBOARD_STYLE_IDS.FLAT, colorblindMode: false, darkMode: 'light',
});

describe('Duel browser session recovery', () => {
  test('preserves both answers, drafts, queue, settings, and remaining timer', () => {
    const storage = makeStorage();
    const original = snapshot();
    expect(saveDuelSession(storage, 'host-a', original)).toBe(true);
    expect(loadDuelSession(storage, 'host-a')).toEqual(original);
  });
  test('persists keyboard style, colorblind and dark mode with the match', () => {
    const storage = makeStorage();
    const initial = { ...snapshot(), keyboardStyleId: KEYBOARD_STYLE_IDS.RAISED, colorblindMode: true, darkMode: 'dark' as const };
    expect(saveDuelSession(storage, 'host-a', initial)).toBe(true);
    expect(loadDuelSession(storage, 'host-a')).toEqual(initial);
  });
  test('rejects legacy version-1 snapshots without the required appearance fields', () => {
    const storage = makeStorage();
    const original = snapshot();
    const legacy = { ...original } as Record<string, unknown>;
    delete legacy.keyboardStyleId;
    delete legacy.colorblindMode;
    delete legacy.darkMode;
    storage.setItem('host-a', JSON.stringify({ version: 1, savedAt: Date.now(), session: legacy }));
    expect(loadDuelSession(storage, 'host-a')).toBeNull();
    expect(isDuelSession(legacy)).toBe(false);
  });
  test('rejects invalid saved appearance settings', () => {
    const initial = snapshot();
    expect(isDuelSession({ ...initial, keyboardStyleId: 'keyboard-style.unknown' })).toBe(false);
    expect(isDuelSession({ ...initial, colorblindMode: 'yes' })).toBe(false);
    expect(isDuelSession({ ...initial, darkMode: 'auto' })).toBe(false);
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
    expect(isDuelSession({...original, wordPack: 'TWENTYTHREE_LETTER'})).toBe(false);
    expect(isDuelSession({...original, wordPack: 'THREE_LETTER'})).toBe(false);
    expect(isDuelSession({...original, nextWordPack: 'BOGUS'})).toBe(false);
  });
  test('restores three- and six-letter Duel sessions with drafts and guesses', () => {
    for (const [pack, answers, draft] of [
      ['THREE_LETTER', ['CAT', 'DOG'], 'CA'],
      ['SIX_LETTER', ['PLANET', 'SPIRIT'], 'PLAN'],
    ] as const) {
      const session = snapshot();
      session.wordPack = pack;
      session.nextWordPack = pack;
      session.match = updateDuelDraft(createDuelMatch([...answers] as [string,string], ['Amy','Ben']), 0, draft);
      const storage = makeStorage();
      expect(saveDuelSession(storage, 'host-a', session)).toBe(true);
      expect(loadDuelSession(storage, 'host-a')?.wordPack).toBe(pack);
      expect(loadDuelSession(storage, 'host-a')?.match.players[0].draft).toBe(draft);
    }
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
