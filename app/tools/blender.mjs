// npm run blender:build   site -> blender/campus.blend (your Blender edits are kept)
// npm run blender:pull    saved blender/campus.blend -> site
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), dir = path.resolve(app, '../blender'), edits = path.join(app, 'src/blender');
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const blend = path.resolve(arg('file') ?? path.join(dir, 'campus.blend'));
const blender = [process.env.BLENDER, 'D:/Blender/blender.exe', '/Applications/Blender.app/Contents/MacOS/Blender', '/usr/bin/blender'].find((p) => p && fs.existsSync(p));
if (!blender) throw new Error('Blender not found: set the BLENDER environment variable to blender.exe');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'campus-'));
const run = (...a) => {
  const out = execFileSync(blender, ['-b', '--disable-autoexec', '--python-exit-code', '1', ...a], { encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'pipe'] });
  console.log(out.split('\n').filter((l) => /^(BUILT|KEPT|PULLED|SURFACE)/.test(l)).join('\n'));
};

async function build() {
  const { createServer } = await import('vite'), { chromium } = await import('playwright-core');
  const server = await createServer({ root: app, logLevel: 'error', server: { port: 0 } }); await server.listen();
  const br = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11'] }).catch(() => chromium.launch({ channel: 'msedge' }));
  try {
    const p = await br.newPage();
    await p.goto(`http://localhost:${server.httpServer.address().port}/?source`);
    await p.waitForFunction(() => window.__campus, null, { timeout: 60000 });
    const json = await p.evaluate(async () => JSON.stringify((await import('/tools/to-blender.js')).campusData(window.__campus.scene)));
    fs.writeFileSync(path.join(tmp, 'data.json'), json);
  } finally { await br.close(); await server.close(); }
  run(...(fs.existsSync(blend) ? [blend] : ['--factory-startup']), '-P', path.join(dir, 'build.py'), '--', path.join(tmp, 'data.json'), blend);
  console.log(`${blend} (${(fs.statSync(blend).size / 1e6).toFixed(1)} MB). If it is open in Blender, use File > Revert.`);
}

function pull() {
  if (!fs.existsSync(blend)) throw new Error(`${blend} does not exist: run npm run blender:build`);
  const glb = path.join(tmp, 'edits.glb'), rep = path.join(tmp, 'report.json');
  run(blend, '-P', path.join(dir, 'pull.py'), '--', glb, rep);
  const r = JSON.parse(fs.readFileSync(rep, 'utf8')), to = path.join(edits, 'edits.glb');
  if (r.edited.length) fs.copyFileSync(glb, to); else fs.rmSync(to, { force: true });
  const list = (n, a) => `export const ${n} = ${JSON.stringify(a)};\n`;
  fs.writeFileSync(path.join(edits, 'edits.js'), `// Written by \`npm run blender:pull\`. Do not edit by hand.\n${list('EDITED', r.edited)}${list('ADDED', r.new)}${list('DELETED', r.deleted)}`);
  console.log(`edited: ${r.edited.filter((i) => !r.new.includes(i)).join(', ') || '-'}\nadded: ${r.new.join(', ') || '-'}\ndeleted: ${r.deleted.join(', ') || '-'}`);
  for (const [id, n] of Object.entries(r.triangles)) if (n > 60000) console.warn(`! ${id} has ${n} triangles: heavy for phones, aim for less than 60 000`);
  const mb = r.edited.length ? fs.statSync(to).size / 1e6 : 0; if (mb) console.log(`edits.glb: ${mb.toFixed(2)} MB`); if (mb > 8) console.warn('! more than 8 MB: slow to load on phones');
}
try { await { build, pull }[process.argv[2]](); } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
