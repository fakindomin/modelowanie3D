/** Ready models („Projekty”) of the theme „Warsztat”. */
import type { CrossSection, Manifold } from 'manifold-3d';
import { M, settle } from '../../geom/manifold';
import type { Params, PartDef } from '../def';
import { box, cyl, hex, num, select, union, adv, count, n, nv, knurled, C, ringCS, block, cylX, rblock, bool } from '../util';
import { NUT, ccw, csHole, hookPlate, msel, onSide, scr, screwOf, screwParams, stroke, tearX } from './shared';

/** Pegboard hook: two pegs (holes `pitch` apart) and an arm with an upturned tip, printed on its side. */
function pegHook(p: Params) {
  const pitch = num(p, 'pitch'), d = num(p, 'pegD') - 0.4, L = num(p, 'L'), tipH = num(p, 'tipH'), board = num(p, 'board') + 0.5, w = d;
  const back = stroke([[0, 0], [0, pitch + d]], d);
  const peg = (y: number, down: boolean) => stroke(down ? [[0, y], [-board, y], [-board, y - d * 1.2]] : [[0, y], [-board - d, y]], d);
  const arm = stroke([[0, 0], [L, 0], [L + tipH * 0.4, tipH]], Math.max(d, 4));
  return settle(onSide(M().CrossSection.union([back, peg(pitch + d, true), peg(0, false), arm]), w));
}

/** Screwdriver rail: a shelf with holes (flat on the bed) and a back plate for the wall. */
function toolRail(p: Params) {
  const k = Math.max(1, Math.round(num(p, 'N'))), d = num(p, 'd'), gap = num(p, 'gap'), D = num(p, 'D'), t = nv(p, 'T', 4), back = nv(p, 'back', 35);
  const pitch = d + gap, L = k * pitch + gap;
  let m = box(0, 0, 0, L, D, t).add(box(0, D - t, 0, L, D, back));
  for (const x of [0, L - t]) m = m.add(M().Manifold.hull([box(x, D - t, 0, x + t, D, back - 1), box(x, 0, 0, x + t, 1, t)]));
  for (let i = 0; i < k; i++) {
    const x = gap + d / 2 + i * pitch;
    if (p.kind === 'slots') {
      // Pliers or spanners hang in a slot open to the front, rounded at its end.
      const e = (D - t) * 0.7;
      m = m.subtract(box(x - d / 2, -1, -1, x + d / 2, e, t + 1)).subtract(cyl(t + 2, d / 2).translate([x, e, -1]));
      continue;
    }
    m = m.subtract(cyl(t + 2, d / 2).translate([x, (D - t) / 2, -1]));
    // A slot to the front edge so the blade drops in from the side as well.
    if (p.slot === true) m = m.subtract(box(x - d * 0.35, -1, -1, x + d * 0.35, (D - t) / 2, t + 1));
  }
  const sd = screwOf(p);
  // Through the back plate, the head towards the tools (+Z of the hole turned to −Y).
  if (sd) for (const x of [L * 0.15, L * 0.85]) m = m.subtract(csHole(0, 0, t, sd).rotate([90, 0, 0]).translate([x, D, back * 0.65]));
  return settle(m);
}

/** Bit or drill holder: a block with hex 1/4" pockets or a row of drill holes from small to large. */
function bitHolder(p: Params) {
  const H = num(p, 'H');
  if (p.mode === 'router') {
    const rows = Math.max(1, Math.round(num(p, 'rows'))), cols = Math.max(1, Math.round(num(p, 'cols'))), d = Number(p.shank) || 8;
    const pitch = d + 14;
    let m = box(0, 0, 0, cols * pitch, rows * pitch, Math.max(H, d * 2.5));
    const h = Math.max(H, d * 2.5);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) m = m.subtract(cyl(h, (d + 0.3) / 2).translate([pitch / 2 + c * pitch, pitch / 2 + r * pitch, 3]));
    return settle(m);
  }
  if (p.mode === 'drill') {
    const d0 = num(p, 'dMin'), d1 = Math.max(d0, num(p, 'dMax')), st = Math.max(0.5, num(p, 'dStep'));
    const ds: number[] = [];
    for (let d = d0; d <= d1 + 1e-6; d += st) ds.push(Math.round(d * 10) / 10);
    let x = 4;
    const xs = ds.map((d) => {
      const c = x + d / 2;
      x += d + 3;
      return c;
    });
    const D = d1 + 8;
    let m = M().Manifold.hull([box(0, 0, 0, x + 1, D + 6, 3), box(0, 0, 0, x + 1, D, H)]);
    ds.forEach((d, i) => (m = m.subtract(cyl(H, (d + 0.3) / 2).translate([xs[i], D / 2, 3]))));
    return settle(m);
  }
  const rows = Math.max(1, Math.round(num(p, 'rows'))), cols = Math.max(1, Math.round(num(p, 'cols'))), pitch = Math.max(8, nv(p, 'pitch', 10.5));
  let m = box(0, 0, 0, cols * pitch + 4, rows * pitch + 4, H);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) m = m.subtract(hex(6.35 + 0.35, H).rotate([0, 0, 30]).translate([2 + pitch / 2 + c * pitch, 2 + pitch / 2 + r * pitch, Math.min(3, H / 3)]));
  return settle(m);
}

const CELLS: Record<string, { d: number; h: number; label: string }> = {
  AA: { d: 14.5, h: 50.5, label: 'AA' },
  AAA: { d: 10.5, h: 44.5, label: 'AAA' },
  C: { d: 26.2, h: 50, label: 'C (R14)' },
  D: { d: 34.2, h: 61.5, label: 'D (R20)' },
  '18650': { d: 18.6, h: 65.2, label: '18650' },
  '9V': { d: 0, h: 48.5, label: '9V' },
};

function batteryTray(p: Params) {
  const cell = CELLS[String(p.cell)] ?? CELLS.AA, rows = Math.max(1, Math.round(num(p, 'rows'))), cols = Math.max(1, Math.round(num(p, 'cols'))), w = nv(p, 'wall', 2);
  const nine = String(p.cell) === '9V';
  const cw = nine ? 26.5 + 0.8 : cell.d + 0.8, cd = nine ? 17.5 + 0.8 : cell.d + 0.8;
  const depth = Math.round((cell.h * nv(p, 'depthK', 55)) / 100), H = depth + 2;
  let m = box(0, 0, 0, cols * (cw + w) + w, rows * (cd + w) + w, H);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x = w + c * (cw + w), y = w + r * (cd + w);
      m = m.subtract(nine ? box(x, y, 2, x + cw, y + cd, H + 1) : cyl(depth + 1, cw / 2).translate([x + cw / 2, y + cd / 2, 2]));
    }
  return settle(m);
}

/** Thumb knob: knurled, star or wing, with a pocket for a hex nut or a bolt head. */
function thumbKnob(p: Params) {
  const D = num(p, 'D'), H = num(p, 'H'), Mk = String(p.M), s = NUT[Mk] ?? NUT['6'], style = String(p.style || 'knurl');
  const M_ = Number(Mk);
  let m: Manifold;
  if (style === 'star') {
    const lobes = 6, r = D / 2, lr = r * 0.28;
    const cs = C().union([C().circle(r - lr * 0.9, 64), ...Array.from({ length: lobes }, (_, i) => C().circle(lr, 32).translate([(r - lr) * Math.cos((i * 2 * Math.PI) / lobes), (r - lr) * Math.sin((i * 2 * Math.PI) / lobes)]))]);
    m = cs.extrude(H);
  } else if (style === 'wing') {
    const hub = Math.max(s.af + 5, D * 0.35);
    m = cyl(H, hub / 2, hub / 2, 48);
    const wingH = Math.max(H * 2, D * 0.55);
    const wing = ccw([[hub / 2 - 1, 0], [D / 2, 0], [D / 2, wingH], [D / 2 - 4, wingH], [hub / 2 - 1, H + 2]]).extrude(3).rotate([90, 0, 0]).translate([0, 1.5, 0]);
    m = m.add(wing).add(wing.rotate([0, 0, 180]));
  } else m = knurled(D, H);
  // Pocket from the top (nut or bolt head), clearance hole through.
  const head = p.seat === 'head' ? cyl(s.headH + 0.4, s.head / 2 + 0.3, s.head / 2 + 0.3, 6) : hex(s.af + 0.3, s.h + 0.6);
  const ph = p.seat === 'head' ? s.headH + 0.4 : s.h + 0.6;
  m = m.subtract(head.translate([0, 0, H - ph + 0.01])).subtract(cyl(H + 2, M_ / 2 + 0.25).translate([0, 0, -1]));
  return settle(m);
}

/** Cap for a bought tube or profile: a plate and a hollow plug with crush ribs. */
function profileCap(p: Params) {
  const shape = String(p.shape || 'round'), s = num(p, 'wall'), P = num(p, 'P'), f = nv(p, 'f', 2.4);
  const A = num(p, 'A'), B = shape === 'rect' ? num(p, 'B') : A;
  const rib = nv(p, 'rib', 0.35), pw = nv(p, 'pw', 1.6);
  const outer = (w: number, h: number) => (shape === 'round' ? C().circle(w / 2, 96) : C().square([w, h], true));
  const iw = A - 2 * s - 0.3, ih = B - 2 * s - 0.3;
  // Plate with a small chamfer on its visible (bed) side.
  const m = M().Manifold.hull([outer(A + 0.4 - 1.2, B + 0.4 - 1.2).extrude(0.01), outer(A + 0.4, B + 0.4).extrude(f - 0.6).translate([0, 0, 0.6])]);
  let plug = outer(iw, ih).subtract(outer(iw - 2 * pw, ih - 2 * pw)).extrude(P);
  // Pointed ribs standing proud of the plug, tapered in at the tip so it starts easily.
  const ribs: Manifold[] = [];
  const pts: [number, number, number][] = shape === 'round'
    ? Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4; return [Math.cos(a) * iw / 2, Math.sin(a) * iw / 2, (a * 180) / Math.PI] as [number, number, number]; })
    : [[iw / 2, 0, 0], [-iw / 2, 0, 180], [0, ih / 2, 90], [0, -ih / 2, 270], [iw / 2, ih / 4, 0], [iw / 2, -ih / 4, 0], [-iw / 2, ih / 4, 180], [-iw / 2, -ih / 4, 180]];
  for (const [x, y, a] of pts) ribs.push(M().Manifold.hull([cyl(0.01, 0.6).translate([-0.6, 0, 0]), cyl(P - 3, 0.01).translate([rib, 0, 0]), cyl(0.01, 0.6).translate([-0.6, 0, P - 0.01])]).rotate([0, 0, a]).translate([x, y, 0]));
  plug = plug.add(union(ribs));
  return settle(m.add(plug.translate([0, 0, f - 0.01])));
}

/** Drilling jig: a block with guide holes and a fence against the board's edge or face. */
function drillGuide(p: Params) {
  const mode = String(p.mode || 'dowel'), t = nv(p, 'plate', 10), fence = nv(p, 'fence', 12), fw = nv(p, 'fw4', 4);
  let holes: { x: number; y: number; d: number }[] = [];
  let L = 0, W = 0;
  if (mode === 'dowel') {
    const T = num(p, 'T'), d = num(p, 'd') + 0.2, k = Math.max(1, Math.round(num(p, 'N'))), pitch = num(p, 'pitch');
    L = (k - 1) * pitch + 30;
    W = T + 0.4;
    // Fences on both sides of the board: the holes land in the middle of its edge.
    holes = Array.from({ length: k }, (_, i) => ({ x: 15 + i * pitch, y: W / 2, d }));
  } else if (mode === 'hinge') {
    const e = num(p, 'e');
    L = 70;
    W = e + 35 / 2 + 12;
    holes = [{ x: L / 2, y: e, d: 35.4 }, { x: L / 2 - 24, y: e + 9.5, d: 2.6 }, { x: L / 2 + 24, y: e + 9.5, d: 2.6 }];
  } else {
    const c = num(p, 'c'), e = num(p, 'e'), d = num(p, 'd') + 0.2;
    L = c + 30;
    W = e + 15;
    holes = [{ x: 15, y: e, d }, { x: 15 + c, y: e, d }];
  }
  let m = box(0, 0, 0, L, W, t);
  // Fence below the jig (towards the bed when printed, that is: printed jig upside down = fence up).
  m = m.add(box(0, -fw, 0, L, 0, t + fence));
  if (mode === 'dowel') m = m.add(box(0, W, 0, L, W + fw, t + fence));
  for (const h of holes) m = m.subtract(cyl(t + 2, h.d / 2, h.d / 2, 48).translate([h.x, h.y, -1]));
  return settle(m);
}

/** Spanner or socket made to a nut's size. */
function wrench(p: Params) {
  const af = num(p, 'af'), kind = String(p.kind || 'open'), t = num(p, 'T');
  const hexCs = (s: number) => C().circle(s / Math.sqrt(3), 6);
  if (kind === 'socket' || kind === 'bit') {
    const D = af / Math.cos(Math.PI / 6) + 5, H = Math.max(af * 1.2, 18);
    let m = cyl(H, D / 2, D / 2, 64).subtract(hexCs(af + 0.25).rotate(30).extrude(H * 0.55).translate([0, 0, H * 0.45 + 0.01]));
    // Bottom: 1/4" square drive or 1/4" hex bit shank.
    m = m.subtract(kind === 'socket' ? box(-3.25, -3.25, -1, 3.25, 3.25, H * 0.4) : hexCs(6.35 + 0.2).extrude(H * 0.4 + 1).translate([0, 0, -1]));
    return settle(m);
  }
  const L = num(p, 'L'), Rh = af * 0.95 + 4;
  let cs = stroke([[0, 0], [L, 0]], Math.max(af * 0.7, 10));
  cs = cs.add(C().circle(Rh, 64));
  if (kind === 'ring') cs = cs.subtract(C().circle(af / Math.sqrt(3) + 0.15, 12).rotate(15));
  else cs = cs.subtract(C().square([af + 0.3, Rh * 2 + 2]).translate([-(af + 0.3) / 2, 0]).add(hexCs(af + 0.3).rotate(30)).rotate(105));
  // Other end: ring of the same size.
  cs = cs.add(C().circle(Rh, 64).translate([L, 0])).subtract(C().circle(af / Math.sqrt(3) + 0.15, 12).rotate(15).translate([L, 0]));
  return settle(cs.extrude(t));
}

/** Rest for a soldering iron, heat gun or drill. */
function toolStand(p: Params) {
  const kind = String(p.kind || 'iron');
  if (kind === 'drill') {
    const gap = num(p, 'd'), hw = 14;
    const L = gap + 2 * hw + 24;
    return settle(hookPlate({ L, H: 60, T: 5, D: num(p, 'reach'), hookW: hw, tip: 12, screw: screwOf(p) }, [12 + hw / 2, L - 12 - hw / 2]));
  }
  const d = num(p, 'd'), W = num(p, 'W'), Lb = num(p, 'Lb');
  const base = nv(p, 'base', 6), hF = nv(p, 'hF', 15), hB = nv(p, 'hB', 0);
  let m = box(0, 0, 0, Lb, W, base);
  // Two forks with a 90° V notch, the back one higher: the tool lies tilted.
  const fork = (x: number, h: number) => {
    const fw = Math.max(d * 1.8, 30);
    const cs = ccw([[0, 0], [fw, 0], [fw, h + d * 0.6], [fw / 2 + d * 0.45, h + d * 0.6], [fw / 2, h], [fw / 2 - d * 0.45, h + d * 0.6], [0, h + d * 0.6]]);
    return cs.extrude(6).rotate([90, 0, 90]).translate([x, W / 2 - fw / 2, 0]);
  };
  m = m.add(fork(10, base + hF)).add(fork(Lb - 16, hB > 0 ? base + hB : base + hF + Lb * 0.35));
  if (kind === 'iron') {
    // Tray for the cleaning sponge or brass wool.
    m = m.subtract(box(22, 6, 2.5, Math.min(Lb - 26, 80), W - 6, base + 1));
  }
  return settle(m);
}

/** 90° gluing square: a triangle with clamp slots, relief at the corner. */
function clampSquare(p: Params) {
  const A = num(p, 'A'), H = num(p, 'H');
  let cs = ccw([[0, 0], [A, 0], [0, A]]);
  // Corner relief (glue squeeze-out) and windows for the clamp jaws next to each face.
  cs = cs.subtract(C().circle(4, 24));
  cs = cs.subtract(C().square([A * 0.2, 12]).translate([A * 0.32, 7])).subtract(C().square([12, A * 0.2]).translate([7, A * 0.32]));
  return settle(cs.extrude(H));
}

/** Reducing sleeve: from a shaft or tube of one diameter to a hole of another, optional D-flat and flange. */
function reducer(p: Params) {
  const di = num(p, 'd1') + 0.2, Do = num(p, 'd2') - 0.15, L = num(p, 'L');
  let bore = C().circle(di / 2, 64);
  if (p.flat === true) bore = bore.subtract(C().square([di, di], true).translate([0, di / 2 + di / 2 - di * 0.1]));
  let m = C().circle(Do / 2, 64).subtract(bore).extrude(L);
  if (num(p, 'flange') > 0) m = m.add(ringCS(Do / 2 + num(p, 'flange'), Do / 2 - 0.5, 64).subtract(bore).extrude(2));
  if (p.slit === true) m = m.subtract(box(-0.6, 0, -1, 0.6, Do, L + 2));
  return settle(m);
}

/** Linear slide, print-in-place: a rail with a 45° diamond and a carriage around it, end stops on the rail. */
function linearSlide(p: Params) {
  const L = num(p, 'L'), Lc = num(p, 'Lc'), s = num(p, 's'), g = num(p, 'gap'), W = s * 2 + 12;
  const bt = 3, neck = s * 0.5;
  const zc = bt + 2.5 + s / 2;
  // Section in Y/Z, bars along X.
  const diamond = (r: number) => ccw([[0, zc - r], [r, zc], [0, zc + r], [-r, zc]]);
  const rail = C().union([C().square([W, bt]).translate([-W / 2, 0]), C().square([neck, zc]).translate([-neck / 2, 0.01]), diamond(s / 2)]);
  const cw = s + 10;
  // Carriage: V-shaped underside (45°) so nothing is printed in the air, diamond hole with the gap.
  const car = ccw([[-neck / 2 - g - 0.01, bt + g], [neck / 2 + g + 0.01, bt + g], [cw / 2, bt + g + cw / 2 - neck / 2 - g], [cw / 2, zc + s / 2 + 5], [-cw / 2, zc + s / 2 + 5], [-cw / 2, bt + g + cw / 2 - neck / 2 - g]])
    .subtract(diamond(s / 2 + g * Math.SQRT2))
    .subtract(C().square([neck + 2 * g, zc]).translate([-neck / 2 - g, 0]));
  const bar = (cs: CrossSection, len: number) => cs.extrude(len).rotate([90, 0, 90]);
  let m = bar(rail, L);
  // End stops: blocks across the rail's ends, taller than the diamond.
  for (const x of [0, L - 4]) m = m.add(box(x, -W / 2, 0, x + 4, W / 2, zc + s / 2 + 3));
  for (const x of [8, L - 8]) m = m.subtract(csHole(x, -W / 2 + 3.5, bt, 3.2)).subtract(csHole(x, W / 2 - 3.5, bt, 3.2));
  let carriage = bar(car, Lc).translate([(L - Lc) / 2, 0, 0]);
  for (const x of [(L - Lc) / 2 + Lc * 0.25, (L - Lc) / 2 + Lc * 0.75]) carriage = carriage.subtract(cyl(4, 1.6, 1.6, 24).translate([x, cw / 2 - 2.5, zc + s / 2 + 1.01])).subtract(cyl(4, 1.6, 1.6, 24).translate([x, -cw / 2 + 2.5, zc + s / 2 + 1.01]));
  return settle(union([m, carriage]));
}

/** Screw sorting tray: compartments with rounded bottoms, so screws slide out with a finger. */
function screwTray(p: Params) {
  const cols = Math.max(1, Math.round(num(p, 'cols'))), rows = Math.max(1, Math.round(num(p, 'rows'))), W = num(p, 'W'), D = num(p, 'D'), H = num(p, 'H'), t = nv(p, 'wall', 1.6), fl = nv(p, 'floor', 1.6);
  let m = box(0, 0, 0, W, D, H);
  const cw = (W - (cols + 1) * t) / cols, cd = (D - (rows + 1) * t) / rows, r = Math.min(cd / 2 - 0.5, H - fl - 1, 10);
  const cuts: Manifold[] = [];
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const x0 = t + i * (cw + t), y0 = t + j * (cd + t);
      cuts.push(M().Manifold.hull([box(x0, y0, H - 0.5, x0 + cw, y0 + cd, H + 1), cylX(x0, x0 + cw, r, y0 + r, fl + r), cylX(x0, x0 + cw, r, y0 + cd - r, fl + r)]));
    }
  return settle(m.subtract(union(cuts)));
}

/** Tape holder: arms for rolls of tape on a wall plate. */
function tapeHolder(p: Params) {
  const k = Math.max(1, Math.round(num(p, 'N'))), w = num(p, 'hookW'), gap = num(p, 'gap');
  const L = k * w + (k - 1) * gap + 24;
  return settle(hookPlate({ ...p, L, screw: screwOf(p) }, Array.from({ length: k }, (_, i) => 12 + w / 2 + i * (w + gap))));
}

/** Brush stand: holes from thin to thick in rows, a chamfer at each. */
function brushStand(p: Params) {
  const cols = Math.max(2, Math.round(num(p, 'cols'))), rows = Math.max(1, Math.round(num(p, 'rows'))), d0 = num(p, 'd0'), d1 = num(p, 'd1'), H = num(p, 'H');
  const ds = Array.from({ length: cols }, (_, i) => d0 + ((d1 - d0) * i) / (cols - 1));
  const pitchY = d1 + 6, W = ds.reduce((a, d) => a + d + 5, 5), D = rows * pitchY + 4;
  let m = box(0, 0, 0, W, D, H);
  let x = 5;
  const holes: Manifold[] = [];
  for (const d of ds) {
    for (let j = 0; j < rows; j++) holes.push(cyl(H, d / 2, d / 2, 32).translate([x + d / 2, 2 + pitchY / 2 + j * pitchY, 3]), cyl(1.2, d / 2, d / 2 + 1.2, 32).translate([x + d / 2, 2 + pitchY / 2 + j * pitchY, H - 1.19]));
    x += d + 5;
  }
  return settle(m.subtract(union(holes)));
}

/**
 * Stackable bin (or its lid): the bottom has a foot that sits inside the top of the bin below, with a 45° step
 * from the foot to the full outline, so it prints without supports and the stack centres itself.
 * The foot is hollow, so the floor stays low; dividers end below the next bin's foot.
 */
export function stackSizes(p: Params) {
  const t = nv(p, 'T', 1.6), c = nv(p, 'c', 0.3), f = nv(p, 'f', 4);
  const W = num(p, 'W'), D = num(p, 'D'), r = Math.min(nv(p, 'rad', 4), W / 2 - 0.1, D / 2 - 0.1);
  const inset = t + c; // the foot is this much smaller on each side
  return { t, c, f, W, D, r, inset, step: inset, H: p.kind === 'lid' ? f + inset + nv(p, 'lidT', 2) : num(p, 'H') };
}

function stackBin(p: Params): Manifold {
  const { t, f, W, D, r, inset, step, H } = stackSizes(p);
  const B = nv(p, 'B', 1.2);
  const slab = (k: number, z: number) => rblock(W - 2 * k, D - 2 * k, 0.01, Math.max(0, r - k), 0, 0, z);
  // Outline grown by k from the inside of the wall: k = 0 is the outside, k = t the inside.
  const shape = (k: number, z0: number, z1: number) =>
    union([
      rblock(W - 2 * (inset + k), D - 2 * (inset + k), f - z0 + 0.02, Math.max(0, r - inset - k), 0, 0, z0),
      M().Manifold.hull([slab(inset + k, f), slab(k, f + step)]),
      rblock(W - 2 * k, D - 2 * k, z1 - f - step + 0.02, Math.max(0, r - k), 0, 0, f + step - 0.02),
    ]);
  if (p.kind === 'lid') {
    // A plate on a foot ring: the foot drops into the top bin, the plate covers its rim.
    const solid = shape(0, 0, H);
    const ring = rblock(W - 2 * (inset + t), D - 2 * (inset + t), f, Math.max(0, r - inset - t), 0, 0, -0.01);
    return settle(solid.subtract(ring));
  }
  let m = shape(0, 0, H).subtract(shape(t, B, H + 1));
  const nx = Math.max(1, Math.round(nv(p, 'nx', 1))), ny = Math.max(1, Math.round(nv(p, 'ny', 1)));
  const top = H - f - 1; // under the foot of the bin above
  const walls: Manifold[] = [];
  const iw = W - 2 * t, id = D - 2 * t;
  for (let i = 1; i < nx; i++) walls.push(block(t, id, top - B + 0.1, -iw / 2 + (iw * i) / nx, 0, B - 0.1));
  for (let j = 1; j < ny; j++) walls.push(block(iw, t, top - B + 0.1, 0, -id / 2 + (id * j) / ny, B - 0.1));
  // A hair into the walls and the floor, so they join as one body.
  if (walls.length && top > B + 2) m = m.add(union(walls).intersect(shape(t - 0.1, B - 0.1, H + 1)));
  if (p.grab) {
    // A U-shaped opening in the front wall, so the bin can be reached while stacked.
    const gw = Math.min(W * 0.5, 80), gd = Math.min((H - f) * 0.45, 40);
    const u = union([block(gw, t * 4, gd, 0, -D / 2, H - gd + gw / 4), cyl(t * 4, gw / 2, gw / 2, 64).rotate([90, 0, 0]).translate([0, -D / 2 + t * 2, H - gd + gw / 2])]);
    m = m.subtract(u.intersect(block(W, D, H, 0, 0, f + step + 2)));
  }
  return settle(m);
}

/**
 * Linear guide on two bought rods along X: end blocks hold the rods, the carriage rides on them on linear bearings
 * (LMxUU pressed into housings) or on printed bushings. Both print without supports: the ends stand on their base
 * with teardrop holes, the carriage lies plate down (it is turned over on the rods).
 */
export function railSizes(p: Params) {
  const d = nv(p, 'd', 8), S = nv(p, 'S', 60), lm = p.bush !== 'print';
  const B = lm ? nv(p, 'B', 15) : d + 0.35, R = (lm ? B : d) / 2 + 3;
  const h = R + 2; // rod axis above the base, so the carriage clears it
  const tp = 5; // carriage plate
  return { d, S, lm, B, R, h, tp, Te: 14, Lc: nv(p, 'Lc', 60), screw: nv(p, 'screwD', 3) };
}

function linearRail(p: Params): Manifold {
  const { d, S, lm, B, R, h, tp, Te, Lc, screw } = railSizes(p);
  if (p.piece === 'end') {
    const w = S + d + 16, H = h + d / 2 + 5, ear = screw * 2 + 6;
    let m = box(0, -w / 2, 0, Te, w / 2, H).add(box(0, -w / 2 - ear, 0, Te, w / 2 + ear, 5));
    for (const y of [-S / 2, S / 2]) m = m.subtract(tearX(d / 2 + 0.1, -1, Te + 1, y, h));
    for (const y of [-w / 2 - ear / 2, w / 2 + ear / 2]) m = m.subtract(cyl(7, screw / 2 + 0.2).translate([Te / 2, y, -1]));
    return m;
  }
  // Carriage in its print pose: plate on the bed, the housings on top with the rods' axes at zc, teardrops up.
  const zc = tp + R - 1;
  const w = S + 2 * R;
  let m = box(-Lc / 2, -w / 2, 0, Lc / 2, w / 2, tp);
  for (const y of [-S / 2, S / 2]) m = m.add(cylX(-Lc / 2, Lc / 2, R, y, zc)).add(box(-Lc / 2, y - R, tp - 0.01, Lc / 2, y + R, zc));
  for (const y of [-S / 2, S / 2]) {
    if (lm) {
      // Bearings pressed in from both ends; a lip in the middle stops them.
      const BL = nv(p, 'BL', 24);
      const lip = Math.max(0, Lc - 2 * BL);
      m = m.subtract(tearX(B / 2 + 0.05, -Lc / 2 - 1, -lip / 2, y, zc)).subtract(tearX(B / 2 + 0.05, lip / 2, Lc / 2 + 1, y, zc));
      m = m.subtract(tearX(d / 2 + 1, -Lc / 2 - 1, Lc / 2 + 1, y, zc));
    } else m = m.subtract(tearX(B / 2, -Lc / 2 - 1, Lc / 2 + 1, y, zc));
  }
  // Mounting holes through the plate, 20 mm grid.
  const nx = Math.max(1, Math.floor((Lc - 10) / 20)), ny = Math.max(1, Math.floor((S - 2 * R) / 20));
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) m = m.subtract(cyl(tp + 2, screw / 2 - 0.3).translate([-((nx - 1) * 20) / 2 + i * 20, -((ny - 1) * 20) / 2 + j * 20, -1]));
  return m;
}

/**
 * Replacement part from caliper measurements: sleeve, washer, cap over a leg, knob on a shaft (with a D flat) or a
 * wheel. The fit allowance is added to holes, so the user types what the caliper shows.
 */
function measured(p: Params): Manifold {
  const kind = String(p.kind ?? 'sleeve'), fit = nv(p, 'fit', 0.25);
  const seg = 96;
  if (kind === 'sleeve' || kind === 'washer') {
    const OD = num(p, 'OD'), ID = num(p, 'ID'), L = kind === 'washer' ? num(p, 'T') : num(p, 'L');
    let m = cyl(L, OD / 2, OD / 2, seg);
    const fl = nv(p, 'flD', 0), flT = nv(p, 'flT', 2);
    if (kind === 'sleeve' && fl > OD) m = m.add(cyl(flT, fl / 2, fl / 2, seg));
    return m.subtract(cyl(L + 2, (ID + fit) / 2, (ID + fit) / 2, seg).translate([0, 0, -1]));
  }
  if (kind === 'legCap') {
    const A = num(p, 'A') + fit, P = num(p, 'P'), w = nv(p, 'w', 2), B = nv(p, 'B', 3);
    const sq = p.shape === 'square';
    const outer = sq ? rblock(A + 2 * w, A + 2 * w, B + P, 2) : cyl(B + P, A / 2 + w, A / 2 + w, seg);
    const inner = sq ? rblock(A, A, P + 1, 0.5, 0, 0, B) : cyl(P + 1, A / 2, A / 2, seg).translate([0, 0, B]);
    return outer.subtract(inner);
  }
  if (kind === 'knob') {
    const D = num(p, 'D'), H = num(p, 'H'), d = num(p, 'd') + fit, flat = nv(p, 'flat', 0), depth = Math.min(nv(p, 'depth', 10), H - 2);
    let m = cyl(H, D / 2, D / 2, seg);
    const n = Math.max(8, Math.round((Math.PI * D) / 5));
    const grooves: Manifold[] = [];
    for (let i = 0; i < n; i++) grooves.push(cyl(H + 2, 0.9, 0.9, 12).translate([D / 2 + 0.3, 0, -1]).rotate([0, 0, (360 * i) / n]));
    m = m.subtract(union(grooves));
    let bore = cyl(depth, d / 2, d / 2, 48);
    // A D-shaped shaft: the flat leaves this much of the circle filled in.
    if (flat > 0) bore = bore.subtract(box(d / 2 - flat, -d / 2 - 1, -1, d / 2 + 1, d / 2 + 1, depth + 1));
    return m.subtract(bore.translate([0, 0, -0.01]));
  }
  // Wheel
  const OD = num(p, 'OD'), W = num(p, 'W'), ax = num(p, 'ax') + fit, ch = Math.min(1, W / 6);
  const m = cyl(ch, OD / 2 - ch, OD / 2, seg).add(cyl(W - 2 * ch, OD / 2, OD / 2, seg).translate([0, 0, ch])).add(cyl(ch, OD / 2, OD / 2 - ch, seg).translate([0, 0, W - ch]));
  return m.subtract(cyl(W + 2, ax / 2, ax / 2, 48).translate([0, 0, -1]));
}

export const WORKSHOP_DEFS: PartDef[] = [
  {
    type: 'pegHook',
    tags: 'pegboard tablica narzędziowa hak wieszak',
    label: 'Haczyk do ścianki ażurowej',
    category: 'useful',
    hole: false,
    description: 'Do ścianki z otworami (pegboard): dwa bolce w otwory i ramię na narzędzie. Raster 25 mm albo 1 cal.',
    params: [
      { ...select('pitchS', 'Raster otworów', '25.4', [['25.4', '1 cal (25,4 mm)'], ['25', '25 mm']]) },
      n('pitch', 'Odstęp otworów w pionie', 25.4, 10, 80, 0.1),
      n('pegD', 'Średnica otworu', 6, 3, 10, 0.1),
      n('board', 'Grubość ścianki', 4, 1, 20, 0.5),
      n('L', 'Długość ramienia', 50, 15, 200),
      n('tipH', 'Końcówka w górę', 10, 0, 40),
    ],
    normalize: (prev, next) => (prev.pitchS !== next.pitchS ? { ...next, pitch: Number(next.pitchS) } : next),
    build: pegHook,
  },
  {
    type: 'toolRail',
    options: { magnets: true, infill: true },
    tags: 'śrubokręt wkrętak szczypce klucz półka organizer ściana',
    label: 'Uchwyt na narzędzia (wkrętaki, szczypce, klucze)',
    category: 'useful',
    hole: false,
    description: 'Półka do ściany: okrągłe otwory na wkrętaki albo szczeliny od przodu na szczypce i klucze płaskie. Szerokość szczeliny = grubość narzędzia + zapas.',
    params: [{ ...select('kind', 'Na co', 'holes', [['holes', 'Wkrętaki (otwory)'], ['slots', 'Szczypce, klucze (szczeliny)']]) }, count('N', 'Liczba miejsc', 8, 1, 20), n('d', 'Średnica otworu / szerokość szczeliny', 9, 3, 30, 0.5), n('gap', 'Odstęp', 14, 5, 50), n('D', 'Głębokość półki', 35, 20, 80), { key: 'slot', label: 'Szczelina do przodu (wkładanie z boku)', type: 'bool', def: false, show: (p: Params) => p.kind !== 'slots' }, ...screwParams, adv('T', 'Grubość półki i płyty', 4, 2.5, 10, 0.5), adv('back', 'Wysokość płyty do ściany', 35, 20, 120, 1)],
    normalize: (prev, next) => (prev.kind !== next.kind ? { ...next, ...(next.kind === 'slots' ? { d: 12, gap: 18, D: 45 } : { d: 9, gap: 14, D: 35 }) } : next),
    build: toolRail,
  },
  {
    type: 'bitHolder',
    options: { magnets: true },
    tags: 'bit wiertło organizer stojak kaseta',
    label: 'Uchwyt na bity i wiertła',
    category: 'useful',
    hole: false,
    description: 'Bity 1/4 cala w sześciokątnych gniazdach, rząd wierteł od najmniejszego do największego albo frezy w okrągłych gniazdach na trzpień.',
    params: [
      { ...select('mode', 'Na co', 'bits', [['bits', 'Bity 1/4" (sześciokąt)'], ['drill', 'Wiertła (rząd średnic)'], ['router', 'Frezy (trzpień)']]) },
      { ...select('shank', 'Trzpień frezu', '8', [['6', '6 mm'], ['6.35', '1/4 cala (6,35 mm)'], ['8', '8 mm'], ['12', '12 mm'], ['12.7', '1/2 cala (12,7 mm)']]), show: (p: Params) => p.mode === 'router' },
      count('rows', 'Rzędy', 2, 1, 10),
      count('cols', 'Kolumny', 6, 1, 20),
      n('dMin', 'Najmniejsze wiertło', 2, 1, 20, 0.5, { show: (p) => p.mode === 'drill' }),
      n('dMax', 'Największe wiertło', 10, 1, 25, 0.5, { show: (p) => p.mode === 'drill' }),
      n('dStep', 'Co ile', 1, 0.5, 5, 0.5, { show: (p) => p.mode === 'drill' }),
      n('H', 'Wysokość bloku', 18, 8, 60),
      adv('pitch', 'Rozstaw gniazd na bity', 10.5, 8, 25, 0.5),
    ],
    paramsFor: (p) => WORKSHOP_DEFS.find((d) => d.type === 'bitHolder')!.params.filter((d) => p.mode === 'drill' ? d.key !== 'rows' && d.key !== 'cols' : true),
    build: bitHolder,
  },
  {
    type: 'batteryTray',
    options: { magnets: true },
    tags: 'baterie akumulatorki paluszki pojemnik aa aaa 18650 9v',
    label: 'Organizer na baterie',
    category: 'useful',
    hole: false,
    description: 'Blok z gniazdami na baterie: AA, AAA, C, D, 18650 albo 9V. Baterie wystają do połowy, łatwo je wyjąć.',
    params: [{ ...select('cell', 'Bateria', 'AA', Object.entries(CELLS).map(([k, v]) => [k, v.label] as [string, string])) }, count('rows', 'Rzędy', 2, 1, 10), count('cols', 'Kolumny', 6, 1, 15), adv('wall', 'Grubość ścianki', 2, 1.2, 5, 0.2), adv('depthK', 'Głębokość gniazd (% baterii)', 55, 30, 90, 5)],
    build: batteryTray,
  },
  {
    type: 'thumbKnob', label: 'Pokrętło (radełko, gwiazdka, motylek)', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'gałka śruba nakrętka motylkowe',
    description: 'Pokrętło na śrubę: wciskasz nakrętkę albo łeb śruby w kieszeń i kręcisz palcami. Do zacisków, przyrządów, pokryw.',
    params: [{ ...select('style', 'Kształt', 'knurl', [['knurl', 'Radełkowane'], ['star', 'Gwiazdka'], ['wing', 'Motylek']]) }, { ...select('seat', 'Kieszeń na', 'nut', [['nut', 'Nakrętkę'], ['head', 'Łeb śruby (imbus)']]) }, { ...msel('6', ['3', '4', '5', '6', '8', '10']) }, n('D', 'Średnica', 32, 15, 80), n('H', 'Wysokość', 12, 6, 30)],
    build: thumbKnob,
  },
  {
    type: 'profileCap', label: 'Zaślepka do rury lub profilu', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'korek zatyczka rura profil nóżka',
    description: 'Zaślepka do kupnej rury lub profilu (stal, aluminium): płaski kołnierz i wciskany korek z żeberkami. Podaj wymiar zewnętrzny i grubość ścianki.',
    params: [{ ...select('shape', 'Kształt', 'square', [['round', 'Okrągła'], ['square', 'Kwadratowa'], ['rect', 'Prostokątna']]) }, n('A', 'Wymiar zewnętrzny (średnica / bok)', 25, 8, 120, 0.5), n('B', 'Drugi bok', 40, 8, 120, 0.5, { show: (p) => p.shape === 'rect' }), n('wall', 'Grubość ścianki rury', 1.5, 0.5, 6, 0.1), n('P', 'Głębokość korka', 12, 5, 30), adv('f', 'Grubość kołnierza', 2.4, 1, 6, 0.2), adv('pw', 'Ścianka korka', 1.6, 1, 4, 0.1), adv('rib', 'Wysokość żeberek', 0.35, 0, 1, 0.05, { hint: 'Wcisk korka w rurę.' })],
    build: profileCap,
  },
  {
    type: 'reducer', label: 'Tuleja redukcyjna', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'redukcja adapter wałek rura średnica',
    description: 'Z wałka lub rury jednej średnicy na otwór drugiej: koło na inny wałek, rura w większe gniazdo. Opcjonalnie spłaszczenie D, kołnierz, rozcięcie.',
    params: [n('d1', 'Średnica wałka (w środku)', 8, 1, 100, 0.1), n('d2', 'Średnica otworu (na zewnątrz)', 12, 2, 120, 0.1), n('L', 'Długość', 15, 2, 100), { key: 'flat', label: 'Spłaszczenie D na wałek', type: 'bool', def: false }, n('flange', 'Kołnierz', 0, 0, 15, 0.5, { hint: '0 = bez kołnierza.' }), { key: 'slit', label: 'Rozcięcie wzdłuż (zaciska się)', type: 'bool', def: false }],
    build: reducer,
  },
  {
    type: 'linearSlide', label: 'Prowadnica liniowa (print-in-place)', category: 'useful', hole: false,
    keepPose: true,
    options: { texture: false },
    tags: 'szyna wózek suwak',
    description: 'Szyna z rombowym profilem i wózek drukowane razem, z luzem; wszystkie ścianki pod 45°, bez podpór. Ograniczniki na końcach szyny.',
    params: [n('L', 'Długość szyny', 120, 40, 250), n('Lc', 'Długość wózka', 30, 15, 100), n('s', 'Wielkość rombu', 8, 5, 20, 0.5), n('gap', 'Luz', 0.35, 0.2, 0.6, 0.05, { hint: 'Dla P1S i PLA 0,3–0,35 mm.' })],
    build: linearSlide,
  },
  // workshop
  {
    type: 'drillGuide', label: 'Szablon wiercenia', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'wiercenie kołki przyrząd wiertarka',
    description: 'Przyrząd do wiercenia: kołki w krawędzi deski (środek wypada sam), zawias puszkowy 35 mm albo uchwyty meblowe z rozstawem.',
    params: [
      { ...select('mode', 'Do czego', 'dowel', [['dowel', 'Kołki w krawędzi'], ['hinge', 'Zawias puszkowy 35 mm'], ['handle', 'Uchwyty meblowe']]) },
      n('T', 'Grubość deski', 18, 8, 40, 0.5, { show: (p) => p.mode === 'dowel' }),
      { ...select('d', 'Wiertło', '8', [['5', '5 mm'], ['6', '6 mm'], ['8', '8 mm'], ['10', '10 mm']]), show: (p: Params) => p.mode !== 'hinge' },
      count('N', 'Liczba kołków', 2, 1, 6),
      n('pitch', 'Rozstaw kołków', 32, 16, 128, 1, { hint: 'System 32 mm.', show: (p) => p.mode === 'dowel' }),
      n('e', 'Odległość od krawędzi', 22, 3, 60, 0.5, { hint: 'Zawias: środek puszki ok. 21,5–22,5 mm.', show: (p) => p.mode !== 'dowel' }),
      n('c', 'Rozstaw uchwytu', 96, 32, 320, 1, { show: (p) => p.mode === 'handle' }),
      adv('plate', 'Grubość płyty z tulejami', 10, 5, 30, 0.5, { hint: 'Grubsza = wiertło prowadzi się prościej.' }), adv('fence', 'Wysokość oporu', 12, 5, 40, 0.5), adv('fw4', 'Grubość oporu', 4, 2, 10, 0.5),
    ],
    build: drillGuide,
  },
  {
    type: 'wrench', label: 'Klucz lub nasadka na wymiar', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'klucz nasadka śruba nakrętka',
    description: 'Klucz płaski, oczkowy albo nasadka (kwadrat 1/4" lub trzpień bitu 1/4") na nietypowy rozmiar nakrętki. Do lekkich prac, nie na duży moment.',
    params: [{ ...select('kind', 'Rodzaj', 'open', [['open', 'Płaski + oczkowy'], ['ring', 'Oczkowy z obu stron'], ['socket', 'Nasadka 1/4" (kwadrat)'], ['bit', 'Nasadka na trzpień bitu 1/4"']]) }, n('af', 'Rozmiar (pod klucz)', 10, 3, 32, 0.1), n('L', 'Długość', 100, 40, 200, 1, { show: (p) => p.kind === 'open' || p.kind === 'ring' || !p.kind }), n('T', 'Grubość', 5, 3, 12, 0.5, { show: (p) => p.kind === 'open' || p.kind === 'ring' || !p.kind })],
    build: wrench,
  },
  {
    type: 'toolStand', label: 'Stojak na lutownicę, opalarkę, wkrętarkę', category: 'useful', hole: false,
    options: { infill: true },
    tags: 'lutownica opalarka wkrętarka wieszak',
    description: 'Lutownica i opalarka: podstawa z dwoma widełkami (narzędzie leży pochylone), przy lutownicy wnęka na gąbkę. Wkrętarka: wieszak ścienny.',
    params: [
      { ...select('kind', 'Na co', 'iron', [['iron', 'Lutownica'], ['gun', 'Opalarka'], ['drill', 'Wkrętarka (wieszak)']]) },
      n('d', 'Średnica rączki / szerokość korpusu', 22, 8, 80, 0.5, { hint: 'Wkrętarka: szerokość korpusu nad akumulatorem.' }),
      n('W', 'Szerokość podstawy', 80, 40, 200, 1, { show: (p) => p.kind !== 'drill' }),
      n('Lb', 'Długość podstawy', 140, 60, 250, 1, { show: (p) => p.kind !== 'drill' }),
      n('reach', 'Wysięg ramion', 70, 30, 150, 1, { show: (p) => p.kind === 'drill' }),
      ...scr.map((q) => ({ ...q, show: (p: Params) => p.kind === 'drill' && (q.show ? q.show(p) : true) })),
      adv('base', 'Grubość podstawy', 6, 3, 20, 0.5), adv('hF', 'Wysokość przednich widełek', 15, 5, 80, 1), adv('hB', 'Wysokość tylnych widełek', 0, 0, 150, 1, { hint: '0 = dobiera się z długości podstawy.' }),
    ],
    normalize: (prev, next) => (prev.kind !== next.kind ? { ...next, d: next.kind === 'gun' ? 45 : next.kind === 'drill' ? 50 : 22 } : next),
    build: toolStand,
  },
  {
    type: 'clampSquare', label: 'Kątownik do klejenia 90°', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'kąt prosty klejenie stolarka ekierka',
    description: 'Trójkąt do ustawienia dwóch desek pod kątem prostym przy klejeniu: okienka na ściski, wycięcie w narożniku na klej.',
    params: [n('A', 'Długość ramion', 100, 50, 200), n('H', 'Wysokość', 20, 10, 50)],
    build: clampSquare,
  },
  {
    type: 'measured', label: 'Część z pomiaru', category: 'useful', hole: false,
    description: 'Część zamienna z wymiarów zdjętych suwmiarką: tuleja, podkładka, nasadka na nogę, gałka na oś albo kółko. Wpisujesz to, co pokazuje suwmiarka; luz do otworów dodaje się sam.',
    params: [
      select('kind', 'Część', 'sleeve', [['sleeve', 'Tuleja'], ['washer', 'Podkładka'], ['legCap', 'Nasadka na nogę'], ['knob', 'Gałka na oś'], ['wheel', 'Kółko']]),
      n('OD', 'Średnica zewnętrzna', 20, 3, 250, 0.1, { show: (p) => ['sleeve', 'washer', 'wheel'].includes(String(p.kind)) }),
      n('ID', 'Średnica otworu', 8, 1, 240, 0.1, { show: (p) => p.kind === 'sleeve' || p.kind === 'washer' }),
      n('L', 'Długość', 15, 1, 250, 0.1, { show: (p) => p.kind === 'sleeve' }),
      n('T', 'Grubość', 2, 0.6, 20, 0.1, { show: (p) => p.kind === 'washer' }),
      n('flD', 'Kołnierz: średnica (0 = bez)', 0, 0, 250, 0.1, { show: (p) => p.kind === 'sleeve' }),
      n('flT', 'Kołnierz: grubość', 2, 0.8, 20, 0.1, { show: (p) => p.kind === 'sleeve' && nv(p, 'flD', 0) > 0 }),
      { ...select('shape', 'Przekrój nogi', 'round', [['round', 'Okrągły'], ['square', 'Kwadratowy']]), show: (p) => p.kind === 'legCap' },
      n('A', 'Noga: średnica / bok', 22, 5, 120, 0.1, { show: (p) => p.kind === 'legCap' }),
      n('P', 'Głębokość nasadki', 15, 3, 80, 0.5, { show: (p) => p.kind === 'legCap' }),
      n('B', 'Grubość spodu', 3, 1, 15, 0.5, { show: (p) => p.kind === 'legCap' }),
      n('w', 'Grubość ścianki', 2, 1.2, 6, 0.2, { show: (p) => p.kind === 'legCap' }),
      n('D', 'Średnica gałki', 30, 8, 120, 0.5, { show: (p) => p.kind === 'knob' }),
      n('H', 'Wysokość gałki', 18, 5, 80, 0.5, { show: (p) => p.kind === 'knob' }),
      n('d', 'Średnica osi', 6, 2, 30, 0.1, { show: (p) => p.kind === 'knob' }),
      n('flat', 'Ścięcie osi (D)', 0, 0, 10, 0.1, { hint: 'Średnica osi minus wymiar w miejscu ścięcia; 0 = oś okrągła.', show: (p) => p.kind === 'knob' }),
      n('depth', 'Głębokość osi w gałce', 10, 3, 70, 0.5, { show: (p) => p.kind === 'knob' }),
      n('W', 'Szerokość kółka', 12, 2, 80, 0.1, { show: (p) => p.kind === 'wheel' }),
      n('ax', 'Średnica osi kółka', 6, 1, 60, 0.1, { show: (p) => p.kind === 'wheel' }),
      adv('fit', 'Luz w otworach', 0.25, 0, 1, 0.05),
    ],
    build: measured,
  },
  {
    type: 'linearRail', label: 'Prowadnica na prętach', category: 'useful', hole: false,
    keepPose: true,
    description: 'Wózek na dwóch kupnych prętach (8–12 mm) z łożyskami liniowymi LMxUU albo drukowanymi tulejami, i dwie podpory końcowe na wkręty.',
    params: [
      select('piece', 'Element', 'carriage', [['carriage', 'Wózek'], ['end', 'Podpora końcowa']]),
      n('d', 'Średnica pręta', 8, 6, 20, 0.5),
      n('S', 'Rozstaw prętów', 60, 30, 200),
      { ...select('bush', 'Ślizg', 'lm', [['lm', 'Łożyska liniowe LMxUU'], ['print', 'Drukowana tuleja']]), show: (p) => p.piece !== 'end' },
      n('Lc', 'Długość wózka', 60, 30, 200, 1, { show: (p) => p.piece !== 'end' }),
      n('B', 'Łożysko: średnica zewnętrzna', 15, 8, 30, 0.5, { show: (p) => p.piece !== 'end' && p.bush !== 'print', more: true }),
      n('BL', 'Łożysko: długość', 24, 10, 40, 0.5, { show: (p) => p.piece !== 'end' && p.bush !== 'print', more: true }),
      adv('screwD', 'Średnica wkrętu', 3, 2.5, 5, 0.5),
    ],
    build: linearRail,
  },
  {
    type: 'stackBin', label: 'Pojemnik piętrowy', category: 'useful', hole: false,
    options: { magnets: true },
    tags: 'skrzynka pudełko układanie w stos sztaplowanie',
    description: 'Pojemnik ze stopką od spodu, która wchodzi w górę pojemnika niżej: stawiasz je jeden na drugim i się nie zsuwają. Ta sama podstawa dla wszystkich pięter, wysokość dowolna. Jako „Pokrywka” zamyka górny.',
    params: [
      select('kind', 'Element', 'bin', [['bin', 'Pojemnik'], ['lid', 'Pokrywka na górę']]),
      n('W', 'Szerokość', 120, 40, 300),
      n('D', 'Głębokość', 90, 40, 300),
      n('H', 'Wysokość', 50, 20, 250, 1, { show: (p) => p.kind !== 'lid' }),
      count('nx', 'Przegródki wzdłuż', 1, 1, 8, { show: (p) => p.kind !== 'lid' }),
      count('ny', 'Przegródki w poprzek', 1, 1, 8, { show: (p) => p.kind !== 'lid' }),
      bool('grab', 'Wycięcie z przodu', false, { hint: 'Sięgasz do środka, gdy pojemniki stoją jeden na drugim.', show: (p) => p.kind !== 'lid' }),
      adv('rad', 'Zaokrąglenie narożników', 4, 0, 20, 0.5),
      adv('T', 'Grubość ścianki', 1.6, 1.2, 4, 0.2),
      adv('B', 'Grubość dna', 1.2, 0.8, 4, 0.2),
      adv('f', 'Wysokość stopki', 4, 2, 10, 0.5),
      adv('c', 'Luz stopki', 0.3, 0.1, 0.8, 0.05),
    ],
    build: stackBin,
    // The lid prints plate down, so the foot ring doesn't need a bridge.
    printTurn: (p) => (p.kind === 'lid' ? [0, 180] : null),
  },
  // ---- workshop
  {
    type: 'screwTray', label: 'Kuweta na śruby z przegródkami', category: 'useful', hole: false,
    options: { magnets: true },
    tags: 'śruby nakrętki pojemnik tacka',
    description: 'Przegródki z zaokrąglonym dnem: drobne śruby i nakrętki wygarniasz palcem. Do warsztatu albo szuflady.',
    params: [count('cols', 'Kolumny', 4, 1, 10), count('rows', 'Rzędy', 2, 1, 6), n('W', 'Szerokość', 160, 50, 250), n('D', 'Głębokość', 100, 40, 250), n('H', 'Wysokość', 30, 15, 60), adv('wall', 'Grubość ścianek', 1.6, 1, 3, 0.2), adv('floor', 'Grubość dna', 1.6, 1, 3, 0.2)],
    build: screwTray,
  },
  {
    type: 'tapeHolder', label: 'Uchwyt na taśmy', category: 'useful', hole: false,
    options: { magnets: true },
    tags: 'taśma izolacyjna malarska rolka',
    description: 'Ramiona na rolki taśmy (izolacyjna, malarska, pakowa) na płytce do ściany. Długość ramienia = łączna szerokość rolek.',
    params: [count('N', 'Liczba ramion', 2, 1, 6), n('D', 'Długość ramienia', 60, 20, 150), n('hookW', 'Szerokość ramienia', 20, 10, 40), n('gap', 'Odstęp ramion', 70, 30, 120, 1, { hint: 'Większy niż średnica rolki (zwykle 60–110).' }), n('H', 'Wysokość płytki', 50, 30, 100), n('tip', 'Końcówka w górę', 6, 3, 15), ...screwParams, adv('T', 'Grubość płytki', 5, 3, 8, 0.5)],
    build: tapeHolder,
  },
  {
    type: 'brushStand', label: 'Stojak na pędzle', category: 'useful', hole: false,
    options: { magnets: true },
    tags: 'pędzle malowanie farby',
    description: 'Klocek z otworami od cienkich do grubych w kolumnach, na pędzle, pisaki albo wiertła.',
    params: [count('cols', 'Kolumny (rozmiary)', 6, 2, 12), count('rows', 'Rzędy', 2, 1, 5), n('d0', 'Najmniejszy otwór', 4, 2, 15, 0.5), n('d1', 'Największy otwór', 14, 5, 30, 0.5), n('H', 'Wysokość', 30, 15, 60)],
    build: brushStand,
  },
];
