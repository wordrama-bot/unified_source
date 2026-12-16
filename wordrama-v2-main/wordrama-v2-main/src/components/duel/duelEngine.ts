import { getGuessStatuses } from '@/components/wordle/lib/statuses';

export type DuelSide = 0 | 1;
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
  finished: boolean;
  round: number;
  wins: [number, number];
};
export const MAX_DUEL_GUESSES = 6;

export function createDuelMatch(answers: [string, string], names: [string, string] = ['Player 1', 'Player 2'], round = 1, wins: [number, number] = [0, 0]): DuelMatch {
  const player = (name: string): DuelPlayer => ({ name, guesses: [], draft: '', status: 'playing' });
  return { answers: [answers[0].toUpperCase(), answers[1].toUpperCase()], players: [player(names[0]), player(names[1])], activeSide: 0, winner: null, finished: false, round, wins: [...wins] as [number, number] };
}

export function updateDuelDraft(match: DuelMatch, side: DuelSide, draft: string): DuelMatch {
  if (match.finished || match.players[side].status !== 'playing') return match;
  const players = match.players.map((p, i) => i === side ? { ...p, draft: draft.toUpperCase().replace(/[^A-Z ]/g, '').slice(0, match.answers[side].length) } : p) as [DuelPlayer, DuelPlayer];
  return { ...match, players };
}

export function submitDuelGuess(match: DuelMatch, side: DuelSide, validGuesses: ReadonlySet<string>): { match: DuelMatch; error?: string } {
  if (match.finished || match.players[side].status !== 'playing') return { match, error: 'This board has finished.' };
  const guess = match.players[side].draft;
  const answer = match.answers[side];
  if (guess.length !== match.answers[side].length || guess.includes(' ')) return { match, error: `Fill all ${match.answers[side].length} letter tiles before submitting.` };
  if (!validGuesses.has(guess.toLowerCase()) && guess !== answer) return { match, error: 'Word not found in the dictionary.' };
  const players = match.players.map(p => ({ ...p })) as [DuelPlayer, DuelPlayer];
  const player = players[side];
  player.guesses = [...player.guesses, guess];
  player.draft = '';
  if (guess === answer) player.status = 'won';
  else if (player.guesses.length >= MAX_DUEL_GUESSES) player.status = 'lost';
  const winner = player.status === 'won' ? side : null;
  const finished = winner !== null || players.every(p => p.status === 'lost');
  const wins = [...match.wins] as [number, number];
  if (winner !== null) wins[winner] += 1;
  return { match: { ...match, players, winner, finished, wins, activeSide: finished ? side : (1 - side) as DuelSide } };
}

export function getDuelFeedback(answer: string, guess: string) {
  return getGuessStatuses(answer, guess);
}
