// Run from repository root; writes SQL to stdout, does not connect to a database.
const fs = require('node:fs');
const path = require('node:path');
const ts = require(path.resolve('wordrama-v2-main/wordrama-v2-main/node_modules/typescript'));
const source = fs.readFileSync('wordrama-v2-main/wordrama-v2-main/src/data/site-updates.ts','utf8');
const js = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
const exportsObject = {};
new Function('exports',js)(exportsObject);
const rows = exportsObject.siteUpdates;
if (!Array.isArray(rows) || rows.length < 4) throw new Error('Existing updates missing');
const q = v => v == null ? 'NULL' : "'"+String(v).replace(/'/g,"''")+"'";
console.log('BEGIN;');
for (const r of rows) {
  console.log('INSERT INTO public._site_update (slug,date,title,summary,category,content,link,status,published_at) VALUES ('+[q(r.slug),q(r.date),q(r.title),q(r.summary),q(r.category),q(JSON.stringify(r.content))+'::jsonb',r.link?q(JSON.stringify(r.link))+'::jsonb':'NULL',q('PUBLISHED'),q(r.date+'T12:00:00Z')].join(',')+') ON CONFLICT (slug) DO NOTHING;');
}
console.log('COMMIT;');
