-- Wordrama: admin recently active players / audit-index maintenance.
-- MANUAL database patch. Do not run automatically during application builds.
-- The existing BRIN index filters by created_at; keep that index and its size.
-- Run during a low-traffic period on the intended Supabase database.
-- No application data, RLS policies, roles, or permissions are changed.
--
-- STEP 1: Run this transaction separately. Fail promptly if the index lock
-- cannot be acquired; retry at a quieter time instead of waiting on traffic.
BEGIN;
SET LOCAL lock_timeout = '2s';
ALTER INDEX public.idx_audit_created_at_brin
  SET (autosummarize = on);
COMMIT;

-- STEP 2: Run separately. Existing unsummarized page ranges are not fixed
-- just by enabling autosummarize. This operation reads the unsummarized
-- table pages and inserts their summaries into the existing index.
-- It returns the number of newly summarized page ranges.
SELECT brin_summarize_new_values(
  'public.idx_audit_created_at_brin'::regclass
) AS newly_summarized_ranges;

-- STEP 3: Run separately to verify the improvement (read-only).
-- Compare Execution Time, Rows Removed by Index Recheck, and Heap Blocks
-- with the baseline captured before maintenance.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '3s';
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, user_id, created_at, path
FROM public._audit
WHERE created_at >= now() - interval '5 minutes'
  AND created_at <= now()
  AND user_id IS NOT NULL
ORDER BY created_at DESC, id DESC
LIMIT 500;
ROLLBACK;

-- Verify the persistent option:
SELECT relname, reloptions
FROM pg_class
WHERE oid = 'public.idx_audit_created_at_brin'::regclass;
