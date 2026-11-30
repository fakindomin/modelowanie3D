/** Helpers shared by ready models of several themes (hooks, screw holes, strokes, arcs). */
import type { CrossSection, Manifold } from 'manifold-3d';
import { M } from '../../geom/manifold';
import type { ParamDef, Params } from '../def';
import { box, cyl, num, poly, select, n, C } from '../util';
import { FONT } from '../text';

export type P2 = [number, number];

/** A thick line through the points (round ends and joints), as a 2D section. */
export function stroke(pts: P2[], t: number): CrossSection {
  const C = M().CrossSection;
  const dot = (p: P2) => C.circle(t / 2, 24).translate(p);
  const segs = pts.slice(1).map((p, i) => C.hull([dot(pts[i]), dot(p)]));
  return C.union(segs);
}

/** Points on an arc (degrees, counter-clockwise from +X). */
export function arc(cx: number, cy: number, r: number, a0: number, a1: number, steps = 16): P2[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((a0 + ((a1 - a0) * i) / steps) * Math.PI) / 180;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
}

/** A side profile drawn in X/Y, stood up as `w` thick (printed lying on that side). */
export const onSide = (cs: CrossSection, w: number) => cs.extrude(w);

/** Countersunk screw hole going down through a plate whose top is at z = top. */
export function csHole(x: number, y: number, top: number, d: number): Manifold {
  const head = d * 2;
  return cyl(top + 2, d / 2 + 0.2).translate([x, y, -1]).add(cyl(head / 2 - d / 2 + 0.01, d / 2 + 0.2, head / 2 + 0.01).translate([x, y, top - (head / 2 - d / 2)]));
}

/** Countersunk hole along X through a wall t thick centred on x = 0 (head on the +X side). */
export function csHoleX(y: number, z: number, t: number, d: number): Manifold {
  return csHole(0, 0, t, d).rotate([0, 90, 0]).translate([-t / 2, y, z]);
}

/** Polygon with its points turned counter-clockwise (a clockwise one would come out empty). */
export function ccw(pts: P2[]): CrossSection {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
    a += x0 * y1 - x1 * y0;
  }
  return poly(a < 0 ? [...pts].reverse() : pts);
}

/**
 * Wall plate lying on the bed (its wall side down) with hooks rising from it. A hook goes out from the wall,
 * then its tip turns up along the wall: the tip is a 45° wedge, so nothing hangs in the air.
 */
export function hookPlate(p: Params, hooks: number[]): Manifold {
  const L = num(p, 'L'), H = num(p, 'H'), T = num(p, 'T'), D = num(p, 'D'), w = num(p, 'hookW'), tip = num(p, 'tip');
  const t = Math.max(T, 4);
  let m = box(0, 0, 0, L, H, T);
  // Side view (Y up the wall, Z out of the wall): arm out of the plate, wedge tip pointing up the wall.
  const y0 = H * 0.15;
  const arm = ccw([
    [y0, 0],
    [y0 + t, 0],
    [y0 + t, D - tip],
    [y0 + t + tip, D],
    [y0 + t + tip, D + 2],
    [y0, D + 2],
  ]).extrude(w);
  for (const x of hooks) m = m.add(arm.rotate([90, 0, 90]).translate([x - w / 2, 0, 0]));
  const sd = num(p, 'screw');
  if (sd > 0) {
    const holes = hooks.length > 1 ? [L * 0.06 + 3, L - L * 0.06 - 3] : [L / 2];
    for (const x of holes) m = m.subtract(csHole(x, H * 0.75, T, sd));
  }
  return m;
}

export const screwSel: ParamDef = { ...select('screwS', 'Mocowanie', 'screw', [['screw', 'Na wkręty'], ['tape', 'Na taśmę dwustronną (bez otworów)']]) };

export const screwOf = (p: Params) => (p.screwS === 'tape' ? 0 : num(p, 'screwD') || 4);

export const screwParams: ParamDef[] = [screwSel, n('screwD', 'Średnica wkrętu', 4, 2.5, 6, 0.5, { show: (p) => p.screwS !== 'tape' })];

/** Metric nut across flats and height, and screw clearance. */
export const NUT: Record<string, { af: number; h: number; head: number; headH: number }> = {
  '3': { af: 5.5, h: 2.4, head: 5.5, headH: 3 },
  '4': { af: 7, h: 3.2, head: 7, headH: 4 },
  '5': { af: 8, h: 4, head: 8.5, headH: 5 },
  '6': { af: 10, h: 5, head: 10, headH: 6 },
  '8': { af: 13, h: 6.5, head: 13, headH: 8 },
  '10': { af: 17, h: 8, head: 16, headH: 10 },
};

export const msel = (def = '4', keys = ['3', '4', '5', '6', '8']) => select('M', 'Śruba', def, keys.map((k) => [k, `M${k}`] as [string, string]));

export const scr = screwParams;

/** Teardrop section: a circle with a 45° point towards +Y (a sideways hole that needs no support). */
export const tear = (r: number) => C().hull([C().circle(r, 32), C().square([0.02, 0.02], true).translate([0, r * Math.SQRT2])]);

/** Sideways hole along X, point up. */
export const tearX = (r: number, x0: number, x1: number, y: number, z: number) => tear(r).extrude(x1 - x0).rotate([90, 0, 90]).translate([x0, y, z]);

/** Sideways hole along Y, point up. */
export const tearY = (r: number, y0: number, y1: number, x: number, z: number) => tear(r).extrude(y1 - y0).rotate([90, 0, 0]).translate([x, y1, z]);

/** A polygon drawn in (x, z), stretched along Y from y0 to y1. */
export const xzPrism = (pts: P2[], y0: number, y1: number) => ccw(pts).extrude(y1 - y0).rotate([90, 0, 0]).translate([0, y1, 0]);

/** A polygon drawn in (y, z), stretched along X from x0 to x1. */
export const yzPrism = (pts: P2[], x0: number, x1: number) => ccw(pts).extrude(x1 - x0).rotate([90, 0, 90]).translate([x0, 0, 0]);

export const rev = (pts: P2[], seg = 96) => M().Manifold.revolve(ccw(pts), seg);

export const fontP = FONT;
