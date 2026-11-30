/** The printer bed: its size and keeping bodies on it. */
import { printable } from '../simple';
import * as THREE from 'three';
import { DEFS, paramsOf } from '../catalog';
import type { Part, Vec3 } from '../types';
import { KEYS, readText, readJSON } from '../lib/storage';
import { r3, bodyBox } from './bodies';
import { applyPatch } from './move';
import { syncLids } from './sync';

/** Whether a printed body fits the bed (a 90° turn on the bed is allowed). */
function fitsBed(parts: Part[], body: number, bed: Vec3): boolean {
  const b = bodyBox(parts, body);
  if (b.isEmpty()) return true;
  const [x, y, z] = b.getSize(new THREE.Vector3()).toArray();
  const e = 0.01;
  return z <= bed[2] + e && ((x <= bed[0] + e && y <= bed[1] + e) || (x <= bed[1] + e && y <= bed[0] + e));
}

/** How far (0..1) a body may go from box a to box b and still lie on the bed, the size taken as linear. */
function fitShare(a: THREE.Box3, b: THREE.Box3, bed: Vec3): number {
  const s0 = a.getSize(new THREE.Vector3()).toArray(), s1 = b.getSize(new THREE.Vector3()).toArray();
  const share = (lim: Vec3) => Math.min(...[0, 1, 2].map((i) => (s1[i] <= lim[i] + 0.01 ? 1 : s1[i] <= s0[i] ? 0 : Math.max(0, (lim[i] - s0[i]) / (s1[i] - s0[i])))));
  return Math.max(share(bed), share([bed[1], bed[0], bed[2]]));
}

/**
 * The printer's bed is the limit of every printed part: a size change that would make a part that fit too big
 * stops at the largest value that still fits. Gives the patch to apply and whether it was cut.
 */
export function clampToBed(before: Part[], id: string, patch: Partial<Part>, printer: string, bed: Vec3): { patch: Partial<Part>; cut: boolean } {
  if (printer === 'none' || !patch.params) return { patch, cut: false };
  const src = before.find((p) => p.id === id);
  if (!src) return { patch, cut: false };
  const after = (pp: Partial<Part>) => syncLids(before, applyPatch(before, id, pp));
  const next = after(patch);
  const bodies = [...new Set(printable(next).map((p) => p.body))];
  const bad = bodies.filter((b) => !fitsBed(next, b, bed) && fitsBed(before, b, bed));
  if (!bad.length) return { patch, cut: false };
  const defs = DEFS[src.type] ? paramsOf(DEFS[src.type], src.params) : [];
  const keys = Object.keys(patch.params).filter((k) => typeof patch.params![k] === 'number' && typeof src.params[k] === 'number' && patch.params![k] !== src.params[k]);
  if (!keys.length) return { patch: { ...patch, params: src.params }, cut: true };
  const at = (t: number): Partial<Part> => {
    const params = { ...patch.params! };
    for (const k of keys) {
      const v0 = src.params[k] as number, v1 = patch.params![k] as number;
      const d = defs.find((x) => x.key === k);
      const st = d && d.type === 'number' ? (d.step ?? 1) : 1;
      const q = Number.isInteger(st) && st >= 1 ? 1 : 10;
      const v = v0 + (v1 - v0) * t;
      params[k] = (v1 > v0 ? Math.floor(v * q + 1e-6) : Math.ceil(v * q - 1e-6)) / q;
    }
    return { ...patch, params };
  };
  let t = Math.min(...bad.map((b) => fitShare(bodyBox(before, b), bodyBox(next, b), bed)));
  for (let i = 0; i < 6 && t > 0; i++) {
    const pp = at(t);
    const n = after(pp);
    if (bad.every((b) => fitsBed(n, b, bed))) return { patch: pp, cut: true };
    t = Math.max(0, t - 0.02 * (i + 1));
  }
  return { patch: at(0), cut: true };
}

/**
 * Parts are not moved by hand any more, so when a body grows or shrinks, the bodies standing beside it
 * (a lid laid next to its box) move with its side and keep their gap. Bodies inside or overlapping it stay.
 */
export function keepApart(before: Part[], after: Part[], changed: string): Part[] {
  const ids = [...new Set(after.map((p) => p.body))];
  const box0 = new Map(ids.map((b) => [b, bodyBox(before, b)]));
  const box1 = new Map(ids.map((b) => [b, bodyBox(after, b)]));
  const shift = new Map<number, [number, number]>();
  const cBody = after.find((p) => p.id === changed)?.body;
  for (const c of ids) {
    if (c !== cBody) continue;
    const a = box0.get(c)!, z = box1.get(c)!;
    if (a.isEmpty() || z.isEmpty()) continue;
    for (const ax of [0, 1] as const) {
      const dMax = z.max.getComponent(ax) - a.max.getComponent(ax), dMin = z.min.getComponent(ax) - a.min.getComponent(ax);
      if (Math.abs(dMax) < 1e-6 && Math.abs(dMin) < 1e-6) continue;
      for (const o of ids) {
        if (o === c) continue;
        const ob = box0.get(o)!;
        if (ob.isEmpty()) continue;
        let d = 0;
        if (ob.min.getComponent(ax) >= a.max.getComponent(ax) - 0.01) d = dMax;
        else if (ob.max.getComponent(ax) <= a.min.getComponent(ax) + 0.01) d = dMin;
        if (!d) continue;
        const s = shift.get(o) ?? [0, 0];
        s[ax] += d;
        shift.set(o, s);
      }
    }
  }
  if (!shift.size) return after;
  return after.map((p) => {
    const s = shift.get(p.body);
    return s ? { ...p, position: r3([p.position[0] + s[0], p.position[1] + s[1], p.position[2]]) } : p;
  });
}

export function loadPrinter(): string {
  return readText(KEYS.printer) ?? (readText(KEYS.bed) ? 'own' : 'p1s');
}

export function loadBed(): Vec3 {
  const v = readJSON<unknown>(KEYS.bed, null);
  if (Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'number' && x > 0)) return v as Vec3;
  return [256, 256, 256];
}
