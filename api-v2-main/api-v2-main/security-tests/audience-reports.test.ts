import { expect, mock, test } from 'bun:test';

let result: any;
const calls: any[] = [];
const db = {
  from(table: string) {
    calls.push(['from', table]);
    const chain: any = {};
    for (const method of ['select', 'gte', 'in', 'order']) {
      chain[method] = (...args: any[]) => {
        calls.push([method, ...args]);
        return chain;
      };
    }
    chain.range = (from: number, to: number) => {
      calls.push(['range', from, to]);
      return Promise.resolve(result);
    };
    return chain;
  },
};

mock.module('../src/models', () => ({ db }));
const { getRegistrationReport, getSubscriptionReport } =
  await import('../src/services/admin/audienceReports');

test('registration report includes both captured and missing attribution and paginates', async () => {
  calls.length = 0;
  result = {
    data: [
      { id: '1', username: 'one', display_name: 'One', created_at: '2026-12-31', registration_source: { source: 'TikTok' } },
      { id: '2', username: 'two', display_name: 'Two', created_at: '2026-12-30', registration_source: null },
    ],
    count: 75, error: null,
  };
  const report = await getRegistrationReport(2);
  expect(report.total).toBe(75);
  expect(report.rows[0].registrationSource).toBe('TikTok');
  expect(report.rows[1].registrationSource).toBeNull();
  expect(calls.at(-1)).toEqual(['range', 50, 99]);
});

test('subscription report matches dashboard statuses and does not reset tenure on renewal', async () => {
  calls.length = 0;
  result = {
    data: [
      { id: 's1', player_id: '1', subscription_key: 'CREATOR', status: 'ACTIVE', created_at: '2026-06-01', current_period_start: '2026-12-01', player: { username: 'one', display_name: 'One' } },
      { id: 's2', player_id: '2', subscription_key: 'PLUS', status: 'PAST_DUE', created_at: '2026-11-04', current_period_start: '2026-11-01', player: [{ username: 'two', display_name: 'Two' }] },
    ],
    count: 2, error: null,
  };
  const report = await getSubscriptionReport(1);
  expect(calls.find((call) => call[0] === 'in')).toEqual(['in', 'status', ['TRIALING', 'ACTIVE', 'PAST_DUE']]);
  expect(report.rows[0].recordedSince).toBe('2026-06-01');
  expect(report.rows[1].recordedSince).toBe('2026-11-01');
});

test('database failure is not silently returned as an empty report', async () => {
  result = { data: null, count: null, error: new Error('test error') };
  await expect(getRegistrationReport(1)).rejects.toThrow('test error');
});
