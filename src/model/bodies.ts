/** Bodies of a project: which parts print as one piece, their boxes, locks and where a new part goes. */
import * as THREE from 'three';
import { buildBodies, worldBox, worldManifold } from '../geom/parts';
import { finishing } from '../geom/modify';
import type { Part, Vec3 } from '../types';

export const uid = () => Math.random().toString(36).slice(2, 10);

export const round = (v: number, d = 3) => Math.round(v * 10 ** d) / 10 ** d;

export const r3 = (v: Vec3): Vec3 => [round(v[0]), round(v[1]), round(v[2])];

export const groupId = (body: number) => `g:${body}`;

export const groupBody = (id: string | null) => (id && id.startsWith('g:') ? Number(id.slice(2)) : null);

export function nextBody(parts: Part[]) {
  return parts.reduce((m, p) => Math.max(m, p.body), 0) + 1;
}

/** A locked part (or a body with a locked member) stays put: no dragging, keys, gizmo or delete. */
export function isLocked(parts: Part[], id: string | null) {
  if (!id) return false;
  const gb = groupBody(id);
  if (gb !== null) return parts.some((p) => p.body === gb && p.locked);
  const p = parts.find((x) => x.id === id);
  return !!p && mates(parts, p).some((x) => x.locked);
}

/** Shown as the finished piece: merged by the user, or bent (bending needs the finished solid). */
export function isMerged(parts: Part[], body: number) {
  return parts.some((p) => p.body === body && !p.hole && (p.merged || finishing(p)));
}

export function overlaps(a: THREE.Box3, b: THREE.Box3, eps = 0.01) {
  return a.min.x < b.max.x - eps && a.max.x > b.min.x + eps && a.min.y < b.max.y - eps && a.max.y > b.min.y + eps && a.min.z < b.max.z - eps && a.max.z > b.min.z + eps;
}

export function volume(b: THREE.Box3) {
  const s = b.getSize(new THREE.Vector3());
  return Math.max(s.x, 0) * Math.max(s.y, 0) * Math.max(s.z, 0);
}

/** World box of a body's solids (or every member when it has none). */
export function bodyBox(parts: Part[], body: number, exclude?: string) {
  const b = new THREE.Box3();
  const members = parts.filter((p) => p.body === body && p.id !== exclude);
  const solids = members.filter((p) => !p.hole);
  (solids.length ? solids : members).forEach((p) => b.union(worldBox(p)));
  return b;
}

/**
 * Every part that moves with a body: the body itself plus bodies tied to it by a fitting
 * (a hinge holds the box and its lid together).
 */
export function assembly(parts: Part[], body: number): Part[] {
  const bodies = new Set([body]);
  for (let grew = true; grew; ) {
    grew = false;
    const rigids = new Set(parts.filter((p) => bodies.has(p.body) && p.rigid).map((p) => p.rigid));
    for (const p of parts)
      if (p.rigid && rigids.has(p.rigid) && !bodies.has(p.body)) {
        bodies.add(p.body);
        grew = true;
      }
  }
  return parts.filter((p) => bodies.has(p.body));
}

/** Parts that move with this one (pieces of one fitting). */
export function mates(parts: Part[], part: Part) {
  return part.rigid ? parts.filter((p) => p.rigid === part.rigid) : [part];
}

function boxOf(m: { boundingBox(): { min: number[]; max: number[] } }) {
  const b = m.boundingBox();
  return new THREE.Box3(new THREE.Vector3(...b.min), new THREE.Vector3(...b.max));
}

/** Extent of a body as printed (holes cut), not just of its solids. */
export function finishedBox(parts: Part[], body: number) {
  const [res] = buildBodies(parts, [body]);
  if (!res) return new THREE.Box3();
  const b = boxOf(res.manifold);
  res.geometry.dispose();
  res.manifold.delete();
  return b;
}

/**
 * Body a moved solid now stands in, when it left its own: it touches nothing of its own body and
 * sits inside (or cuts into) another body's solids. Null when it should stay where it is.
 */
export function hostBody(parts: Part[], part: Part): number | null {
  const pb = worldBox(part);
  const near = pb.clone().expandByScalar(0.05);
  if (parts.some((q) => q.body === part.body && q.id !== part.id && !q.hole && worldBox(q).intersectsBox(near))) return null;
  let best: number | null = null;
  let bestVol = 0;
  for (const q of parts) {
    if (q.hole || q.body === part.body || q.id === part.id || q.type === 'figurine') continue;
    const qb = worldBox(q);
    const inside = qb.clone().expandByScalar(0.05).containsBox(pb);
    const inter = qb.clone().intersect(pb);
    if (inter.isEmpty()) continue;
    let cuts = false;
    if (!inside) {
      const a = worldManifold(part), b = worldManifold(q);
      const i = a.intersect(b);
      cuts = i.volume() > 0.5;
      [a, b, i].forEach((m) => m.delete());
    }
    if ((inside || cuts) && volume(inter) > bestVol) {
      bestVol = volume(inter);
      best = q.body;
    }
  }
  return best;
}

/** Is the part standing in a corner of its body (a column or pocket that could be copied to the other corners)? */
export function inCorner(parts: Part[], part: Part): boolean {
  if (part.pattern || part.rigid || part.type === 'figurine') return false;
  const host = bodyBox(parts, part.body, part.id);
  if (host.isEmpty()) return false;
  const pb = worldBox(part);
  const W = host.max.x - host.min.x, D = host.max.y - host.min.y;
  const s = pb.getSize(new THREE.Vector3());
  if (s.x > 0.4 * W || s.y > 0.4 * D) return false;
  const c = pb.getCenter(new THREE.Vector3());
  const ex = Math.min(c.x - host.min.x, host.max.x - c.x), ey = Math.min(c.y - host.min.y, host.max.y - c.y);
  return ex >= 0 && ey >= 0 && ex < Math.max(8, 0.15 * W) && ey < Math.max(8, 0.15 * D);
}

/** Body (other than `exclude`) whose solids overlap the given part the most, or null. */
/** Biggest solid of a body (the box a connector sits in), skipping the given ids. */
export function largestSolid(parts: Part[], body: number, skip?: Set<string>): Part | undefined {
  let best: Part | undefined;
  let bestVol = -1;
  for (const p of parts) {
    if (p.body !== body || p.hole || skip?.has(p.id)) continue;
    const v = volume(worldBox(p));
    if (v > bestVol) {
      bestVol = v;
      best = p;
    }
  }
  return best;
}

export function bestBodyFor(part: Part, parts: Part[], exclude: number | null): number | null {
  const hb = worldBox(part);
  let best: number | null = null;
  let bestVol = 0;
  for (const p of parts) {
    if (p.hole || p.id === part.id || p.body === exclude) continue;
    const inter = worldBox(p).intersect(hb);
    if (inter.isEmpty()) continue;
    const v = volume(inter);
    if (v > bestVol) {
      bestVol = v;
      best = p.body;
    }
  }
  return best;
}
