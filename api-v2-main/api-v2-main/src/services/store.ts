import * as changeKeys from 'change-case/keys';

import { db } from '../models';
import { CATALOG } from './marketplaceV2/catalog';
import { isPlannedPackEntitlementGrantAllowed } from './marketplaceV2/plannedWordPackPolicy';
import { HOLIDAY_THEME_BUNDLE } from '../config/holidayThemeBundle';
import { coinPurchase } from '../schema/store.js';
import { enqueue, sendMessage } from '../utils/gameLoop';
import { createMessage } from '../utils/gameLoop.js';

import { getPlayerEntitlements } from './marketplaceV2/entitlements';

import { STRIPE_ITEM_PRICE_ENV_VARS } from '../config/stripeProducts';

async function getPurchases(playerId: string) {
  const { data, error } = await db
    .from('_purchased_items')
    .select(
      `
      id,
      _items (
        id,
        name,
        coin_price,
        real_price,
        description,
        purchasable_with_coins,
        purchasable_with_money,
        discontinued,
        type,
        rarity,
        item_image,
        marketplace_image
      ),
      bought_with_coins,
      bought_with_money,
      unlocked_with_subscription
    `,
    )
    .eq('player_id', playerId);

  if (error) {
    console.error(error);
    return [];
  }

  return changeKeys.camelCase(data, 10);
}

async function getPurchasedItems(playerId: string) {
  const purchasedItemSources = new Map<
    string,
    'PURCHASED' | 'SUBSCRIPTION'
  >();

  // Preserve legacy purchase ownership.
  const legacyItems = await getPurchases(playerId);

  const legacyItemIds = legacyItems
    .filter((item) => item.items?.id)
    .map((item) => item.items.id);

  legacyItemIds.forEach((id) => {
    purchasedItemSources.set(id, 'PURCHASED');
  });

  try {
    const entitlements = await getPlayerEntitlements(playerId);
    const now = Date.now();

    // Map catalog entitlements, including game mode unlocks to marketplace product IDs.
    const catalogIdsByEntitlementKey = new Map(
      CATALOG
        .filter(
          (item) =>
            item.entitlementKey.startsWith('THEME:') ||
            item.entitlementKey.startsWith('WORD_PACK:') ||
            item.entitlementKey === 'GAME:WORDRAMA_DUEL'
        )
        .map((item) => [item.entitlementKey, item.catalogItemId])
    );

    // Recognize active, permanent ADMIN-granted catalog ownership.
    entitlements
      .filter((entitlement: any) => {
        if (
          entitlement.status !== 'ACTIVE' ||
          entitlement.source_type !== 'ADMIN' ||
          !(
            entitlement.entitlement_key?.startsWith('THEME:') ||
            entitlement.entitlement_key?.startsWith('WORD_PACK:') ||
            entitlement.entitlement_key === 'GAME:WORDRAMA_DUEL'
          ) ||
          entitlement.revoked_at
        ) {
          return false;
        }

        const startsAt = entitlement.starts_at
          ? new Date(entitlement.starts_at).getTime()
          : null;

        const expiresAt = entitlement.expires_at
          ? new Date(entitlement.expires_at).getTime()
          : null;

        return (
          (startsAt === null || startsAt <= now) &&
          (expiresAt === null || expiresAt > now)
        );
      })
      .forEach((entitlement: any) => {
        const catalogItemId = catalogIdsByEntitlementKey.get(
          entitlement.entitlement_key
        );

        if (catalogItemId) {
          purchasedItemSources.set(catalogItemId, 'PURCHASED');
        }
      });

    // Preserve existing ORDER_ITEM and SUBSCRIPTION behavior.
    entitlements
      .filter(
        (entitlement: any) =>
          entitlement.status === 'ACTIVE' &&
          ['ORDER_ITEM', 'SUBSCRIPTION'].includes(
            entitlement.source_type
          ) &&
          entitlement.metadata?.catalogItemId
      )
      .forEach((entitlement: any) => {
        const catalogItemId = entitlement.metadata.catalogItemId;

        if (entitlement.source_type === 'ORDER_ITEM') {
          purchasedItemSources.set(catalogItemId, 'PURCHASED');
          return;
        }

        // Subscription access must never override permanent ownership.
        if (!purchasedItemSources.has(catalogItemId)) {
          purchasedItemSources.set(catalogItemId, 'SUBSCRIPTION');
        }
      });
  } catch (error) {
    console.error(
      'Error fetching Marketplace V2 entitlements for store items',
      error
    );
  }

  // 2026 Fall/Winter Holiday Collection
  //
  // A player who permanently owns all seven individual themes
  // also owns the complete collection for marketplace purposes.
  //
  // This is a derived ownership state. It does not create an
  // order, payment, or additional entitlement record.
  //
  // Subscription-only access does NOT count as permanent ownership.

  const ownsAllHolidayThemes = HOLIDAY_THEME_BUNDLE.themes.every(
    (theme) =>
      purchasedItemSources.get(theme.catalogItemId) === 'PURCHASED'
  );

  if (ownsAllHolidayThemes) {
    purchasedItemSources.set(
      HOLIDAY_THEME_BUNDLE.catalogItemId,
      'PURCHASED'
    );
  }

  return purchasedItemSources;
}

async function getStoreItems(playerId: string, filters) {
  const { data, error } = await db.from('_items').select(`
    id,
    name,
    coin_price,
    real_price,
    description,
    purchasable_with_coins,
    purchasable_with_money,
    discontinued,
    type,
    game,
    rarity,
    item_image,
    marketplace_image
  `);

  if (error) {
    console.error(error);
    return [];
  }

    const purchasedItemSources = await getPurchasedItems(playerId);
    const purchasedItems = Array.from(purchasedItemSources.keys());
    const catalogById = new Map(CATALOG.map((item) => [item.catalogItemId, item]));

    const filteredData = data
      .map((item) => {
        const hasStripePrice = Boolean(STRIPE_ITEM_PRICE_ENV_VARS[item.id]);
        const catalogItem = catalogById.get(item.id);
        // New pack images are stored in the app, not the legacy _items image column.
        const marketplaceImage = item.marketplace_image || catalogItem?.image || null;
        item = { ...item, marketplace_image: marketplaceImage };

        if (purchasedItems.includes(item.id)) {
          return {
            ...item,
            hasStripePrice,
            isPurchased: purchasedItemSources.get(item.id) === 'PURCHASED',
            isUnlockedBySubscription:
              purchasedItemSources.get(item.id) === 'SUBSCRIPTION',
          };
        }

        return {
          ...item,
          hasStripePrice,
          isPurchased: false,
          isUnlockedBySubscription: false,
        };
      })
      .filter((item) => {
        const minCoinPrice = Number(filters.minCoinPrice) || 0;
        const maxCoinPrice = Number(filters.maxCoinPrice) || Infinity;
        const coinPrice = Number(item.coin_price) || 0;

        if (coinPrice < minCoinPrice || coinPrice > maxCoinPrice) return false;

        if (filters.gameFilter !== 'ALL' && item.game !== filters.gameFilter)
          return false;

        const isHolidayThemeBundle =
          item.id === 'd9730def-c114-405d-9395-9dd1345de763';

        const includeHolidayBundleWithThemes =
          filters.itemTypeFilter === 'THEME' &&
          isHolidayThemeBundle;

        if (
          filters.itemTypeFilter !== 'ALL' &&
          item.type !== filters.itemTypeFilter &&
          !includeHolidayBundleWithThemes
        ) {
          return false;
        }

        if (filters.showPurchased === 'false' && item.isPurchased) return false;
        if (filters.showUnavailable === 'false' &&
            (item.discontinued || (!item.purchasable_with_coins && !item.purchasable_with_money && !item.isPurchased && !item.isUnlockedBySubscription)))
          return false;

        return true;
      });

    // TODO: REFACTOR THIS
    const megaPackId = '3d3ff93b-65c1-4d36-902e-3a889c71ac86';

    const megaPackChildIds = [
      'ab14511c-f2ac-4b16-a8ef-7cb8ed61a2cc',
      'db526774-11da-47de-b410-5b47a4168db8',
      '72215e5b-6638-4388-84bc-55dcd36c0e05',
      '6e66a620-8e17-4f75-aa0b-1c282aafb9d8',
      '1d348c05-c51e-4ea3-a888-d4823436704f',
      '425c96ab-beff-40ef-9774-feb6db135644',
      '80e197a9-0829-4074-8e85-a88e6e8b7ea0',
      '1ee2de50-072f-4718-b8ac-7663f3069f2e',
      'fef67eba-96db-4f5e-8b25-81487a1dbc9d',
      '3159552d-8c96-4bb5-aafa-ebf36aa5a2c2',
      'b8c73f14-79ad-4495-9fd9-a4be65d5fcbc',
      '7f06b10e-d52a-4ae3-b77f-a7e9a7c5e5fb',
    ];

    const hasMegaPack = purchasedItems.includes(megaPackId);
    const hasAllMegaPackChildrenPurchased = megaPackChildIds.every(
      (id) => purchasedItemSources.get(id) === 'PURCHASED',
    );

    const megaFiltered =
      hasMegaPack || hasAllMegaPackChildrenPurchased
        ? filteredData.filter((item) => {
            if (item.id === megaPackId && hasAllMegaPackChildrenPurchased) return false;
            if (megaPackChildIds.includes(item.id) && hasMegaPack) return false;
            return true;
          })
        : filteredData;

    return changeKeys.camelCase(megaFiltered, 10);
  }

  async function getItemPrice(itemId: string): Promise<
    | {
        id: string;
        coinPrice: number;
        purchasableWithCoins: boolean;
        discontinued: boolean;
      }
    | undefined
  > {
    const { data, error } = await db
      .from('_items')
      .select('id, coin_price, purchasable_with_coins, discontinued')
      .eq('id', itemId)
      .maybeSingle();

    if (error || !data) {
      if (error) console.error(error);
      return;
    }

    return {
      id: data.id,
      coinPrice: Number(data.coin_price),
      purchasableWithCoins: data.purchasable_with_coins === true,
      discontinued: data.discontinued === true,
    };
  }

  /**
   * Expands bundle items into individual purchasable item IDs
   */
  function expandBundleItemIds(itemId: string): string[] {
    const MEGA_BUNDLE_ID = '3d3ff93b-65c1-4d36-902e-3a889c71ac86';

    if (itemId !== MEGA_BUNDLE_ID) {
      return [itemId];
    }

    return [
      'ab14511c-f2ac-4b16-a8ef-7cb8ed61a2cc',
      'db526774-11da-47de-b410-5b47a4168db8',
      '72215e5b-6638-4388-84bc-55dcd36c0e05',
      '6e66a620-8e17-4f75-aa0b-1c282aafb9d8',
      '1d348c05-c51e-4ea3-a888-d4823436704f',
      '425c96ab-beff-40ef-9774-feb6db135644',
      '80e197a9-0829-4074-8e85-a88e6e8b7ea0',
      '1ee2de50-072f-4718-b8ac-7663f3069f2e',
      'fef67eba-96db-4f5e-8b25-81487a1dbc9d',
      '3159552d-8c96-4bb5-aafa-ebf36aa5a2c2',
      'b8c73f14-79ad-4495-9fd9-a4be65d5fcbc',
      '7f06b10e-d52a-4ae3-a888-d4823436704f',
    ];
  }

  async function purchaseItemWithCoins(playerId: string, itemId: string) {
    return purchaseItemsWithCoins(playerId, [itemId]);
  }

  async function purchaseItemsWithCoins(playerId: string, itemIds: string[]) {
    const valid = coinPurchase.safeParse({ items: itemIds });
    if (!valid.success) return { error: 'Invalid items' };
    const ids = valid.data.items;
    // Reject unreleased packs before the atomic coin-purchase RPC.
    if (ids.some((id) => {
      const item = CATALOG.find((entry) => entry.catalogItemId === id);
      return item && !isPlannedPackEntitlementGrantAllowed(item.entitlementKey);
    })) {
      return { error: 'This word pack is not yet available' };
    }
    // A future catalog entry must never make the Stripe-only Unhinged
    // pack coin-purchasable. Reject the entire basket before the atomic RPC.
    const containsUnhinged = ids.some((id) =>
      CATALOG.some((item) =>
        item.catalogItemId === id &&
        item.entitlementKey === 'WORD_PACK:FIVE_LETTER_UNHINGED'
      )
    );
    if (containsUnhinged) {
      return { error: 'This word pack can only be purchased with Stripe' };
    }
    const entitlements = ids.flatMap((id) => {
      const item = CATALOG.find((entry: { catalogItemId: string }) => entry.catalogItemId === id);
      return item ? [{ item_id: id, key: item.entitlementKey, type: item.entitlementType }] : [];
    });
    const { data, error } = await db.rpc('wordrama_purchase_items_with_coins', {
      p_player: playerId, p_items: ids, p_entitlements: entitlements,
    });
    // Missing RPC / failed transaction must never fall back to the old debit.
    if (error) {
      console.error('Coin purchase transaction failed', error);
      const known = ['Insufficient funds', 'Item already owned', 'Item unavailable', 'Invalid coin price'];
      return { error: known.includes(error.message) ? error.message : 'Unable to complete coin purchase' };
    }
    if (data?.purchased !== true || !Array.isArray(data.items) ||
        data.items.length !== ids.length ||
        !ids.every((id) => data.items.some((item: any) => item.id === id))) {
      return { error: 'Unable to confirm coin purchase; refresh purchases before retrying' };
    }
    // The transaction is authoritative. Queue failure cannot undo a purchase.
    try {
      await enqueue(ids.map((id) => createMessage('PURCHASED_ITEM', {
        userId: playerId, metadata: { itemId: id },
      })));
    } catch (error) {
      console.error('Purchase committed but notification enqueue failed', error);
    }
    return { data: data.items };
  }

  export default {
    getPurchases,
    getStoreItems,
    purchaseItemWithCoins,
    purchaseItemsWithCoins,
  };
