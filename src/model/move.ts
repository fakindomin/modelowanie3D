/** Moving and turning parts: patches of position, followers, the face to lay down, picking. */
import * as THREE from 'three';
import { bestPose, keepsPose } from '../geom/orient';
import { DEFS, type Params } from '../catalog';
import { buildBodies, worldBox } from '../geom/parts';
import { placeMates } from '../geom/gearMates';
import { placeArmMates } from '../geom/armMates';
import type { Part, PatternRule, Vec3 } from '../types';
import { DEG } from '../lib/math';
import { round, r3, groupBody, bodyBox, assembly, mates } from './bodies';

export function rotationAfter(rotation: Vec3, axis: THREE.Vector3, degrees: number): Vec3 {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rotation.map((r) => r * DEG) as Vec3)));
  q.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, degrees * DEG));
  const e = new THREE.Euler().setFromQuaternion(q);
  return [e.x, e.y, e.z].map((r) => {
    const d = round(r / DEG, 2);
    return Math.abs(d) < 1e-6 ? 0 : d;
  }) as Vec3;
}

export const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];

/** Applies a patch and carries it over to linked copies and pieces of the same fitting. */
export function applyPatch(parts: Part[], id: string, patch: Partial<Part>): Part[] {
  const src = parts.find((p) => p.id === id);
  if (!src) return parts;
  const def = DEFS[src.type];
  let params = patch.params;
  if (params && def.normalize) params = def.normalize(src.params, params);
  const own = { ...src, ...patch, ...(params ? { params } : {}) };
  // Moving a following gear by hand unhooks it from its driver.
  if (src.gearMate && (patch.position || patch.rotation) && !('gearMate' in patch)) own.gearMate = undefined;
  // Same for a pipe (or its hole) moved off its fitting's arm.
  if (src.armOf && (patch.position || patch.rotation) && !('armOf' in patch)) own.armOf = undefined;
  const shareParams = !!params && !!src.link;
  const shareTexture = ('texture' in patch || 'textures' in patch) && !!src.link;
  const shareEdges = 'edges' in patch && !!src.link;
  const sharePose = !!src.rigid && (patch.position !== undefined || patch.rotation !== undefined);
  const follow = src.pattern && patch.position && patch.pattern === undefined ? followers(parts, src, own.position) : null;
  if (follow) own.pattern = follow.get(src.id)!.pattern;
  return placeArmMates(placeMates(parts.map((p) => {
    if (p.id === id) return own;
    let q = p;
    if (shareParams && p.link === src.link) {
      const next: Params = { ...params! };
      if (p.params.piece !== undefined) next.piece = p.params.piece;
      q = { ...q, params: next };
    }
    if (shareTexture && p.link === src.link) q = { ...q, texture: own.texture, textures: own.textures };
    if (shareEdges && p.link === src.link) q = { ...q, edges: patch.edges };
    if (sharePose && p.rigid === src.rigid) q = { ...q, position: own.position, rotation: own.rotation };
    const f = follow?.get(p.id);
    if (f) q = { ...q, position: f.position, pattern: f.pattern };
    return q;
  })));
}

/** New positions of every member of `src`'s pattern after `src` moves to `to` (rule kept). */
function followers(parts: Part[], src: Part, to: Vec3): Map<string, { position: Vec3; pattern: PatternRule }> {
  const r = src.pattern!;
  const cx = src.position[0] + r.c[0], cy = src.position[1] + r.c[1];
  const out = new Map<string, { position: Vec3; pattern: PatternRule }>();
  const d: Vec3 = [to[0] - src.position[0], to[1] - src.position[1], to[2] - src.position[2]];
  const R = Math.hypot(to[0] - cx, to[1] - cy);
  const a0 = Math.atan2(to[1] - cy, to[0] - cx) - (r.i * 2 * Math.PI) / r.n;
  const ux = (to[0] - cx) * r.s[0], uy = (to[1] - cy) * r.s[1];
  for (const p of parts) {
    const q = p.pattern;
    if (!q || q.id !== r.id) continue;
    let pos: Vec3;
    if (p.id === src.id) pos = to;
    else if (r.kind === 'linear') pos = [p.position[0] + d[0], p.position[1] + d[1], p.position[2] + d[2]];
    else if (r.kind === 'circle') {
      const a = a0 + (q.i * 2 * Math.PI) / q.n;
      pos = [cx + R * Math.cos(a), cy + R * Math.sin(a), to[2]];
    } else pos = [cx + q.s[0] * ux, cy + q.s[1] * uy, to[2]];
    pos = r3(pos);
    out.set(p.id, { position: pos, pattern: { ...q, c: [round(cx - pos[0]), round(cy - pos[1])] } });
  }
  return out;
}

/** Turns a body (and what is tied to it) about its centre, keeping its lowest point where it was. */
export function turnBody(parts: Part[], body: number, axis: 0 | 1 | 2, degrees: number): Part[] {
  const ids = new Set(assembly(parts, body).map((p) => p.id));
  const box = bodyBox(parts, body);
  if (box.isEmpty()) return parts;
  const c = box.getCenter(new THREE.Vector3());
  const q = new THREE.Quaternion().setFromAxisAngle(AXES[axis], degrees * DEG);
  let next = parts.map((p) => {
    if (!ids.has(p.id)) return p;
    const pos = new THREE.Vector3(...p.position).sub(c).applyQuaternion(q).add(c);
    // Mirror signs and angles no longer match after a turn, so the pattern rule is dropped (the link stays).
    return { ...p, position: r3(pos.toArray() as Vec3), rotation: rotationAfter(p.rotation, AXES[axis], degrees), pattern: undefined };
  });
  const dz = box.min.z - bodyBox(next, body).min.z;
  next = next.map((p) => (ids.has(p.id) ? { ...p, position: r3([p.position[0], p.position[1], p.position[2] + dz]) } : p));
  return next;
}

/**
 * The turn that makes the finished body print with the least support (then the largest face down),
 * or null when the way it stands now is as good.
 */
export function bestFaceDown(parts: Part[], body: number): [0 | 1 | 2, number] | null {
  if (parts.some((p) => p.body === body && (p.bend?.on || p.xform))) return null;
  if (keepsPose(parts.filter((p) => p.body === body && !p.hole))) return null;
  const [res] = buildBodies(parts, [body]);
  if (!res) return null;
  // Least support first, then the largest face on the bed (see geom/orient).
  const best = bestPose(res.manifold);
  res.geometry.dispose();
  res.manifold.delete();
  return best ? best.turn : null;
}

export interface PickItem {
  ids: string[];
  box: THREE.Box3;
}

/** What moves when one pick is aligned: a part with its fitting, or a whole body with what it carries. */
export function pickItem(parts: Part[], id: string): PickItem | null {
  const gb = groupBody(id);
  if (gb !== null) {
    const group = assembly(parts, gb);
    if (!group.length) return null;
    const box = new THREE.Box3();
    group.filter((p) => !p.hole).forEach((p) => box.union(worldBox(p)));
    return { ids: group.map((p) => p.id), box };
  }
  const p = parts.find((x) => x.id === id);
  if (!p) return null;
  const group = mates(parts, p);
  const box = new THREE.Box3();
  group.forEach((x) => box.union(worldBox(x)));
  return { ids: group.map((x) => x.id), box };
}

export function movedBy(parts: Part[], shift: Map<string, number>, axis: 0 | 1 | 2): Part[] {
  return parts.map((p) => {
    const d = shift.get(p.id);
    if (!d || p.locked) return p;
    const position = [...p.position] as Vec3;
    position[axis] = round(position[axis] + d);
    return { ...p, position, pattern: undefined };
  });
}
