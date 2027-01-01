import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { db } from '../../models/index.js';
import { ApiRequest } from '../../types/auth.types.js';
import { requireAdminPermission } from '../../middleware/adminAuth.js';

const table = '_site_update';
const fields = 'slug,date,title,summary,category,content,link,seo_title,seo_description,updated_at';
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => {
  const d = new Date(v + 'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === v;
});
const safeLink = z.string().max(2048).refine(v => /^\/(?![\/\\])[^\\\s]*$/.test(v) || /^https:\/\/[^\s\\]+$/i.test(v));
const input = z.object({
  slug: z.string().max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  date: day,
  title: z.string().trim().min(1).max(200),
  summary: z.string().trim().min(1).max(1000),
  category: z.enum(['NEW_FEATURE','IMPROVEMENT','BUG_FIX','ANNOUNCEMENT']),
  content: z.array(z.string().trim().min(1).max(10000)).min(1).max(50),
  link: z.object({ label: z.string().trim().min(1).max(100), href: safeLink }).nullable(),
  seo_title: z.string().trim().max(200).nullable(),
  seo_description: z.string().trim().max(500).nullable(),
  status: z.enum(['DRAFT','PUBLISHED','ARCHIVED']),
}).strict();
const revision = z.number().int().positive();
const uuid = z.string().uuid();
function fail(res: Response, status: number, message: string) {
  return res.status(status).json({status, message});
}
function respond(res: Response, data: unknown, status = 200) {
  return res.status(status).json({status, data});
}
function dbError(res: Response, error: {code?: string; message?: string}) {
  console.error('[siteUpdates]', error);
  return fail(res, error.code === '23505' ? 409 : 500, error.code === '23505' ? 'Slug already exists.' : 'Unable to save or load site updates.');
}
export async function publishedSiteUpdates(_req: Request, res: Response) {
  res.setHeader('Cache-Control', 'no-store');
  const {data,error} = await db.from(table).select(fields).eq('status','PUBLISHED').order('date',{ascending:false}).order('published_at',{ascending:false,nullsFirst:false}).order('slug');
  if (error) { res.setHeader('Cache-Control','no-store'); return dbError(res,error); }
  return respond(res,data ?? []);
}
export const siteUpdatesAdminRouter = Router();
siteUpdatesAdminRouter.use((_req,res,next) => { res.setHeader('Cache-Control','private, no-store'); next(); });
siteUpdatesAdminRouter.get('/', requireAdminPermission('content:read'), async (_req,res) => {
  const {data,error} = await db.from(table).select('*').order('date',{ascending:false}).order('published_at',{ascending:false,nullsFirst:false}).order('slug');
  return error ? dbError(res,error) : respond(res,data ?? []);
});
siteUpdatesAdminRouter.post('/', requireAdminPermission('content:write'), async (req: ApiRequest,res) => {
  const parsed = input.safeParse(req.body);
  if (!parsed.success || !req.userId) return fail(res,400,'Invalid update fields.');
  if (parsed.data.status === 'ARCHIVED') return fail(res,400,'Create a draft or published update first.');
  const {data,error} = await db.from(table).insert({...parsed.data,created_by:req.userId,updated_by:req.userId}).select('*').single();
  return error ? dbError(res,error) : respond(res,data,201);
});
siteUpdatesAdminRouter.put('/:id', requireAdminPermission('content:write'), async (req: ApiRequest,res) => {
  const parsed = input.extend({revision}).safeParse(req.body);
  if (!parsed.success || !uuid.safeParse(req.params.id).success || !req.userId) return fail(res,400,'Invalid update fields.');
  const {revision: expected,...changes} = parsed.data;
  const {data: prior,error: readError} = await db.from(table).select('*').eq('id',req.params.id).maybeSingle();
  if (readError) return dbError(res,readError);
  if (!prior) return fail(res,404,'Update not found.');
  if (prior.revision !== expected) return fail(res,409,'Update changed. Reload before saving.');
  if (prior.published_at && (prior.slug !== changes.slug || prior.date.slice(0,4) !== changes.date.slice(0,4))) return fail(res,400,'Published URL cannot change.');
  const {data,error} = await db.from(table).update({...changes,updated_by:req.userId}).eq('id',req.params.id).eq('revision',expected).select('*').maybeSingle();
  if (error) return dbError(res,error);
  return data ? respond(res,data) : fail(res,409,'Update changed. Reload before saving.');
});
siteUpdatesAdminRouter.delete('/:id', requireAdminPermission('content:write'), async (req: ApiRequest,res) => {
  const rev = revision.safeParse(req.body?.revision);
  if (!rev.success || !uuid.safeParse(req.params.id).success) return fail(res,400,'Invalid update ID or revision.');
  const {data,error} = await db.from(table).delete().eq('id',req.params.id).eq('revision',rev.data).eq('status','DRAFT').is('published_at',null).select('id').maybeSingle();
  if (error) return dbError(res,error);
  return data ? respond(res,data) : fail(res,409,'Only never-published drafts may be deleted; reload and try again.');
});
