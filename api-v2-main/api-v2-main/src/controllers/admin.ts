import { Request, Response } from 'express';
import { getPlayerLiveGameSnapshot } from '../services/admin/playerMonitor';
import { ApiRequest } from '../types/auth.types';
import { getPermissions } from '../services/admin/roles';
import { getAdminAnalytics } from '../services/admin/analytics';
import { getAdminOverview } from '../services/admin/overview';
import { getRegistrationReport, getSubscriptionReport } from '../services/admin/audienceReports';
import { getRecentlyActivePlayers } from '../services/admin/recentlyActivePlayers';
import { grantPlayerCoins } from '../services/admin/coins';
import {
  getPlayerAdminProfile,
  searchPlayers,
} from '../services/admin/players';
import {
  addModeratorNote,
  getModeratorNotes,
} from '../services/admin/notes';
import {
  banPlayer,
  unbanPlayer,
} from '../services/admin/bans';
import {
  adminGrantEntitlement,
  getPlayerEntitlements,
  previewAdminGrantEntitlement,
} from '../services/marketplaceV2/entitlements';
import { getCatalogItems } from '../services/marketplaceV2/catalog';
import { getSuspiciousGameplay } from '../services/admin/suspiciousGameplay';
import { getPlayerIdentityReport as getPlayerIdentityReportService } from '../services/admin/playerIdentity';

async function me(req: ApiRequest, res: Response) {
  return res.status(200).json({
    status: 200,
    count: 1,
    data: {
      playerId: req.userId,
      role: req.adminRole,
      permissions: getPermissions(req.adminRole ?? ''),
    },
    message: 'Admin profile loaded',
  });
}

async function analytics(req: ApiRequest, res: Response) {
  const days = Number(req.query.days ?? 7);
  if (![7, 30, 90].includes(days)) {
    return res.status(400).json({ status: 400, message: 'Range must be 7, 30, or 90 days' });
  }
  const data = await getAdminAnalytics(days);
  res.setHeader('Cache-Control', 'private, max-age=60');
  return res.status(200).json({ status: 200, count: data.daily.length, data, message: 'Admin analytics loaded' });
}

async function overview(req: ApiRequest, res: Response) {
  const data = await getAdminOverview();

  return res.status(200).json({
    status: 200,
    count: 1,
    data,
    message: 'Admin overview loaded',
  });
}

async function audienceReport(
  req: ApiRequest,
  res: Response,
  loadReport: typeof getRegistrationReport | typeof getSubscriptionReport,
) {
  res.setHeader('Cache-Control', 'private, no-store');
  const raw = req.query.page ?? '1';
  const page = typeof raw === 'string' && /^[1-9][0-9]*$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isSafeInteger(page) || page > 10000) {
    return res.status(400).json({ status: 400, message: 'Invalid report page' });
  }
  try {
    const data = await loadReport(page);
    return res.status(200).json({ status: 200, count: data.total, data, message: 'Report loaded' });
  } catch (error) {
    console.error('[admin.audienceReports] unable to load report', error);
    return res.status(500).json({ status: 500, message: 'Unable to load report.' });
  }
}

async function registrations(req: ApiRequest, res: Response) {
  return audienceReport(req, res, getRegistrationReport);
}

async function subscriptions(req: ApiRequest, res: Response) {
  return audienceReport(req, res, getSubscriptionReport);
}

async function recentlyActivePlayers(req: ApiRequest, res: Response) {
  res.setHeader('Cache-Control', 'private, no-store');
  const data = await getRecentlyActivePlayers();
  return res.status(200).json({ status: 200, count: data.count, data, message: 'Recent player activity loaded' });
}

async function playerSearch(req: ApiRequest, res: Response) {
  const q = String(req.query.q ?? '');
  const limit = Number(req.query.limit ?? 20);

  const data = await searchPlayers(q, limit);

  return res.status(200).json({
    status: 200,
    count: data.length,
    data,
    message: 'Player search complete',
  });
}

async function playerProfile(req: ApiRequest, res: Response) {
  const { playerId } = req.params;

  const data = await getPlayerAdminProfile(playerId);

  if (!data) {
    return res.status(404).json({
      status: 404,
      count: 0,
      data: {},
      message: 'Player not found',
    });
  }

  return res.status(200).json({
    status: 200,
    count: 1,
    data,
    message: 'Player admin profile loaded',
  });
}

export async function getPlayerIdentityReport(
  req: ApiRequest,
  res: Response,
) {
  try {
    const report = await getPlayerIdentityReportService(
      req.params.playerId,
    );

    return res.status(200).json(report);
  } catch (error: any) {
    const timedOut = error?.code === '57014';

    return res.status(timedOut ? 504 : 500).json({
      message: timedOut
        ? 'The player identity report timed out. Please try again.'
        : 'Unable to load player identity report.',
    });
  }
}

async function playerLiveGame(req: ApiRequest, res: Response) {
  const { playerId } = req.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(playerId)) {
    return res.status(400).json({ status: 400, message: 'Invalid player ID' });
  }

  const data = await getPlayerLiveGameSnapshot(playerId);
  res.setHeader('Cache-Control', 'no-store, private');
  return res.status(200).json({
    status: 200,
    count: 1,
    data,
    message: 'Latest persisted player game snapshot loaded',
  });
}

async function playerNotes(req: ApiRequest, res: Response) {
  const { playerId } = req.params;

  const data = await getModeratorNotes(playerId);

  return res.status(200).json({
    status: 200,
    count: data.length,
    data,
    message: 'Moderator notes loaded',
  });
}

async function createPlayerNote(req: ApiRequest, res: Response) {
  const { playerId } = req.params;
  const { note } = req.body;

  if (!req.userId) {
    return res.status(401).json({
      status: 401,
      count: 0,
      data: {},
      message: 'Unauthorized',
    });
  }

  const data = await addModeratorNote({
    targetPlayerId: playerId,
    adminPlayerId: req.userId,
    note: String(note ?? ''),
    requestIp: req.ip,
    userAgent: req.headers['user-agent'],
  });

  return res.status(201).json({
    status: 201,
    count: 1,
    data,
    message: 'Moderator note added',
  });
}

// Default-off until the reviewed migration is applied and staging tests pass.
async function grantCoins(req: ApiRequest, res: Response) {
  if (process.env.ADMIN_LIVE_COIN_GRANTS_ENABLED !== 'true') {
    return res.status(503).json({
      status: 503,
      count: 0,
      data: {},
      message: 'Coin grants are not yet enabled.',
    });
  }

  if (!req.userId) {
    return res.status(401).json({
      status: 401, count: 0, data: {}, message: 'Unauthorized',
    });
  }

  const { playerId } = req.params;
  const { amount, reason, requestId } = req.body ?? {};
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (
    !uuid.test(playerId) ||
    typeof requestId !== 'string' || !uuid.test(requestId) ||
    typeof amount !== 'number' || !Number.isSafeInteger(amount) ||
    amount < 1 || amount > 1000000 ||
    typeof reason !== 'string' || !reason.trim() || reason.length > 2000
  ) {
    return res.status(400).json({
      status: 400, count: 0, data: {},
      message: 'Valid player ID, request ID, coin amount (1-1000000), and reason are required.',
    });
  }
  const data = await grantPlayerCoins({
    targetPlayerId: playerId,
    adminPlayerId: req.userId,
    amount: Number(amount),
    reason: typeof reason === 'string' ? reason : '',
    requestId: typeof requestId === 'string' ? requestId : '',
    requestIp: req.ip,
    userAgent: req.headers['user-agent'],
  });

  return res.status(201).json({
    status: 201,
    count: 1,
    data,
    message: data.duplicate ? 'Coin grant already processed' : 'Coins granted',
  });
}

async function banPlayerAccount(req: ApiRequest, res: Response) {
  const { playerId } = req.params;
  const { reason, notes, expiresAt, banTargets } = req.body;

  if (!req.userId) {
    return res.status(401).json({
      status: 401,
      count: 0,
      data: {},
      message: 'Unauthorized',
    });
  }

  const data = await banPlayer({
    targetPlayerId: playerId,
    adminPlayerId: req.userId,
    reason: String(reason ?? ''),
    notes: notes ? String(notes) : undefined,
    expiresAt: expiresAt ? String(expiresAt) : null,
    requestIp: req.ip,
    userAgent: req.headers['user-agent'],
    banTargets: Array.isArray(banTargets) ? banTargets : undefined,
  });

  return res.status(201).json({
    status: 201,
    count: 1,
    data,
    message: 'Player banned',
  });
}

async function unbanPlayerAccount(req: ApiRequest, res: Response) {
  const { playerId } = req.params;
  const { reason } = req.body;

  if (!req.userId) {
    return res.status(401).json({
      status: 401,
      count: 0,
      data: {},
      message: 'Unauthorized',
    });
  }

  const data = await unbanPlayer({
    targetPlayerId: playerId,
    adminPlayerId: req.userId,
    reason: String(reason ?? ''),
    requestIp: req.ip,
    userAgent: req.headers['user-agent'],
  });

  return res.status(200).json({
    status: 200,
    count: data.length,
    data,
    message: 'Player unbanned',
  });
}

async function playerEntitlements(req: ApiRequest, res: Response) {
  const { playerId } = req.params;

  const data = await getPlayerEntitlements(playerId, {
    includeInactive: true,
  });

  return res.status(200).json({
    status: 200,
    count: data.length,
    data,
    message: 'Player entitlements loaded',
  });
}

async function catalog(req: ApiRequest, res: Response) {
  const data = getCatalogItems();

  return res.status(200).json({
    status: 200,
    count: data.length,
    data,
    message: 'Marketplace catalog loaded',
  });
}

async function previewGrantEntitlement(req: ApiRequest, res: Response) {
  const { playerId } = req.params;
  const { catalogItemId, expiresAt } = req.body;

  const data = await previewAdminGrantEntitlement({
    playerId,
    catalogItemId: String(catalogItemId ?? ''),
    expiresAt: expiresAt ? String(expiresAt) : null,
  });

  return res.status(200).json({
    status: 200,
    count: 1,
    data,
    message: 'Entitlement grant preview loaded',
  });
}

async function grantEntitlement(req: ApiRequest, res: Response) {
  const { playerId } = req.params;
  const { catalogItemId, reason, expiresAt } = req.body;

  if (!req.userId) {
    return res.status(401).json({
      status: 401,
      count: 0,
      data: {},
      message: 'Unauthorized',
    });
  }

  const data = await adminGrantEntitlement({
    playerId,
    adminPlayerId: req.userId,
    catalogItemId: String(catalogItemId ?? ''),
    reason: String(reason ?? ''),
    expiresAt: expiresAt ? String(expiresAt) : null,
    requestIp: req.ip,
    userAgent: req.headers['user-agent'],
  });

  return res.status(201).json({
    status: 201,
    count: 1,
    data,
    message: 'Entitlement granted',
  });
}

async function suspiciousGameplay(req: ApiRequest, res: Response) {
  const data = await getSuspiciousGameplay();

  return res.status(200).json({
    message: 'Suspicious gameplay review queue loaded',
    data,
  });
}

export default {
  me,
  overview,
  analytics,
  registrations,
  subscriptions,
  recentlyActivePlayers,
  playerSearch,
  playerProfile,
  playerLiveGame,
  getPlayerIdentityReport,
  playerNotes,
  createPlayerNote,
  grantCoins,
  banPlayerAccount,
  unbanPlayerAccount,
  playerEntitlements,
  catalog,
  previewGrantEntitlement,
  grantEntitlement,
  suspiciousGameplay,
};
