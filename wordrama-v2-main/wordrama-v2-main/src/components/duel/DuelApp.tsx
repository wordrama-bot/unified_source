"use client";

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import useSound from 'use-sound';
import { useAuth } from '@/providers/auth-provider';
import { getWordleGameUiState } from '@/redux/ui/helpers';
import { useGetCurrentSubscriptionQuery, useGetMyEntitlementsQuery, useGetWordleWordPackQuery } from '@/redux/api/wordrama';
import { getAppearanceTheme } from '@/config/themes';
import { WinCelebration } from '@/components/wordle/components/celebrations/WinCelebration';
import { createDuelMatch, getDuelFeedback, submitDuelGuess, updateDuelDraft, type DuelMatch, type DuelSide, MAX_DUEL_GUESSES } from './duelEngine';

const DUEL_ENTITLEMENT = 'GAME:WORDRAMA_DUEL';
const PACK = 'FIVE_LETTER';
const KEY_ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

function pickAnswer(words: string[], exclude?: string) {
  const options = words.filter(w => /^[a-z]{5}$/i.test(w) && w.toUpperCase() !== exclude);
  if (!options.length) return '';
  return options[Math.floor(Math.random() * options.length)].toUpperCase();
}

function validCreator(subscription: any) {
  return subscription?.subscriptionKey === 'CREATOR' &&
    ['ACTIVE', 'TRIALING'].includes(subscription?.status) &&
    (!subscription.currentPeriodEnd || new Date(subscription.currentPeriodEnd).getTime() > Date.now());
}

function DuelBoard({ match, side, selected, select, theme }: {
  match: DuelMatch;
  side: DuelSide;
  selected: boolean;
  select: () => void;
  theme: ReturnType<typeof getAppearanceTheme>;
}) {
  const player = match.players[side];
  const rows = Array.from({ length: MAX_DUEL_GUESSES }, (_, i) => {
    if (i < player.guesses.length) return { word: player.guesses[i], completed: true };
    if (i === player.guesses.length && player.status === 'playing' && !match.finished) return { word: player.draft, completed: false };
    return { word: '', completed: false };
  });
  return (
    <button type="button" onClick={select} aria-pressed={selected} className={`min-w-0 rounded-xl border-2 p-2 sm:p-4 text-left transition-colors ${selected ? 'border-yellow-400 ring-2 ring-yellow-400/40' : 'border-transparent'} ${theme.app.panel}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="truncate font-bold text-sm sm:text-lg">{player.name}</div>
        <span className="text-xs font-semibold">{player.status === 'won' ? 'SOLVED' : player.status === 'lost' ? 'OUT' : selected ? 'ACTIVE' : ''}</span>
      </div>
      <div className="flex flex-col items-center gap-1">
        {rows.map((row, i) => {
          const feedback = row.completed ? getDuelFeedback(match.answer, row.word) : [];
          return <div key={i} className="flex w-full justify-center gap-1">
            {Array.from({ length: match.answer.length }, (_, col) => {
              const status = feedback[col];
              const value = row.word[col] || '';
              const tile = status === 'correct' ? 'bg-green-600 border-green-600 text-white' :
                status === 'present' ? 'bg-yellow-500 border-yellow-500 text-white' :
                status === 'absent' ? (theme.board.absentCell || 'bg-slate-600 border-slate-600 text-white') :
                value ? theme.board.filledCell : theme.board.emptyCell;
              return <div key={col} className={`flex aspect-square min-w-0 w-full max-w-[52px] items-center justify-center border-2 rounded text-base sm:text-xl font-bold ${tile}`}>
                {value}
              </div>;
            })}
          </div>;
        })}
      </div>
    </button>
  );
}

export default function DuelApp() {
  const { user, loading: authLoading } = useAuth();
  const ui = getWordleGameUiState();
  const theme = getAppearanceTheme(ui?.appearanceThemeId);
  const { data: billing, isLoading: billingLoading, isFetching: billingFetching, isError: billingError } = useGetCurrentSubscriptionQuery(undefined, { skip: !user, refetchOnMountOrArgChange: true });
  const { data: entitlements, isLoading: entitlementsLoading, isFetching: entitlementsFetching, isError: entitlementsError } = useGetMyEntitlementsQuery(undefined, { skip: !user, refetchOnMountOrArgChange: true });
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
  const { currentData: wordPack, isLoading: packLoading, isError: packError } = useGetWordleWordPackQuery(PACK, { skip: !hasAccess });
  const wordList = useMemo<string[]>(() => wordPack?.data?.wordList ?? [], [wordPack]);
  const allowed = useMemo(() => new Set<string>([...wordList, ...(wordPack?.data?.validGuesses ?? [])].map((w: string) => w.toLowerCase())), [wordList, wordPack]);
  const [match, setMatch] = useState<DuelMatch | null>(null);
  const [names, setNames] = useState<[string, string]>(['Player 1', 'Player 2']);
  const [message, setMessage] = useState('');
  const [broadcast, setBroadcast] = useState(false);
  const [soundWin] = useSound(theme.audio?.win?.src ?? '/sounds/win.mp3', { volume: theme.audio?.win?.volume ?? 0.05 });
  const [soundLose] = useSound(theme.audio?.lose?.src ?? '/sounds/lost.mp3', { volume: theme.audio?.lose?.volume ?? 0.05 });
  const [celebrate, setCelebrate] = useState(false);

  const begin = (previous?: DuelMatch) => {
    const answer = pickAnswer(wordList, previous?.answer);
    if (!answer) { setMessage('No five-letter words are available. Please try again later.'); return; }
    setMatch(createDuelMatch(answer, previous ? [previous.players[0].name, previous.players[1].name] : [names[0].trim() || 'Player 1', names[1].trim() || 'Player 2'], previous ? previous.round + 1 : 1, previous?.wins ?? [0, 0]));
    setCelebrate(false);
    setMessage('Choose a board and enter a guess. Both players have the same hidden word.');
  };

  const changeDraft = (draft: string) => {
    if (!match) return;
    setMatch(updateDuelDraft(match, match.activeSide, draft));
    setMessage('');
  };
  const submit = () => {
    if (!match) return;
    const { match: next, error } = submitDuelGuess(match, match.activeSide, allowed);
    if (error) { setMessage(error); return; }
    setMatch(next);
    if (next.finished) {
      if (next.winner !== null) {
        setMessage(`${next.players[next.winner].name} wins Round ${next.round}!`);
        setCelebrate(true);
        soundWin();
      } else {
        setMessage(`Draw! Neither player found the word: ${next.answer}.`);
        soundLose();
      }
    } else setMessage(`${next.players[match.activeSide].name}'s guess recorded. Select a board to continue.`);
  };
  const typeKey = (key: string) => {
    if (!match || match.finished) return;
    if (key === 'ENTER') { submit(); return; }
    const draft = match.players[match.activeSide].draft;
    if (key === 'BACKSPACE') changeDraft(draft.slice(0, -1));
    else changeDraft(draft + key);
  };

  if (authLoading || (user && (billingLoading || billingFetching || entitlementsLoading || entitlementsFetching))) return <main className="mx-auto max-w-4xl p-8 text-center">Checking Duel access…</main>;
  if (!hasAccess) return <main className="mx-auto max-w-2xl p-6 sm:p-12 text-center space-y-5">
    <h1 className="text-3xl font-bold">Wordrama Duel</h1>
    <p>Hosting Duel requires the <strong>Wordrama Duel</strong> game unlock. It will be available for a one-time $19.99 purchase or included with CREATOR. Card purchases are not enabled during development.</p>
    {user && (billingError || entitlementsError) ? <p className="text-sm" role="alert">We couldn't fully verify your access right now. Please retry shortly.</p> : null}
    <div className="flex flex-wrap justify-center gap-3">
      {!user && <Link className="rounded-lg border px-5 py-3 font-semibold" href="/login">Sign in</Link>}
      <Link className="rounded-lg bg-yellow-400 px-5 py-3 font-semibold text-black" href="/subscribe">Explore CREATOR</Link>
      <Link className="rounded-lg border px-5 py-3 font-semibold" href="/games">Back to games</Link>
    </div>
  </main>;

  return <main className={`min-h-[80vh] px-3 py-6 sm:px-6 ${theme.app.background} ${theme.app.text}`}>
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl sm:text-3xl font-bold">Wordrama Duel</h1><p className="text-sm opacity-80">Host-controlled challenge • Duel unlock or CREATOR</p></div>
        <div className="flex gap-2">
          <button className="rounded-lg border px-3 py-2 text-sm" onClick={() => setBroadcast(b => !b)}>{broadcast ? 'Exit broadcast view' : 'Broadcast view'}</button>
          {!broadcast && <Link className="rounded-lg border px-3 py-2 text-sm" href="/games">Games</Link>}
        </div>
      </div>
      {!match ? <section className={`rounded-xl border p-5 space-y-4 ${theme.app.panel}`}>
        <h2 className="text-xl font-bold">Start a Duel</h2>
        <p className="text-sm">One host controls both boards. Five-letter words, six guesses each, first to solve wins. No scores, streaks, or coins are saved.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {names.map((name, i) => <label key={i} className="block text-sm">Player {i + 1} name
            <input className="mt-1 w-full rounded-lg border bg-transparent p-3" maxLength={28} value={name} onChange={e => setNames(old => old.map((v, j) => i === j ? e.target.value : v) as [string, string])} />
          </label>)}
        </div>
        <button className="rounded-lg bg-yellow-400 px-5 py-3 font-bold text-black disabled:opacity-50" disabled={packLoading || packError || !wordList.length} onClick={() => begin()}>{packLoading ? 'Loading word pack…' : 'Start Duel'}</button>
        {packError && <p role="alert">Unable to load the Wordrama dictionary.</p>}
      </section> : <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="font-semibold">Round {match.round} · {match.players[0].name} {match.wins[0]} – {match.wins[1]} {match.players[1].name}</div>
          <button className="rounded-lg border px-3 py-2 text-sm" onClick={() => begin(match)}>New round</button>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:gap-6">
          <DuelBoard match={match} side={0} selected={match.activeSide === 0} select={() => { if (!match.finished) setMatch({ ...match, activeSide: 0 }); }} theme={theme}/>
          <DuelBoard match={match} side={1} selected={match.activeSide === 1} select={() => { if (!match.finished) setMatch({ ...match, activeSide: 1 }); }} theme={theme}/>
        </div>
        <div role="status" aria-live="polite" className="min-h-7 text-center font-semibold">{message}</div>
        {match.finished && <div className="text-center space-y-3"><p>The word was <strong>{match.answer}</strong>.</p><button className="rounded-lg bg-yellow-400 px-5 py-3 font-bold text-black" onClick={() => begin(match)}>Play next round</button></div>}
        {!match.finished && <section className={`mx-auto max-w-md rounded-xl border p-4 space-y-3 ${theme.app.panel}`}>
          <p className="text-center text-sm font-semibold">Typing for {match.players[match.activeSide].name}</p>
          <form onSubmit={e => { e.preventDefault(); submit(); }} className="flex gap-2">
            <input aria-label="Current guess" autoComplete="off" autoCapitalize="characters" spellCheck={false} className="min-w-0 flex-1 rounded-lg border bg-transparent p-3 uppercase tracking-widest" value={match.players[match.activeSide].draft} onChange={e => changeDraft(e.target.value)} maxLength={match.answer.length}/>
            <button type="submit" className="rounded-lg bg-yellow-400 px-4 font-bold text-black">Enter</button>
          </form>
          <div className="space-y-1.5">
            {KEY_ROWS.map(row => <div key={row} className="flex justify-center gap-1">{row.split('').map(k => <button type="button" key={k} className={`min-w-0 flex-1 rounded py-2 text-xs sm:text-sm font-bold ${theme.keyboard.key} ${theme.keyboard.keyText}`} onClick={() => typeKey(k)}>{k}</button>)}</div>)}
            <div className="flex justify-center gap-2"><button type="button" className="rounded border px-4 py-2 text-sm" onClick={() => typeKey('BACKSPACE')}>⌫ Delete</button><button type="button" className="rounded border px-4 py-2 text-sm" onClick={() => typeKey('ENTER')}>Enter ↵</button></div>
          </div>
        </section>}
      </>}
      {message && !match && <p role="status">{message}</p>}
    </div>
    <WinCelebration enabled={true} visible={celebrate} themeId={ui?.appearanceThemeId} christmasEnabled={false}/>
  </main>;
}
