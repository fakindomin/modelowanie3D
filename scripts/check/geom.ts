// Fingerprint of everything a refactor must not change: every part type built in many variants (volume, area,
// box, triangles), its size fields as the panel sees them (keys, labels, limits, groups), its moving elements,
// places, end letters and print pose, and every wizard's plan with its default answers.
// Run: npm run check:geom -- save   (writes scripts/check/geom-base.json)
//      npm run check:geom           (compares with it and lists every difference)
// A type list after the command limits the run: npm run check:geom -- save gear,rack
import * as THREE from 'three';
import { readFileSync, writeFileSync, existsSync, mkdtempSync } from 'fs';
import { execFile } from 'child_process';
import { cpus } from 'os';
import { tmpdir } from 'os';
import { initManifold } from '../../src/geom/manifold';
import { DEFS, paramsOf, defaultParams } from '../../src/catalog';
import { groupFields } from '../../src/ui/paramGroups';
import { WIZARDS } from '../../src/wizards';
import { opOff } from '../../src/ui/ops';
import { keepsPose } from '../../src/geom/orient';
import { PROJECT_ITEMS } from '../../src/projects';

const BASE = new URL('./geom-base.json', import.meta.url).pathname;
const r = (v: number) => (Number.isFinite(v) ? Math.round(v * 1000) / 1000 : String(v));
const rv = (v: number[]) => v.map(r);

/** Defaults, then each bool flipped and each select option, as the parts check does. */
function variants(def: any) {
  const base: any = defaultParams(def);
  const out: any[] = [base];
  for (const d of def.params) {
    if (d.type === 'bool') out.push({ ...base, [d.key]: !d.def });
    if (d.type === 'select') for (const o of d.options) if (o.value !== d.def) out.push({ ...base, [d.key]: o.value });
    if (d.type === 'number' && d.max !== d.min) out.push({ ...base, [d.key]: d.min + (d.max - d.min) * 0.3 });
  }
  return out.slice(0, 60);
}

function solid(m: any) {
  if (!m) return null;
  const b = m.boundingBox();
  const mesh = m.getMesh();
  return { vol: r(m.volume()), area: r(m.surfaceArea()), min: rv(b.min), max: rv(b.max), tri: mesh.numTri };
}

function fieldsOf(def: any, p: any) {
  const all = paramsOf(def, p);
  const vis = all.filter((f: any) => !f.show || f.show(p));
  const groups = groupFields(vis);
  return {
    fields: all.map((f: any) => {
      const { show, ...rest } = f;
      return { ...rest, visible: !show || !!show(p) };
    }),
    groups: groups?.map((g) => [g.name, g.subs.map((s) => [s.name, s.fields.map((f) => f.key)])]) ?? null,
  };
}

function safe<T>(f: () => T): T | string {
  try {
    return f();
  } catch (e: any) {
    return `ERR ${e?.message ?? e}`;
  }
}

function strip(v: any): any {
  if (v === undefined) return null;
  // Keys sorted: the same field written in another order is the same field.
  const sort = (x: any): any =>
    Array.isArray(x) ? x.map(sort) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sort(x[k])])) : x;
  return sort(JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === 'number' ? r(x) : typeof x === 'function' ? 'fn' : x))));
}

(async () => {
  await initManifold();
  const args = process.argv.slice(2);
  // Child run: one chunk of types into a file (WASM memory fills up after a few hundred builds in one process).
  if (args[0] === '--chunk') {
    writeFileSync(args[2], JSON.stringify(collect(args[1] === '-' ? [] : args[1].split(','), args[3] === 'wiz')));
    return;
  }
  const save = args[0] === 'save';
  const only = (save ? args[1] : args[0])?.split(',') ?? null;
  const types = only ?? Object.keys(DEFS);
  const dir = mkdtempSync(tmpdir() + '/geom-');
  const out: Record<string, any> = {};
  const jobs: [string, string][] = [];
  for (let i = 0; i < types.length; i += 6) jobs.push([types.slice(i, i + 6).join(','), `${dir}/${i}.json`]);
  if (!only) jobs.push(['-', `${dir}/w.json`]);
  // Several node processes at once, one per core.
  const run = (j: [string, string]) =>
    new Promise<void>((ok, fail) =>
      execFile(process.execPath, [process.argv[1], '--chunk', j[0], j[1], j[0] === '-' ? 'wiz' : ''], { maxBuffer: 1 << 26 }, (e, _o, err) => (e ? fail(new Error(err || String(e))) : ok())),
    );
  let next = 0;
  await Promise.all(Array.from({ length: Math.max(1, cpus().length) }, async () => {
    while (next < jobs.length) await run(jobs[next++]);
  }));
  for (const [, f] of jobs) Object.assign(out, JSON.parse(readFileSync(f, 'utf8')));
  report(out, save, only);
})();

function collect(types: string[], wiz: boolean) {
  const out: Record<string, any> = {};
  for (const type of types) {
    const def = (DEFS as Record<string, any>)[type];
    const p0 = defaultParams(def);
    const rec: any = { label: def.label, category: def.category, hole: def.hole, hidden: !!def.hidden, description: def.description };
    rec.pieces = def.pieces ?? null;
    rec.form = safe(() => strip(fieldsOf(def, p0)));
    rec.notes = safe(() => def.notes?.(p0) ?? null);
    rec.printTurn = safe(() => def.printTurn?.(p0) ?? null);
    rec.motions = safe(() => strip(def.motions?.(p0) ?? null));
    rec.zones = safe(() => strip((def.zones?.(p0) ?? null)?.map((z: any) => ({ ...z, solid: z.solid ? solid(z.solid()) : null }))));
    rec.builds = variants(def).map((p) =>
      safe(() => {
        const m = def.build(p);
        const s = solid(m);
        const marks = def.endMarks && m ? strip(def.endMarks(p, new THREE.Box3(new THREE.Vector3(...m.boundingBox().min), new THREE.Vector3(...m.boundingBox().max)))) : null;
        return { ...s, marks };
      }),
    );
    out[`part:${type}`] = rec;
  }
  if (wiz) {
    // What the definitions say about a model beyond its shape: options shown, print pose kept, search words.
    const OPS = ['magnets', 'bend', 'shell', 'infill', 'xform', 'split', 'pattern', 'edges', 'texture'] as const;
    for (const type of Object.keys(DEFS)) {
      const part: any = { type, hole: false, params: {} };
      out[`meta:${type}`] = { ops: OPS.map((o) => opOff(part, o)?.why ?? null), keep: keepsPose([{ type }]) };
    }
    out['meta:items'] = PROJECT_ITEMS.map((i) => [i.label, i.words ?? '']);
    out['meta:wizards'] = Object.keys(WIZARDS).map((id) => [id, WIZARDS[id].tags ?? '']);
  }
  if (wiz)
    for (const [id, w] of Object.entries(WIZARDS)) {
      const v = w.defaults;
      const plan = safe(() => w.plan(v));
      const ok = typeof plan === 'object' ? plan : null;
      out[`wiz:${id}`] = strip({
        label: w.label,
        desc: w.desc,
        steps: w.steps.map((s) => ({ ...s, fields: safe(() => s.fields(v, ok)) })),
        plan: ok ? { ...ok, parts: ok.parts?.map((p) => ({ ...p, id: 'x', wiz: p.wiz ? { ...p.wiz, run: 'x' } : undefined })) } : plan,
      });
    }
  return out;
}

function report(out: Record<string, any>, save: boolean, only: string[] | null) {
  const json = JSON.stringify(out);
  if (save) {
    const prev = existsSync(BASE) && only ? JSON.parse(readFileSync(BASE, 'utf8')) : {};
    writeFileSync(BASE, JSON.stringify({ ...prev, ...out }));
    console.log('saved', Object.keys(out).length, 'entries');
    return;
  }
  const base = JSON.parse(readFileSync(BASE, 'utf8'));
  const now = JSON.parse(json);
  let bad = 0;
  for (const k of Object.keys({ ...(only ? now : base), ...now })) {
    const a = JSON.stringify(base[k]), b = JSON.stringify(now[k]);
    if (a !== b) {
      bad++;
      let i = 0;
      while (i < Math.min(a?.length ?? 0, b?.length ?? 0) && a[i] === b[i]) i++;
      console.log(`DIFF ${k}\n  was: …${a?.slice(Math.max(0, i - 80), i + 120)}\n  now: …${b?.slice(Math.max(0, i - 80), i + 120)}`);
    }
  }
  console.log(bad ? `${bad} differences` : `no differences (${Object.keys(now).length} entries)`);
  if (bad) process.exitCode = 1;
}
