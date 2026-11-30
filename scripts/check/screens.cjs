// Screenshots of the start page and the editor with a few models, for comparing two builds pixel by pixel.
// Run: node scripts/check/screens.cjs <built dist folder> <output folder>  (start/kreatory animate, so they differ run to run).
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
function serve(dir, port) {
  return new Promise((ok) => http.createServer((q, r) => {
    let f = path.join(dir, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html';
    if (!fs.existsSync(f)) f = path.join(dir, 'index.html');
    const ext = path.extname(f); r.setHeader('content-type', { '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.html': 'text/html', '.svg': 'image/svg+xml', '.json': 'application/json' }[ext] || 'application/octet-stream');
    fs.createReadStream(f).pipe(r);
  }).listen(port, ok));
}
const BASE = JSON.parse(fs.readFileSync(path.join(__dirname, 'geom-base.json'), 'utf8'));
const defs = (type) => Object.fromEntries(BASE[`part:${type}`].form.fields.map((f) => [f.key, f.def]));
const part = (id, type, x, body) => ({ id, type, name: type, params: defs(type), position: [x, 0, 0], rotation: [0, 0, 0], color: '#b3b6aa', hole: false, body });
const PROJECTS = {
  pudelko: [part('a', 'pudelko', 0, 1)],
  mix: [part('a', 'gear', -80, 1), part('b', 'hookRail', 60, 2), part('c', 'petBowl', -10, 3)],
  jar: [part('a', 'stackBin', 0, 1)],
};
(async () => {
  const [dir, out] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const port = 4500 + Math.floor(Math.random() * 400);
  await serve(dir, port);
  const b = await chromium.launch();
  const shots = [];
  for (const v of ['start', 'projekty', 'kreatory', 'jak', 'faq']) shots.push([v, `#${v}`, null, { width: 1400, height: 900 }]);
  for (const [k, parts] of Object.entries(PROJECTS)) shots.push([`ed-${k}`, '#edytor', parts, { width: 1400, height: 900 }]);
  shots.push(['ed-phone', '#edytor', PROJECTS.pudelko, { width: 390, height: 844 }]);
  for (const [name, hash, parts, vp] of shots) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1 });
    await ctx.addInitScript((p) => { localStorage.clear(); if (p) localStorage.setItem('modelowanie3d.project', JSON.stringify({ version: 2, tech: p, fig: [] })); }, parts);
    const pg = await ctx.newPage();
    await pg.goto(`http://localhost:${port}/${hash}`);
    await pg.waitForTimeout(parts ? 6000 : 2500);
    if (parts) { await pg.mouse.click(vp.width / 2, vp.height - 40); await pg.keyboard.press('f'); await pg.waitForTimeout(2500); }
    await pg.screenshot({ path: `${out}/${name}.png` });
    await ctx.close();
  }
  await b.close(); process.exit(0);
})();
