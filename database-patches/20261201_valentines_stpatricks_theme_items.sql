-- Run against development/staging first. No production writes are automatic.
BEGIN;
INSERT INTO _items (id, name, coin_price, real_price, description,
  purchasable_with_coins, purchasable_with_money, discontinued, type, game, rarity,
  item_image, marketplace_image)
VALUES
  ('6cf35211-6a7c-4df0-91e8-90d875f40701', 'Valentine''s Day Theme', 1000, 0.99, 'Romantic burgundy and pink with falling roses.', true, true, false, 'THEME', 'WORDLE', 'premium', NULL, NULL),
  ('6cf35211-6a7c-4df0-91e8-90d875f40702', 'St. Patrick''s Day Theme', 1000, 0.99, 'Emerald and gold with falling shamrocks.', true, true, false, 'THEME', 'WORDLE', 'premium', NULL, NULL)
ON CONFLICT (id) DO NOTHING;
COMMIT;
