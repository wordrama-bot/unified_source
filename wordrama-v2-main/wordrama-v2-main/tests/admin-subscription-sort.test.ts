import { expect, test } from "bun:test";
import { sortSubscriptionRows } from "../src/components/admin/subscriptionSort";

const rows = [
  { subscriptionId: "1", playerId: "1", displayName: "Zebra", username: "zebra", tier: "PLUS", status: "PAST_DUE", recordedSince: "2026-10-01" },
  { subscriptionId: "2", playerId: "2", displayName: "Alice", username: "alice", tier: "CREATOR", status: "ACTIVE", recordedSince: "2026-06-30" },
  { subscriptionId: "3", playerId: "3", displayName: null, username: "Bob", tier: "PLUS", status: "TRIALING", recordedSince: "2026-12-01" },
  { subscriptionId: "4", playerId: "4", displayName: "Mystery", username: "mystery", tier: "PLUS", status: "ACTIVE", recordedSince: "invalid" },
];
const now = Date.parse("2026-12-31T00:00:00Z");
const ids = (sorted: typeof rows) => sorted.map((row) => row.subscriptionId);

test("sorts names, tiers and statuses in both directions without mutating the input", () => {
  expect(ids(sortSubscriptionRows(rows, { column: "player", direction: "asc" }, now))).toEqual(["2", "3", "4", "1"]);
  expect(ids(sortSubscriptionRows(rows, { column: "player", direction: "desc" }, now))).toEqual(["1", "4", "3", "2"]);
  expect(ids(sortSubscriptionRows(rows, { column: "tier", direction: "asc" }, now))).toEqual(["2", "3", "4", "1"]);
  expect(ids(sortSubscriptionRows(rows, { column: "tier", direction: "desc" }, now))).toEqual(["3", "4", "1", "2"]);
  expect(ids(sortSubscriptionRows(rows, { column: "status", direction: "asc" }, now))).toEqual(["2", "4", "1", "3"]);
  expect(ids(sortSubscriptionRows(rows, { column: "status", direction: "desc" }, now))).toEqual(["3", "1", "2", "4"]);
  expect(ids(rows)).toEqual(["1", "2", "3", "4"]);
});

test("sorts recorded dates chronologically and tenure numerically, with unknown values last", () => {
  expect(ids(sortSubscriptionRows(rows, { column: "recordedSince", direction: "asc" }, now))).toEqual(["2", "1", "3", "4"]);
  expect(ids(sortSubscriptionRows(rows, { column: "recordedSince", direction: "desc" }, now))).toEqual(["3", "1", "2", "4"]);
  expect(ids(sortSubscriptionRows(rows, { column: "tenure", direction: "asc" }, now))).toEqual(["3", "1", "2", "4"]);
  expect(ids(sortSubscriptionRows(rows, { column: "tenure", direction: "desc" }, now))).toEqual(["2", "1", "3", "4"]);
});

test("sorting before slicing includes subscribers beyond the first page", () => {
  const extra = { ...rows[0], subscriptionId: "51", playerId: "51", displayName: "Aaron" };
  const many = [...Array.from({ length: 50 }, (_, i) => ({ ...rows[0], subscriptionId: String(i + 1), playerId: String(i + 1) })), extra];
  const firstPage = sortSubscriptionRows(many, { column: "player", direction: "asc" }, now).slice(0, 50);
  expect(firstPage[0].subscriptionId).toBe("51");
  expect(firstPage.length).toBe(50);
});
