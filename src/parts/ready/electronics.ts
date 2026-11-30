/** Ready models („Projekty”) of the theme „Elektronika”. */
import type { Manifold } from 'manifold-3d';
import { settle } from '../../geom/manifold';
import type { Params, PartDef } from '../def';
import { box, cyl, hex, num, select, union, adv, count, n, nv, C } from '../util';
import { P2, ccw, csHole, scr, screwOf } from './shared';

/** Comb holder: a row of slots for a wire bundle, each narrowed at the top so the wire snaps in. */
function cableComb(p: Params) {
  const k = Math.max(1, Math.round(num(p, 'N'))), d = num(p, 'd') + 0.3, W = num(p, 'W'), t = nv(p, 'wall', 2.2), base = nv(p, 'base', 3);
  const pitch = d + t, L = k * pitch + t, flange = 9, H = base + d + d * 0.35 + 1.5;
  let prof = C().square([L, H]);
  const e = d * 0.72;
  for (let i = 0; i < k; i++) {
    const x = t + d / 2 + i * pitch, b = base, top = b + d;
    // Wider pocket, then 45° narrowing to the entry: the teeth snap round the wire.
    prof = prof.subtract(ccw([[x - d / 2, b], [x + d / 2, b], [x + d / 2, top], [x + e / 2, top + (d - e) / 2], [x + e / 2, H + 1], [x - e / 2, H + 1], [x - e / 2, top + (d - e) / 2], [x - d / 2, top]]));
  }
  // Comb standing up (profile in X/Z), flanges with screw holes at both ends on the bed.
  let m = prof.extrude(W).rotate([90, 0, 0]).translate([flange, W, 0]);
  m = m.add(box(0, 0, 0, L + 2 * flange, W, base));
  const sd = screwOf(p);
  if (sd) for (const x of [flange / 2, L + flange * 1.5]) m = m.subtract(csHole(x, W / 2, base, sd));
  return settle(m);
}

/** Print-in-place cable tie: a toothed strap and a head with a flexible pawl, flat on the bed. */
function zipTie(p: Params) {
  const w = num(p, 'W'), L = Math.max(60, Math.PI * num(p, 'D') + 40), th = nv(p, 'T', 1.4), tp = 1.2, tH = 0.6;
  const hw = w + 3.2;
  let m = box(0, -w / 2, 0, L, w / 2, th);
  // Teeth: vertical face towards the head, slope away from it.
  const teeth: Manifold[] = [];
  for (let x = 14; x < L - 12; x += tp) teeth.push(ccw([[x, 0], [x, tH], [x + tp, 0]]).extrude(w - 1).rotate([90, 0, 0]).translate([0, (w - 1) / 2, th - 0.01]));
  m = m.add(union(teeth));
  // Pointed tail for threading.
  m = m.subtract(ccw([[L - 10, w / 2 + 1], [L + 1, w / 2 + 1], [L + 1, -0.6]]).extrude(th + 2).translate([0, 0, -1])).subtract(ccw([[L - 10, -w / 2 - 1], [L + 1, -0.6], [L + 1, -w / 2 - 1]]).extrude(th + 2).translate([0, 0, -1]));
  // Head: hole along Z for the strap, pawl leaning down from its strap-side wall.
  const hx0 = -9, hx1 = 0, hz = 6;
  let head = box(hx0, -hw / 2, 0, hx1, hw / 2, hz);
  const h0 = -6.6, h1 = h0 + th + tH + 0.8;
  head = head.subtract(box(h0, -(w + 0.5) / 2, -1, h1, (w + 0.5) / 2, hz + 1));
  const pawl = ccw([[h1 + 0.01, 2.6], [h1 + 0.01, 3.8], [h1 - 1.35, 2.45], [h1 - 1.35, 1.25]]).extrude(w - 0.4).rotate([90, 0, 0]).translate([0, (w - 0.4) / 2, 0]);
  head = head.add(pawl);
  return settle(m.add(head));
}

/** Standoff / spacer: round or hex sleeve for an M screw. */
function standoff(p: Params) {
  const L = num(p, 'L'), Md = Number(p.M) || 3, D = Math.max(num(p, 'D'), Md + 2.4), k = Math.max(1, Math.round(num(p, 'N')));
  const body = p.shape === 'hex' ? hex(D, L) : cyl(L, D / 2, D / 2, 48);
  const hole = p.thread === true ? Md * 0.85 : Md + 0.3;
  const one = body.subtract(cyl(L + 2, hole / 2, hole / 2, 32).translate([0, 0, -1]));
  const ms: Manifold[] = [];
  const cols = Math.ceil(Math.sqrt(k));
  for (let i = 0; i < k; i++) ms.push(one.translate([(i % cols) * (D + 3), Math.floor(i / cols) * (D + 3), 0]));
  return settle(union(ms));
}

/** VESA plate for the back of a monitor with standoffs for a Raspberry Pi, an Arduino or any board. */
const BOARDS: Record<string, { w: number; h: number; holes: P2[]; d: number }> = {
  rpi: { w: 85, h: 56, holes: [[3.5, 3.5], [61.5, 3.5], [3.5, 52.5], [61.5, 52.5]], d: 2.3 },
  uno: { w: 68.6, h: 53.3, holes: [[14, 2.5], [15.3, 50.7], [66.1, 7.6], [66.1, 35.5]], d: 2.8 },
};

function vesaMount(p: Params) {
  const V = Number(p.vesa ?? 100), T = nv(p, 'T', 5), hs = nv(p, 'hs', 6);
  const b = p.board === 'custom' ? { w: num(p, 'bw'), h: num(p, 'bh'), holes: [[3.5, 3.5], [num(p, 'bw') - 3.5, 3.5], [3.5, num(p, 'bh') - 3.5], [num(p, 'bw') - 3.5, num(p, 'bh') - 3.5]] as P2[], d: 2.8 } : BOARDS[String(p.board)] ?? BOARDS.rpi;
  const S = Math.max(V + 16, b.w + 12, b.h + 12);
  let m = C().square([S, S], true).offset(-5).offset(5, 'Round', undefined, 24).extrude(T);
  for (const x of [-V / 2, V / 2]) for (const y of [-V / 2, V / 2]) m = m.subtract(csHole(x, y, T, 4));
  const cx = -b.w / 2, cy = -b.h / 2;
  for (const [x, y] of b.holes) m = m.add(cyl(hs, 3.2, 3.2, 32).subtract(cyl(hs + 1, b.d / 2, b.d / 2, 16).translate([0, 0, 1])).translate([cx + x, cy + y, T - 0.01]));
  // Slots for cable ties at the sides.
  for (const s of [-1, 1]) m = m.subtract(box(s * (S / 2 - 8) - 2, -6, -1, s * (S / 2 - 8) + 2, 6, T + 1));
  return settle(m);
}

export const ELECTRONICS_DEFS: PartDef[] = [
  // cables and desk
  {
    type: 'cableComb', label: 'Uchwyt grzebieniowy na wiązkę', category: 'useful', hole: false,
    tags: 'kable przewody grzebień porządek wiązka',
    description: 'Rząd szczelin na przewody, każda zwężona u góry: przewód wciska się i zostaje. Przykręcany albo na taśmę.',
    params: [count('N', 'Liczba kanałów', 6, 1, 30), n('d', 'Średnica przewodu', 5, 1.5, 20, 0.5), n('W', 'Grubość grzebienia', 10, 4, 30), ...scr, adv('wall', 'Grubość ząbków', 2.2, 1.2, 5, 0.1), adv('base', 'Grubość podstawy', 3, 1.6, 6, 0.2)],
    build: cableComb,
  },
  {
    type: 'zipTie', label: 'Opaska zaciskowa (print-in-place)', category: 'useful', hole: false,
    keepPose: true,
    options: { texture: false },
    tags: 'trytytka opaska zip tie kable',
    description: 'Pasek z ząbkami i zamek z języczkiem drukowane razem, na płasko. Drukuj z PETG albo nylonu: z PLA pęka przy zginaniu.',
    params: [n('D', 'Największa średnica wiązki', 30, 5, 120), n('W', 'Szerokość paska', 5, 3.5, 10, 0.5), adv('T', 'Grubość paska', 1.4, 1, 2.5, 0.1)],
    build: zipTie,
  },
  {
    type: 'standoff', label: 'Dystans / tuleja montażowa', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'tulejka podkładka śruba elektronika płytka',
    description: 'Tulejka pod śrubę M2,5–M8, okrągła albo sześciokątna, kilka sztuk naraz. Opcjonalnie otwór pod wkręcenie śruby.',
    params: [{ ...select('M', 'Śruba', '3', [['2.5', 'M2,5'], ['3', 'M3'], ['4', 'M4'], ['5', 'M5'], ['6', 'M6'], ['8', 'M8']]) }, n('L', 'Długość', 10, 1, 100, 0.5), n('D', 'Średnica zewnętrzna', 6, 4, 30, 0.5), { ...select('shape', 'Kształt', 'round', [['round', 'Okrągła'], ['hex', 'Sześciokątna']]) }, { key: 'thread', label: 'Otwór pod wkręcenie (śruba tnie gwint)', type: 'bool', def: false }, count('N', 'Ile sztuk', 4, 1, 20)],
    build: standoff,
  },
  {
    type: 'vesaMount', label: 'Płytka VESA na płytkę elektroniki', category: 'useful', hole: false,
    options: { infill: true },
    tags: 'monitor vesa raspberry pi płytka',
    description: 'Przykręcana z tyłu monitora (rozstaw VESA 75 albo 100, śruby M4), z kołkami pod Raspberry Pi, Arduino Uno albo własną płytkę i szczelinami na opaski.',
    params: [
      select('vesa', 'Rozstaw VESA', '100', [['75', '75 × 75'], ['100', '100 × 100']]),
      select('board', 'Płytka', 'rpi', [['rpi', 'Raspberry Pi (58 × 49, M2,5)'], ['uno', 'Arduino Uno'], ['custom', 'Własna (otwory w rogach)']]),
      n('bw', 'Szerokość płytki', 80, 30, 150, 0.5, { show: (p) => p.board === 'custom' }),
      n('bh', 'Wysokość płytki', 60, 30, 150, 0.5, { show: (p) => p.board === 'custom' }),
      adv('T', 'Grubość płyty', 5, 3, 8, 0.5),
      adv('hs', 'Wysokość kołków', 6, 3, 15, 0.5),
    ],
    build: vesaMount,
  },
];
