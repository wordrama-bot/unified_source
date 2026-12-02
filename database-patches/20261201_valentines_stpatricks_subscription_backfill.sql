-- Run after catalog code is deployed; review on staging first.
-- Match the existing billing eligibility rules, preserving purchased access.
BEGIN;
WITH new_themes(entitlement_key, catalog_item_id) AS (
  VALUES ('THEME:VALENTINES_DAY', '6cf35211-6a7c-4df0-91e8-90d875f40701'),
         ('THEME:ST_PATRICKS_DAY', '6cf35211-6a7c-4df0-91e8-90d875f40702')
), eligible AS (
  SELECT DISTINCT ON (player_id) * FROM _player_subscriptions
  WHERE subscription_key IN ('PLUS', 'CREATOR')
    AND status IN ('TRIALING', 'ACTIVE', 'PAST_DUE')
    AND (current_period_end IS NULL OR current_period_end > now())
  ORDER BY player_id, current_period_end DESC NULLS FIRST, id
)
INSERT INTO _player_entitlements (player_id, entitlement_key, entitlement_type,
  source_type, subscription_id, status, starts_at, expires_at, metadata)
SELECT s.player_id, t.entitlement_key, 'THEME', 'SUBSCRIPTION', s.id, 'ACTIVE',
  now(), s.current_period_end,
  jsonb_build_object('catalogItemId', t.catalog_item_id, 'subscriptionKey', s.subscription_key,
    'provider', s.provider, 'providerSubscriptionId', s.provider_subscription_id)
FROM eligible s CROSS JOIN new_themes t
WHERE NOT EXISTS (
  SELECT 1 FROM _player_entitlements e
  WHERE e.player_id = s.player_id AND e.entitlement_key = t.entitlement_key
    AND e.status = 'ACTIVE' AND e.revoked_at IS NULL
    AND (e.expires_at IS NULL OR e.expires_at > now())
)
ON CONFLICT DO NOTHING;
COMMIT;
