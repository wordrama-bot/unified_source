/** Session-only roster and King of the Hill rotation. No database writes. */
export type DuelEntrant = {
  id: string;
  name: string;
  wins: number;
  consecutiveWins: number;
};

export type DuelRoundOutcome = { winner: 0 | 1 | null; tied: boolean; finished: boolean };
export type DuelRoster = {
  active: [DuelEntrant, DuelEntrant];
  queue: DuelEntrant[];
  retired: DuelEntrant[];
  round: number;
  nextId: number;
  // Settlement and rotation are separate: the host confirms every next match.
  lastOutcome: DuelRoundOutcome | null;
  lastSettledRound: number | null;
};

const freshEntrant = (id: number, name: string): DuelEntrant => ({
  id: `duel-${id}`,
  name: name.trim() || `Player ${id}`,
  wins: 0,
  consecutiveWins: 0,
});

export function createDuelRoster(names: [string, string] = ['Player 1', 'Player 2']): DuelRoster {
  return {
    active: [freshEntrant(1, names[0]), freshEntrant(2, names[1])],
    queue: [],
    retired: [],
    round: 1,
    nextId: 3,
    lastOutcome: null,
    lastSettledRound: null,
  };
}

export function enqueueDuelPlayer(roster: DuelRoster, name: string): DuelRoster {
  const normalized = name.trim();
  if (!normalized) return roster;
  return {
    ...roster,
    queue: [...roster.queue, freshEntrant(roster.nextId, normalized)],
    nextId: roster.nextId + 1,
  };
}

/** Remove a retired competitor from future selection in standard Duel only.
 * Active players and waiting challengers cannot be removed here.
 */
export function removePreviousDuelPlayer(roster: DuelRoster, id: string): DuelRoster {
  if (!roster.retired.some(player => player.id === id)) return roster;
  return { ...roster, retired: roster.retired.filter(player => player.id !== id) };
}

export function removeQueuedDuelPlayer(roster: DuelRoster, id: string): DuelRoster {
  return { ...roster, queue: roster.queue.filter(p => p.id !== id) };
}

export function moveQueuedDuelPlayer(roster: DuelRoster, id: string, direction: -1 | 1): DuelRoster {
  const from = roster.queue.findIndex(p => p.id === id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= roster.queue.length) return roster;
  const queue = [...roster.queue];
  [queue[from], queue[to]] = [queue[to], queue[from]];
  return { ...roster, queue };
}

/** Award a result once; a draw or tie never increments wins or ends a streak. */
export function settleDuelRound(roster: DuelRoster, outcome: DuelRoundOutcome, kingOfTheHill: boolean): DuelRoster {
  if (!outcome.finished || roster.lastSettledRound === roster.round) return roster;
  const active = roster.active.map((entry, side) => {
    if (outcome.winner !== side) {
      return outcome.winner !== null && kingOfTheHill
        ? { ...entry, consecutiveWins: 0 }
        : entry;
    }
    return {
      ...entry,
      wins: entry.wins + 1,
      consecutiveWins: kingOfTheHill ? entry.consecutiveWins + 1 : entry.consecutiveWins,
    };
  }) as [DuelEntrant, DuelEntrant];
  return { ...roster, active, lastOutcome: outcome, lastSettledRound: roster.round };
}

/** Preview does not remove the next challenger or advance the round. */
export function previewNextDuelLineup(roster: DuelRoster, kingOfTheHill: boolean): [DuelEntrant, DuelEntrant] {
  const result = roster.lastOutcome;
  const challenger = roster.queue[0];
  if (!kingOfTheHill || !result?.finished || result.winner === null) {
    return roster.active;
  }
  // Player 2 becomes Player 1 whenever they win, even without a queue.
  // If nobody is waiting, the previous champion is available as challenger.
  if (result.winner === 1) return [roster.active[1], challenger ?? roster.active[0]];
  return challenger ? [roster.active[0], challenger] : roster.active;
}

/** Advance only after the host confirms the proposed lineup. */
export function advanceDuelRound(roster: DuelRoster, kingOfTheHill: boolean): DuelRoster {
  if (roster.lastSettledRound !== roster.round) return roster;
  const active = previewNextDuelLineup(roster, kingOfTheHill);
  const incomingFromQueue = roster.queue.some(p => p.id === active[1].id);
  const selected = new Set(active.map(p => p.id));
  const displaced = roster.active.filter(p => !selected.has(p.id));
  return {
    ...roster,
    active,
    queue: incomingFromQueue ? roster.queue.filter(p => p.id !== active[1].id) : roster.queue,
    retired: [...roster.retired, ...displaced.map(p => ({ ...p, consecutiveWins: 0 }))],
    round: roster.round + 1,
    lastOutcome: null,
    lastSettledRound: null,
  };
}

/** Confirm a host-selected pair by stable IDs, carrying player totals across positions.
 * Queued entrants used in the pair leave the queue; displaced competitors become retired.
 * Returning retired competitors can be selected again in later matches.
 */
export function confirmDuelLineup(roster: DuelRoster, ids: [string, string], kingOfTheHill = true): DuelRoster {
  if (roster.lastSettledRound !== roster.round || ids[0] === ids[1]) return roster;
  const all = [...roster.active, ...roster.queue, ...roster.retired];
  const first = all.find(p => p.id === ids[0]);
  const second = all.find(p => p.id === ids[1]);
  if (!first || !second) return roster;
  const selected = new Set(ids);
  const displaced = roster.active.filter(player => !selected.has(player.id));
  // KOTH behavior is intentionally unchanged: eliminated competitors remain retired.
  // Standard Duel cycles displaced competitors to the end of the waiting queue.
  // Keeping both active players (best of 3/5) does not alter the queue at all.
  return {
    ...roster,
    active: [first, second],
    queue: kingOfTheHill
      ? roster.queue.filter(p => !selected.has(p.id))
      : [...roster.queue.filter(p => !selected.has(p.id)), ...displaced.map(p => ({ ...p, consecutiveWins: 0 }))],
    retired: kingOfTheHill
      ? [...roster.retired.filter(p => !selected.has(p.id)), ...displaced.map(p => ({ ...p, consecutiveWins: 0 }))]
      : roster.retired.filter(p => !selected.has(p.id)),
    round: roster.round + 1,
    lastOutcome: null,
    lastSettledRound: null,
  };
}

/** Selectable competitors for the host's Next Match dialog.
 * In KOTH, waiting challengers take priority: the most recent loser and previously
 * eliminated entrants cannot be selected while the queue is nonempty.
 */
export function availableNextDuelPlayers(roster: DuelRoster, kingOfTheHill: boolean): DuelEntrant[] {
  const all = [...roster.active, ...roster.queue, ...roster.retired];
  if (!kingOfTheHill) return [...roster.active, ...roster.queue];
  if (!roster.lastOutcome?.finished || roster.queue.length === 0) return all;
  const loserSide = roster.lastOutcome.winner === null ? null : (1 - roster.lastOutcome.winner) as 0 | 1;
  return [...roster.active.filter((entry, side) => side !== loserSide), ...roster.queue];
}
