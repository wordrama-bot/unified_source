import { getGuessStatuses } from '@/components/wordle/lib/statuses';

export type DuelSide = 0 | 1;
export type DuelRules = { allowTies: boolean };
export type DuelPlayer = {
  name: string;
  guesses: string[];
  draft: string;
  status: 'playing' | 'won' | 'lost';
};
export type DuelMatch = {
  answers: [string, string];
  players: [DuelPlayer, DuelPlayer];
  activeSide: DuelSide;
  winner: DuelSide | null;
  tied: boolean;
  pendingTie: boolean;
  finished: boolean;
  round: number;
  wins: [number, number];
};
export const MAX_DUEL_GUESSES = 6;

export function createDuelMatch(answers: [string, string], names: [string, string] = ['Player 1', 'Player 2'], round = 1, wins: [number, number] = [0, 0]): DuelMatch {
  const player = (name: string): DuelPlayer => ({ name, guesses: [], draft: '', status: 'playing' });
  return { answers: [answers[0].toUpperCase(), answers[1].toUpperCase()], players: [player(names[0]), player(names[1])], activeSide: 0, winner: null, tied: false, pendingTie: false, finished: false, round, wins: [...wins] as [number, number] };
}

export function updateDuelDraft(match: DuelMatch, side: DuelSide, draft: string): DuelMatch {
  if (match.finished || match.players[side].status !== 'playing' || (match.pendingTie && getDuelTieResponder(match) !== side)) return match;
  const players = match.players.map((p, i) => i === side ? { ...p, draft: draft.toUpperCase().replace(/[^A-Z ]/g, '').slice(0, match.answers[side].length) } : p) as [DuelPlayer, DuelPlayer];
  return { ...match, players };
}

/** Identify the only eligible player during a pending tie, independent of board position.
 * Uses the existing 'won' player status so version-1 saved sessions remain compatible.
 */
export function getDuelTieResponder(match: DuelMatch): DuelSide | null {
  if (!match.pendingTie) return null;
  if (match.players[0].status === 'won' && match.players[1].status === 'playing') return 1;
  if (match.players[1].status === 'won' && match.players[0].status === 'playing') return 0;
  return null;
}

export function getTieGuessesRemaining(match: DuelMatch): number {
  const responder = getDuelTieResponder(match);
  if (responder === null) return 0;
  const solver = (1 - responder) as DuelSide;
  return Math.max(0, match.players[solver].guesses.length - match.players[responder].guesses.length);
}

export function submitDuelGuess(match: DuelMatch, side: DuelSide, validGuesses: ReadonlySet<string>, rules: DuelRules = { allowTies: false }): { match: DuelMatch; error?: string } {
  if (match.finished || match.players[side].status !== 'playing' || (match.pendingTie && getDuelTieResponder(match) !== side)) return { match, error: 'This board has finished.' };
  const guess = match.players[side].draft;
  const answer = match.answers[side];
  if (guess.length !== match.answers[side].length || guess.includes(' ')) return { match, error: `Fill all ${match.answers[side].length} letter tiles before submitting.` };
  if (!validGuesses.has(guess.toLowerCase()) && guess !== answer) return { match, error: 'Word not found in the dictionary.' };
  return { match: resolveDuelAttempt(match, side, guess, rules) };
}

function resolveDuelAttempt(match: DuelMatch, side: DuelSide, guess: string, rules: DuelRules): DuelMatch {
  const answer = match.answers[side];
  const players = match.players.map(p => ({ ...p })) as [DuelPlayer, DuelPlayer];
  const player = players[side];
  player.guesses = [...player.guesses, guess];
  player.draft = '';
  if (guess === answer) player.status = 'won';
  else if (player.guesses.length >= MAX_DUEL_GUESSES) player.status = 'lost';

  let winner: DuelSide | null = null;
  let tied = false;
  let pendingTie = false;
  const previousResponder = getDuelTieResponder(match);
  if (match.pendingTie && previousResponder !== null) {
    // The second player may tie only by solving in the same total number of guesses.
    // Once their allotted attempts are used, the original solver wins.
    const firstSolver = (1 - previousResponder) as DuelSide;
    const targetGuesses = players[firstSolver].guesses.length;
    if (players[previousResponder].status === 'won' && players[previousResponder].guesses.length === targetGuesses) {
      tied = true;
    } else if (players[previousResponder].status !== 'playing' || players[previousResponder].guesses.length >= targetGuesses) {
      winner = firstSolver;
    } else {
      pendingTie = true;
    }
  } else if (players[side].status === 'won') {
    // Whoever solves first sets the target guess count for their opponent.
    const otherSide = (1 - side) as DuelSide;
    const opponent = players[otherSide];
    if (rules.allowTies && opponent.status === 'playing' && opponent.guesses.length < players[side].guesses.length) {
      pendingTie = true;
    } else {
      winner = side;
    }
  }
  const finished = !pendingTie && (winner !== null || tied || players.every(p => p.status === 'lost'));
  const wins = [...match.wins] as [number, number];
  if (finished && winner !== null) wins[winner] += 1;
  // If one board has exhausted its guesses, let the other continue.
  const otherSide = (1 - side) as DuelSide;
  const activeSide = pendingTie ? (players[0].status === 'won' ? 1 : 0) : finished ? side : players[otherSide].status === 'playing' ? otherSide : side;
  return { ...match, players, winner, tied, pendingTie, finished, wins, activeSide };
}

/** Timeouts consume one attempt. A prior guess repeats, or a blank miss is recorded.
 * A timeout cannot submit an incomplete draft or award a correct guess.
 */
export function timeoutDuelGuess(match: DuelMatch, side: DuelSide, rules: DuelRules = { allowTies: false }): DuelMatch {
  if (match.finished || match.players[side].status !== 'playing' || (match.pendingTie && getDuelTieResponder(match) !== side)) return match;
  const guesses = match.players[side].guesses;
  const guess = guesses.length ? guesses[guesses.length - 1] : ' '.repeat(match.answers[side].length);
  return resolveDuelAttempt(match, side, guess, rules);
}

export function getDuelFeedback(answer: string, guess: string) {
  return getGuessStatuses(answer, guess);
}
