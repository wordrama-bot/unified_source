import type { DuelMatch } from './duelEngine';
import type { DuelRoster } from './duelQueue';
import { KEYBOARD_STYLE_IDS, type KeyboardStyleId } from '@/config/keyboardStyles';

const DUEL_PACK_LENGTHS: Record<string, number> = { THREE_LETTER: 3, THREE_LETTER_CRAZY: 3, FOUR_LETTER: 4, FIVE_LETTER: 5, FIVE_LETTER_CRAZY: 5, FIVE_LETTER_UNHINGED: 5, SIX_LETTER: 6 };

/** Versioned, account-scoped, browser-only host snapshot. No server writes. */
export type DuelSession = {
  match: DuelMatch;
  wordPack: string;
  nextWordPack: string;
  roster: DuelRoster;
  names: [string, string];
  kingOfTheHill: boolean;
  allowTies: boolean;
  confettiEnabled: boolean;
  timerEnabled: boolean;
  timerDuration: number;
  remaining: [number, number];
  showResults: boolean;
  keyboardStyleId: KeyboardStyleId;
  colorblindMode: boolean;
  darkMode: 'light' | 'dark';
};

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const VERSION = 3;
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isString = (v: unknown): v is string => typeof v === 'string';
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const isUInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const isSide = (v: unknown): v is 0 | 1 => v === 0 || v === 1;
const isDuelWord = (v: unknown, size: number): v is string => isString(v) && new RegExp(`^[A-Z]{${size}}$`).test(v);
const isGuess = (v: unknown, size: number): v is string => isString(v) && v.length === size && /^[A-Z ]+$/.test(v);
const isPair = (v: unknown, validate: (value: unknown) => boolean): v is [unknown, unknown] =>
  Array.isArray(v) && v.length === 2 && v.every(validate);
const isEntrant = (v: unknown): boolean => isRecord(v) && isString(v.id) && /^duel-\d+$/.test(v.id) &&
  isString(v.name) && v.name.length > 0 && v.name.length <= 28 &&
  isUInt(v.wins) && isUInt(v.consecutiveWins);
const isPlayer = (v: unknown, size: number): boolean => isRecord(v) && isString(v.name) && v.name.length <= 28 &&
  Array.isArray(v.guesses) && v.guesses.length <= 6 && v.guesses.every(guess => isGuess(guess, size)) &&
  isString(v.draft) && v.draft.length <= size && /^[A-Z ]*$/.test(v.draft) &&
  ['playing', 'won', 'lost'].includes(String(v.status));

/** Reject corrupt and obsolete data rather than loading broken game state. */
export function isDuelSession(value: unknown): value is DuelSession {
  if (!isRecord(value)) return false;
  const { match: m, roster: r } = value;
  const size = DUEL_PACK_LENGTHS[value.wordPack as string];
  if (!size || !DUEL_PACK_LENGTHS[value.nextWordPack as string]) return false;
  if (!isRecord(m) || !isRecord(r)) return false;
  if (!isPair(m.answers, answer => isDuelWord(answer, size)) || m.answers[0] === m.answers[1] ||
      !isPair(m.players, player => isPlayer(player, size)) || !isSide(m.activeSide) ||
      !(m.winner === null || isSide(m.winner)) ||
      !isBool(m.tied) || !isBool(m.pendingTie) || !isBool(m.finished) ||
      !isUInt(m.round) || m.round < 1 || !isPair(m.wins, isUInt)) return false;
  if (!isPair(r.active, isEntrant) || !Array.isArray(r.queue) || !r.queue.every(isEntrant) ||
      !Array.isArray(r.retired) || !r.retired.every(isEntrant) ||
      !isUInt(r.round) || r.round !== m.round || !isUInt(r.nextId) ||
      !(r.lastSettledRound === null || isUInt(r.lastSettledRound))) return false;
  if (r.lastOutcome !== null && (!isRecord(r.lastOutcome) ||
      !(r.lastOutcome.winner === null || isSide(r.lastOutcome.winner)) ||
      !isBool(r.lastOutcome.tied) || !isBool(r.lastOutcome.finished))) return false;
  const entrants = [...r.active, ...r.queue, ...r.retired] as Array<{ id: string }>;
  if (new Set(entrants.map(p => p.id)).size !== entrants.length) return false;
  if (!isPair(value.names, isString) || value.names.some(v => (v as string).length > 28) ||
      !isBool(value.kingOfTheHill) || !isBool(value.allowTies) ||
      !isBool(value.confettiEnabled) || !isBool(value.timerEnabled) ||
      !isBool(value.showResults) || !isUInt(value.timerDuration) ||
      value.timerDuration < 10 || value.timerDuration > 300 ||
      !isPair(value.remaining, v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 300)) return false;
  if (!Object.values(KEYBOARD_STYLE_IDS).includes(value.keyboardStyleId as KeyboardStyleId)) return false;
  if (!isBool(value.colorblindMode)) return false;
  if (value.darkMode !== 'light' && value.darkMode !== 'dark') return false;
  return true;
}

export function loadDuelSession(storage: StorageLike, key: string): DuelSession | null {
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const decoded: unknown = JSON.parse(raw);
    if (!isRecord(decoded) || decoded.version !== VERSION || !isDuelSession(decoded.session)) return null;
    return decoded.session;
  } catch { return null; }
}

export function saveDuelSession(storage: StorageLike, key: string, session: DuelSession): boolean {
  try {
    if (!isDuelSession(session)) return false;
    storage.setItem(key, JSON.stringify({ version: VERSION, savedAt: Date.now(), session }));
    return true;
  } catch { return false; }
}

export function clearDuelSession(storage: StorageLike, key: string): void {
  try { storage.removeItem(key); } catch { /* Storage may be disabled. */ }
}
