"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  useGetAdminRegistrationsQuery,
  useLazyGetAdminSubscriptionsQuery,
} from "@/redux/api/wordrama";
import {
  sortSubscriptionRows,
  subscriptionTenureDays,
  type SubscriptionSort,
  type SubscriptionSortColumn,
} from "./subscriptionSort";

export type ReportKind = "registrations" | "subscriptions";

type PlayerRow = {
  playerId: string;
  username: string | null;
  displayName: string | null;
};

type RegistrationRow = PlayerRow & {
  registeredAt: string;
  registrationSource: string | null;
};

type SubscriptionRow = PlayerRow & {
  subscriptionId: string;
  tier: string;
  status: string;
  recordedSince: string;
  cancelAtPeriodEnd: boolean;
};

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric",
});

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unknown" : dateFormatter.format(date);
}

function tenure(value: string) {
  const days = subscriptionTenureDays(value);
  if (days === null) return "Unknown";
  return days === 1 ? "1 day" : `${days} days`;
}

const subscriptionColumns: { column: SubscriptionSortColumn; label: string }[] = [
  { column: "player", label: "Player" },
  { column: "tier", label: "Tier" },
  { column: "status", label: "Status" },
  { column: "recordedSince", label: "Recorded since" },
  { column: "tenure", label: "Tenure" },
];

type SubscriptionReport = {
  rows: SubscriptionRow[];
  total: number;
  pageSize: number;
};

function PlayerLink({ row }: { row: PlayerRow }) {
  return (
    <Link href={`/admin/players/${row.playerId}`} className="font-medium text-blue-400 hover:underline">
      {row.displayName || row.username || row.playerId}
    </Link>
  );
}

export default function AdminAudienceReport({ kind, onClose }: { kind: ReportKind; onClose: () => void }) {
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<SubscriptionSort>({ column: "recordedSince", direction: "asc" });
  const [subscriptionReport, setSubscriptionReport] = useState<SubscriptionReport | null>(null);
  const [subscriptionLoading, setSubscriptionLoading] = useState(true);
  const [subscriptionError, setSubscriptionError] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);

  const isRegistrations = kind === "registrations";
  const registrations = useGetAdminRegistrationsQuery(page, {
    skip: !isRegistrations,
    refetchOnMountOrArgChange: true,
  });
  const [fetchSubscriptionPage] = useLazyGetAdminSubscriptionsQuery();

  // Load lightweight subscription pages once per open/refresh. Sorting and
  // paging then happen locally across the entire report, not just page one.
  useEffect(() => {
    if (isRegistrations) return;
    let cancelled = false;
    setSubscriptionLoading(true);
    setSubscriptionError(false);

    async function fetchPage(number: number): Promise<SubscriptionReport> {
      const response = await fetchSubscriptionPage(number, false).unwrap();
      return response.data;
    }

    async function loadSubscriptions() {
      try {
        const first = await fetchPage(1);
        if (cancelled) return;
        const allRows = new Map(first.rows.map((row) => [row.subscriptionId, row]));
        const last = Math.ceil(first.total / first.pageSize);
        for (let number = 2; number <= last; number++) {
          if (cancelled) return;
          const next = await fetchPage(number);
          if (cancelled) return;
          next.rows.forEach((row) => allRows.set(row.subscriptionId, row));
        }
        if (!cancelled) {
          setSubscriptionReport({ rows: Array.from(allRows.values()), total: allRows.size, pageSize: first.pageSize });
          setPage(1);
        }
      } catch {
        if (!cancelled) setSubscriptionError(true);
      } finally {
        if (!cancelled) setSubscriptionLoading(false);
      }
    }

    void loadSubscriptions();
    return () => {
      cancelled = true;
      // Let an already shared RTK Query request finish; do not issue further pages.
    };
  }, [isRegistrations, fetchSubscriptionPage, refreshVersion]);

  const sortedSubscriptions = useMemo(
    () => sortSubscriptionRows(subscriptionReport?.rows ?? [], sort),
    [subscriptionReport, sort],
  );
  const report = isRegistrations ? registrations.currentData?.data : subscriptionReport;
  const total = report?.total ?? 0;
  const pageSize = report?.pageSize ?? 50;
  const rows = isRegistrations
    ? (report?.rows ?? [])
    : sortedSubscriptions.slice((page - 1) * pageSize, page * pageSize);
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  const isFetching = isRegistrations ? registrations.isFetching : subscriptionLoading;
  const isError = isRegistrations ? registrations.isError : subscriptionError;
  const title = isRegistrations ? "Registrations — Last 30 Days" : "Active Subscriptions";

  function sortBy(column: SubscriptionSortColumn) {
    setSort((previous) => ({
      column,
      direction: previous.column === column && previous.direction === "asc" ? "desc" : "asc",
    }));
    setPage(1);
  }

  function refreshReport() {
    if (isRegistrations) {
      void registrations.refetch();
    } else {
      setSubscriptionLoading(true);
      setSubscriptionError(false);
      setRefreshVersion((version) => version + 1);
    }
  }
  return (
    <section className="mt-4 rounded-xl border bg-card p-5" aria-label={title}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {isRegistrations
              ? "New player profiles, including today, in Eastern time."
              : "Includes active, trialing and past-due subscriptions. Tenure is based on the earliest date stored for the current subscription; older imported records may be incomplete."}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={refreshReport} disabled={isFetching}
            className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted disabled:opacity-50">Refresh</button>
          <button type="button" onClick={onClose} className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted">Close</button>
        </div>
      </div>

      {isFetching && <p role="status" className="mt-4 text-sm text-muted-foreground">Loading report...</p>}
      {isError && <p role="alert" className="mt-4 text-sm text-red-500">Unable to load report. Try refreshing.</p>}
      {!isFetching && !isError && report && (
        <>
          <p className="mt-4 text-sm font-medium">{total} {isRegistrations ? "registrations" : "subscriptions"}</p>
          {rows.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">No results on this page.</p>
          ) : (
            <div className="mt-3 max-h-[500px] overflow-auto rounded-lg border">
              <table className="w-full min-w-[550px] text-left text-sm">
                <thead className="sticky top-0 bg-card text-muted-foreground">
                  {isRegistrations ? (
                    <tr>
                      <th scope="col" className="px-3 py-2">Player</th>
                      <th scope="col" className="px-3 py-2">Registered</th>
                      <th scope="col" className="px-3 py-2">How did you hear about Wordrama?</th>
                    </tr>
                  ) : (
                    <tr>
                      {subscriptionColumns.map(({ column, label }) => {
                        const active = sort.column === column;
                        return (
                          <th
                            key={column}
                            scope="col"
                            aria-sort={active ? (sort.direction === "asc" ? "ascending" : "descending") : "none"}
                            className="px-3 py-2"
                          >
                            <button
                              type="button"
                              onClick={() => sortBy(column)}
                              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm text-left font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              {label}
                              <span aria-hidden="true" className={active ? "text-foreground" : "opacity-50"}>
                                {active ? (sort.direction === "asc" ? "▲" : "▼") : "↕"}
                              </span>
                            </button>
                          </th>
                        );
                      })}
                    </tr>
                  )}
                </thead>
                <tbody>
                  {isRegistrations ? rows.map((row: RegistrationRow) => (
                    <tr key={row.playerId} className="border-t align-top">
                      <td className="px-3 py-2"><PlayerLink row={row} /></td>
                      <td className="whitespace-nowrap px-3 py-2">{formatDate(row.registeredAt)}</td>
                      <td className="max-w-sm break-words px-3 py-2">
                        {row.registrationSource || <span className="text-muted-foreground">Not provided</span>}
                      </td>
                    </tr>
                  )) : rows.map((row: SubscriptionRow) => (
                    <tr key={row.subscriptionId} className="border-t align-top">
                      <td className="px-3 py-2"><PlayerLink row={row} /></td>
                      <td className="px-3 py-2 font-semibold">{row.tier}</td>
                      <td className="px-3 py-2">
                        {row.status.replace(/_/g, " ")}
                        {row.cancelAtPeriodEnd && <div className="text-xs text-muted-foreground">Ends after current term</div>}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">{formatDate(row.recordedSince)}</td>
                      <td className="whitespace-nowrap px-3 py-2">{tenure(row.recordedSince)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {(lastPage > 1 || page > 1) && (
            <div className="mt-3 flex items-center justify-between gap-2 text-sm">
              <button type="button" onClick={() => setPage((value) => value - 1)} disabled={page === 1}
                className="rounded-md border px-3 py-1.5 hover:bg-muted disabled:opacity-50">Previous</button>
              <span className="text-muted-foreground">Page {page} of {lastPage}</span>
              <button type="button" onClick={() => setPage((value) => value + 1)} disabled={page >= lastPage}
                className="rounded-md border px-3 py-1.5 hover:bg-muted disabled:opacity-50">Next</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
