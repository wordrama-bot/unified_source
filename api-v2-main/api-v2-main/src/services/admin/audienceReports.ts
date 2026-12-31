import { DateTime } from 'luxon';
import { db } from '../../models';
import { ADMIN_TIME_ZONE, ACTIVE_SUBSCRIPTION_STATUSES } from './overview';

const PAGE_SIZE = 50;

function pageRange(page: number) {
  const from = (page - 1) * PAGE_SIZE;
  return { from, to: from + PAGE_SIZE - 1 };
}

// PostgREST returns a to-one relation as an object; keep this tolerant of
// array-shaped embedded relations as well.
function singleRelation<T>(relation: T | T[] | null | undefined): T | null {
  return Array.isArray(relation) ? relation[0] ?? null : relation ?? null;
}

export async function getRegistrationReport(page: number) {
  // Today plus the preceding 29 New York calendar days, like the overview.
  const startAt = DateTime.now().setZone(ADMIN_TIME_ZONE)
    .startOf('day').minus({ days: 29 }).toUTC().toISO();
  const { from, to } = pageRange(page);
  const { data, error, count } = await db
    .from('_players')
    .select('id, username, display_name, created_at, registration_source:_player_registration_sources(source)', { count: 'exact' })
    .gte('created_at', startAt)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(from, to);

  if (error) throw error;
  return {
    page, pageSize: PAGE_SIZE, total: count ?? 0, startAt,
    rows: (data ?? []).map((row) => ({
      playerId: row.id,
      username: row.username,
      displayName: row.display_name,
      registeredAt: row.created_at,
      registrationSource: singleRelation<{ source: string }>(row.registration_source)?.source ?? null,
    })),
  };
}

export async function getSubscriptionReport(page: number) {
  const { from, to } = pageRange(page);
  const { data, error, count } = await db
    .from('_player_subscriptions')
    .select('id, player_id, subscription_key, status, created_at, current_period_start, cancel_at_period_end, player:_players(username, display_name)', { count: 'exact' })
    .in('status', ACTIVE_SUBSCRIPTION_STATUSES)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })
    .range(from, to);

  if (error) throw error;
  return {
    page, pageSize: PAGE_SIZE, total: count ?? 0,
    rows: (data ?? []).map((row) => {
      const player = singleRelation<{ username: string; display_name: string }>(row.player);
      // A renewal changes current_period_start; don't use it to reset tenure.
      // If an imported subscription's period began before its record existed,
      // the earlier recorded date is a better lower bound.
      const periodStart = row.current_period_start;
      const recordedSince = periodStart && Date.parse(periodStart) < Date.parse(row.created_at)
        ? periodStart : row.created_at;
      return {
        subscriptionId: row.id,
        playerId: row.player_id,
        username: player?.username ?? null,
        displayName: player?.display_name ?? null,
        tier: row.subscription_key,
        status: row.status,
        recordedSince,
        cancelAtPeriodEnd: row.cancel_at_period_end,
      };
    }),
  };
}
