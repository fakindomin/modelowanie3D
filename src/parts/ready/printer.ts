/** Ready models („Projekty”) of the theme „Drukarka 3D”. */
import type { Manifold } from 'manifold-3d';
import { settle } from '../../geom/manifold';
import type { Params, PartDef } from '../def';
import { box, cyl, num, select, union, adv, count, n, nv, C, row } from '../util';
import { ccw, csHole, csHoleX, rev, screwOf, screwParams } from './shared';

/** Spool holder: an arm from the wall, or two uprights on a base with an axle and hub cones. */
function spoolHolder(p: Params) {
  const hub = num(p, 'hub'), SW = num(p, 'SW'), sd = screwOf(p);
  if (p.mode !== 'table') {
    const ra = Math.min(hub / 2 - 3, 18), Lp = Math.max(60, 2 * ra + 20), Hp = Math.max(90, 2 * ra + 50), T = nv(p, 'T', 5);
    let m = box(-Lp / 2, -Hp / 2, 0, Lp / 2, Hp / 2, T);
    const L = SW + 10;
    // Arm with a 45° foot at the plate and a lip at the end.
    let arm = rev([[0, T - 0.01], [ra + 8, T - 0.01], [ra, T + 8], [ra, T + L], [ra + 4, T + L + 4], [ra + 4, T + L + 7], [0, T + L + 7]]);
    // Hollow from the wall side (closed at the lip with a 45° cone).
    arm = arm.subtract(rev([[0, -1], [ra - 3, -1], [ra - 3, T + L - ra], [0, T + L]]));
    m = m.add(arm).subtract(cyl(T + 2, ra - 3, ra - 3, 64).translate([0, 0, -1]));
    if (sd) for (const y of [Hp / 2 - 10, -Hp / 2 + 10]) m = m.subtract(csHole(0, y, T, sd));
    return settle(m);
  }
  const ad = nv(p, 'axle', 20), R = num(p, 'R'), ut = 6, ha = R + 10;
  const span = SW + 12 + 2 * ut;
  // Base with two slots for the uprights.
  const BW = span + 40, BD = 90;
  let base = box(-BW / 2, -BD / 2, 0, BW / 2, BD / 2, 5);
  for (const s of [-1, 1]) base = base.subtract(box(s * (span / 2 - ut / 2) - (ut + 0.3) / 2, -25.15, -1, s * (span / 2 - ut / 2) + (ut + 0.3) / 2, 25.15, 6));
  // Upright, lying flat: trapezoid with a tab below and a U notch for the axle on top.
  let up = ccw([[-40, 0], [40, 0], [16, ha + 14], [-16, ha + 14]]).add(C().square([50, 5]).translate([-25, -5]));
  up = up.subtract(C().circle(ad / 2 + 0.4, 48).translate([0, ha])).subtract(C().square([ad + 0.8, 30]).translate([-(ad + 0.8) / 2, ha]));
  const upright = up.extrude(ut);
  // Axle tube and two hub cones that centre the spool on it.
  const AL = span + 16;
  const axle = cyl(AL, ad / 2, ad / 2, 64).subtract(cyl(AL + 2, ad / 2 - 3, ad / 2 - 3, 48).translate([0, 0, -1]));
  const cone = rev([[ad / 2 + 0.3, 0], [hub / 2 + 6, 0], [hub / 2 + 6, 2.5], [hub / 2 - 0.3, 2.5], [hub / 2 - 0.3, 12], [ad / 2 + 0.3, 12]]);
  return row([base, upright, upright, axle, cone, cone], 6);
}

/** Filament guide: a plate for the wall or frame and an arm with a ring for a PTFE tube or bare filament. */
function filamentGuide(p: Params) {
  const A = num(p, 'A'), w = nv(p, 'W', 10), t = nv(p, 'T', 4), P = 44, hole = p.kind === 'filament' ? 2.4 : 4.3;
  const ro = hole / 2 + 3, xr = t + A;
  let cs = C().square([t, P]).add(C().square([A, 8]).translate([t - 0.01, P / 2 - 4])).add(C().circle(ro, 40).translate([xr, P / 2]));
  cs = cs.subtract(C().circle(hole / 2, 32).translate([xr, P / 2]));
  let m = cs.extrude(w);
  if (p.kind === 'filament') m = m.subtract(cyl(1.4, hole / 2 + 1.2, hole / 2, 32).translate([xr, P / 2, -0.01])).subtract(cyl(1.4, hole / 2, hole / 2 + 1.2, 32).translate([xr, P / 2, w - 1.39]));
  const sd = screwOf(p);
  if (sd) for (const y of [7, P - 7]) m = m.subtract(csHoleX(y, w / 2, t, Math.min(sd, w - 4)).translate([t / 2, 0, 0]));
  return settle(m);
}

/** Spool clip: a U over the spool's rim with a hole for the filament end. */
function spoolClip(p: Params) {
  const ft = num(p, 'ft') + 0.2, Lc = nv(p, 'L', 14), t = 2.4, to = 4.4, w = nv(p, 'W', 10), fd = Number(p.fil ?? 1.75) + 0.45;
  let cs = C().square([t + ft + to, Lc + t]).translate([-t, -Lc]);
  cs = cs.subtract(C().square([ft, Lc + 1]).translate([0, -Lc - 1.01]));
  // Lead-in at the mouth and a small bump that pinches the rim.
  cs = cs.subtract(ccw([[-0.6, -Lc - 0.01], [ft + 0.6, -Lc - 0.01], [ft, -Lc + 1.2], [0, -Lc + 1.2]]));
  cs = cs.add(C().circle(0.5, 16).translate([ft, -Lc + 3]));
  cs = cs.subtract(C().circle(fd / 2, 24).translate([ft + to / 2, -Lc / 2]));
  return settle(cs.extrude(w));
}

/** Nozzle organizer: a block with threaded-nozzle holes and a row for needles and hex keys. */
function nozzleOrganizer(p: Params) {
  const N = Math.max(1, Math.round(num(p, 'N'))), cols = Math.max(1, Math.round(num(p, 'cols'))), d = num(p, 'd'), dep = nv(p, 'depth', 8);
  const tools = Math.max(0, Math.round(num(p, 'tools'))), td = nv(p, 'td', 4), pitch = Math.max(d + 4, 10);
  const rows = Math.ceil(N / cols), H = dep + 3;
  const W = cols * pitch + 6, D = rows * pitch + (tools ? pitch : 0) + 6;
  let m = box(0, 0, 0, Math.max(W, tools * (td + 4) + 8), D, H);
  const holes: Manifold[] = [];
  for (let i = 0; i < N; i++) {
    const x = 3 + pitch / 2 + (i % cols) * pitch, y = D - 3 - pitch / 2 - Math.floor(i / cols) * pitch;
    holes.push(cyl(dep + 1, d / 2, d / 2, 32).translate([x, y, H - dep]), cyl(1, d / 2, d / 2 + 1, 32).translate([x, y, H - 0.99]));
  }
  for (let i = 0; i < tools; i++) holes.push(cyl(H, td / 2, td / 2, 24).translate([6 + td / 2 + i * (td + 4), 3 + pitch / 2, 2]));
  m = m.subtract(union(holes));
  return settle(m);
}

/** Clearance test: a plate with five holes, each a little bigger, and pegs; notches say which gap is which. */
function clearanceTest(p: Params) {
  const d = num(p, 'd'), g0 = num(p, 'g0'), st = num(p, 'step'), k = 5, T = 5;
  const pitch = d + 8, W = k * pitch + 4, D = d + 16;
  let plate = box(0, 0, 0, W, D, T);
  for (let i = 0; i < k; i++) {
    const x = 2 + pitch / 2 + i * pitch, g = g0 + i * st;
    plate = plate.subtract(cyl(T + 2, d / 2 + g, d / 2 + g, 64).translate([x, D / 2, -1]));
    // i + 1 notches on the front edge under the hole.
    for (let j = 0; j <= i; j++) plate = plate.subtract(box(x - (i * 2.2) / 2 + j * 2.2 - 0.6, -1, T - 1.2, x - (i * 2.2) / 2 + j * 2.2 + 0.6, 3, T + 1));
  }
  const peg = rev([[0, 0], [d / 2, 0], [d / 2, 9.4], [d / 2 - 0.6, 10], [0, 10]], 64);
  return row([plate, ...Array.from({ length: k }, () => peg)], 4);
}

export const PRINTER_DEFS: PartDef[] = [
  // ---- 3D printer
  {
    type: 'spoolHolder', label: 'Uchwyt na szpulę filamentu', category: 'useful', hole: false,
    tags: 'filament szpula drukarka 3d stojak',
    description: 'Na ścianę: ramię z kołnierzem, na które wsuwasz szpulę. Na stół: podstawa, dwa stojaki, oś i dwa stożki, które centrują szpulę w otworze.',
    params: [
      select('mode', 'Rodzaj', 'wall', [['wall', 'Ramię na ścianę'], ['table', 'Stojak na stół (oś i stożki)']]),
      n('hub', 'Średnica otworu szpuli', 53, 25, 80, 0.5, { hint: 'Bambu i większość szpul: 52–55 mm, małe szpule: 38 mm.' }),
      n('SW', 'Szerokość szpuli', 70, 30, 120),
      n('R', 'Promień szpuli', 100, 50, 150, 1, { show: (p) => p.mode === 'table' }),
      ...screwParams.map((q) => ({ ...q, show: (p: Params) => p.mode !== 'table' && (q.show ? q.show(p) : true) })),
      adv('axle', 'Średnica osi', 20, 12, 30, 1),
      adv('T', 'Grubość płytki', 5, 3, 10, 0.5),
    ],
    build: spoolHolder,
  },
  {
    type: 'filamentGuide', label: 'Prowadnik filamentu', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'filament drukarka 3d prowadzenie',
    description: 'Płytka na ścianę albo ramę drukarki i ramię z oczkiem: na rurkę PTFE (4 mm) albo na sam filament z fazkami po obu stronach.',
    params: [select('kind', 'Oczko na', 'ptfe', [['ptfe', 'Rurkę PTFE 4 mm'], ['filament', 'Sam filament']]), n('A', 'Wysięg ramienia', 30, 10, 120), ...screwParams, adv('W', 'Szerokość', 10, 6, 20, 1), adv('T', 'Grubość płytki', 4, 3, 8, 0.5)],
    build: filamentGuide,
  },
  {
    type: 'spoolClip', label: 'Klips na koniec filamentu', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'filament szpula drukarka 3d klips',
    description: 'Wsuwany na rant szpuli, z otworem na koniec filamentu, żeby się nie rozwijał. Podaj grubość rantu.',
    params: [n('ft', 'Grubość rantu szpuli', 3, 1.5, 8, 0.1), select('fil', 'Filament', '1.75', [['1.75', '1,75 mm'], ['2.85', '2,85 mm']]), adv('L', 'Głębokość klipsa', 14, 8, 30, 1), adv('W', 'Szerokość', 10, 6, 20, 1)],
    build: spoolClip,
  },
  {
    type: 'nozzleOrganizer', label: 'Organizer na dysze i narzędzia', category: 'useful', hole: false,
    options: { magnets: true },
    tags: 'dysza igła drukarka 3d narzędzia',
    description: 'Klocek z otworami na dysze z gwintem M6 i rząd otworów na igły do czyszczenia, klucze imbusowe albo pęsetę.',
    params: [count('N', 'Liczba dysz', 8, 1, 30), count('cols', 'Dysz w rzędzie', 4, 1, 10), n('d', 'Otwór na dyszę', 6.3, 4, 20, 0.1, { hint: 'M6 (V6, MK8): 6,3. Dysze z radiatorem: zmierz.' }), count('tools', 'Otwory na narzędzia', 5, 0, 12), adv('td', 'Otwór na narzędzie', 4, 2, 10, 0.5), adv('depth', 'Głębokość otworów', 8, 4, 20, 0.5)],
    build: nozzleOrganizer,
  },
  {
    type: 'clearanceTest', label: 'Próbka luzu (pasowanie)', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'kalibracja test tolerancja drukarka 3d',
    description: 'Płytka z pięcioma otworami, każdy o krok większy, i pięć kołków. Sprawdź, który otwór pasuje na wcisk, a który luźno; nacięcia mówią, który to luz.',
    params: [n('d', 'Średnica kołka', 10, 5, 20, 0.5), n('g0', 'Najmniejszy luz', 0.1, 0, 0.5, 0.05), n('step', 'Krok luzu', 0.1, 0.05, 0.3, 0.05)],
    build: clearanceTest,
  },
];
