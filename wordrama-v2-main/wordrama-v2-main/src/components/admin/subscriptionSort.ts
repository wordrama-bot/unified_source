export type SubscriptionSortColumn = "player" | "tier" | "status" | "recordedSince" | "tenure";
export type SubscriptionSort = {
  column: SubscriptionSortColumn;
  direction: "asc" | "desc";
};

type SortableSubscription = {
  subscriptionId: string;
  playerId: string;
  displayName: string | null;
  username: string | null;
  tier: string;
  status: string;
  recordedSince: string;
};

const collator = new Intl.Collator("en-US", { sensitivity: "base", numeric: true });

function playerName(row: SortableSubscription) {
  return row.displayName || row.username || row.playerId;
}

export function subscriptionTenureDays(value: string, now = Date.now()): number | null {
  const start = Date.parse(value);
  return Number.isFinite(start) ? Math.max(0, Math.floor((now - start) / 86400000)) : null;
}

function sortValue(row: SortableSubscription, column: SubscriptionSortColumn, now: number): string | number | null {
  switch (column) {
    case "player": return playerName(row);
    case "tier": return row.tier;
    case "status": return row.status;
    case "recordedSince": {
      const value = Date.parse(row.recordedSince);
      return Number.isFinite(value) ? value : null;
    }
    case "tenure": return subscriptionTenureDays(row.recordedSince, now);
  }
}

export function sortSubscriptionRows<T extends SortableSubscription>(
  rows: readonly T[],
  sort: SubscriptionSort,
  now = Date.now(),
): T[] {
  const direction = sort.direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const aValue = sortValue(a, sort.column, now);
    const bValue = sortValue(b, sort.column, now);

    // Unknown dates or tenure remain last, regardless of sorting direction.
    if (aValue === null && bValue !== null) return 1;
    if (aValue !== null && bValue === null) return -1;
    const comparison = typeof aValue === "number" && typeof bValue === "number"
      ? aValue - bValue
      : collator.compare(String(aValue ?? ""), String(bValue ?? ""));

    return comparison * direction
      || collator.compare(playerName(a), playerName(b))
      || collator.compare(a.subscriptionId, b.subscriptionId);
  });
}
