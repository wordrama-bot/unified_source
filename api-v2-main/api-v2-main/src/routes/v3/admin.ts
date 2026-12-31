import { Router } from 'express';
import adminController from '../../controllers/admin';
import { siteUpdatesAdminRouter } from './siteUpdates.js';
import {
  requireAdmin,
  requireAdminPermission,
} from '../../middleware/adminAuth';

export const router = Router();

router.use(requireAdmin);
router.use('/site-updates', siteUpdatesAdminRouter);

router.get('/me', adminController.me);

router.get(
  '/analytics',
  requireAdminPermission('admin:read'),
  adminController.analytics,
);

router.get(
  '/overview',
  requireAdminPermission('admin:read'),
  adminController.overview,
);

router.get(
  '/registrations',
  requireAdminPermission('admin:audience-reports'),
  adminController.registrations,
);

router.get(
  '/subscriptions',
  requireAdminPermission('admin:audience-reports'),
  adminController.subscriptions,
);

router.get(
  '/players/recently-active',
  requireAdminPermission('players:read'),
  adminController.recentlyActivePlayers,
);

router.get(
  '/players/search',
  requireAdminPermission('players:read'),
  adminController.playerSearch,
);

router.get(
  '/players/:playerId/notes',
  requireAdminPermission('players:read'),
  adminController.playerNotes,
);

router.post(
  '/players/:playerId/notes',
  requireAdminPermission('support:write'),
  adminController.createPlayerNote,
);

router.post(
  '/players/:playerId/coins/grant',
  requireAdminPermission('economy:write'),
  adminController.grantCoins,
);

router.post(
  '/players/:playerId/ban',
  requireAdminPermission('moderation:write'),
  adminController.banPlayerAccount,
);

router.post(
  '/players/:playerId/unban',
  requireAdminPermission('moderation:write'),
  adminController.unbanPlayerAccount,
);

router.get(
  '/players/:playerId/entitlements',
  requireAdminPermission('players:read'),
  adminController.playerEntitlements,
);

router.post(
  '/players/:playerId/entitlements/grant/preview',
  requireAdminPermission('economy:write'),
  adminController.previewGrantEntitlement,
);

router.post(
  '/players/:playerId/entitlements/grant',
  requireAdminPermission('economy:write'),
  adminController.grantEntitlement,
);

router.get(
  '/catalog',
  requireAdminPermission('players:read'),
  adminController.catalog,
);

router.get(
  '/suspicious-gameplay',
  requireAdminPermission('players:read'),
  adminController.suspiciousGameplay,
);

router.get(
  '/players/:playerId/live-game',
  requireAdminPermission('players:live-monitor'),
  adminController.playerLiveGame,
);

router.get(
  '/players/:playerId',
  requireAdminPermission('players:read'),
  adminController.playerProfile,
);

router.get(
  '/players/:playerId/identity',
  requireAdminPermission('players:read'),
  adminController.getPlayerIdentityReport,
);

export default router;
