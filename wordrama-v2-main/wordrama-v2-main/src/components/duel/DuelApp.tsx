"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from 'next-themes';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Settings as SettingsIcon, Info, ChevronDown } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useDispatch } from 'react-redux';
import { setWordleGameUiState } from '@/redux/ui/actions';
import Link from 'next/link';
import Image from 'next/image';
import { Keyboard } from '@/components/wordle/components/keyboard/Keyboard';
import useSound from 'use-sound';
import { useAuth } from '@/providers/auth-provider';
import { getWordleGameUiState } from '@/redux/ui/helpers';
import { useGetCurrentSubscriptionQuery, useGetMyEntitlementsQuery, useGetMyWordPacksQuery, useGetWordleWordPackQuery, useUpdateSettingsMutation } from '@/redux/api/wordrama';
import { appearanceThemes, getAppearanceTheme } from '@/config/themes';
import { KEYBOARD_STYLES, KEYBOARD_STYLE_IDS, getKeyboardStyleDefinition } from '@/config/keyboardStyles';
import { getThemePresentation, getThemeControlPresentation } from '@/config/themePresentation';
import '@/components/wordle/index.css';
import './duelLayout.css';
import '@/config/themeControls.css';
import { WinCelebration } from '@/components/wordle/components/celebrations/WinCelebration';
import { REVEAL_TIME_MS } from '@/components/wordle/constants/settings';
import { createDuelMatch, getDuelFeedback, getDuelTieResponder, getTieGuessesRemaining, submitDuelGuess, timeoutDuelGuess, updateDuelDraft, type DuelMatch, type DuelSide, MAX_DUEL_GUESSES } from './duelEngine';
import { createDuelRoster, enqueueDuelPlayer, removeQueuedDuelPlayer, moveQueuedDuelPlayer, previewNextDuelLineup, settleDuelRound, confirmDuelLineup, availableNextDuelPlayers, type DuelRoster } from './duelQueue';
import { loadDuelSession, saveDuelSession, clearDuelSession, type DuelSession } from './duelSessionPersistence';

/** Hover on desktop; tap or keyboard focus to toggle on touch/mobile. */
function DuelSettingHelp({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label="More information" aria-expanded={open}
          onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full opacity-90 hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
        ><Info className="h-4 w-4" aria-hidden="true" /></button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" sideOffset={6}
        onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}
        className="z-[150] w-[min(19rem,calc(100vw-2rem))] border border-slate-600 bg-slate-950 px-3 py-3 text-sm leading-relaxed text-white shadow-xl"
      >{text}</PopoverContent>
    </Popover>
  );
}

const DUEL_ENTITLEMENT = 'GAME:WORDRAMA_DUEL';
const DUEL_PACKS = [
  { key: 'THREE_LETTER', name: '3 Letter', length: 3 },
  { key: 'THREE_LETTER_CRAZY', name: '3 Letter Crazy', length: 3 },
  { key: 'FOUR_LETTER', name: '4 Letter', length: 4 },
  { key: 'FIVE_LETTER', name: '5 Letter', length: 5 },
  { key: 'FIVE_LETTER_CRAZY', name: '5 Letter Crazy', length: 5 },
  { key: 'FIVE_LETTER_UNHINGED', name: '5 Letter Unhinged', length: 5 },
  { key: 'SIX_LETTER', name: '6 Letter', length: 6 },
] as const;
type DuelPackId = (typeof DUEL_PACKS)[number]['key'];
const DEFAULT_PACK: DuelPackId = 'FIVE_LETTER';
function duelPackLength(key: string): number {
  return DUEL_PACKS.find(pack => pack.key === key)?.length ?? 5;
}


function pickAnswers(words: string[], length: number, previous?: [string, string]): [string, string] | null {
  // Independent secrets: guessing on one board never reveals the other's answer.
  const options = Array.from(new Set(words.filter(w => /^[a-z]+$/i.test(w) && w.length === length).map(w => w.toUpperCase())));
  const fresh = options.filter(w => !previous?.includes(w));
  const pool = fresh.length >= 2 ? fresh : options;
  if (pool.length < 2) return null;
  const first = Math.floor(Math.random() * pool.length);
  const answer1 = pool[first];
  const remaining = pool.filter(w => w !== answer1);
  const answer2 = remaining[Math.floor(Math.random() * remaining.length)];
  return [answer1, answer2];
}

function validCreator(subscription: any) {
  return subscription?.subscriptionKey === 'CREATOR' &&
    ['ACTIVE', 'TRIALING'].includes(subscription?.status) &&
    (!subscription.currentPeriodEnd || new Date(subscription.currentPeriodEnd).getTime() > Date.now());
}

function DuelBoard({ match, side, selected, select, theme, revealing, showResult, timerActive, timerSeconds, colorblindMode }: {
  match: DuelMatch;
  side: DuelSide;
  selected: boolean;
  select: () => void;
  theme: ReturnType<typeof getAppearanceTheme>;
  revealing: { side: DuelSide; row: number } | null;
  showResult: boolean;
  timerActive: boolean;
  timerSeconds: number;
  colorblindMode: boolean;
}) {
  const player = match.players[side];
  // The winner/answer card uses the same A surface and border contract as Duel Settings.
  const resultTheme = getThemeControlPresentation(theme);
  const themedResult = Boolean(resultTheme.panelBackgroundColor);
  const rows = Array.from({ length: MAX_DUEL_GUESSES }, (_, i) => {
    if (i < player.guesses.length) return { word: player.guesses[i], completed: true };
    if (i === player.guesses.length && player.status === 'playing' && !match.finished) return { word: player.draft, completed: false };
    return { word: '', completed: false };
  });
  return (
    <button type="button" onClick={(event) => { select(); event.currentTarget.blur(); }} aria-label={`${player.name} board${selected ? ', selected' : ''}${player.status === 'won' ? ', solved' : player.status === 'lost' ? ', out' : ''}`} aria-pressed={selected} className={`duel-board-panel relative min-w-0 max-w-full rounded-lg border-2 p-1 text-left transition-colors ${selected ? 'border-yellow-400 ring-2 ring-yellow-400/40' : 'border-transparent'} ${theme.app.panel} ${theme.app.gameSurface.split(/\s+/).filter((part) => part.startsWith('shadow-')).join(' ') || theme.effects.glow}`}>
      <div className="mb-1 px-1 text-center">
        <div className="flex min-w-0 items-center justify-center gap-2 font-bold text-base sm:text-xl">
          {side === 0 && timerActive && <span aria-label={`Time remaining for ${player.name}: ${timerSeconds} seconds`} className={`shrink-0 rounded-md border px-1.5 py-0.5 text-xs font-bold tabular-nums sm:text-sm ${timerSeconds <= 10 ? 'border-red-400 bg-red-950/80 text-red-200' : 'border-yellow-400/70 bg-slate-900/85 text-yellow-200'}`}>⏱ {timerSeconds}s</span>}
          <span className="min-w-0 truncate">{player.name}</span>
          {side === 1 && timerActive && <span aria-label={`Time remaining for ${player.name}: ${timerSeconds} seconds`} className={`shrink-0 rounded-md border px-1.5 py-0.5 text-xs font-bold tabular-nums sm:text-sm ${timerSeconds <= 10 ? 'border-red-400 bg-red-950/80 text-red-200' : 'border-yellow-400/70 bg-slate-900/85 text-yellow-200'}`}>⏱ {timerSeconds}s</span>}
        </div>
      </div>
      <div className="duel-board-rows flex flex-col items-center">
        {rows.map((row, i) => {
          const feedback = row.completed ? getDuelFeedback(match.answers[side], row.word) : [];
          return <div key={i} className="duel-board-row">
            {Array.from({ length: match.answers[side].length }, (_, col) => {
              const status = feedback[col];
              const value = row.word[col] || '';
              const tile = status === 'correct' ? (colorblindMode ? 'bg-orange-500 border-orange-500 text-white' : 'bg-green-600 border-green-600 text-white') :
                status === 'present' ? (colorblindMode ? 'bg-cyan-500 border-cyan-500 text-white' : 'bg-yellow-500 border-yellow-500 text-white') :
                status === 'absent' ? (theme.board.absentCell || 'bg-slate-600 border-slate-600 text-white') :
                value ? theme.board.filledCell : theme.board.emptyCell;
              // Reuse the production Wordrama tile flip animation and its
              // left-to-right reveal timing. Only the newly submitted row flips.
              const isFlipping = row.completed && revealing?.side === side && revealing.row === i;
              const revealClass = isFlipping ? `cell-reveal ${status ?? ''}` : '';
              const delay = isFlipping ? `${col * REVEAL_TIME_MS}ms` : undefined;
              return <div key={col} style={{ animationDelay: delay }} className={`duel-board-tile flex min-w-0 shrink-0 items-center justify-center border-2 rounded text-xl sm:text-[clamp(20px,3.3vh,36px)] font-extrabold leading-none tracking-wide ${tile} ${revealClass}`}>
                <div className="letter-container" style={{ animationDelay: delay }}>{value}</div>
              </div>;
            })}
          </div>;
        })}
      </div>
      {showResult && <div className={`pointer-events-none absolute left-1/2 top-1/2 z-10 w-max max-w-[calc(100%-0.5rem)] -translate-x-1/2 -translate-y-1/2 rounded-xl border px-2 py-3 shadow-2xl sm:px-3 ${themedResult ? `${theme.app.text} ${resultTheme.controlBorderClasses}` : "border-white/30 bg-slate-950/95 text-white"}`} style={themedResult ? { backgroundColor: resultTheme.panelBackgroundColor, borderColor: resultTheme.controlBorderColor } : undefined} aria-label={`${player.name} answer ${match.answers[side]}`}>
        <div className="space-y-2 text-center">
          <div className={`text-xs font-bold uppercase tracking-widest sm:text-sm ${themedResult ? theme.feedback.warning : "text-yellow-300"}`}>
            {match.tied ? 'Tie' : match.winner === side ? 'Winner!' : match.winner === null ? 'Draw' : 'Round Over'}
          </div>
          <div className="text-[10px] font-semibold uppercase tracking-wide opacity-80 sm:text-xs">Answer</div>
          <div className="flex justify-center gap-0.5 sm:gap-1" aria-hidden="true">
            {match.answers[side].split('').map((letter, i) => <span key={i} className="flex aspect-square w-[clamp(18px,3.6vw,48px)] items-center justify-center rounded border border-green-400 bg-green-700 text-base font-extrabold sm:text-xl">{letter}</span>)}
          </div>
          <div className="text-xs font-semibold sm:text-sm">{player.name}</div>
        </div>
      </div>}
    </button>
  );
}

export default function DuelApp() {
  const { user, loading: authLoading } = useAuth();
  const dispatch = useDispatch();
  const [updateSettings] = useUpdateSettingsMutation();
  const ui = getWordleGameUiState();
  const { resolvedTheme, setTheme } = useTheme();
  const keyboardStyleId = getKeyboardStyleDefinition(ui?.keyboardStyleId).meta.id;
  const colorblindMode = ui?.colorblindMode ?? false;
  // Duel's selected theme is a host/browser preference independent of the match save.
  // Initialize after hydration to avoid a server/client rendering mismatch.
  const [duelThemeId, setDuelThemeId] = useState<string | null>(null);
  const theme = getAppearanceTheme(duelThemeId || ui?.appearanceThemeId);
  // Regular Wordrama is the sole visual reference for theme presentation.
  // No theme-specific colors, overrides, or Tailwind-to-hex mappings in Duel.
  const {
    gamePanelBackgroundColor,
    gamePanelTextColor,
    dropdownTextThemeClasses,
  } = getThemePresentation(theme);
  const themeControls = getThemeControlPresentation(theme);
  const settingsColors = `${dropdownTextThemeClasses} ${themeControls.controlBorderClasses}`;
  const settingsSelectStyle = {
    backgroundColor: themeControls.controlBackgroundColor ?? gamePanelBackgroundColor,
    color: gamePanelTextColor,
    borderColor: themeControls.controlBorderColor,
  };
  // Regular Wordrama uses the shared Select option's slate focus colors.
  // Hover receives the same treatment for Duel's non-modal Popover menus.
  const settingsSelectTriggerStyle = { ...settingsSelectStyle, color: gamePanelTextColor ?? 'inherit' };
  const settingsSelectItemClass = 'hover:text-inherit focus-visible:text-inherit';
  const themeButtonClass = `${theme.app.actionButton || theme.button.primary} font-bold`;
  const themeSwitchClass = ''; // A/B switch tracks are handled by shared themeControls.css
  const themeLogo = theme.branding?.logoSrc || '/images/wordrama-logo.png';
  const { data: billing, isLoading: billingLoading, isError: billingError } = useGetCurrentSubscriptionQuery(undefined, { skip: !user, refetchOnMountOrArgChange: true });
  const { data: entitlements, isLoading: entitlementsLoading, isError: entitlementsError } = useGetMyEntitlementsQuery(undefined, { skip: !user, refetchOnMountOrArgChange: true });
  const creator = !!user && validCreator(billing?.data?.subscription);
  const duelGrant = (entitlements?.data ?? []).some((item: any) =>
    item.entitlement_key === DUEL_ENTITLEMENT &&
    item.status === 'ACTIVE' &&
    !item.revoked_at &&
    (!item.starts_at || new Date(item.starts_at).getTime() <= Date.now()) &&
    (!item.expires_at || new Date(item.expires_at).getTime() > Date.now())
  );
  // The subscription fallback keeps existing CREATOR members eligible before
  // their new entitlement is backfilled by the subscription synchronization job.
  const hasAccess = creator || (!!user && duelGrant);
  // Restore the host's Duel theme after entitlement data is available. Do not
  // restore premium themes that the account can no longer use.
  useEffect(() => {
    if (!user?.id || !hasAccess || entitlementsLoading) return;
    try {
      const stored = window.localStorage.getItem(`wordrama-duel-theme:${user.id}`);
      const selected = appearanceThemes.find(item => item.meta.id === stored);
      const entitled = selected?.meta.availability === 'free' ||
        (!!selected?.meta.entitlementKey && (entitlements?.data ?? []).some((item: any) =>
          item.entitlement_key === selected?.meta.entitlementKey &&
          item.status === 'ACTIVE' && !item.revoked_at &&
          (!item.starts_at || new Date(item.starts_at).getTime() <= Date.now()) &&
          (!item.expires_at || new Date(item.expires_at).getTime() > Date.now())
        ));
      const restoredId = selected && entitled ? selected.meta.id : null;
      setDuelThemeId(restoredId);
      // MainLayout's navbar and footer use the shared Redux theme, not Duel's
      // local preference. Keep both in sync when a host returns to Duel.
      if (restoredId) dispatch(setWordleGameUiState({ appearanceThemeId: restoredId }));
    } catch {
      setDuelThemeId(null); // Storage restrictions must not block Duel.
    }
  }, [user?.id, hasAccess, entitlementsLoading, entitlements]);
  const [selectedPack, setSelectedPack] = useState<DuelPackId>(DEFAULT_PACK);
  // The next-round selection may change while a completed match still has its original words.
  const [matchPack, setMatchPack] = useState<DuelPackId>(DEFAULT_PACK);
  const { data: myWordPacks, isLoading: wordPacksLoading } = useGetMyWordPacksQuery(undefined, { skip: !hasAccess, refetchOnMountOrArgChange: true });
  const ownedPacks = useMemo(() => new Set<string>(myWordPacks?.data ?? []), [myWordPacks]);
  const packOwned = ownedPacks.has(selectedPack);
  const { currentData: wordPack, isFetching: packLoading, isError: packError } = useGetWordleWordPackQuery(selectedPack, { skip: !hasAccess || !packOwned });
  // Never use a previous pack's cached words while a newly selected dictionary loads.
  const dictionaryReady = packOwned && !wordPacksLoading && !packLoading && !packError && !!wordPack?.data?.wordList?.length;
  const wordList = useMemo<string[]>(() => wordPack?.data?.wordList ?? [], [wordPack]);
  const allowed = useMemo(() => new Set<string>([...wordList, ...(wordPack?.data?.validGuesses ?? [])].map((w: string) => w.toLowerCase())), [wordList, wordPack]);
  const [match, setMatch] = useState<DuelMatch | null>(null);
  const [names, setNames] = useState<[string, string]>(['Player 1', 'Player 2']);
  const [rosterOpen, setRosterOpen] = useState(false);
  const [duelRoster, setDuelRoster] = useState<DuelRoster | null>(null);
  const [kingOfTheHill, setKingOfTheHill] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [queueDraft, setQueueDraft] = useState('');
  const [nextLineupIds, setNextLineupIds] = useState<[string, string] | null>(null);
  const [nextPlayerMenuOpen, setNextPlayerMenuOpen] = useState<0 | 1 | null>(null);
  const [nextTimerMenuOpen, setNextTimerMenuOpen] = useState(false);
  const [newMatchPlayer, setNewMatchPlayer] = useState('');
  useEffect(() => {
    if (!rosterOpen) { setNextPlayerMenuOpen(null); setNextTimerMenuOpen(false); }
  }, [rosterOpen]);
  const [message, setMessage] = useState('');
  const [broadcast, setBroadcast] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState('');
  const [packMenuOpen, setPackMenuOpen] = useState<string | null>(null);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [keyboardMenuOpen, setKeyboardMenuOpen] = useState(false);
  const [timerMenuOpen, setTimerMenuOpen] = useState(false);
  const [soundWin] = useSound(theme.audio?.win?.src ?? '/sounds/win.mp3', { volume: theme.audio?.win?.volume ?? 0.05 });
  const [soundLose] = useSound(theme.audio?.lose?.src ?? '/sounds/lost.mp3', { volume: theme.audio?.lose?.volume ?? 0.05 });
  const [celebrate, setCelebrate] = useState(false);
  const [revealing, setRevealing] = useState<{ side: DuelSide; row: number } | null>(null);

  // Allow the final tile to complete its 350ms flip, then remove only the
  // transient animation classes. Theme changes must not replay old guesses.
  useEffect(() => {
    if (!revealing) return;
    const timer = window.setTimeout(() => setRevealing(null), 5 * REVEAL_TIME_MS + 400);
    return () => window.clearTimeout(timer);
  }, [revealing]);
  const [confettiEnabled, setConfettiEnabled] = useState(true);
  const [allowTies, setAllowTies] = useState(false);
  const [showResults, setShowResults] = useState(true);
  const [timerEnabled, setTimerEnabled] = useState(false);
  const [timerDuration, setTimerDuration] = useState(90);
  const [timerPreset, setTimerPreset] = useState('90');
  const [timerPaused, setTimerPaused] = useState(false);
  const [timerVisible, setTimerVisible] = useState(90);
  const remainingRef = useRef<[number, number]>([90, 90]);
  const matchRef = useRef<DuelMatch | null>(null);
  matchRef.current = match;
  const timeoutRef = useRef<() => void>(() => {});
  const [tabVisible, setTabVisible] = useState(true);
  // Do not write anything until the host chooses whether to recover the saved match.
  const [recoveryState, setRecoveryState] = useState<'checking' | 'offered' | 'ready'>('checking');
  const [savedSession, setSavedSession] = useState<DuelSession | null>(null);
  const [storageWarning, setStorageWarning] = useState('');
  const recoverySnapshotRef = useRef<DuelSession | null>(null);
  const recoveryKey = user?.id ? `wordrama-duel-session-v3:${user.id}` : null;
  const appearanceKey = user?.id ? `wordrama-duel-appearance:${user.id}` : null;

  // Account-scoped browser preferences also survive before a match has started.
  // The existing recovery snapshot takes precedence when a saved match is resumed.
  useEffect(() => {
    if (!appearanceKey || !hasAccess) return;
    try {
      const raw = window.localStorage.getItem(appearanceKey);
      if (!raw) return;
      const saved: unknown = JSON.parse(raw);
      if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return;
      const prefs = saved as Record<string, unknown>;
      if (typeof prefs.keyboardStyleId === 'string' &&
          Object.values(KEYBOARD_STYLE_IDS).some(id => id === prefs.keyboardStyleId)) {
        dispatch(setWordleGameUiState({ keyboardStyleId: prefs.keyboardStyleId }));
      }
      if (typeof prefs.colorblindMode === 'boolean') {
        dispatch(setWordleGameUiState({ colorblindMode: prefs.colorblindMode }));
      }
      if (prefs.darkMode === 'dark' || prefs.darkMode === 'light') setTheme(prefs.darkMode);
    } catch { /* Keep current settings if browser storage is unavailable. */ }
  }, [appearanceKey, hasAccess, dispatch, setTheme]);

  const persistAppearance = (patch: Record<string, string | boolean>) => {
    if (!appearanceKey) return;
    try {
      const raw = window.localStorage.getItem(appearanceKey);
      const parsed: unknown = raw ? JSON.parse(raw) : {};
      const existing = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? parsed as Record<string, unknown> : {};
      window.localStorage.setItem(appearanceKey, JSON.stringify({ ...existing, ...patch }));
    } catch { /* Settings remain usable when browser storage is blocked. */ }
  };

  // A match belongs to the signed-in host on this browser, not to the database.
  useEffect(() => {
    setRecoveryState('checking');
    setSavedSession(null);
    if (!recoveryKey || !hasAccess) return;
    const stored = loadDuelSession(window.localStorage, recoveryKey);
    if (stored) {
      setSavedSession(stored);
      setRecoveryState('offered');
    } else {
      setRecoveryState('ready');
    }
  }, [recoveryKey, hasAccess]);

  const resumeSession = () => {
    if (!savedSession) return;
    if (!ownedPacks.has(savedSession.wordPack)) { setMessage('The saved Word Pack is no longer available on this account.'); return; }
    setSelectedPack(savedSession.nextWordPack as DuelPackId);
    setMatchPack(savedSession.wordPack as DuelPackId);
    setMatch(savedSession.match);
    setDuelRoster(savedSession.roster);
    setNames(savedSession.names);
    setKingOfTheHill(savedSession.kingOfTheHill);
    setAllowTies(savedSession.allowTies);
    setConfettiEnabled(savedSession.confettiEnabled);
    setTimerEnabled(savedSession.timerEnabled);
    setTimerDuration(savedSession.timerDuration);
    setTimerPreset([60, 90, 120].includes(savedSession.timerDuration) ? String(savedSession.timerDuration) : 'custom');
    remainingRef.current = [...savedSession.remaining] as [number, number];
    setTimerVisible(savedSession.remaining[savedSession.match.activeSide]);
    setTimerPaused(true); // Never deduct time while the host was away.
    setShowResults(savedSession.showResults);
    dispatch(setWordleGameUiState({ keyboardStyleId: savedSession.keyboardStyleId, colorblindMode: savedSession.colorblindMode }));
    persistAppearance({ keyboardStyleId: savedSession.keyboardStyleId, colorblindMode: savedSession.colorblindMode, darkMode: savedSession.darkMode });
    setTheme(savedSession.darkMode);
    setCelebrate(false); // Don't replay an old celebration or audio on recovery.
    setRevealing(null);
    setBroadcast(false); // Don't unexpectedly open a full-screen stream view.
    setRosterOpen(false);
    setQueueOpen(false);
    setSettingsOpen(false);
    setNextLineupIds(null);
    setMessage('Duel recovered! Review your boards and resume the guess timer when ready.');
    setSavedSession(null);
    setRecoveryState('ready');
  };

  const startFreshSession = () => {
    if (recoveryKey) clearDuelSession(window.localStorage, recoveryKey);
    recoverySnapshotRef.current = null;
    setMatch(null);
    setSelectedPack(DEFAULT_PACK);
    setMatchPack(DEFAULT_PACK);
    setDuelRoster(null);
    setNames(['Player 1', 'Player 2']);
    setNextLineupIds(null);
    setRosterOpen(false);
    setQueueOpen(false);
    setSettingsOpen(false);
    setCelebrate(false);
    setRevealing(null);
    setBroadcast(false);
    setTimerPaused(false);
    remainingRef.current = [timerDuration, timerDuration];
    setTimerVisible(timerDuration);
    setMessage('');
    setSavedSession(null);
    setRecoveryState('ready');
  };

  // A ref keeps beforeunload/pagehide snapshots current without effect re-registration.
  recoverySnapshotRef.current = match && duelRoster ? {
    match, roster: duelRoster, wordPack: matchPack, nextWordPack: selectedPack, names, kingOfTheHill, allowTies,
    confettiEnabled, timerEnabled, timerDuration,
    remaining: [...remainingRef.current] as [number, number], showResults,
    keyboardStyleId, colorblindMode, darkMode: resolvedTheme === 'dark' ? 'dark' : 'light',
  } : null;

  useEffect(() => {
    if (recoveryState !== 'ready' || !recoveryKey || !hasAccess) return;
    if (!recoverySnapshotRef.current) return;
    // Coalesce typing/timer updates; pagehide immediately flushes the final state.
    const id = window.setTimeout(() => {
      const current = recoverySnapshotRef.current;
      if (current && !saveDuelSession(window.localStorage, recoveryKey, current)) {
        setStorageWarning('Automatic recovery is unavailable in this browser.');
      } else {
        setStorageWarning('');
      }
    }, 350);
    return () => window.clearTimeout(id);
  }, [recoveryState, recoveryKey, hasAccess, match, duelRoster, selectedPack, matchPack, names, kingOfTheHill,
      allowTies, confettiEnabled, timerEnabled, timerDuration, timerVisible, showResults,
      keyboardStyleId, colorblindMode, resolvedTheme]);

  useEffect(() => {
    if (recoveryState !== 'ready' || !recoveryKey || !hasAccess) return;
    const flush = () => {
      const current = recoverySnapshotRef.current;
      if (current) saveDuelSession(window.localStorage, recoveryKey, current);
    };
    window.addEventListener('pagehide', flush);
    // Timers update every 100ms; persist current seconds periodically even if no guesses occur.
    const interval = window.setInterval(flush, 2000);
    return () => { window.removeEventListener('pagehide', flush); window.clearInterval(interval); };
  }, [recoveryState, recoveryKey, hasAccess]);


  // Duel-only presentation preference; the regular Wordrama celebration setting is unchanged.
  useEffect(() => {
    try {
      setConfettiEnabled(window.localStorage.getItem('wordrama-duel-confetti-enabled') !== 'false');
      setAllowTies(window.localStorage.getItem('wordrama-duel-allow-ties') === 'true');
      setKingOfTheHill(window.localStorage.getItem('wordrama-duel-king-of-the-hill') === 'true');
      const stored = Number(window.localStorage.getItem('wordrama-duel-timer-seconds'));
      const duration = Number.isInteger(stored) && stored >= 10 && stored <= 300 ? stored : 90;
      setTimerDuration(duration);
      setTimerPreset([60, 90, 120].includes(duration) ? String(duration) : 'custom');
      remainingRef.current = [duration, duration];
      setTimerVisible(duration);
      setTimerEnabled(window.localStorage.getItem('wordrama-duel-timer-enabled') === 'true');
    } catch { /* Browser storage may be unavailable; keep defaults. */ }
  }, []);

  const toggleKingOfTheHill = (enabled: boolean) => {
    setKingOfTheHill(enabled);
    try { window.localStorage.setItem('wordrama-duel-king-of-the-hill', String(enabled)); }
    catch { /* Continue with session preference when storage is unavailable. */ }
  };

  const toggleTies = (enabled: boolean) => {
    setAllowTies(enabled);
    try { window.localStorage.setItem('wordrama-duel-allow-ties', String(enabled)); }
    catch { /* Keep in-memory setting when storage is unavailable. */ }
  };

  // Timer rules lock once a guess is recorded, just like tie rules.
  const timerLocked = !!match && !match.finished && match.players.some(p => p.guesses.length > 0);
  const changeTimerEnabled = (enabled: boolean) => {
    if (timerLocked) return;
    setTimerEnabled(enabled);
    setTimerPaused(false);
    remainingRef.current = [timerDuration, timerDuration];
    setTimerVisible(timerDuration);
    try { window.localStorage.setItem('wordrama-duel-timer-enabled', String(enabled)); } catch {}
  };
  const changeTimerDuration = (seconds: number) => {
    if (timerLocked || !Number.isInteger(seconds) || seconds < 10 || seconds > 300) return;
    setTimerDuration(seconds);
    remainingRef.current = [seconds, seconds];
    setTimerVisible(seconds);
    try { window.localStorage.setItem('wordrama-duel-timer-seconds', String(seconds)); } catch {}
  };
  const resetTimer = () => {
    remainingRef.current = [timerDuration, timerDuration];
    setTimerVisible(timerDuration);
    setTimerPaused(false);
  };
  useEffect(() => {
    const onVisibility = () => setTabVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const toggleConfetti = (enabled: boolean) => {
    setConfettiEnabled(enabled);
    if (!enabled) setCelebrate(false);
    try { window.localStorage.setItem('wordrama-duel-confetti-enabled', String(enabled)); }
    catch { /* Keep the in-memory setting if browser storage is unavailable. */ }
  };

  const hasActiveEntitlement = (key: string) => (entitlements?.data ?? []).some((item: any) =>
    item.entitlement_key === key &&
    item.status === 'ACTIVE' &&
    !item.revoked_at &&
    (!item.starts_at || new Date(item.starts_at).getTime() <= Date.now()) &&
    (!item.expires_at || new Date(item.expires_at).getTime() > Date.now())
  );

  // An active round keeps its original dictionary and word length.
  // Once the round ends, a new pack may be staged for the next matchup.
  const packLocked = !!match && !match.finished;
  const choosePack = (id: DuelPackId) => {
    if (packLocked) return;
    if (!ownedPacks.has(id)) {
      const label = DUEL_PACKS.find(item => item.key === id)?.name ?? id;
      const text = `${label} is locked. Unlock that word pack in the Marketplace first.`;
      setSettingsMessage(text);
      setMessage(text);
      return;
    }
    setSelectedPack(id);
    setSettingsMessage('');
    setMessage('');
  };

  const duelPackSelector = (id: string) => (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-semibold">Word Pack</label>
      <Popover modal={false} open={packMenuOpen === id} onOpenChange={open =>
        setPackMenuOpen(current => open ? id : current === id ? null : current)}>
        <PopoverTrigger asChild>
          <button id={id} type="button" aria-label="Word Pack" aria-haspopup="listbox" aria-expanded={packMenuOpen === id}
            disabled={packLocked || wordPacksLoading}
            className={`flex h-10 w-full items-center justify-between rounded-md border ${themeControls.controlFallbackClasses} px-3 py-2 text-left text-sm disabled:cursor-not-allowed disabled:opacity-60 ${settingsColors}`}
            style={settingsSelectTriggerStyle}>
            <span>{DUEL_PACKS.find(pack => pack.key === selectedPack)?.name ?? '5 Letter'}{!ownedPacks.has(selectedPack) && !wordPacksLoading ? ' 🔒' : ''}</span>
            <ChevronDown className="h-4 w-4 shrink-0 opacity-70" aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" sideOffset={4} role="listbox" aria-label="Duel word packs"
          className={`z-[130] box-border w-[var(--radix-popover-trigger-width)] max-h-[min(60vh,24rem)] overflow-y-auto rounded-md border ${themeControls.controlFallbackClasses} p-1 shadow-lg ${settingsColors}`}
          style={{ ...settingsSelectStyle, ...themeControls.hoverVars }}
          data-wr-themed-options={themeControls.hoverVars['--wr-option-hover'] ? '' : undefined}>
          {DUEL_PACKS.map(pack => {
            const owned = ownedPacks.has(pack.key);
            return <button key={pack.key} type="button" role="option" aria-selected={selectedPack === pack.key}
              className={`flex min-h-10 w-full items-center gap-2 rounded-sm px-3 py-2 text-left text-sm ${settingsSelectItemClass} ${owned ? '' : 'opacity-60'}`}
              onClick={() => { choosePack(pack.key); setPackMenuOpen(null); }}>
              <span className="w-4 shrink-0">{selectedPack === pack.key ? '✓' : ''}</span>
              <span>{pack.name}{owned ? '' : ' 🔒'}</span>
            </button>;
          })}
        </PopoverContent>
      </Popover>
      {packLocked && <p className="text-xs opacity-75">Word packs can only change between rounds.</p>}
    </div>
  );

  const changeKeyboardStyle = (id: string) => {
    if (!Object.values(KEYBOARD_STYLE_IDS).some(value => value === id)) return;
    dispatch(setWordleGameUiState({ keyboardStyleId: id }));
    persistAppearance({ keyboardStyleId: id });
    void updateSettings({ keyboardStyleId: id });
  };
  const changeColorblindMode = (enabled: boolean) => {
    dispatch(setWordleGameUiState({ colorblindMode: enabled }));
    persistAppearance({ colorblindMode: enabled });
  };
  const changeDarkMode = (enabled: boolean) => {
    const nextMode = enabled ? 'dark' : 'light';
    setTheme(nextMode);
    persistAppearance({ darkMode: nextMode });
  };

  const changeTheme = (id: string) => {
    const selected = appearanceThemes.find(item => item.meta.id === id);
    if (!selected) return;
    if (selected.meta.availability !== 'free' &&
        (!selected.meta.entitlementKey || !hasActiveEntitlement(selected.meta.entitlementKey))) {
      setSettingsMessage(`${selected.meta.name} is locked. Unlock it in the Marketplace to use it.`);
      return;
    }
    dispatch(setWordleGameUiState({ appearanceThemeId: id }));
    setDuelThemeId(id);
    try { if (user?.id) window.localStorage.setItem(`wordrama-duel-theme:${user.id}`, id); }
    catch { /* Continue with the selected theme when browser storage is blocked. */ }
    setSettingsMessage('');
    void updateSettings({ appearanceThemeId: id });
  };

  // Broadcast mode is a full-viewport presentation layer, not a streaming service.
  useEffect(() => {
    if (!broadcast && !settingsOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (settingsOpen) setSettingsOpen(false);
        else setBroadcast(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [broadcast, settingsOpen]);

  const begin = () => {
    if (!dictionaryReady || !packOwned) { setMessage('Wait for your entitled word pack to finish loading.'); return; }
    const answers = pickAnswers(wordList, duelPackLength(selectedPack));
    if (!answers) { setMessage('At least two distinct words are required in this pack.'); return; }
    const clean: [string, string] = [names[0].trim() || 'Player 1', names[1].trim() || 'Player 2'];
    setDuelRoster(createDuelRoster(clean));
    setMatchPack(selectedPack);
    setMatch(createDuelMatch(answers, clean));
    resetTimer();
    setRosterOpen(false);
    setShowResults(true);
    setCelebrate(false);
    setRevealing(null);
    setMessage('Select a board and enter a guess.');
  };

  const addToQueue = (name: string) => {
    if (!duelRoster || !name.trim()) return;
    setDuelRoster(prev => prev ? enqueueDuelPlayer(prev, name) : prev);
    setQueueDraft('');
  };

  const configureNextRound = (current: DuelMatch) => {
    if (!current.finished || !duelRoster || duelRoster.lastSettledRound !== duelRoster.round) {
      setMessage('Finish this round before selecting the next match.');
      return;
    }
    const proposed = previewNextDuelLineup(duelRoster, kingOfTheHill);
    // Preselect winner as Player 1 and the next challenger as Player 2.
    // The host can still review and change eligible selections.
    setNextLineupIds([proposed[0].id, proposed[1].id]);
    setNewMatchPlayer('');
    setRosterOpen(true);
  };

  const beginNextRound = () => {
    if (!match?.finished || !duelRoster || !nextLineupIds) return;
    const available = availableNextDuelPlayers(duelRoster, kingOfTheHill);
    if (nextLineupIds.some(id => !available.some(player => player.id === id))) {
      setMessage('A waiting challenger must be selected before returning a losing player.');
      return;
    }
    const next = confirmDuelLineup(duelRoster, nextLineupIds, kingOfTheHill);
    if (next === duelRoster) { setMessage('Select two different, available players.'); return; }
    if (!dictionaryReady || !packOwned) { setMessage('Wait for your entitled word pack to finish loading.'); return; }
    const answers = pickAnswers(wordList, duelPackLength(selectedPack), match.answers);
    if (!answers) { setMessage('At least two solutions are required in this pack.'); return; }
    setDuelRoster(next);
    setMatchPack(selectedPack);
    setMatch(createDuelMatch(answers, [next.active[0].name, next.active[1].name], next.round, [next.active[0].wins, next.active[1].wins]));
    resetTimer();
    setNames([next.active[0].name, next.active[1].name]);
    setRosterOpen(false);
    setShowResults(true);
    setCelebrate(false);
    setRevealing(null);
    setMessage('Next match ready. Select a board and enter a guess.');
  };

  const changeDraft = (draft: string) => {
    if (!match) return;
    setMatch(updateDuelDraft(match, match.activeSide, draft));
    setMessage('');
  };
  const submit = () => {
    if (!match || match.finished || queueOpen || rosterOpen || settingsOpen) return;
    if (!dictionaryReady || selectedPack !== matchPack) { setMessage('The match dictionary is unavailable.'); return; }
    const { match: next, error } = submitDuelGuess(match, match.activeSide, allowed, { allowTies });
    if (error) { setMessage(error); return; }
    remainingRef.current[match.activeSide] = timerDuration;
    setTimerVisible(remainingRef.current[next.activeSide]);
    setMatch(next);
    if (next.finished) {
      setDuelRoster(prev => prev ? settleDuelRound(prev, { winner: next.winner, tied: next.tied, finished: true }, kingOfTheHill) : prev);
    }
    setRevealing({ side: match.activeSide, row: match.players[match.activeSide].guesses.length });
    if (next.finished) {
      setShowResults(true);
      if (next.winner !== null) {
        setMessage(`${next.players[next.winner].name} wins Round ${next.round}!`);
        setCelebrate(true);
        if (ui?.gameSoundEnabled ?? true) soundWin();
      } else if (next.tied) {
        setMessage(`It's a tie! Both players solved in ${next.players[0].guesses.length} guesses.`);
      } else {
        setMessage('Draw! Neither player solved their word.');
        if (ui?.gameSoundEnabled ?? true) soundLose();
      }
    } else if (next.pendingTie) {
      const remaining = getTieGuessesRemaining(next);
      const responder = getDuelTieResponder(next);
      if (responder !== null) {
        const solver = (1 - responder) as DuelSide;
        setMessage(`${next.players[solver].name} solved! ${next.players[responder].name} has ${remaining} ${remaining === 1 ? 'guess' : 'guesses'} left to tie.`);
      }
    } else setMessage(`${next.players[match.activeSide].name}'s guess recorded. Select a board to continue.`);
  };
  // Keep a current callback without restarting the interval for each typed key.
  timeoutRef.current = () => {
    const current = matchRef.current;
    if (!current || current.finished) return;
    const side = current.activeSide;
    const next = timeoutDuelGuess(current, side, { allowTies });
    if (next === current) return;
    remainingRef.current[side] = timerDuration;
    setTimerVisible(remainingRef.current[next.activeSide]);
    setMatch(next);
    setRevealing({ side, row: current.players[side].guesses.length });
    if (next.finished) {
      setDuelRoster(prev => prev ? settleDuelRound(prev, { winner: next.winner, tied: next.tied, finished: true }, kingOfTheHill) : prev);
      setShowResults(true);
      if (next.winner !== null) {
        setMessage(`${next.players[next.winner].name} wins Round ${next.round}!`);
        setCelebrate(true);
        if (ui?.gameSoundEnabled ?? true) soundWin();
      } else if (next.tied) {
        setMessage(`It's a tie! Both players solved in ${next.players[0].guesses.length} guesses.`);
      } else {
        setMessage('Draw! Neither player solved their word.');
        if (ui?.gameSoundEnabled ?? true) soundLose();
      }
    } else if (next.pendingTie) {
      const remaining = getTieGuessesRemaining(next);
      const responder = getDuelTieResponder(next);
      if (responder !== null) {
        const solver = (1 - responder) as DuelSide;
        setMessage(`${next.players[solver].name} solved! ${next.players[responder].name} has ${remaining} ${remaining === 1 ? 'guess' : 'guesses'} left to tie.`);
      }
    } else {
      setMessage(`${current.players[side].name} timed out — one attempt consumed.`);
    }
  };

  // Preserve each player's remaining time across board switches.
  // Host dialogs and hidden browser tabs pause the timer rather than penalizing viewers.
  useEffect(() => {
    const current = matchRef.current;
    const side = current?.activeSide ?? 0;
    setTimerVisible(remainingRef.current[side]);
    if (!timerEnabled || !current || current.finished || timerPaused ||
        settingsOpen || queueOpen || rosterOpen || !tabVisible ||
        current.players[side].status !== 'playing') return;
    let previous = Date.now();
    const id = window.setInterval(() => {
      const now = Date.now();
      const elapsed = (now - previous) / 1000;
      previous = now;
      const latest = matchRef.current;
      if (!latest || latest.finished || latest.activeSide !== side) return;
      remainingRef.current[side] = Math.max(0, remainingRef.current[side] - elapsed);
      setTimerVisible(remainingRef.current[side]);
      if (remainingRef.current[side] <= 0) {
        window.clearInterval(id);
        timeoutRef.current();
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [timerEnabled, match?.round, match?.activeSide, match?.finished, timerPaused, settingsOpen, queueOpen, rosterOpen, tabVisible]);

  const typeKey = (key: string) => {
    if (!match || match.finished || queueOpen || rosterOpen || settingsOpen) return;
    const draft = match.players[match.activeSide].draft;
    changeDraft(key === 'BACKSPACE' ? draft.slice(0, -1) : draft + key);
  };

  // The standard Wordrama keyboard intentionally ignores Enter if a button is
  // focused. Duel has many extra controls, so claim Enter/Space before the
  // browser scrolls or the regular keyboard's document listener executes.
  // All other keys continue through the native Wordrama Keyboard component.
  useEffect(() => {
    if (!match || match.finished || settingsOpen || rosterOpen || queueOpen) return;

    const onDuelShortcut = (event: KeyboardEvent) => {
      if (event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const target = event.target;
      if (target instanceof HTMLElement &&
          (target.isContentEditable || target.closest('input, textarea, select, [role="textbox"]'))) return;

      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat) return;

      if (event.key === 'Enter') {
        submit();
      } else if (ui?.allowBlankSpaces) {
        typeKey(' ');
      }
    };

    window.addEventListener('keydown', onDuelShortcut, true);
    return () => window.removeEventListener('keydown', onDuelShortcut, true);
  }, [match, settingsOpen, rosterOpen, queueOpen, ui?.allowBlankSpaces]);

  if (authLoading || (user && ((billingLoading && !billing) || (entitlementsLoading && !entitlements)))) return <main className="mx-auto max-w-4xl p-8 text-center">Checking Duel access…</main>;
  // A failed entitlement check is not proof that the player needs to buy Duel.
  if (user && !hasAccess && (billingError || entitlementsError)) return <main className="mx-auto max-w-2xl space-y-5 p-6 text-center sm:p-12">
    <h1 className="text-3xl font-bold">Wordrama Duel</h1>
    <p role="alert">We couldn't verify your Duel access right now. Please try again before purchasing an unlock.</p>
    <div className="flex flex-wrap justify-center gap-3">
      <button type="button" className="rounded-lg bg-yellow-400 px-5 py-3 font-semibold text-black" onClick={() => window.location.reload()}>Retry access check</button>
      <Link className="rounded-lg border px-5 py-3 font-semibold" href="/games">Back to games</Link>
    </div>
  </main>;
  if (!hasAccess) return (
    <main className="mx-auto max-w-5xl p-6 sm:p-12 text-center">
      <div className="space-y-6">
        <div className="space-y-3">
          <h1 className="text-3xl font-bold sm:text-5xl">Wordrama Duel</h1>
          <p className="mx-auto max-w-3xl text-base leading-7 sm:text-xl">
            Host two-player Wordrama battles with independent hidden words,
            scorekeeping, and a livestream-friendly Broadcast View.
          </p>
        </div>

        {user && (billingError || entitlementsError) ? (
          <div
            className="mx-auto max-w-2xl rounded-xl border border-yellow-400/50 bg-yellow-400/10 px-4 py-3 text-sm"
            role="alert"
          >
            We couldn&apos;t fully verify your access right now. Please retry shortly.
          </div>
        ) : null}

        <div className="mx-auto grid max-w-4xl gap-4 md:grid-cols-2">
          <div className="flex flex-col justify-between rounded-2xl border p-6 text-left shadow-sm">
            <div className="space-y-3">
              <div className="text-center md:text-left">
                <h2 className="text-2xl font-bold">$19.99</h2>
                <p className="text-sm opacity-80">
                  One-time purchase · lifetime access
                </p>
              </div>

              <p className="text-sm leading-6 opacity-90">
                Buy Wordrama Duel once and keep permanent access to the mode for
                host-controlled head-to-head matches and Broadcast View.
              </p>
            </div>

            <div className="mt-5">
              <Link
                className="inline-flex w-full items-center justify-center rounded-lg bg-yellow-400 px-5 py-3 font-semibold text-black transition hover:brightness-95"
                href="/marketplace/all-items"
              >
                Unlock Duel in Marketplace
              </Link>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border p-6 text-left shadow-sm">
            <div className="space-y-3">
              <div className="text-center md:text-left">
                <h2 className="text-2xl font-bold">Included with CREATOR</h2>
                <p className="text-sm opacity-80">
                  Active subscription required
                </p>
              </div>

              <p className="text-sm leading-6 opacity-90">
                Wordrama Duel is included with an active CREATOR subscription,
                making it a great option for streamers and presenters who want
                ongoing access plus CREATOR benefits.
              </p>
            </div>

            <div className="mt-5">
              <Link
                className="inline-flex w-full items-center justify-center rounded-lg border px-5 py-3 font-semibold transition hover:bg-white/5"
                href="/subscribe"
              >
                Explore CREATOR
              </Link>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-3 pt-2">
          {!user && (
            <Link
              className="rounded-lg border px-5 py-3 font-semibold transition hover:bg-white/5"
              href="/login"
            >
              Sign in
            </Link>
          )}

          <Link
            className="rounded-lg border px-5 py-3 font-semibold transition hover:bg-white/5"
            href="/games"
          >
            Back to games
          </Link>
        </div>
      </div>
    </main>
  );

  return <main className={`${broadcast ? 'fixed inset-0 z-[100] h-[100dvh] overflow-hidden' : 'min-h-[calc(100dvh-90px)] overflow-x-hidden'} flex flex-col ${theme.app.background} ${theme.app.text}`}>
    {/* Broadcast is height-constrained; normal view can grow and scroll instead of clipping the board. */}
    <div className={`mx-auto flex w-full max-w-[1500px] flex-1 flex-col gap-1 px-2 pb-2 pt-1 sm:px-4 sm:pt-2 ${broadcast ? 'min-h-0' : 'min-h-[calc(100dvh-90px)]'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">Wordrama Duel</h1>
          {!broadcast && <p className="text-xs opacity-70">Two boards · Two independent words · Host-controlled</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {match && <span className="text-xs opacity-75" title="Duel progress is automatically stored in this browser" aria-label="Local session recovery enabled">◉ Local recovery on</span>}
          {match && <Button type="button" variant="default" className={`${themeButtonClass} shrink-0 whitespace-nowrap`} onClick={() => setQueueOpen(true)}>Queue ({duelRoster?.queue.length ?? 0})</Button>}
          <Button type="button" onClick={() => setSettingsOpen(true)} className={`${themeButtonClass} h-10 w-10 shrink-0 self-center p-0`} title="Duel settings" aria-label="Duel settings and themes"><SettingsIcon className="h-5 w-5" aria-hidden="true" /></Button>
          <Button type="button" onClick={(event) => { event.currentTarget.blur(); setBroadcast(b => !b); }} className={themeButtonClass} title="Hide Wordrama navigation for OBS and mobile livestream capture">{broadcast ? 'Exit broadcast view' : 'Broadcast view'}</Button>
          {!broadcast && <Button asChild variant="default" className={themeButtonClass}><Link href="/games">Games</Link></Button>}
        </div>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)] items-start gap-2 py-1">
        <div className="min-w-0 pt-12 text-base font-semibold sm:pt-14 sm:text-lg">
          {match && <div className="flex flex-wrap items-center gap-1">
            <span>Round {match.round}</span>
            {timerEnabled && !match.finished && <button type="button" className="rounded border border-current/40 px-1.5 py-0.5 text-xs" onClick={() => setTimerPaused(value => !value)} aria-label={timerPaused ? 'Resume guess timer' : 'Pause guess timer'} title={timerPaused ? 'Resume guess timer' : 'Pause guess timer'}>{timerPaused ? '▶ Resume' : 'Ⅱ Pause'}</button>}
          </div>}
        </div>
        <div className="flex min-w-0 flex-col items-center justify-center gap-0.5" aria-label="Wordrama game branding">
          <Image src={themeLogo} alt={`${theme.meta.name} Wordrama logo`} width={420} height={125} priority unoptimized className="h-auto max-h-[85px] w-auto max-w-full object-contain sm:max-h-[108px]" />
          <span className="text-sm font-extrabold uppercase tracking-[0.24em] opacity-90 sm:text-base">DUEL</span>
        </div>
        <div className="min-w-0 justify-self-end pt-12 text-right text-sm font-semibold sm:pt-14 sm:text-base" aria-label="Upcoming players">
          {match && duelRoster && duelRoster.queue.length > 0 && <>
            <div className="font-extrabold uppercase tracking-wide text-yellow-300">Queue</div>
            {duelRoster.queue.slice(0, 3).map((entry, index) => <div key={entry.id} className="truncate" title={entry.name}>{index + 1}. {entry.name}</div>)}
          </>}
        </div>
      </div>
      {!match ? <section className={`mx-auto w-full max-w-2xl rounded-xl border p-5 space-y-4 ${theme.app.panel}`}>
        <h2 className="text-xl font-bold">Start a Duel</h2>
        <p className="text-sm">One host controls both boards. Independent words from the selected pack, six guesses each. First to solve wins. No scores, streaks, or coins are saved.</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {names.map((name, i) => <label key={i} className="block text-sm">Player {i + 1} name
            <input className={`mt-1 w-full rounded-lg border p-3 ${themeControls.controlFallbackClasses} ${settingsColors}`} style={settingsSelectTriggerStyle} maxLength={28} value={name} onChange={e => setNames(old => old.map((v, j) => i === j ? e.target.value : v) as [string, string])} />
          </label>)}
        </div>
        {duelPackSelector('duel-pack-setup')}
        <div className="border-t border-current/20 pt-3 space-y-3">
          <div className="flex items-center justify-between gap-3 text-sm font-semibold">
            <div className="flex items-center gap-1.5">King of the Hill<DuelSettingHelp text="Winner stays, challenger rotates in after a round. The host confirms the lineup." /></div>
            <Switch data-wr-theme-switch={themeControls.themedSwitch ? '' : undefined} style={themeControls.switchVars as React.CSSProperties} activeTrackClassName={themeControls.themedSwitch ? themeControls.activeTrackClassName : undefined} checked={kingOfTheHill} onCheckedChange={toggleKingOfTheHill} className={themeSwitchClass} />
          </div>
          <div className="flex items-center justify-between gap-3 text-sm font-semibold">
            <div className="flex items-center gap-1.5">Allow Ties<DuelSettingHelp text="The second player may tie by solving in the same number of guesses as the first." /></div>
            <Switch data-wr-theme-switch={themeControls.themedSwitch ? '' : undefined} style={themeControls.switchVars as React.CSSProperties} activeTrackClassName={themeControls.themedSwitch ? themeControls.activeTrackClassName : undefined} checked={allowTies} onCheckedChange={toggleTies} className={themeSwitchClass} />
          </div>
          <div className="flex items-center justify-between gap-3 text-sm font-semibold">
            <div className="flex items-center gap-1.5">Guess Timer<DuelSettingHelp text="Optional limit per guess. A timeout consumes an attempt. Dialogs and hidden tabs pause the timer." /></div>
            <Switch data-wr-theme-switch={themeControls.themedSwitch ? '' : undefined} style={themeControls.switchVars as React.CSSProperties} activeTrackClassName={themeControls.themedSwitch ? themeControls.activeTrackClassName : undefined} checked={timerEnabled} onCheckedChange={changeTimerEnabled} className={themeSwitchClass} />
          </div>
          {timerEnabled && <div className="flex flex-wrap items-center gap-2 text-sm">
            <label htmlFor="duel-start-timer">Seconds per guess</label>
            <select id="duel-start-timer" className={`rounded-md border p-2 ${settingsColors}`} style={settingsSelectStyle}
              value={timerPreset} onChange={e => { const preset = e.target.value; setTimerPreset(preset); if (preset !== 'custom') changeTimerDuration(Number(preset)); }}>
              {['60','90','120','custom'].map(value => <option key={value} value={value}>{value === 'custom' ? 'Custom' : value}</option>)}
            </select>
            {timerPreset === 'custom' && <input aria-label="Custom seconds per guess" type="number" min={10} max={300} value={timerDuration}
              className="w-20 rounded-md border bg-transparent p-2" onChange={e => changeTimerDuration(Number(e.target.value))} />}
          </div>}
        </div>
        <Button type="button" className={themeButtonClass} disabled={!dictionaryReady || !wordList.length} onClick={() => begin()}>{packLoading || wordPacksLoading ? 'Loading word pack…' : 'Start Duel'}</Button>
        {packError && <p role="alert">Unable to load the Wordrama dictionary.</p>}
        {!packOwned && !wordPacksLoading && <p role="alert">This word pack is locked for your account.</p>}
      </section> : <>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 py-1">
          <span aria-hidden="true" />
          <div className="text-center text-lg font-extrabold leading-tight sm:text-2xl">
            {kingOfTheHill && duelRoster ? (
              // The champion remains in Player 1 until the host confirms the next lineup.
              // Immediately after Player 2 wins, show the incoming champion instead.
              (() => {
                const champion = duelRoster.active[match.finished && match.winner === 1 ? 1 : 0];
                return champion.consecutiveWins > 0 ? (
                  <div aria-label={`${champion.name}, defending champion, ${champion.consecutiveWins} consecutive wins`}>
                    <div className="flex items-center justify-center gap-2"><span className="relative -top-[2px] inline-flex items-center leading-none" aria-hidden="true">👑</span><span>{champion.name}</span></div>
                    <div className="text-sm font-semibold text-yellow-300 sm:text-base">
                      {champion.consecutiveWins} Consecutive {champion.consecutiveWins === 1 ? 'Win' : 'Wins'}
                    </div>
                  </div>
                ) : (
                  <div aria-label={`${match.players[0].name} versus ${match.players[1].name}`}>
                    {match.players[0].name} <span className="opacity-70">vs.</span> {match.players[1].name}
                  </div>
                );
              })()
            ) : (
              <div aria-label={`Score: ${match.players[0].name} ${match.wins[0]}, ${match.players[1].name} ${match.wins[1]}`}>
                <span>{match.players[0].name}</span> <span className="whitespace-nowrap">{match.wins[0]} – {match.wins[1]}</span> <span>{match.players[1].name}</span>
              </div>
            )}
          </div>
          <div className="relative z-20 flex flex-wrap items-center justify-end gap-2 justify-self-end">
            {match.finished && <Button type="button" variant="default" className={themeButtonClass} onClick={() => setShowResults(value => !value)}>{showResults ? 'Hide answers' : 'Show answers'}</Button>}
            {match.finished && <Button type="button" className={themeButtonClass} onClick={() => configureNextRound(match)}>Next Match</Button>}
          </div>
        </div>
        {/* Only broadcast centers boards in the remaining viewport height.
            Normal mode keeps boards in document flow so zoom can scroll cleanly. */}
        <div data-duel-length={match.answers[0].length} style={{ '--duel-word-length': match.answers[0].length, '--duel-viewport-denominator': match.answers[0].length === 6 ? 13.2 : 11.1 } as React.CSSProperties} className={`duel-board-stage relative mx-auto w-full max-w-[840px] ${broadcast ? 'duel-broadcast-stage min-h-0 flex-1' : 'shrink-0'}`}>
          <div className={`${broadcast ? 'absolute inset-0 items-center' : 'relative items-start'} grid grid-cols-2 justify-items-center gap-1 sm:gap-3`}>
            <DuelBoard match={match} side={0} selected={match.activeSide === 0} select={() => { if (!match.finished && (!match.pendingTie || getDuelTieResponder(match) === 0) && match.players[0].status === 'playing') setMatch({ ...match, activeSide: 0 }); }} theme={theme} colorblindMode={colorblindMode} revealing={revealing} showResult={match.finished && showResults && !revealing} timerActive={timerEnabled && !match.finished && match.activeSide === 0} timerSeconds={Math.ceil(timerVisible)}/>
            <DuelBoard match={match} side={1} selected={match.activeSide === 1} select={() => { if (!match.finished && (!match.pendingTie || getDuelTieResponder(match) === 1) && match.players[1].status === 'playing') setMatch({ ...match, activeSide: 1 }); }} theme={theme} colorblindMode={colorblindMode} revealing={revealing} showResult={match.finished && showResults && !revealing} timerActive={timerEnabled && !match.finished && match.activeSide === 1} timerSeconds={Math.ceil(timerVisible)}/>
          </div>
        </div>
        {/* Reserve the same height in broadcast view to keep the boards steady,
            but hide routine prompts and guess acknowledgements. Final results
            stay visible so viewers can see who won. */}
        {/* Reserve the original controls' height to avoid shifting the boards or keyboard. */}
        <div className={broadcast ? "h-2 shrink-0" : "min-h-10"} aria-hidden="true" />
      </>}
      {message && !match && <p role="status" className="text-center">{message}</p>}

    {match && <section className={`w-full shrink-0 px-1 pt-1 sm:px-2 ${match.finished ? 'pointer-events-none' : ''}`} aria-disabled={match.finished}>
      <div className="mx-auto w-full max-w-[1200px] space-y-1">
        <div className="min-h-5 text-center text-sm font-semibold" role="status" aria-live="polite">
          {(match.finished || match.pendingTie || (message && (/^(Word not|Fill all|This board)/.test(message) || message.includes('timed out'))))
            ? message
            : `Typing for ${match.players[match.activeSide].name}`}
        </div>
        {/* No width overrides: this is the same keyboard layout and sizing
            Wordrama uses for its standard single-player game. */}
        <div className={`mx-auto w-full max-w-[760px] ${match.finished ? 'opacity-70' : ''}`}>
          <Keyboard
            appearanceThemeId={theme.meta.id}
            onChar={(letter) => typeKey(letter)}
            onDelete={() => typeKey('BACKSPACE')}
            onEnter={submit}
            onSpace={() => { if (ui?.allowBlankSpaces) typeKey(' '); }}
            allowBlankSpaces={ui?.allowBlankSpaces ?? false}
            inlineSpaceKey={broadcast}
            solution={match.answers[match.activeSide]}
            guesses={match.players[match.activeSide].guesses}
            swapEnterAndDelete={ui?.swapDeleteAndEnter ?? false}
          />
        </div>
      </div>
    </section>}
    </div>
    {recoveryState === 'offered' && savedSession && <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/85 p-4">
      <section role="dialog" aria-modal="true" aria-label="Recover Duel session" className={`w-full max-w-md space-y-4 rounded-xl border p-6 shadow-2xl ${theme.app.panel}`}>
        <h2 className="text-xl font-extrabold">Recover your Duel?</h2>
        <p className="text-sm">A Duel session is saved in this browser. Your match, wins, queue, and host settings can be restored.</p>
        <p className="text-sm font-semibold">Round {savedSession.match.round} · {savedSession.roster.queue.length} queued</p>
        <p className="text-xs opacity-75">The guess timer will remain paused until you resume it. Saved sessions stay on this browser only.</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="default" className={themeButtonClass} onClick={startFreshSession}>Start Fresh</Button>
          <Button type="button" className={themeButtonClass} onClick={resumeSession}>Resume Duel</Button>
        </div>
      </section>
    </div>}
    {queueOpen && duelRoster && <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-3" onMouseDown={e => { if (e.target === e.currentTarget) setQueueOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-label="Player queue" className={`w-full max-w-lg max-h-[90dvh] overflow-y-auto space-y-3 rounded-xl border p-4 shadow-2xl ${theme.app.panel}`}>
        <div className="flex items-center justify-between gap-2"><h2 className="text-xl font-bold">Player Queue</h2><Button type="button" variant="default" onClick={() => setQueueOpen(false)}>Close</Button></div>
        <p className="text-sm opacity-80">Add challengers, reorder, or remove them here. In standard Duel, replaced competitors return to the bottom of the queue only when the host confirms a new lineup. In King of the Hill, eliminated players must be re-added.</p>
        <form onSubmit={e => { e.preventDefault(); addToQueue(queueDraft); }} className="flex gap-2">
          <input aria-label="New queued player" className="min-w-0 flex-1 rounded border bg-transparent p-2" maxLength={28} placeholder="New player name" value={queueDraft} onChange={e => setQueueDraft(e.target.value)} />
          <Button type="submit" className={themeButtonClass} disabled={!queueDraft.trim()}>Add player</Button>
        </form>
        <div className="space-y-2">
          {duelRoster.queue.length === 0 && <p className="text-sm opacity-75">Queue is empty. Add a challenger to get started.</p>}
          {duelRoster.queue.map((entry, index) => <div key={entry.id} className="flex items-center gap-2 rounded border p-2">
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{index + 1}. {entry.name}</span>
            <Button type="button" variant="default" size="sm" aria-label={`Move ${entry.name} up`} disabled={index === 0} onClick={() => setDuelRoster(prev => prev ? moveQueuedDuelPlayer(prev, entry.id, -1) : prev)}>↑</Button>
            <Button type="button" variant="default" size="sm" aria-label={`Move ${entry.name} down`} disabled={index === duelRoster.queue.length - 1} onClick={() => setDuelRoster(prev => prev ? moveQueuedDuelPlayer(prev, entry.id, 1) : prev)}>↓</Button>
            <Button type="button" variant="default" size="sm" aria-label={`Remove ${entry.name}`} onClick={() => setDuelRoster(prev => prev ? removeQueuedDuelPlayer(prev, entry.id) : prev)}>Remove</Button>
          </div>)}
        </div>
      </section>
    </div>}
    {rosterOpen && match && duelRoster && nextLineupIds && <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 p-3" onMouseDown={e => { if (e.target === e.currentTarget) setRosterOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-label="Next match players" className={`w-full max-w-lg max-h-[90dvh] overflow-y-auto space-y-4 rounded-xl border p-5 shadow-2xl ${theme.app.panel}`} style={{ backgroundColor: themeControls.panelBackgroundColor }}>
        <h2 className="text-xl font-bold">Next Match</h2>
        <p className="text-sm opacity-80">{kingOfTheHill ? 'The winner stays in Player 1 when there is a challenger waiting. You can change either selection.' : 'Keep your competitors or select different players.'} Wins follow the person, not the board.</p>
        {([0, 1] as const).map(index => {
          const players = availableNextDuelPlayers(duelRoster, kingOfTheHill);
          const selected = players.find(player => player.id === nextLineupIds[index]);
          return <div key={index} className="space-y-1 text-sm font-semibold">
            <span id={`duel-next-player-label-${index}`}>Player {index + 1}</span>
            <Popover modal={false} open={nextPlayerMenuOpen === index}
              onOpenChange={open => setNextPlayerMenuOpen(open ? index : null)}>
              <PopoverTrigger asChild>
                <button type="button" aria-labelledby={`duel-next-player-label-${index}`}
                  aria-haspopup="listbox"
                  className={`flex h-10 w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-sm ${themeControls.controlFallbackClasses} ${settingsColors}`}
                  style={settingsSelectTriggerStyle}>
                  <span className="min-w-0 truncate">{selected ? `${selected.name} · ${selected.wins} wins · #${selected.id.slice(5)}` : 'Select a player'}</span>
                  <ChevronDown className="h-4 w-4 shrink-0 opacity-70" aria-hidden="true" />
                </button>
              </PopoverTrigger>
              <PopoverContent align="start" sideOffset={4} role="listbox"
                aria-label={`Player ${index + 1} selection`}
                className={`z-[130] box-border w-[var(--radix-popover-trigger-width)] max-h-[min(48vh,20rem)] overflow-y-auto rounded-md border p-1 shadow-lg ${themeControls.controlFallbackClasses} ${settingsColors}`}
                style={{ ...settingsSelectStyle, ...themeControls.hoverVars }}
                data-wr-themed-options={themeControls.hoverVars['--wr-option-hover'] ? '' : undefined}>
                {players.map(entry => <button key={entry.id} type="button" role="option"
                  aria-selected={entry.id === nextLineupIds[index]}
                  className={`flex min-h-10 w-full items-center gap-2 rounded-sm px-3 py-2 text-left text-sm outline-none ${settingsSelectItemClass}`}
                  onClick={() => { setNextLineupIds(old => old ? old.map((value, i) => i === index ? entry.id : value) as [string, string] : old); setNextPlayerMenuOpen(null); }}>
                  <span className="w-4 shrink-0">{entry.id === nextLineupIds[index] ? '✓' : ''}</span>
                  <span className="min-w-0 truncate">{entry.name} · {entry.wins} wins · #{entry.id.slice(5)}</span>
                </button>)}
              </PopoverContent>
            </Popover>
          </div>;
        })}
        {nextLineupIds[0] === nextLineupIds[1] && <p role="alert" className="text-sm text-yellow-300">Select two different competitors.</p>}
        <form onSubmit={e => {
          e.preventDefault();
          if (!newMatchPlayer.trim()) return;
          const newId = `duel-${duelRoster.nextId}`;
          setDuelRoster(prev => prev ? enqueueDuelPlayer(prev, newMatchPlayer) : prev);
          setNextLineupIds(old => old ? [old[0], newId] : old);
          setNewMatchPlayer('');
        }} className="flex gap-2">
          <input aria-label="Add a new challenger" className={`min-w-0 flex-1 rounded-md border p-2 ${themeControls.controlFallbackClasses} ${settingsColors}`} style={settingsSelectTriggerStyle} maxLength={28} placeholder="Add new player" value={newMatchPlayer} onChange={e => setNewMatchPlayer(e.target.value)} />
          <Button type="submit" className={themeButtonClass} disabled={!newMatchPlayer.trim()}>Add as Player 2</Button>
        </form>
        {/* Next-round rules use the same state, theme contract and entitlement guard as Duel Settings. */}
        <div className="border-t border-current/20 pt-4 space-y-3">
          <h3 className="text-sm font-bold">Next Match Rules</h3>
          {duelPackSelector('duel-pack-next-match')}
          <div className="flex items-center justify-between gap-3 text-sm font-semibold">
            <div className="flex min-w-0 items-center gap-1.5"><span>King of the Hill</span><DuelSettingHelp text="Winner stays, challenger rotates in after a round. The host confirms the lineup." /></div>
            <Switch data-wr-theme-switch={themeControls.themedSwitch ? '' : undefined}
              style={themeControls.switchVars as React.CSSProperties}
              activeTrackClassName={themeControls.themedSwitch ? themeControls.activeTrackClassName : undefined}
              checked={kingOfTheHill} onCheckedChange={toggleKingOfTheHill} className={themeSwitchClass} />
          </div>
          <div className="flex items-center justify-between gap-3 text-sm font-semibold">
            <div className="flex min-w-0 items-center gap-1.5"><span>Allow Ties</span><DuelSettingHelp text="The second player may tie by solving in the same number of guesses as the first." /></div>
            <Switch data-wr-theme-switch={themeControls.themedSwitch ? '' : undefined}
              style={themeControls.switchVars as React.CSSProperties}
              activeTrackClassName={themeControls.themedSwitch ? themeControls.activeTrackClassName : undefined}
              checked={allowTies} onCheckedChange={toggleTies} className={themeSwitchClass} />
          </div>
          <div className="flex items-center justify-between gap-3 text-sm font-semibold">
            <div className="flex min-w-0 items-center gap-1.5"><span>Guess Timer</span><DuelSettingHelp text="Optional limit per guess. A timeout consumes an attempt. Dialogs and hidden tabs pause the timer." /></div>
            <Switch data-wr-theme-switch={themeControls.themedSwitch ? '' : undefined}
              style={themeControls.switchVars as React.CSSProperties}
              activeTrackClassName={themeControls.themedSwitch ? themeControls.activeTrackClassName : undefined}
              checked={timerEnabled} onCheckedChange={changeTimerEnabled} className={themeSwitchClass} />
          </div>
          {timerEnabled && <div className="flex flex-wrap items-center gap-2 text-sm">
            <label htmlFor="duel-next-timer">Seconds per guess</label>
            <Popover modal={false} open={nextTimerMenuOpen} onOpenChange={setNextTimerMenuOpen}>
              <PopoverTrigger asChild>
                <button id="duel-next-timer" type="button" aria-haspopup="listbox"
                  className={`flex h-9 w-[112px] items-center justify-between gap-2 rounded-md border px-3 text-sm ${themeControls.controlFallbackClasses} ${settingsColors}`}
                  style={settingsSelectTriggerStyle}>
                  <span>{timerPreset === 'custom' ? 'Custom' : timerPreset}</span>
                  <ChevronDown className="h-4 w-4 shrink-0 opacity-70" aria-hidden="true" />
                </button>
              </PopoverTrigger>
              <PopoverContent align="start" sideOffset={4} role="listbox" aria-label="Next match timer duration"
                className={`z-[130] box-border w-[var(--radix-popover-trigger-width)] rounded-md border p-1 shadow-lg ${themeControls.controlFallbackClasses} ${settingsColors}`}
                style={{ ...settingsSelectStyle, ...themeControls.hoverVars }}
                data-wr-themed-options={themeControls.hoverVars['--wr-option-hover'] ? '' : undefined}>
                {['60', '90', '120', 'custom'].map(value => <button key={value} type="button" role="option"
                  aria-selected={timerPreset === value}
                  className={`flex min-h-10 w-full items-center rounded-sm px-3 py-2 text-left text-sm outline-none ${settingsSelectItemClass}`}
                  onClick={() => { setTimerPreset(value); if (value !== 'custom') changeTimerDuration(Number(value)); setNextTimerMenuOpen(false); }}>
                  {value === 'custom' ? 'Custom' : value}
                </button>)}
              </PopoverContent>
            </Popover>
            {timerPreset === 'custom' && <input aria-label="Next match custom seconds per guess"
              type="number" min={10} max={300} value={timerDuration}
              className={`w-20 rounded-md border p-2 ${themeControls.controlFallbackClasses} ${settingsColors}`}
              style={settingsSelectTriggerStyle}
              onChange={e => changeTimerDuration(Number(e.target.value))} />}
          </div>}
          {!dictionaryReady && packOwned && <p className="text-xs opacity-75" role="status">Loading the selected word pack before the next match.</p>}
          {!packOwned && !wordPacksLoading && <p role="alert" className="text-xs">This word pack is not available to this account.</p>}
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" className={themeButtonClass} onClick={() => setRosterOpen(false)}>Cancel</Button>
          <Button type="button" className={themeButtonClass} disabled={nextLineupIds[0] === nextLineupIds[1] || !dictionaryReady} onClick={beginNextRound}>Start Next Match</Button>
        </div>
      </section>
    </div>}
    {settingsOpen && <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 p-4" onMouseDown={e => { if (e.target === e.currentTarget) setSettingsOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-label="Duel settings" className={`w-full max-w-md max-h-[90dvh] overflow-y-auto space-y-4 rounded-xl border p-5 shadow-2xl ${theme.app.panel}`} style={{ backgroundColor: themeControls.panelBackgroundColor }}>
        <div className="flex items-center justify-between gap-2"><h2 className="text-xl font-bold">Duel Settings</h2><Button type="button" variant="default" size="sm" className={themeButtonClass} onClick={() => setSettingsOpen(false)}>Close ×</Button></div>
        {duelPackSelector('duel-pack-settings')}
        <div className="space-y-2">
          <label htmlFor="duel-theme" className="block text-sm font-semibold">Appearance Theme</label>
          <Popover modal={false} open={themeMenuOpen} onOpenChange={setThemeMenuOpen}>
            <PopoverTrigger asChild>
              <button id="duel-theme" type="button" aria-label="Appearance theme" aria-haspopup="listbox" aria-expanded={themeMenuOpen}
                className={`flex h-10 w-full items-center justify-between rounded-md border ${themeControls.controlFallbackClasses} px-3 py-2 text-left text-sm ${settingsColors}`}
                style={settingsSelectTriggerStyle}>
                <span>{appearanceThemes.find(item => item.meta.id === (duelThemeId || ui?.appearanceThemeId))?.meta.name || 'Default'}{(() => { const item = appearanceThemes.find(item => item.meta.id === (duelThemeId || ui?.appearanceThemeId)); return item && item.meta.availability !== 'free' ? (item.meta.entitlementKey && hasActiveEntitlement(item.meta.entitlementKey) ? ' ✨' : ' 🔒') : ''; })()}</span>
                <ChevronDown className="h-4 w-4 shrink-0 opacity-70" aria-hidden="true" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" sideOffset={4} role="listbox" aria-label="Appearance themes"
              className={`z-[130] box-border w-[var(--radix-popover-trigger-width)] max-h-[min(60vh,24rem)] overflow-y-auto rounded-md border ${themeControls.controlFallbackClasses} p-1 shadow-lg ${settingsColors}`}
              style={{ ...settingsSelectStyle, ...themeControls.hoverVars }}
              data-wr-themed-options={themeControls.hoverVars['--wr-option-hover'] ? '' : undefined}>
              <div className="px-3 py-2 text-sm font-semibold">Themes</div>
              {appearanceThemes.map(item => (
                <button key={item.meta.id} type="button" role="option" aria-selected={item.meta.id === (duelThemeId || ui?.appearanceThemeId)}
                  className={`flex min-h-11 w-full items-center gap-3 rounded-sm px-3 py-2 text-left text-sm outline-none ${settingsSelectItemClass}`}
                  onClick={() => { changeTheme(item.meta.id); setThemeMenuOpen(false); }}>
                  <span className="w-4 shrink-0">{item.meta.id === (duelThemeId || ui?.appearanceThemeId) ? '✓' : ''}</span>
                  <span>{item.meta.name}{item.meta.availability !== 'free' ? (item.meta.entitlementKey && hasActiveEntitlement(item.meta.entitlementKey) ? ' ✨' : ' 🔒') : ''}</span>
                </button>
              ))}
            </PopoverContent>
          </Popover>
          <Link href="/marketplace/themes" className="inline-block text-sm font-semibold underline underline-offset-4">Explore premium themes</Link>
        </div>
        <div className="space-y-2">
          <label htmlFor="duel-keyboard-style" className="block text-sm font-semibold">Keyboard Style</label>
          <Popover modal={false} open={keyboardMenuOpen} onOpenChange={setKeyboardMenuOpen}>
            <PopoverTrigger asChild>
              <button id="duel-keyboard-style" type="button" aria-label="Keyboard Style" aria-haspopup="listbox" aria-expanded={keyboardMenuOpen}
                className={`flex h-10 w-full items-center justify-between rounded-md border ${themeControls.controlFallbackClasses} px-3 py-2 text-left text-sm ${settingsColors}`}
                style={settingsSelectTriggerStyle}>
                <span>{getKeyboardStyleDefinition(keyboardStyleId).meta.name}</span>
                <ChevronDown className="h-4 w-4 shrink-0 opacity-70" aria-hidden="true" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" sideOffset={4} role="listbox" aria-label="Keyboard styles"
              className={`z-[130] box-border w-[var(--radix-popover-trigger-width)] rounded-md border ${themeControls.controlFallbackClasses} p-1 shadow-lg ${settingsColors}`}
              style={{ ...settingsSelectStyle, ...themeControls.hoverVars }}
              data-wr-themed-options={themeControls.hoverVars['--wr-option-hover'] ? '' : undefined}>
              {Object.values(KEYBOARD_STYLES).map(item => (
                <button key={item.meta.id} type="button" role="option" aria-selected={keyboardStyleId === item.meta.id}
                  className={`flex min-h-11 w-full items-center gap-3 rounded-sm px-3 py-2 text-left text-sm outline-none ${settingsSelectItemClass}`}
                  onClick={() => { changeKeyboardStyle(item.meta.id); setKeyboardMenuOpen(false); }}>
                  <span className="w-4 shrink-0">{keyboardStyleId === item.meta.id ? '✓' : ''}</span>
                  <span>{item.meta.name}</span>
                </button>
              ))}
            </PopoverContent>
          </Popover>
        </div>
        <div className="border-t border-current/20 pt-3" />
        <div className="flex items-center justify-between gap-3 text-sm font-semibold">
          <div className="flex min-w-0 items-center gap-1.5"><span>King of the Hill</span><DuelSettingHelp text="Winner stays, challenger rotates in. Automatic rotation happens only when a queued challenger is available. The host confirms players before each match." /></div>
          <Switch data-wr-theme-switch={themeControls.themedSwitch ? "" : undefined} style={themeControls.switchVars as React.CSSProperties} activeTrackClassName={themeControls.themedSwitch ? themeControls.activeTrackClassName : undefined} checked={kingOfTheHill} disabled={!!match && !match.finished && match.players.some(player => player.guesses.length > 0)} onCheckedChange={toggleKingOfTheHill} className={themeSwitchClass} />
        </div>
        <div className="flex items-center justify-between gap-3 text-sm font-semibold">
          <div className="flex min-w-0 items-center gap-1.5"><span>Allow Ties</span><DuelSettingHelp text="Whichever player solves first sets the number of guesses the other player can use to tie. The host can change this rule before the first guess of a match or after a match ends." /></div>
          <Switch data-wr-theme-switch={themeControls.themedSwitch ? "" : undefined} style={themeControls.switchVars as React.CSSProperties} activeTrackClassName={themeControls.themedSwitch ? themeControls.activeTrackClassName : undefined} checked={allowTies} disabled={!!match && !match.finished && match.players.some(player => player.guesses.length > 0)} onCheckedChange={toggleTies} className={themeSwitchClass} />
        </div>
        <div className="border-t border-current/20 pt-3" />
        <div className="flex items-center justify-between gap-3 text-sm font-semibold">
          <div className="flex min-w-0 items-center gap-1.5"><span>Guess Timer</span><DuelSettingHelp text="Set a time limit per guess. On timeout, the last guess repeats; if there isn't one, a blank attempt is consumed. Host dialogs pause the clock." /></div>
          <Switch data-wr-theme-switch={themeControls.themedSwitch ? "" : undefined} style={themeControls.switchVars as React.CSSProperties} activeTrackClassName={themeControls.themedSwitch ? themeControls.activeTrackClassName : undefined} checked={timerEnabled} disabled={timerLocked} onCheckedChange={changeTimerEnabled} className={themeSwitchClass} />
        </div>
        {timerEnabled && <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="duel-timer-duration" className="text-xs font-semibold">Seconds per guess</label>
          <Popover modal={false} open={timerMenuOpen} onOpenChange={setTimerMenuOpen}>
            <PopoverTrigger asChild>
              <button id="duel-timer-duration" type="button" disabled={timerLocked} aria-label="Seconds per guess" aria-haspopup="listbox" aria-expanded={timerMenuOpen}
                className={`flex h-9 w-[112px] items-center justify-between rounded-md border ${themeControls.controlFallbackClasses} px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50 ${settingsColors}`}
                style={settingsSelectTriggerStyle}>
                <span>{timerPreset === 'custom' ? 'Custom' : timerPreset}</span>
                <ChevronDown className="h-4 w-4 shrink-0 opacity-70" aria-hidden="true" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" sideOffset={4} role="listbox" aria-label="Guess timer duration"
              className={`z-[130] box-border w-[var(--radix-popover-trigger-width)] rounded-md border ${themeControls.controlFallbackClasses} p-1 shadow-lg ${settingsColors}`}
              style={{ ...settingsSelectStyle, ...themeControls.hoverVars }}
              data-wr-themed-options={themeControls.hoverVars['--wr-option-hover'] ? '' : undefined}>
              {['60', '90', '120', 'custom'].map(preset => (
                <button key={preset} type="button" role="option" aria-selected={timerPreset === preset}
                  className={`flex min-h-10 w-full items-center rounded-sm px-3 py-2 text-left text-sm outline-none ${settingsSelectItemClass}`}
                  onClick={() => { setTimerPreset(preset); if (preset !== 'custom') changeTimerDuration(Number(preset)); setTimerMenuOpen(false); }}>
                  {preset === 'custom' ? 'Custom' : preset}
                </button>
              ))}
            </PopoverContent>
          </Popover>
          {timerPreset === 'custom' && <input type="number" min={10} max={300} step={1} aria-label="Custom timer seconds" disabled={timerLocked} className="w-20 rounded border bg-transparent p-2 text-sm" value={timerDuration} onChange={e => {
            const seconds = Number(e.target.value);
            if (Number.isInteger(seconds) && seconds >= 10 && seconds <= 300) changeTimerDuration(seconds);
          }} />}
        </div>}
        <div className="border-t border-current/20 pt-3" />
        <div className="flex items-center justify-between gap-3 text-sm font-semibold">
          <div className="flex min-w-0 items-center gap-1.5"><span>Dark Mode</span><DuelSettingHelp text="Use the same global light and dark appearance preference as regular Wordrama. Named theme palettes remain unchanged." /></div>
          <Switch data-wr-theme-switch={themeControls.themedSwitch ? "" : undefined} style={themeControls.switchVars as React.CSSProperties} activeTrackClassName={themeControls.themedSwitch ? themeControls.activeTrackClassName : undefined} checked={resolvedTheme === 'dark'} onCheckedChange={changeDarkMode} className={themeSwitchClass} />
        </div>
        <div className="flex items-center justify-between gap-3 text-sm font-semibold">
          <div className="flex min-w-0 items-center gap-1.5"><span>Colorblind Mode</span><DuelSettingHelp text="Use orange and cyan feedback colors on both boards and the keyboard." /></div>
          <Switch data-wr-theme-switch={themeControls.themedSwitch ? "" : undefined} style={themeControls.switchVars as React.CSSProperties} activeTrackClassName={themeControls.themedSwitch ? themeControls.activeTrackClassName : undefined} checked={colorblindMode} onCheckedChange={changeColorblindMode} className={themeSwitchClass} />
        </div>
        <div className="flex items-center justify-between gap-3 text-sm font-semibold">
          <div className="flex min-w-0 items-center gap-1.5"><span>Allow Blank Spaces</span><DuelSettingHelp text="Press Space to skip a cell while drafting. Fill every cell before submitting." /></div>
          <Switch data-wr-theme-switch={themeControls.themedSwitch ? "" : undefined} style={themeControls.switchVars as React.CSSProperties} activeTrackClassName={themeControls.themedSwitch ? themeControls.activeTrackClassName : undefined} checked={ui?.allowBlankSpaces ?? false} onCheckedChange={checked => dispatch(setWordleGameUiState({ allowBlankSpaces: checked }))} className={themeSwitchClass} />
        </div>
        <div className="flex items-center justify-between gap-3 text-sm font-semibold">
          <div className="flex min-w-0 items-center gap-1.5"><span>Swap Keys</span><DuelSettingHelp text="Swap the Delete and Enter keys on the on-screen keyboard." /></div>
          <Switch data-wr-theme-switch={themeControls.themedSwitch ? "" : undefined} style={themeControls.switchVars as React.CSSProperties} activeTrackClassName={themeControls.themedSwitch ? themeControls.activeTrackClassName : undefined} checked={ui?.swapDeleteAndEnter ?? false} onCheckedChange={checked => dispatch(setWordleGameUiState({ swapDeleteAndEnter: checked }))} className={themeSwitchClass} />
        </div>
        <div className="flex items-center justify-between gap-3 text-sm font-semibold">
          <div className="flex min-w-0 items-center gap-1.5"><span>Show Confetti</span><DuelSettingHelp text="Enable or disable win celebration effects." /></div>
          <Switch data-wr-theme-switch={themeControls.themedSwitch ? "" : undefined} style={themeControls.switchVars as React.CSSProperties} activeTrackClassName={themeControls.themedSwitch ? themeControls.activeTrackClassName : undefined} checked={confettiEnabled} onCheckedChange={checked => toggleConfetti(checked)} className={themeSwitchClass} />
        </div>
        <div className="flex items-center justify-between gap-3 text-sm font-semibold">
          <div className="flex min-w-0 items-center gap-1.5"><span>Game Sound</span><DuelSettingHelp text="Enable or disable game sounds." /></div>
          <Switch data-wr-theme-switch={themeControls.themedSwitch ? "" : undefined} style={themeControls.switchVars as React.CSSProperties} activeTrackClassName={themeControls.themedSwitch ? themeControls.activeTrackClassName : undefined} checked={ui?.gameSoundEnabled ?? true} onCheckedChange={checked => dispatch(setWordleGameUiState({ gameSoundEnabled: checked }))} className={themeSwitchClass} />
        </div>
        {match && <div className="border-t border-current/20 pt-3">
          <p className="mb-2 text-xs opacity-75">Session Recovery keeps this match and queue in this browser only. Clear the session to start a different competition.</p>
          <Button type="button" variant="default" className={themeButtonClass} onClick={() => {
            if (window.confirm('Clear the current Duel session, including all player wins and queued competitors?')) startFreshSession();
          }}>End Duel &amp; Clear Session</Button>
        </div>}
        {storageWarning && <p role="alert" className="text-sm text-yellow-400">{storageWarning}</p>}
        {settingsMessage && <p role="alert" className="text-sm text-yellow-400">{settingsMessage}</p>}
        <p className="border-t pt-3 text-xs opacity-75">Broadcast view hides Wordrama's navigation and fills the screen for OBS or TikTok capture. It does not start a livestream. Press Escape or select Exit broadcast view to return.</p>
      </section>
    </div>}
    <WinCelebration enabled={confettiEnabled} visible={confettiEnabled && celebrate} themeId={ui?.appearanceThemeId} christmasEnabled={false}/>
  </main>;
}
