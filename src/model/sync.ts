/** Keeping related parts in step after an edit: lids follow their box, hinge halves, figurines, missing pieces, holes. */
import { DEFS, slideGroove, type Params } from '../catalog';
import { worldBox } from '../geom/parts';
import { figurine, FIG_MODELS } from '../parts/figurine';
import type { Part, Vec3 } from '../types';
import { BOX_HINGE_LIFT } from '../parts/joints';
import { gasketDims, isJar } from '../parts/jar';
import { PALETTE, FIG_PALETTE } from '../lib/colors';
import { uid, round, r3, nextBody, overlaps, bestBodyFor } from './bodies';

export function sanitize(parts: unknown): Part[] {
  return addMissingPieces(Array.isArray(parts) ? (parts as Part[]).filter((x) => x && DEFS[x.type]) : []);
}

/** A model saved before it got a new printed piece (the accessory box's tamper) gets that piece on opening. */
function addMissingPieces(parts: Part[]): Part[] {
  let next = parts;
  const sets = new Map<string, Part[]>();
  for (const p of parts) if (p.rigid && p.type !== 'figurine' && DEFS[p.type].pieces?.every((q) => q.body === 'new' && !q.hole)) sets.set(p.rigid, [...(sets.get(p.rigid) ?? []), p]);
  for (const group of sets.values()) {
    const def = DEFS[group[0].type];
    const have = new Set(group.map((p) => String(p.params.piece)));
    const base = group[0].name.replace(/:[^:]*$/, '');
    for (const piece of def.pieces!.filter((q) => !have.has(q.value)))
      next = [...next, { ...group[0], id: uid(), name: `${base}: ${piece.label}`, params: { ...group[0].params, piece: piece.value }, body: nextBody(next), color: PALETTE[(next.length + 1) % PALETTE.length], merged: false, texture: undefined, textures: undefined, noPrint: undefined, hidden: undefined }];
  }
  return next;
}

/** Keeps each figurine's set of piece parts in step with its sliders (e.g. detachable ears add pieces). */
export function syncFigurines(parts: Part[]): Part[] {
  const groups = new Map<string, Part[]>();
  for (const p of parts) if (p.type === 'figurine' && p.rigid) groups.set(p.rigid, [...(groups.get(p.rigid) ?? []), p]);
  let next = parts;
  for (const [rigid, group] of groups) {
    let fig;
    try {
      fig = figurine(group[0].params);
    } catch {
      continue;
    }
    const n = fig.pieces.length;
    const model = FIG_MODELS[String(group[0].params.model)]?.n ?? 'Figurka';
    const num = /(\d+)\s*:/.exec(group[0].name)?.[1] ?? '1';
    const base = `${model} ${num}`;
    const nameOf = (i: number) => `${base}: ${fig.pieces[i].name}`;
    const have = new Set(group.map((p) => Number(p.params.piece)));
    const extra = new Set(group.filter((p) => Number(p.params.piece) >= n).map((p) => p.id));
    const missing = Array.from({ length: n }, (_, i) => i).filter((i) => !have.has(i));
    const renamed = group.some((p) => Number(p.params.piece) < n && p.name !== nameOf(Number(p.params.piece)));
    if (!extra.size && !missing.length && !renamed) continue;
    next = next.filter((p) => !extra.has(p.id)).map((p) => (p.rigid === rigid && !extra.has(p.id) ? { ...p, name: nameOf(Number(p.params.piece)) } : p));
    for (const i of missing) {
      next = [
        ...next,
        { ...group[0], id: uid(), params: { ...group[0].params, piece: i }, body: nextBody(next), name: nameOf(i), color: FIG_PALETTE[(i + 1) % FIG_PALETTE.length], merged: false, texture: undefined },
      ];
    }
  }
  return next;
}

/** Parameters a lid needs to fit its box: size, wall, shape and slots for the dividers (a sliding lid: the groove). */
export function lidParams(box: Part, lid: Part): Params {
  if (lid.type === 'slab') {
    const g = slideGroove(box.params);
    return { W: round(g.lidW, 2), D: round(g.lidD, 2), T: g.lidT };
  }
  if (lid.type === 'gasket') return gasketDims(box.params);
  const p: Params = { shape: box.params.shape ?? 'rect', W: box.params.W, D: box.params.D, wall: box.params.T, rad: box.params.slide ? 0 : (box.params.rad ?? 0) };
  // Dividers lowered at least by the rim height don't reach it: no slots needed.
  const clear = (Number(box.params.low) || 0) >= (Number(lid.params.R) || 0);
  p.nx = clear ? 1 : (box.params.nx ?? 1);
  p.ny = clear ? 1 : (box.params.ny ?? 1);
  // The editor's layout and the radial spokes move the slots too.
  p.div = clear ? '' : (box.params.div ?? '');
  p.divMode = box.params.divMode ?? 'grid';
  p.nr = clear ? 0 : (box.params.nr ?? 0);
  p.rot = box.params.rot ?? 0;
  // A round box with a threaded neck gets a screw-on cap.
  p.screw = isJar(box.params);
  if (p.screw) {
    p.P = box.params.P ?? 3;
    p.threadL = box.params.threadL ?? 8;
    p.fit = box.params.fit ?? 'normal';
  }
  return p;
}

/**
 * Keeps lids sized to their boxes after every change. A lid lying on the box moves with its top;
 * a lid next to the box is pushed aside when the grown box would reach it.
 */
export function syncLids(prev: Part[], parts: Part[]): Part[] {
  if (!parts.some((p) => p.fitTo)) return parts;
  let changed = false;
  const next = parts.map((lid) => {
    if (!lid.fitTo) return lid;
    const box = parts.find((p) => p.id === lid.fitTo);
    if (!box || box.type !== 'box') {
      changed = true;
      return { ...lid, fitTo: undefined };
    }
    if (lid.type === 'boxHinge') return lid;
    const want = lidParams(box, lid);
    if (Object.entries(want).every(([k, v]) => lid.params[k] === v)) return lid;
    changed = true;
    const q: Part = { ...lid, params: { ...lid.params, ...want } };
    const oldBox = prev.find((p) => p.id === box.id);
    const oldLid = prev.find((p) => p.id === lid.id);
    if (oldBox && oldLid) {
      const ob = worldBox(oldBox), lb = worldBox(oldLid), nb = worldBox(box);
      const above = lb.min.x < ob.max.x && lb.max.x > ob.min.x && lb.min.y < ob.max.y && lb.max.y > ob.min.y;
      if (above && Math.abs(lb.min.z - ob.max.z) < 0.6) q.position = r3([q.position[0], q.position[1], q.position[2] + nb.max.z - ob.max.z]);
      else {
        const qb = worldBox(q);
        if (qb.min.x < nb.max.x + 2 && qb.max.x > nb.min.x && qb.min.y < nb.max.y && qb.max.y > nb.min.y)
          q.position = r3([nb.max.x + 10 + (q.position[0] - qb.min.x), q.position[1], q.position[2]]);
      }
    }
    return q;
  });
  return syncHinges(changed ? next : parts);
}

/** A box hinge follows its box (size, wall, corners, place) and its lid (thickness, gap above the rim). */
function syncHinges(parts: Part[]): Part[] {
  if (!parts.some((p) => p.type === 'boxHinge' && p.fitTo)) return parts;
  let changed = false;
  const next = parts.map((h) => {
    if (h.type !== 'boxHinge' || !h.fitTo) return h;
    const box = parts.find((p) => p.id === h.fitTo);
    if (!box) return h;
    const lid = parts.find((p) => p.type === 'lid' && p.fitTo === box.id);
    const gap = lid ? worldBox(lid).min.z - worldBox(box).max.z : BOX_HINGE_LIFT;
    const want: Params = {
      W: box.params.W,
      D: box.params.D ?? box.params.W,
      H: box.params.H,
      wall: box.params.T,
      rad: box.params.slide ? 0 : (box.params.rad ?? 0),
      Tl: lid ? lid.params.T : 2,
      lift: gap >= 0 && gap <= 1 ? round(gap, 2) : BOX_HINGE_LIFT,
    };
    const same = Object.entries(want).every(([k, v]) => h.params[k] === v);
    const placed = h.position.every((v, i) => v === box.position[i]) && h.rotation.every((v, i) => v === box.rotation[i]);
    if (same && placed) return h;
    changed = true;
    return { ...h, params: { ...h.params, ...want }, position: [...box.position] as Vec3, rotation: [...box.rotation] as Vec3 };
  });
  return changed ? next : parts;
}

export function fixHolesIn(parts: Part[]): Part[] {
  let changed = false;
  const next = parts.map((hole) => {
    if (!hole.hole) return hole;
    const hb = worldBox(hole);
    if (parts.some((p) => !p.hole && p.body === hole.body && overlaps(worldBox(p), hb))) return hole;
    const target = bestBodyFor(hole, parts, hole.avoidBody ?? null);
    if (target === null || target === hole.body) return hole;
    changed = true;
    return { ...hole, body: target };
  });
  return changed ? next : parts;
}
