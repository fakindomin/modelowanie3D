/** Ready models („Projekty”) of the theme „Dom”. */
import type { CrossSection, Manifold } from 'manifold-3d';
import { M, settle } from '../../geom/manifold';
import type { Params, PartDef } from '../def';
import { box, cyl, hex, num, select, union, adv, count, n, nv, C, ringCS, row, cylX, rblock, bool } from '../util';
import { NUT, P2, arc, ccw, csHole, hookPlate, msel, onSide, scr, screwOf, screwParams, stroke, yzPrism } from './shared';

function wallHook(p: Params) {
  return settle(hookPlate({ ...p, L: num(p, 'hookW') + 10, screw: screwOf(p) }, [(num(p, 'hookW') + 10) / 2]));
}

function hookRail(p: Params) {
  const k = Math.max(1, Math.round(num(p, 'N'))), gap = num(p, 'gap'), w = num(p, 'hookW');
  const L = k * w + (k - 1) * gap + 2 * Math.max(12, gap / 2);
  const x0 = (L - (k * w + (k - 1) * gap)) / 2 + w / 2;
  return settle(hookPlate({ ...p, L, screw: screwOf(p) }, Array.from({ length: k }, (_, i) => x0 + i * (w + gap))));
}

function doorStop(p: Params) {
  const h = num(p, 'gap') + 4, L = Math.max(h * 5, num(p, 'L')), W = num(p, 'W');
  let m = ccw([[0, 0], [L, 0], [L, h], [L - 6, h]]).extrude(W).rotate([90, 0, 0]).translate([0, W, 0]);
  // Grip grooves across the slope and a hole to hang it.
  for (let x = 8; x < L - 12; x += 6) m = m.subtract(box(x, -1, (x / (L - 6)) * h - 0.6, x + 2, W + 1, h + 1));
  m = m.subtract(cyl(h + 2, 2.5).translate([L - 10, W / 2, -1]));
  return settle(m);
}

/** Clip for a skirting board: a thin tongue behind the board and a cable ring on top. */
function baseboardClip(p: Params) {
  const s = num(p, 'gap'), D = num(p, 'D'), B = num(p, 'B'), d = num(p, 'd') + 0.3, w = num(p, 'W');
  const tongue = C().square([s, D]).translate([0, -D]);
  const cap = stroke([[s / 2, 0.6], [s + B + 1.2, 0.6], [s + B + 1.2, -4]], 1.2);
  const r = ringCS(d / 2 + 1.4, d / 2).subtract(C().square([d * 0.7, d], true).translate([d / 2 + 0.7, d / 2 + 0.7])).translate([s + d / 2 + 1.9, 1.2 + d / 2 + 0.6]);
  return settle(onSide(C().union([tongue, cap, r]), w));
}

/** Furniture knob, built upside down (its top on the bed) with a nut pocket in the stem's end. */
function furnitureKnob(p: Params) {
  const D = num(p, 'D'), H = num(p, 'H'), s = NUT[String(p.M)] ?? NUT['4'], shape = String(p.shape || 'mushroom');
  const R = D / 2, rs = nv(p, 'stem', 0) > 0 ? nv(p, 'stem', 0) / 2 : Math.max(s.af * 0.75 + 2, D * 0.28);
  let prof: P2[];
  if (shape === 'cylinder') prof = [[0, 0], [R - 1, 0], [R, 1], [R, H - 1], [R - 1, H], [0, H]];
  else if (shape === 'cone') prof = [[0, 0], [R - 1, 0], [R, 1], [R, H * 0.3], [rs, H], [0, H]];
  else {
    // Mushroom: domed cap (printed top down), 45° underside into the stem.
    const capH = Math.max(6, H * 0.4), under = R - rs;
    prof = [[0, 0], [R * 0.7, 0], [R, capH * 0.5], [R, capH], [rs, capH + under], [rs, Math.max(H, capH + under + 4)], [0, Math.max(H, capH + under + 4)]];
  }
  let m = M().Manifold.revolve(ccw(prof), 96);
  const top = m.boundingBox().max[2];
  // Nut pocket and screw hole from the stem's end (towards the drawer front).
  m = m.subtract(hex(s.af + 0.3, s.h + 0.4).translate([0, 0, top - s.h - 0.39])).subtract(cyl(top, Number(p.M) / 2 + 0.25).translate([0, 0, top - Math.min(top - 2, 15)]));
  return settle(m);
}

/** Furniture handle: a bar on two legs, side profile printed on its side, pilot holes for M screws in the legs. */
function furnitureHandle(p: Params) {
  const c = num(p, 'c'), h = num(p, 'h'), w = num(p, 'W'), t = num(p, 'T'), Md = Number(p.M) || 4;
  const ext = num(p, 'ext');
  const r = Math.min(h * 0.5, 10);
  const Ra = (c * c / 4 + h * h) / (2 * h), cyA = h - Ra, deg = (a: number) => (a * 180) / Math.PI;
  const pts: P2[] = p.shape === 'arc'
    ? arc(c / 2, cyA, Ra, deg(Math.atan2(-cyA, -c / 2)), deg(Math.atan2(-cyA, c / 2)), 32)
    : [[0, 0], [0, h - r], ...arc(r, h - r, r, 180, 90, 6), [c - r, h], ...arc(c - r, h - r, r, 90, 0, 6), [c, 0]];
  let prof = stroke(pts, t);
  if (ext > 0) prof = prof.add(stroke([[-ext, h], [0, h]], t)).add(stroke([[c, h], [c + ext, h]], t));
  // Feet flat on the drawer front.
  prof = prof.add(C().square([t + 2, 3]).translate([-t / 2 - 1, -t / 2])).add(C().square([t + 2, 3]).translate([c - t / 2 - 1, -t / 2])).subtract(C().square([c + 2 * ext + 4 * t, t]).translate([-ext - 2 * t, -t / 2 - t]));
  let m = onSide(prof, w);
  for (const x of [0, c]) m = m.subtract(cyl(12, (Md - 0.6) / 2, (Md - 0.6) / 2, 24).rotate([-90, 0, 0]).translate([x, -t / 2 - 0.1, w / 2]));
  return settle(m);
}

/** Furniture foot: round or square, tapered, a recess for felt or rubber and a countersunk screw hole. */
function furnitureFoot(p: Params) {
  const D = num(p, 'D'), H = num(p, 'H'), taper = num(p, 'taper') / 100, pad = num(p, 'pad'), sd = num(p, 'screwD');
  const top = D * (1 - taper);
  // Built with the furniture side on the bed, the floor side (with the pad recess) on top.
  let m = p.shape === 'square' ? M().Manifold.hull([box(-D / 2, -D / 2, 0, D / 2, D / 2, 0.01), box(-top / 2, -top / 2, H - 0.01, top / 2, top / 2, H)]) : cyl(H, D / 2, top / 2, 96);
  if (pad > 0) m = m.subtract(p.shape === 'square' ? box(-top / 2 + 2, -top / 2 + 2, H - pad, top / 2 - 2, top / 2 - 2, H + 1) : cyl(pad + 1, top / 2 - 2, top / 2 - 2, 96).translate([0, 0, H - pad]));
  if (sd > 0) m = m.subtract(csHole(0, 0, H - pad, sd));
  return settle(m);
}

/** Corner reinforcement: an outer cap over a box corner (three walls) or an inner bracket with a gusset. */
function cornerGuard(p: Params) {
  const S = num(p, 'S'), t = num(p, 'T'), sd = screwOf(p);
  if (p.kind === 'inner') {
    const w = num(p, 'W');
    let m = box(0, 0, 0, S, w, t).add(box(0, 0, 0, t, w, S));
    // Gusset in the middle.
    m = m.add(ccw([[t - 0.01, t - 0.01], [S * 0.75, t - 0.01], [t - 0.01, S * 0.75]]).extrude(3).rotate([90, 0, 0]).translate([0, w / 2 + 1.5, 0]));
    if (sd) for (const y of [w * 0.22, w * 0.78]) {
      m = m.subtract(csHole(S * 0.62, y, t, sd));
      m = m.subtract(csHole(0, 0, t, sd).rotate([0, 90, 0]).translate([0, y, S * 0.62]));
    }
    return settle(m);
  }
  let m = box(0, 0, 0, S, S, S).subtract(box(t, t, t, S + 1, S + 1, S + 1));
  // Rounded outer corner edge.
  if (sd) {
    m = m.subtract(csHole(S * 0.6, S * 0.6, t, sd));
    m = m.subtract(csHole(0, 0, t, sd).rotate([0, -90, 0]).translate([t, S * 0.6, S * 0.6]));
    m = m.subtract(csHole(0, 0, t, sd).rotate([90, 0, 0]).translate([S * 0.6, t, S * 0.6]));
  }
  return settle(m);
}

/** Magnetic catch: two blocks with magnet pockets (open on top), screw or tape. */
function magnetCatch(p: Params) {
  const d = num(p, 'd') + 0.2, h = num(p, 'h') + 0.2, sd = screwOf(p);
  const H = h + nv(p, 'floor', 1.2), W = d + 2 * nv(p, 'side', 3), L = sd ? d + 6 + 2 * (sd * 2 + 3) : d + 6;
  const one = () => {
    let m = box(-L / 2, -W / 2, 0, L / 2, W / 2, H).subtract(cyl(h + 1, d / 2, d / 2, 48).translate([0, 0, H - h]));
    if (sd) for (const x of [-L / 2 + sd + 2.5, L / 2 - sd - 2.5]) m = m.subtract(csHole(x, 0, H, sd));
    return m;
  };
  // A wizard that already has the pockets in the door asks for the cabinet's block only.
  return p.single ? settle(one()) : row([one(), one()], 6);
}

/** Vent grille: round (with a spigot for the duct) or rectangular, slots or holes. */
function ventGrille(p: Params) {
  const round = p.shape !== 'rect', pat = String(p.pattern || 'slots'), t = nv(p, 'T', 2), spig = nv(p, 'spig', 15), rim = nv(p, 'rim', 8);
  const D = num(p, 'D'), W = num(p, 'W'), H = num(p, 'H'), open = num(p, 'open');
  const face = round ? C().circle(D / 2 + rim, 128) : C().square([W, H], true);
  const area = round ? C().circle(D / 2 - 2.8, 128) : C().square([W - 2 * rim, H - 2 * rim], true);
  const b = area.bounds();
  const cuts: CrossSection[] = [];
  if (pat === 'holes' || pat === 'mesh') {
    const hd = pat === 'mesh' ? 2 : open, pitch = hd + (pat === 'mesh' ? 1 : 2);
    for (let y = b.min[1]; y <= b.max[1]; y += pitch * 0.866)
      for (let x = b.min[0] + ((Math.round((y - b.min[1]) / (pitch * 0.866)) % 2) * pitch) / 2; x <= b.max[0]; x += pitch) cuts.push(C().circle(hd / 2, pat === 'mesh' ? 6 : 16).translate([x, y]));
  } else for (let y = b.min[1] + open / 2 + 1; y <= b.max[1] - open / 2; y += open + 2.4) cuts.push(C().square([b.max[0] - b.min[0] + 2, open], true).translate([(b.min[0] + b.max[0]) / 2, y]));
  let plate = face.subtract(C().union(cuts).intersect(area)).extrude(t);
  if (round) plate = plate.add(ringCS(D / 2 - 0.4, D / 2 - 2.2, 128).extrude(spig).translate([0, 0, t - 0.01]));
  else for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) plate = plate.subtract(csHole(x * (W / 2 - 4.5), y * (H / 2 - 4.5), t, 3.5));
  return settle(plate);
}

/** Mounting wedge (set angle) or a set of levelling shims with a screw slot. */
function wedgeShim(p: Params) {
  const W = num(p, 'W'), L = num(p, 'L');
  if (p.mode === 'shims') {
    const t0 = num(p, 't0'), st = num(p, 'step'), k = Math.max(1, Math.round(num(p, 'N')));
    const ms: Manifold[] = [];
    for (let i = 0; i < k; i++) {
      const t = t0 + i * st;
      let s = box(0, 0, 0, L, W, t).subtract(box(L * 0.35, W / 2 - 3, -1, L + 1, W / 2 + 3, t + 1)).subtract(cyl(t + 2, 3).translate([L * 0.35, W / 2, -1]));
      // Notches on the end show the thickness: one notch per step.
      for (let j = 0; j <= i && j < 8; j++) s = s.subtract(box(2 + j * 3, -1, -1, 3 + j * 3, 1.2, t + 1));
      ms.push(s.translate([0, i * (W + 4), 0]));
    }
    return settle(union(ms));
  }
  const a = (num(p, 'angle') * Math.PI) / 180, h0 = num(p, 'h0');
  const h1 = h0 + L * Math.tan(a);
  let m = ccw([[0, 0], [L, 0], [L, h0], [0, h1]]).extrude(W).rotate([90, 0, 0]).translate([0, W, 0]);
  if (p.ribbed !== false) for (let x = 4; x < L - 3; x += 4) m = m.subtract(ccw([[x, h1 - (x / L) * (h1 - h0) - 0.6], [x + 1.2, h1 - ((x + 1.2) / L) * (h1 - h0) - 0.6], [x + 1.2, h1 + 1], [x, h1 + 1]]).extrude(W + 2).rotate([90, 0, 0]).translate([0, W + 1, 0]));
  return settle(m);
}

/** Round wall bumper with a pocket for felt or rubber and a countersunk screw hole. */
function wallBumper(p: Params) {
  const D = num(p, 'D'), H = num(p, 'H'), sd = num(p, 'screwD'), pad = nv(p, 'pad', 2);
  let m = cyl(H - 1.5, D / 2, D / 2, 96).add(cyl(1.5, D / 2, D / 2 - 1.5, 96).translate([0, 0, H - 1.51]));
  m = m.subtract(cyl(pad + 1, D / 2 - 3, D / 2 - 3, 96).translate([0, 0, H - pad]));
  if (sd > 0) m = m.subtract(csHole(0, 0, H - pad, sd));
  return settle(m);
}

/** Key rack: hooks below and a shelf with a lip on top (for a wallet or phone). */
function keyShelf(p: Params) {
  const k = Math.max(1, Math.round(num(p, 'N'))), L = num(p, 'L'), H = num(p, 'H'), T = nv(p, 'T', 5), Ds = num(p, 'Ds'), st = nv(p, 'st', 3), lip = nv(p, 'lip', 8);
  const step = (L - 30) / Math.max(1, k - 1);
  const xs = k === 1 ? [L / 2] : Array.from({ length: k }, (_, i) => 15 + i * step);
  let m = hookPlate({ ...p, L, T, screw: screwOf(p) }, xs);
  m = m.add(box(0, H - st, T - 0.01, L, H, Ds)).add(yzPrism([[H, Ds - lip], [H + lip, Ds], [H - st, Ds]], 0, L));
  return settle(m);
}

/** Remote holder: a box with pockets for remotes, lower at the front; screw holes in the back if you want it on the wall. */
function remoteHolder(p: Params) {
  const k = Math.max(1, Math.round(num(p, 'N'))), pw = num(p, 'pw'), D = num(p, 'D'), H = num(p, 'H'), t = nv(p, 'wall', 2);
  const W = k * pw + (k + 1) * t;
  let m = box(0, 0, 0, W, D, H);
  for (let i = 0; i < k; i++) m = m.subtract(box(t + i * (pw + t), t, t, t + i * (pw + t) + pw, D - t, H + 1));
  // Front cut down (60 % by default), rising to the full height at the back.
  const hf = H * nv(p, 'front', 60) / 100;
  m = m.subtract(yzPrism([[-1, hf], [D * 0.35, hf], [D - t, H], [D - t, H + 1], [-1, H + 1]], -1, W + 1));
  const sd = screwOf(p);
  if (sd) for (const x of k > 1 ? [t + pw / 2, W - t - pw / 2] : [W / 2]) m = m.subtract(csHole(0, 0, t, sd).rotate([90, 0, 0]).translate([x, D, H * 0.7]));
  return settle(m);
}

/** Broom and mop holder: C rings that snap round the handles, on a strip for the wall (printed standing). */
function broomHolder(p: Params) {
  const k = Math.max(1, Math.round(num(p, 'N'))), d = num(p, 'd') + 0.6, h = nv(p, 'h', 20), t = 5, tw = 3.6;
  const pitch = d + 2 * tw + 14, L = k * pitch + 20;
  let cs = C().square([L, t]);
  const rr = d / 2;
  for (let i = 0; i < k; i++) {
    const x = 10 + pitch / 2 + i * pitch, yc = t + rr - 1;
    let ring = ringCS(rr + tw, rr, 96).translate([x, yc]);
    // Opening, a little narrower than the handle, with rounded flared lips.
    const op = d * 0.8;
    ring = ring.subtract(ccw([[x - op / 2, yc + rr * 0.4], [x + op / 2, yc + rr * 0.4], [x + op / 2 + 4, yc + rr + tw + 1], [x - op / 2 - 4, yc + rr + tw + 1]]));
    cs = cs.add(ring);
  }
  let m = cs.extrude(h);
  const sd = screwOf(p);
  if (sd) for (let i = 0; i <= k; i++) m = m.subtract(csHole(0, 0, t, Math.min(sd, h - 6)).rotate([-90, 0, 0]).translate([10 + i * pitch, 0, h / 2]));
  return settle(m);
}

/**
 * A door with a piano hinge: the door plate and a screw-on strip share one hinge axis along the door's left edge,
 * their knuckles take turns and a 1.75 mm filament is the pin. Both lie flat as built and print together, already
 * assembled. Magnet pockets on the inside face hold it shut against a magnet catch in the cabinet.
 */
export function doorSizes(p: Params) {
  const W = num(p, 'W'), H = num(p, 'H'), T = nv(p, 'T', 4), g = nv(p, 'luz', 0.4);
  const R = Math.max(T / 2 + 0.6, 3.5);
  const xa = -W / 2 - R - g; // hinge axis
  const Wf = nv(p, 'strip', 18);
  let n = Math.max(3, Math.min(25, Math.round(H / 22)));
  if (n % 2 === 0) n++;
  return { W, H, T, g, R, xa, Wf, n, xs: xa - R - g };
}

function hingedDoor(p: Params): Manifold {
  const { W, H, T, g, R, xa, Wf, n, xs } = doorSizes(p);
  const door = p.piece !== 'strip';
  const sl = (H - (n - 1) * g) / n;
  const seg = (i: number) => [-H / 2 + i * (sl + g), -H / 2 + i * (sl + g) + sl] as const;
  const knuck = (y0: number, y1: number, r: number) => M().Manifold.cylinder(y1 - y0, r, r, 48).rotate([-90, 0, 0]).translate([xa, y0, R]);
  const mine: Manifold[] = [], theirs: Manifold[] = [];
  for (let i = 0; i < n; i++) {
    const [y0, y1] = seg(i);
    if ((i % 2 === 0) === door) {
      mine.push(knuck(y0, y1, R));
      mine.push(door ? box(xa, y0, 0, -W / 2 + 0.01, y1, T) : box(xs - 0.01, y0, 0, xa, y1, T));
    } else theirs.push(knuck(y0 - g, y1 + g, R + g));
  }
  let m = union([door ? box(-W / 2, -H / 2, 0, W / 2, H / 2, T) : box(xs - Wf, -H / 2, 0, xs, H / 2, T), ...mine]);
  m = m.subtract(union(theirs));
  m = m.subtract(M().Manifold.cylinder(H + 2, 1, 1, 24).rotate([-90, 0, 0]).translate([xa, -H / 2 - 1, R]));
  if (door) {
    // Magnets near the free edge, top and bottom (one in the middle on a short door), open on the inside face.
    const d = nv(p, 'magD', 8) + 0.2, h = nv(p, 'magH', 3) + 0.2;
    const ys = H > 120 ? [H / 2 - 20, -H / 2 + 20] : [H / 2 - Math.min(20, H / 4)];
    if (p.magnets !== false) for (const y of ys) m = m.subtract(cyl(h + 1, d / 2).translate([W / 2 - 6 - d / 2, y, Math.max(0.8, T - h)]));
    if (p.handle === 'knob') m = m.subtract(cyl(T + 2, 2.25).translate([W / 2 - 25, 0, -1]));
    if (p.handle === 'notch') m = m.subtract(rblock(16, Math.min(50, H * 0.4), T + 2, 7.9, W / 2 - 20, 0, -1));
  } else {
    // Countersunk screw holes from the outside (the face on the bed).
    const sd = nv(p, 'screwD', 4), k = Math.max(2, Math.round(H / 90) + 1);
    for (let i = 0; i < k; i++) {
      const y = -H / 2 + 15 + ((H - 30) * i) / (k - 1);
      const x = xs - Wf / 2;
      m = m.subtract(cyl(T + 2, sd / 2 + 0.2).translate([x, y, -1]));
      m = m.subtract(cyl(sd / 2 + 0.01, sd, sd / 2 + 0.2).translate([x, y, -0.01]));
    }
  }
  return m;
}

/**
 * Connector for a rack of bought boards: a solid core with slotted arms (r, l, u, d in the XZ plane), stretched
 * along Y. The boards end at the core; the arms hold them from both faces. Optional pilot holes for screws.
 */
export function jointCore(p: Params) {
  const t = nv(p, 't', 18), w = nv(p, 'w', 3);
  return (t + 2 * w) / 2;
}

function boardJoint(p: Params): Manifold {
  const t = nv(p, 't', 18), cl = nv(p, 'cl', 0.3), w = nv(p, 'w', 3), s = nv(p, 's', 25), L = nv(p, 'L', 40);
  const c0 = jointCore(p), half = t / 2 + w, slot = (t + cl) / 2;
  const arms = String(p.arms ?? 'rlu');
  const solids: Manifold[] = [box(-c0, -L / 2, -c0, c0, L / 2, c0)];
  const cuts: Manifold[] = [];
  const sd = p.holes ? nv(p, 'screwD', 3) : 0;
  for (const a of arms) {
    if (a === 'r' || a === 'l') {
      const x0 = a === 'r' ? c0 - 0.01 : -c0 - s, x1 = a === 'r' ? c0 + s : -c0 + 0.01;
      solids.push(box(x0, -L / 2, -half, x1, L / 2, half));
      cuts.push(box(a === 'r' ? c0 : -c0 - s - 1, -L / 2 - 1, -slot, a === 'r' ? c0 + s + 1 : -c0, L / 2 + 1, slot));
      if (sd) cuts.push(cyl(2 * half + 2, sd / 2).translate([(a === 'r' ? 1 : -1) * (c0 + s / 2), 0, -half - 1]));
    } else {
      const z0 = a === 'u' ? c0 - 0.01 : -c0 - s, z1 = a === 'u' ? c0 + s : -c0 + 0.01;
      solids.push(box(-half, -L / 2, z0, half, L / 2, z1));
      cuts.push(box(-slot, -L / 2 - 1, a === 'u' ? c0 : -c0 - s - 1, slot, L / 2 + 1, a === 'u' ? c0 + s + 1 : -c0));
      if (sd) cuts.push(cylX(-half - 1, half + 1, sd / 2, 0, (a === 'u' ? 1 : -1) * (c0 + s / 2)));
    }
  }
  return union(solids).subtract(union(cuts));
}

export const HOME_DEFS: PartDef[] = [
  {
    type: 'wallHook',
    options: { magnets: true },
    tags: 'wieszak hak ręcznik kurtka torba ubranie płaszcz',
    label: 'Haczyk ścienny',
    category: 'useful',
    hole: false,
    description: 'Haczyk na ręcznik, kurtkę albo torbę. Płytka do ściany i ramię z końcówką w górę. Drukuje się płasko, bez podpór.',
    params: [n('H', 'Wysokość płytki', 50, 25, 150), n('hookW', 'Szerokość haczyka', 16, 6, 60), n('D', 'Wysięg', 30, 10, 120, 1, { hint: 'Na ręcznik 30, na kurtkę 40–50.' }), n('tip', 'Końcówka w górę', 8, 3, 30), n('T', 'Grubość płytki', 4, 2, 10, 0.5), ...screwParams],
    build: wallHook,
  },
  {
    type: 'hookRail',
    options: { magnets: true, infill: true },
    tags: 'wieszak hak klucze smycz ścierka przedpokój',
    label: 'Listwa z haczykami',
    category: 'useful',
    hole: false,
    description: 'Na klucze, smycze albo ścierki: listwa z kilkoma haczykami. Liczba haczyków i odstęp ustalają długość.',
    params: [count('N', 'Liczba haczyków', 5, 1, 20), n('gap', 'Odstęp między haczykami', 22, 8, 100), n('hookW', 'Szerokość haczyka', 8, 4, 30), n('H', 'Wysokość listwy', 35, 20, 100), n('D', 'Wysięg', 22, 8, 80), n('tip', 'Końcówka w górę', 6, 3, 20), n('T', 'Grubość listwy', 4, 2, 10, 0.5), ...screwParams],
    build: hookRail,
  },
  {
    type: 'doorStop',
    tags: 'stoper blokada drzwi podkładka zatrzymanie',
    label: 'Odbojnik do drzwi (klin)',
    category: 'useful',
    hole: false,
    description: 'Klin pod drzwi z rowkami i otworem do powieszenia. Podaj szczelinę pod drzwiami.',
    params: [n('gap', 'Szczelina pod drzwiami', 12, 3, 40, 0.5), n('L', 'Długość', 90, 40, 200), n('W', 'Szerokość', 40, 20, 80)],
    build: doorStop,
  },
  {
    type: 'baseboardClip', label: 'Klips do listwy przypodłogowej', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'kabel przewód listwa podłoga',
    description: 'Cienki język wsuwany między listwę a ścianę i kółko na kabel na górze listwy. Bez wiercenia.',
    params: [n('gap', 'Grubość języka', 1.2, 0.6, 3, 0.1, { hint: 'Ile wejdzie między listwę a ścianę.' }), n('D', 'Głębokość wsunięcia', 20, 8, 50), n('B', 'Grubość listwy', 12, 5, 30, 0.5), n('d', 'Średnica kabla', 5, 2, 15, 0.5), n('W', 'Szerokość', 10, 6, 25)],
    build: baseboardClip,
  },
  // furniture and DIY
  {
    type: 'furnitureKnob', label: 'Gałka meblowa', category: 'useful', hole: false,
    tags: 'uchwyt szafka szuflada drzwiczki meble',
    description: 'Gałka do szuflady lub drzwiczek z kieszenią na nakrętkę: śruba wchodzi od środka szuflady. Drukuje się górą do stołu.',
    params: [{ ...select('shape', 'Kształt', 'mushroom', [['mushroom', 'Grzybek'], ['cylinder', 'Walec'], ['cone', 'Stożek']]) }, n('D', 'Średnica', 30, 12, 80), n('H', 'Wysokość', 25, 12, 60), { ...msel('4', ['3', '4', '5']) }, adv('stem', 'Średnica trzonka', 0, 0, 40, 0.5, { hint: '0 = dobiera się sama.' })],
    build: furnitureKnob,
  },
  {
    type: 'furnitureHandle', label: 'Uchwyt meblowy', category: 'useful', hole: false,
    tags: 'rączka szafka szuflada drzwiczki meble',
    description: 'Uchwyt na dwóch nóżkach, rozstaw jak w kupnych (64, 96, 128, 160 mm), otwory pilotowe pod śruby M. Drukuje się na boku.',
    params: [
      { ...select('cS', 'Rozstaw otworów', '96', [['64', '64 mm'], ['96', '96 mm'], ['128', '128 mm'], ['160', '160 mm'], ['192', '192 mm']]) },
      n('c', 'Rozstaw (dokładnie)', 96, 20, 400),
      { ...select('shape', 'Kształt', 'bar', [['bar', 'Prosty na nóżkach'], ['arc', 'Łuk']]) },
      n('h', 'Odstęp od frontu', 30, 15, 60), n('ext', 'Wystawanie poza nóżki', 0, 0, 60), n('T', 'Grubość', 9, 6, 16), n('W', 'Szerokość', 12, 8, 25), { ...msel('4', ['3', '4', '5']) },
    ],
    normalize: (prev, next) => (prev.cS !== next.cS ? { ...next, c: Number(next.cS) } : next),
    build: furnitureHandle,
  },
  {
    type: 'furnitureFoot', label: 'Nóżka meblowa', category: 'useful', hole: false,
    tags: 'noga stopka meble szafka stół filc',
    description: 'Okrągła albo kwadratowa, zwężana, z wnęką na filc lub gumę i otworem na wkręt w środku wnęki.',
    params: [{ ...select('shape', 'Kształt', 'round', [['round', 'Okrągła'], ['square', 'Kwadratowa']]) }, n('D', 'Średnica / bok', 40, 15, 120), n('H', 'Wysokość', 30, 5, 200), n('taper', 'Zwężenie ku dołowi', 15, 0, 50, 1, { hint: '% zwężenia od góry do podłogi.' }), n('pad', 'Wnęka na filc', 1.5, 0, 5, 0.5, { hint: '0 = bez wnęki.' }), n('screwD', 'Średnica wkrętu', 4, 0, 6, 0.5, { hint: '0 = bez otworu (do przyklejenia).' })],
    build: furnitureFoot,
  },
  {
    type: 'cornerGuard', label: 'Narożnik wzmacniający', category: 'useful', hole: false,
    tags: 'kątownik róg skrzynia wzmocnienie',
    description: 'Zewnętrzny: nakładka na róg skrzyni (trzy ścianki). Wewnętrzny: kątownik z żebrem do środka ramy. Z otworami na wkręty albo bez.',
    params: [{ ...select('kind', 'Rodzaj', 'outer', [['outer', 'Zewnętrzny (na róg)'], ['inner', 'Wewnętrzny (kątownik z żebrem)']]) }, n('S', 'Długość ramion', 35, 15, 120), n('W', 'Szerokość', 20, 10, 80, 1, { show: (p) => p.kind === 'inner' }), n('T', 'Grubość', 3, 2, 8, 0.5), ...scr],
    build: cornerGuard,
  },
  {
    type: 'magnetCatch', label: 'Zatrzask magnetyczny', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'magnes zamknięcie drzwiczki szafka',
    description: 'Para klocków z gniazdami na magnesy walcowe: jeden na korpus, drugi na drzwiczki. Magnes wklej na kropli kleju.',
    params: [n('d', 'Średnica magnesu', 8, 3, 25, 0.5), n('h', 'Grubość magnesu', 3, 1, 10, 0.5), ...scr, { key: 'single', label: 'Tylko klocek do szafki', type: 'bool', def: false, show: (p) => !!p.single }, adv('floor', 'Grubość pod magnesem', 1.2, 0.4, 4, 0.2, { hint: 'Cieńsza = mocniej trzyma.' }), adv('side', 'Ścianka wokół magnesu', 3, 1.2, 8, 0.2)],
    build: magnetCatch,
  },
  {
    type: 'wallBumper', label: 'Odbój ścienny', category: 'useful', hole: false,
    tags: 'stoper klamka drzwi ściana',
    description: 'Okrągły odbój na ścianę za klamkę albo na drzwi, z wnęką na filc lub gumę przyklejaną na czoło.',
    params: [n('D', 'Średnica', 35, 15, 80), n('H', 'Wysokość', 20, 6, 60), n('screwD', 'Średnica wkrętu', 4, 0, 6, 0.5, { hint: '0 = bez otworu (na taśmę).' }), adv('pad', 'Głębokość wnęki na filc', 2, 0, 5, 0.2)],
    build: wallBumper,
  },
  {
    type: 'mountWedge', label: 'Klin montażowy i podkładki', category: 'useful', hole: false,
    tags: 'podkładka poziomowanie dystans meble',
    description: 'Klin o zadanym kącie (z ryflowaniem) albo zestaw podkładek poziomujących z wycięciem na wkręt; nacięcia na końcu mówią, która jest która.',
    params: [
      { ...select('mode', 'Rodzaj', 'wedge', [['wedge', 'Klin'], ['shims', 'Podkładki poziomujące']]) },
      n('L', 'Długość', 60, 15, 200), n('W', 'Szerokość', 25, 8, 100),
      { key: 'angle', label: 'Kąt', type: 'number', def: 10, min: 1, max: 40, step: 0.5, unit: '°', show: (p) => p.mode !== 'shims' },
      n('h0', 'Grubość cieńszego końca', 1, 0.4, 20, 0.2, { show: (p) => p.mode !== 'shims' }),
      { key: 'ribbed', label: 'Ryflowanie', type: 'bool', def: true, show: (p) => p.mode !== 'shims' },
      n('t0', 'Najcieńsza podkładka', 1, 0.4, 10, 0.2, { show: (p) => p.mode === 'shims' }),
      n('step', 'Co ile grubsza', 1, 0.2, 5, 0.2, { show: (p) => p.mode === 'shims' }),
      count('N', 'Ile podkładek', 5, 1, 12),
    ],
    build: wedgeShim,
  },
  {
    type: 'ventGrille', label: 'Kratka wentylacyjna', category: 'useful', hole: false,
    options: { magnets: true },
    tags: 'wentylacja kratka anemostat rura łazienka',
    description: 'Okrągła z kołnierzem do rury (Ø100/125/150) albo prostokątna na wkręty; szczeliny, otwory albo drobna siatka przeciw owadom.',
    params: [{ ...select('shape', 'Kształt', 'round', [['round', 'Okrągła na rurę'], ['rect', 'Prostokątna']]) }, n('D', 'Średnica rury', 100, 40, 200, 1, { show: (p) => p.shape !== 'rect' }), n('W', 'Szerokość', 120, 40, 250, 1, { show: (p) => p.shape === 'rect' }), n('H', 'Wysokość', 80, 40, 250, 1, { show: (p) => p.shape === 'rect' }), { ...select('pattern', 'Otwory', 'slots', [['slots', 'Szczeliny'], ['holes', 'Okrągłe otwory'], ['mesh', 'Siatka przeciw owadom']]) }, n('open', 'Szerokość szczeliny / otworu', 5, 2, 15, 0.5), adv('T', 'Grubość kratki', 2, 1.2, 5, 0.2), adv('spig', 'Długość kołnierza na rurę', 15, 5, 40, 1), adv('rim', 'Szerokość ramki', 8, 3, 25, 0.5)],
    build: ventGrille,
  },
  {
    type: 'boardJoint', label: 'Złączka do płyt (regał)', category: 'useful', hole: false,
    description: 'Łączy płyty kupnego regału (sklejka, MDF, płyta meblowa): rdzeń z ramionami, w które wsuwasz płyty. Narożnik, trójnik albo krzyżak. Dwie na każdy węzeł: z przodu i z tyłu.',
    params: [
      select('arms', 'Kształt', 'rlu', [['ru', 'Narożnik (L)'], ['rlu', 'Trójnik (T)'], ['rlud', 'Krzyżak (+)']]),
      n('t', 'Grubość płyty', 18, 6, 30, 0.5),
      n('L', 'Długość wzdłuż płyty', 40, 20, 100),
      bool('holes', 'Otwory na wkręty', true),
      adv('s', 'Długość ramion', 25, 12, 50),
      adv('w', 'Grubość ścianki', 3, 2, 6, 0.5),
      adv('cl', 'Luz na płytę', 0.3, 0, 1, 0.05),
      adv('screwD', 'Średnica wkrętu', 3, 2.5, 5, 0.5),
    ],
    build: boardJoint,
  },
  {
    type: 'hingedDoor', label: 'Drzwiczki z zawiasem', category: 'useful', hole: false,
    keepPose: true,
    description: 'Drzwiczki i listwa z zawiasem na całej długości, drukowane razem, od razu złożone. Oś: filament 1,75 mm. Listwę przykręcasz obok otworu, gniazda na magnesy trzymają drzwiczki zamknięte.',
    params: [
      select('piece', 'Element', 'door', [['door', 'Drzwiczki'], ['strip', 'Listwa zawiasu']]),
      n('W', 'Szerokość drzwiczek', 150, 40, 300),
      n('H', 'Wysokość drzwiczek', 200, 40, 300),
      { ...select('handle', 'Uchwyt', 'knob', [['none', 'Bez'], ['knob', 'Otwór na gałkę M4'], ['notch', 'Wycięcie na palec']]), show: (p) => p.piece !== 'strip' },
      bool('magnets', 'Gniazda na magnesy', true, { show: (p) => p.piece !== 'strip' }),
      n('magD', 'Magnes: średnica', 8, 4, 15, 1, { show: (p) => p.piece !== 'strip' && p.magnets !== false, more: true }),
      n('magH', 'Magnes: wysokość', 3, 1, 5, 0.5, { show: (p) => p.piece !== 'strip' && p.magnets !== false, more: true }),
      n('screwD', 'Średnica wkrętu', 4, 3, 5, 0.5, { show: (p) => p.piece === 'strip' }),
      adv('T', 'Grubość', 4, 3, 8, 0.5),
      adv('strip', 'Szerokość listwy', 18, 12, 40, 1),
      adv('luz', 'Luz zawiasu', 0.4, 0.3, 0.8, 0.05),
    ],
    build: hingedDoor,
    // Podgląd: drzwiczki obracają się na osi zawiasu (do 110°), listwa stoi.
    motions: (p) => {
      const { xa, R } = doorSizes(p);
      return [{ key: 'open', label: 'Drzwiczki', group: '', pieces: ['door'], move: [0, 0, 0], turn: { axis: [0, 1, 0], at: [xa, 0, R], deg: -110 } }];
    },
  },
  // ---- home
  {
    type: 'keyShelf', label: 'Wieszak na klucze z półką', category: 'useful', hole: false,
    options: { magnets: true, infill: true },
    tags: 'klucze półka przedpokój portfel',
    description: 'Haczyki na klucze, nad nimi półeczka z rantem na portfel, telefon albo listy.',
    params: [count('N', 'Liczba haczyków', 4, 1, 10), n('L', 'Szerokość', 160, 60, 250), n('H', 'Wysokość płytki', 70, 40, 140), n('Ds', 'Głębokość półki', 40, 15, 90), n('D', 'Wysięg haczyka', 20, 10, 40), n('hookW', 'Szerokość haczyka', 8, 5, 20), n('tip', 'Końcówka w górę', 6, 3, 15), ...screwParams, adv('T', 'Grubość płytki', 5, 3, 8, 0.5), adv('st', 'Grubość półki', 3, 2, 6, 0.5), adv('lip', 'Wysokość rantu', 8, 3, 20, 1)],
    build: keyShelf,
  },
  {
    type: 'remoteHolder', label: 'Uchwyt na piloty', category: 'useful', hole: false,
    options: { magnets: true },
    tags: 'pilot telewizor pojemnik',
    description: 'Pudełko z przegródkami na piloty, z przodu niższe. Stoi na stoliku albo wisi na ścianie (otwory w tylnej ściance).',
    params: [count('N', 'Liczba przegródek', 3, 1, 6), n('pw', 'Szerokość przegródki', 55, 30, 90), n('D', 'Głębokość', 35, 20, 60), n('H', 'Wysokość', 90, 50, 150), ...screwParams, adv('wall', 'Grubość ścianek', 2, 1.2, 4, 0.2), adv('front', 'Wysokość przodu (% całości)', 60, 30, 100, 5)],
    build: remoteHolder,
  },
  {
    type: 'broomHolder', label: 'Uchwyt na miotłę i mop', category: 'useful', hole: false,
    tags: 'miotła mop kij ściana',
    description: 'Listwa na ścianę z zatrzaskami na kije: wciskasz kij, trzyma się sam. Podaj średnicę kija.',
    params: [count('N', 'Liczba zatrzasków', 3, 1, 6), n('d', 'Średnica kija', 24, 15, 40, 0.5), ...screwParams, adv('h', 'Wysokość listwy', 20, 12, 40, 1)],
    build: broomHolder,
  },
];
