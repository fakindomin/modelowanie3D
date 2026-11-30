/** Ready models („Projekty”) of the theme „Kuchnia”. */
import type { CrossSection, Manifold } from 'manifold-3d';
import { M, settle } from '../../geom/manifold';
import type { Params, PartDef } from '../def';
import { box, cyl, num, poly, select, union, adv, count, n, nv, C, row } from '../util';
import { P2, arc, ccw, csHole, csHoleX, onSide, rev, screwOf, screwParams, stroke, tearY } from './shared';

/** Under-shelf hook: a C clamp slid over the shelf edge and J hooks under it (side profile, printed on its side). */
function shelfHook(p: Params) {
  const s = num(p, 'shelf') + 0.4, A = num(p, 'A'), t = num(p, 'T'), drop = num(p, 'drop'), r = num(p, 'R'), w = num(p, 'W');
  const top = s + t / 2, bot = -t / 2;
  const pts: P2[] = [[A, top], [0, top], [0, bot], [A, bot], [A, bot - drop], ...arc(A + r, bot - drop, r, 180, 360, 12), [A + 2 * r, bot - drop + r * 0.6]];
  // Slight grip: the upper arm leans 1° towards the lower one.
  return settle(onSide(stroke(pts, t), w));
}

/** Tiered spice rack: steps for jars, each with a front lip (side profile, extruded to the width). */
function spiceRack(p: Params) {
  const jar = num(p, 'jar'), k = Math.max(1, Math.round(num(p, 'steps'))), rise = num(p, 'rise'), per = Math.max(1, Math.round(num(p, 'per'))), t = nv(p, 'wall', 3);
  const dep = jar + 4, W = per * (jar + 3) + 2 * t;
  const pts: P2[] = [[0, 0]];
  for (let i = 0; i < k; i++) {
    const y = (i + 1) * rise, x = i * dep;
    pts.push([x, y], [x + 2, y], [x + 2, y + 5], [x + 3.5, y + 5], [x + 3.5, y], [x + dep, y]);
  }
  pts.push([k * dep, 0]);
  const prof = ccw(pts);
  // Hollow under the steps: tunnels open at the bottom with a 45° roof, so the steps print without supports.
  const tw = 2.4;
  let core = prof;
  for (let i = 0; i < k; i++) {
    const x0 = i * dep + tw, x1 = (i + 1) * dep - tw, yc = (i + 1) * rise - tw, half = (x1 - x0) / 2;
    if (yc - half > 3) core = core.subtract(ccw([[x0, -1], [x1, -1], [x1, yc - half], [x0 + half, yc], [x0, yc - half]]));
  }
  // Side walls keep jars from sliding off the ends.
  const body = core.extrude(W - 2 * t).translate([0, 0, t]);
  const side = prof.offset(1.5, 'Miter').intersect(poly([[0, 0], [k * dep, 0], [k * dep, k * rise + 12], [0, k * rise + 12]]));
  return settle(union([body, side.extrude(t), side.extrude(t).translate([0, 0, W - t])]).rotate([90, 0, 0]));
}

/** Rack for lids, boards or plates: a base with upright fins. */
function slotRack(p: Params) {
  const k = Math.max(1, Math.round(num(p, 'N'))), gap = num(p, 'gap'), H = num(p, 'H'), D = num(p, 'D'), t = num(p, 'T');
  const L = k * gap + (k + 1) * t;
  const fins = Array.from({ length: k + 1 }, (_, i) => {
    const x = i * (gap + t);
    // Fins slope down towards the front: wide at the back, 45° at the top.
    return M()
      .CrossSection.ofPolygons([[[0, 0], [D, 0], [D, H * 0.35], [D * 0.35, H], [0, H]] as P2[]])
      .extrude(t)
      .rotate([90, 0, 90])
      .translate([x, 0, 0]);
  });
  return settle(union([box(0, 0, 0, L, D, nv(p, 'base', 3)), ...fins]));
}

/** Bag clip: a C-shaped sleeve and a rod pressed into it over the folded bag. Two pieces side by side. */
function bagClip(p: Params) {
  const L = num(p, 'L'), d = num(p, 'd'), bag = num(p, 'bag'), t = nv(p, 'wall', 1.8);
  const C = M().CrossSection;
  // Flat bottom where the round would start to overhang more than 45°.
  const flat = (cs: CrossSection, r: number) => cs.subtract(C.square([4 * r, r], true).translate([0, -r * 1.2]));
  const rod = flat(C.circle(d / 2, 48), d / 2);
  const Ri = d / 2 + bag, Ro = Ri + t;
  let sleeve = C.circle(Ro, 64).subtract(C.circle(Ri, 64)).subtract(C.square([d * 0.78, Ro], false).translate([-d * 0.39, Ri * 0.2]));
  sleeve = flat(sleeve, Ro);
  // Section in Y/Z (its flat on the bed), length along X.
  const bar = (cs: CrossSection) => cs.extrude(L).rotate([90, 0, 90]);
  // Each piece on the bed by its own flat.
  return settle(union([settle(bar(rod)), settle(bar(sleeve)).translate([0, d / 2 + Ro + 4, 0])]));
}

/** Funnel: walls at most 45° from vertical, a spout and a hanging tab. */
function funnel(p: Params) {
  const D1 = num(p, 'D1'), D2 = num(p, 'D2'), Ls = num(p, 'Ls'), t = nv(p, 'wall', 1.6);
  const h = Math.max(num(p, 'H'), (D1 - D2) / 2 + 2);
  // Built mouth up: spout on the bed, the cone opens upwards.
  const prof = ccw([[D2 / 2 - t, 0], [D2 / 2, 0], [D2 / 2, Ls], [D1 / 2, Ls + h], [D1 / 2, Ls + h + 3], [D1 / 2 - t, Ls + h + 3], [D1 / 2 - t, Ls + h], [D2 / 2 - t, Ls + t * 0.6]]);
  let m = M().Manifold.revolve(prof, 96);
  // Air groove along the spout so it does not seal the bottle neck.
  m = m.subtract(box(D2 / 2 - 0.8, -1, -1, D2 / 2 + 1, 1, Ls * 0.8));
  return settle(m);
}

/** Measuring cup for a given volume (to the brim), with a tab handle. */
function measureCup(p: Params) {
  const V = num(p, 'V') * 1000, D = num(p, 'D'), t = nv(p, 'wall', 1.8), floor = nv(p, 'floor', 2);
  const r = D / 2 - t, h = V / (Math.PI * r * r);
  const H = h + floor;
  let m = cyl(H, D / 2, D / 2, 96).subtract(cyl(h + 1, r, r, 96).translate([0, 0, floor]));
  // Handle: a flat tab from the rim with a 45° underside.
  const tab = ccw([[D / 2 - 1, H], [D / 2 + 30, H], [D / 2 + 30, H - 4], [D / 2 + 26, H - 8], [D / 2 - 1, H - 8 - 27]]).extrude(6).rotate([90, 0, 0]).translate([0, 3, 0]);
  m = m.add(tab.intersect(box(D / 2 - 1.5, -10, 0, D / 2 + 40, 10, H)).subtract(cyl(H + 2, r, r, 96).translate([0, 0, floor])));
  return settle(m);
}

/** One end of the paper-towel rod: bracket profile for the wall or under a cabinet. */
function towelBracket(mode: string, A: number, rN: number, w: number, sd: number, st = 18, Ud = 40): Manifold {
  const t = 5;
  if (mode === 'shelf') {
    // U slid onto the shelf's front edge (shelf at y 0..st, going in towards +x), the arm hangs below it.
    const g = 0.3, tu = 4, xa = 5, xk = xa + rN + 3, top = st + g;
    let cs = C().square([Ud + tu, tu]).translate([-tu, top]).add(C().square([tu, top + 2 * tu]).translate([-tu, -tu])).add(C().square([Ud + tu, tu]).translate([-tu, -tu]));
    // Lead-in at the mouth and a bump that pinches the shelf.
    cs = cs.subtract(ccw([[Ud - 3, top + 0.01], [Ud + 0.01, top + 0.01], [Ud + 0.01, top + 2]])).subtract(ccw([[Ud - 3, -0.01], [Ud + 0.01, -2], [Ud + 0.01, -0.01]]));
    cs = cs.add(C().circle(0.7, 16).translate([Ud - 6, 0]));
    cs = cs.add(C().square([10, A]).translate([xa - 5, -A]));
    cs = cs.add(C().hull([C().square([10, 1]).translate([xa - 5, -A]), C().circle(rN + 4, 48).translate([xk, -A])]));
    cs = cs.subtract(C().circle(rN, 48).translate([xk, -A])).subtract(C().square([2 * rN, 3 * rN]).translate([-rN, 0]).rotate(-45).translate([xk, -A]));
    return cs.extrude(w);
  }
  if (mode === 'under') {
    const hp = 50, xa = hp / 2;
    const xk = xa + rN + 3;
    let cs = C().square([hp, t]).translate([0, -t]).add(C().square([10, A]).translate([xa - 5, -A]));
    cs = cs.add(C().hull([C().square([10, 1]).translate([xa - 5, -A]), C().circle(rN + 4, 48).translate([xk, -A])]));
    cs = cs.subtract(C().circle(rN, 48).translate([xk, -A])).subtract(C().square([2 * rN, 3 * rN]).translate([-rN, 0]).rotate(-45).translate([xk, -A]));
    let m = cs.extrude(w);
    if (sd) for (const x of [8, hp - 8]) m = m.subtract(csHole(0, 0, t, sd).rotate([90, 0, 0]).translate([x, 0, w / 2]));
    return m;
  }
  const hp = 60;
  const xN = t + A, yN = hp / 2 + 4;
  let cs = C().square([t, hp]).add(C().square([A, 10]).translate([t - 0.01, hp / 2 - 5])).add(C().circle(rN + 4, 48).translate([xN, yN]));
  cs = cs.subtract(C().circle(rN, 48).translate([xN, yN])).subtract(C().square([2 * rN, 2 * rN]).translate([xN - rN, yN]));
  let m = cs.extrude(w);
  if (sd) for (const y of [8, hp - 8]) m = m.subtract(csHoleX(y, w / 2, t, sd).translate([t / 2, 0, 0]));
  return m;
}

/** A piece of the rod: a hollow tube with a pin, a socket or a spigot at the ends (45° shoulders and ceilings). */
function rodPiece(len: number, r: number, rp: number, pinL: number, bottom: 'pin' | 'socket', top: 'pin' | 'spigot'): Manifold {
  const ri = r - 2.4, sh = r - rp, zb = bottom === 'pin' ? pinL + sh : 0, zt = zb + len;
  const pts: P2[] = bottom === 'pin' ? [[0, 0], [rp, 0], [rp, pinL], [r, zb]] : [[0, 0], [r, 0]];
  if (top === 'pin') pts.push([r, zt], [rp, zt + sh], [rp, zt + sh + pinL], [0, zt + sh + pinL]);
  else pts.push([r, zt], [ri - 0.25, zt], [ri - 0.25, zt + 15], [0, zt + 15]);
  // Below: a thin bore through the pin opens the hollow (no closed void), widening at 45°.
  const low: P2[] = bottom === 'pin' ? [[0, -1], [1.5, -1], [1.5, zb - (ri - 1.5)], [ri, zb]] : [[0, -1], [ri, -1]];
  const cav: P2[] = top === 'pin' ? [...low, [ri, zt - ri], [0, zt]] : [...low, [ri, zt - 2.25], [ri - 2.25, zt], [ri - 2.25, zt + 16], [0, zt + 16]];
  return rev(pts, 64).subtract(rev(cav, 64));
}

/** Paper towel holder: two brackets and a rod (split in two when the roll is wider than the bed). */
function paperTowelHolder(p: Params) {
  const RW = num(p, 'RW'), rd = num(p, 'rd'), A = num(p, 'A'), w = 15, rN = 5.4, rp = 5, sd = screwOf(p);
  const br = towelBracket(String(p.mode ?? 'wall'), A, rN, w, sd, num(p, 'st') || 18, nv(p, 'Ud', 40));
  const len = RW + 6, pinL = w + 2;
  const pieces: Manifold[] = [br, br];
  if (len + 2 * pinL + 2 * (rd / 2 - rp) <= 245) pieces.push(rodPiece(len, rd / 2, rp, pinL, 'pin', 'pin'));
  else {
    const h = len / 2;
    pieces.push(rodPiece(h, rd / 2, rp, pinL, 'pin', 'spigot'), rodPiece(h, rd / 2, rp, pinL, 'socket', 'pin'));
  }
  return row(pieces, 8);
}

/** Trivet: a lattice of hexagons in a solid rim, feet on top (it is used the other way up). */
function trivet(p: Params) {
  const S = num(p, 'S'), T = nv(p, 'T', 6), cell = num(p, 'cell'), rib = nv(p, 'rib', 3), rim = nv(p, 'rim', 8);
  const round = p.shape !== 'square';
  const outer = round ? C().circle(S / 2, 128) : C().square([S, S], true).offset(8, 'Round', undefined, 24).offset(-8, 'Round', undefined, 24);
  const inner = round ? C().circle(S / 2 - rim, 128) : C().square([S - 2 * rim, S - 2 * rim], true);
  const holes: CrossSection[] = [];
  const r = cell / 2, dx = cell + rib, dy = dx * 0.866;
  for (let j = -Math.ceil(S / dy); j <= Math.ceil(S / dy); j++)
    for (let i = -Math.ceil(S / dx); i <= Math.ceil(S / dx); i++) holes.push(C().circle(r / 0.866, 6).rotate(30).translate([i * dx + (j % 2 ? dx / 2 : 0), j * dy]));
  const lattice = C().union(holes).intersect(inner);
  let m = outer.subtract(lattice).extrude(T);
  const rf = S / 2 - rim / 2;
  for (const a of round ? [90, 210, 330] : [45, 135, 225, 315]) {
    const rr = round ? rf : rf * Math.SQRT2 - 2;
    m = m.add(cyl(3, rim / 2 - 0.5, rim / 2 - 1.5, 32).translate([rr * Math.cos((a * Math.PI) / 180), rr * Math.sin((a * Math.PI) / 180), T - 0.01]));
  }
  return settle(m);
}

/** Capsule rack: a plate with seats for the capsules' rims and a frame that stands on the table. */
const CAPS: Record<string, { body: number; rim: number; h: number }> = {
  nespresso: { body: 30.5, rim: 37.5, h: 28 },
  dolce: { body: 46.5, rim: 53.5, h: 50 },
};

function capsuleRack(p: Params) {
  const c = CAPS[String(p.kind)] ?? CAPS.nespresso, cols = Math.max(1, Math.round(num(p, 'cols'))), rows = Math.max(1, Math.round(num(p, 'rows')));
  const T = 4, wall = 2.4, pitch = c.rim + 3;
  const W = cols * pitch + 2 * wall + 2, D = rows * pitch + 2 * wall + 2, Hf = c.h + 6;
  // The plate is printed on the bed, its top (where capsules go in) down: the seats are 45° cones.
  let m = box(0, 0, 0, W, D, T).add(box(0, 0, 0, W, D, Hf).subtract(box(wall, wall, -1, W - wall, D - wall, Hf + 1)));
  const holes: Manifold[] = [];
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const x = wall + 1 + pitch / 2 + i * pitch, y = wall + 1 + pitch / 2 + j * pitch;
      const dz = (c.rim - c.body) / 2;
      holes.push(cyl(T + 2, c.body / 2 + 0.3, c.body / 2 + 0.3, 64).translate([x, y, -1]), cyl(dz, c.rim / 2 + 0.3, c.body / 2 + 0.3, 64).translate([x, y, -0.01]));
    }
  m = m.subtract(union(holes));
  return settle(m);
}

/** Plastic bag organizer: a tall box, stuffed from the top, bags pulled out of the round opening at the bottom. */
function bagOrganizer(p: Params) {
  const W = num(p, 'W'), D = num(p, 'D'), H = num(p, 'H'), t = nv(p, 'wall', 2), r = num(p, 'hole') / 2;
  const sq = C().square([W - 16, D - 16], true).offset(8, 'Round', undefined, 24);
  let m = sq.extrude(H).subtract(sq.offset(-t, 'Round', undefined, 24).extrude(H).translate([0, 0, t]));
  const zc = Math.max(r + t + 6, 40);
  m = m.subtract(tearY(r, -D / 2 - 1, -D / 2 + t + 1, 0, zc));
  const sd = screwOf(p);
  if (sd) for (const x of [-W / 4, W / 4]) m = m.subtract(csHole(0, 0, t, sd).rotate([90, 0, 0]).translate([x, D / 2, H - 20]));
  return settle(m);
}

export const KITCHEN_DEFS: PartDef[] = [
  {
    type: 'shelfHook',
    tags: 'wieszak hak kubek ścierka kabel szafka',
    label: 'Haczyk pod półkę',
    category: 'useful',
    hole: false,
    description: 'Wsuwany na brzeg półki: kubki, ścierki, kable wiszą pod spodem. Podaj grubość półki. Drukuje się na boku.',
    params: [n('shelf', 'Grubość półki', 18, 5, 40, 0.5, { hint: 'Zmierz suwmiarką. Haczyk dodaje 0,4 mm luzu.' }), n('A', 'Głębokość wsunięcia', 40, 15, 120), n('drop', 'Opuszczenie haczyka', 25, 5, 100), n('R', 'Promień haczyka', 12, 5, 40), n('T', 'Grubość', 4, 2.5, 8, 0.5), n('W', 'Szerokość', 15, 6, 40)],
    build: shelfHook,
  },
  {
    type: 'spiceRack',
    options: { magnets: true, infill: true },
    tags: 'przyprawy słoiczki półka stojak organizer szafka',
    label: 'Przyprawnik schodkowy',
    category: 'useful',
    hole: false,
    description: 'Schodki na słoiczki: każdy rząd wyżej, z rantem z przodu. Podaj średnicę słoiczka i ile ich stoi w rzędzie.',
    params: [n('jar', 'Średnica słoiczka', 45, 20, 100), count('per', 'Słoiczków w rzędzie', 4, 1, 10), count('steps', 'Liczba schodków', 3, 1, 5), n('rise', 'Wysokość schodka', 22, 10, 50), adv('wall', 'Grubość ścianki', 3, 2, 6, 0.2)],
    build: spiceRack,
  },
  {
    type: 'slotRack',
    options: { infill: true },
    tags: 'garnki deska do krojenia blacha organizer szafka suszarka',
    label: 'Stojak na pokrywki i deski',
    category: 'useful',
    hole: false,
    description: 'Podstawa z pionowymi przegrodami: pokrywki, deski do krojenia, talerze, płyty, tablety. Odstęp = grubość rzeczy + zapas.',
    params: [count('N', 'Liczba przegródek', 5, 1, 15), n('gap', 'Szerokość przegródki', 25, 5, 80, 1, { hint: 'Grubość deski albo uchwytu pokrywki + 3–5 mm.' }), n('H', 'Wysokość przegród', 70, 20, 200), n('D', 'Głębokość', 90, 30, 250), n('T', 'Grubość przegrody', 3, 1.6, 8, 0.2), adv('base', 'Grubość podstawy', 3, 2, 10, 0.5)],
    build: slotRack,
  },
  {
    type: 'bagClip',
    options: { texture: false },
    tags: 'zamknięcie torebka spinacz chipsy kawa zapięcie',
    label: 'Klips do woreczków',
    category: 'useful',
    hole: false,
    description: 'Zamknięcie do torebek: pręt i rurka z wycięciem. Złożoną torebkę dociskasz prętem w rurkę. Dwie części obok siebie.',
    params: [n('L', 'Długość', 110, 40, 250), n('d', 'Średnica pręta', 6, 4, 12, 0.5), n('bag', 'Miejsce na torebkę', 0.6, 0.2, 2, 0.1, { hint: 'Grubsze torebki (kawa, karma): 0,8–1.' }), adv('wall', 'Grubość tulejki', 1.8, 1.2, 3.5, 0.1, { hint: 'Cieńsza = łatwiej wcisnąć, grubsza = mocniej trzyma.' })],
    build: bagClip,
  },
  {
    type: 'funnel', label: 'Lejek', category: 'useful', hole: false,
    tags: 'przelewanie olej płyn',
    description: 'Lejek z rowkiem powietrznym na wylewce. Ścianki nie bardziej płaskie niż 45°, więc wysokość rośnie sama przy szerokim wlocie.',
    params: [n('D1', 'Średnica wlotu', 80, 20, 200), n('D2', 'Średnica wylewki', 10, 3, 40, 0.5), n('Ls', 'Długość wylewki', 25, 5, 80), n('H', 'Wysokość stożka', 40, 10, 150), adv('wall', 'Grubość ścianki', 1.6, 0.8, 4, 0.1)],
    build: funnel,
  },
  {
    type: 'measureCup', label: 'Miarka', category: 'useful', hole: false,
    tags: 'odmierzanie pojemność kubek ml',
    description: 'Miarka o zadanej pojemności (do pełna): wysokość liczy się sama ze średnicy. Na przyprawy, karmę, nawozy.',
    params: [n('V', 'Pojemność', 50, 1, 500, 1, { hint: 'ml (= cm³).' }), n('D', 'Średnica', 45, 15, 120), adv('wall', 'Grubość ścianki', 1.8, 1, 4, 0.1), adv('floor', 'Grubość dna', 2, 1, 5, 0.2)],
    build: measureCup,
  },
  // ---- kitchen
  {
    type: 'paperTowelHolder', label: 'Uchwyt na ręcznik papierowy', category: 'useful', hole: false,
    options: { magnets: true },
    tags: 'ręcznik papierowy rolka kuchnia',
    description: 'Dwa wsporniki (na ścianę, pod szafkę albo nasuwane na półkę jak litera U) i drążek z czopami. Szerszy drążek drukuje się z dwóch połówek wsuwanych jedna w drugą.',
    params: [select('mode', 'Montaż', 'wall', [['wall', 'Na ścianę'], ['under', 'Pod szafkę (na wkręty)'], ['shelf', 'Nasuwany na półkę (U)']]), n('st', 'Grubość półki', 18, 5, 40, 0.5, { hint: 'Zmierz suwmiarką; uchwyt trzyma się na wcisk.', show: (p) => p.mode === 'shelf' }), n('RW', 'Szerokość rolki', 230, 100, 300), n('rd', 'Średnica drążka', 30, 20, 38, 1, { hint: 'Mniejsza niż otwór tulejki (zwykle 40 mm).' }), n('A', 'Odstęp drążka od ściany / półki', 70, 50, 120, 1, { hint: 'Połowa średnicy pełnej rolki i trochę zapasu.' }), ...screwParams.map((q) => ({ ...q, show: (p: Params) => p.mode !== 'shelf' && (q.show ? q.show(p) : true) })), adv('Ud', 'Głębokość nasunięcia na półkę', 40, 20, 80, 1)],
    build: paperTowelHolder,
  },
  {
    type: 'trivet', label: 'Podkładka pod garnek', category: 'useful', hole: false,
    options: { infill: true },
    tags: 'garnek podstawka gorące',
    description: 'Ażurowa podkładka z sześciokątów, pełny rant i nóżki. Na gorące garnki drukuj z PETG albo ASA (PLA mięknie od 60 °C).',
    params: [select('shape', 'Kształt', 'round', [['round', 'Okrągła'], ['square', 'Kwadratowa']]), n('S', 'Średnica / bok', 180, 100, 240), n('cell', 'Wielkość oczek', 14, 6, 30), adv('T', 'Grubość', 6, 3, 12, 0.5), adv('rib', 'Szerokość żeberek', 3, 1.6, 6, 0.2), adv('rim', 'Szerokość rantu', 8, 4, 20, 1)],
    build: trivet,
  },
  {
    type: 'capsuleRack', label: 'Stojak na kapsułki', category: 'useful', hole: false,
    options: { magnets: true },
    tags: 'kawa kapsułki ekspres',
    description: 'Płyta z gniazdami na kapsułki (wiszą za rant) na ramce, która stoi na blacie albo w szufladzie.',
    params: [select('kind', 'Kapsułki', 'nespresso', [['nespresso', 'Nespresso (Original)'], ['dolce', 'Dolce Gusto']]), count('cols', 'Kolumny', 5, 1, 10), count('rows', 'Rzędy', 4, 1, 10)],
    build: capsuleRack,
  },
  {
    type: 'bagOrganizer', label: 'Pojemnik na reklamówki', category: 'useful', hole: false,
    tags: 'reklamówki torby foliówki',
    description: 'Wysokie pudełko na drzwi szafki albo ścianę: reklamówki wkładasz od góry, wyciągasz przez otwór na dole.',
    params: [n('W', 'Szerokość', 120, 80, 200), n('D', 'Głębokość', 100, 60, 160), n('H', 'Wysokość', 220, 120, 250), n('hole', 'Otwór na dole', 60, 30, 100), ...screwParams, adv('wall', 'Grubość ścianki', 2, 1.2, 4, 0.2)],
    build: bagOrganizer,
  },
];
