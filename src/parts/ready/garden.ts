/** Ready models („Projekty”) of the theme „Ogród i balkon”. */
import type { Manifold } from 'manifold-3d';
import { M, settle } from '../../geom/manifold';
import type { Params, PartDef } from '../def';
import { box, cyl, num, select, union, adv, count, n, nv, C, ringCS, row } from '../util';
import { FONT, textOutline } from '../text';
import { internalThreadCut, type ThreadSpec } from '../threads';
import { P2, arc, ccw, csHoleX, onSide, rev, screwOf, screwParams, stroke, tearY, xzPrism } from './shared';

function plantLabel(p: Params) {
  const stake = num(p, 'stake'), T = nv(p, 'T', 2), font = String(p.font || 'sans-bold');
  // Optional raised frame, as tall as the letters (so with one filament change it gets their colour).
  const frame = !!p.frame, fw = num(p, 'frameW') || 1.2, fin = num(p, 'frameIn') || 0;
  const margin = 3 + (frame ? fin + fw + 1 : 0);
  const lines = [String(p.text ?? ''), String(p.text2 ?? '')].map((t) => t.trim()).filter(Boolean);
  if (!lines.length) lines.push('?');
  let W = num(p, 'W'), H = num(p, 'H');
  const gapK = 1.45; // line pitch as a multiple of the letter height
  // Letter height: chosen, or the largest that fits the plate.
  let size = num(p, 'size');
  if (!(size > 0)) {
    const widest = Math.max(...lines.map((t) => textOutline(t, font, 10, 0.8)?.bounds() ?? null).map((b) => (b ? b.max[0] - b.min[0] : 10)));
    size = Math.max(3, Math.min((H - 2 * margin) / (1 + gapK * (lines.length - 1)) / 1.15, ((W - 2 * margin) / widest) * 10));
  }
  const css = lines.map((t) => textOutline(t, font, size, size * 0.08));
  // The plate grows to hold the text when the letters are set bigger than it.
  const textW = Math.max(...css.map((c) => (c ? c.bounds().max[0] - c.bounds().min[0] : 0)));
  W = Math.max(W, textW + 2 * margin);
  H = Math.max(H, size * 1.15 * (1 + gapK * (lines.length - 1)) + 2 * margin);
  const outline = ccw([[-W / 2, 0], [W / 2, 0], [W / 2, H], [-W / 2, H]]).add(ccw([[-5, 0.5], [5, 0.5], [0, -stake]]));
  let m = outline.extrude(T);
  css.forEach((cs, i) => {
    const y = H / 2 + ((lines.length - 1) / 2 - i) * size * gapK;
    if (cs) m = m.add(cs.translate([0, y]).extrude(num(p, 'depth') || 0.8).translate([0, 0, T - 0.01]));
  });
  if (frame) {
    const C = M().CrossSection, r = Math.min(fw * 1.5, 3);
    const rect = (inset: number) => C.square([W - 2 * inset - 2 * r, H - 2 * inset - 2 * r], true).offset(r, 'Round', undefined, 16).translate([0, H / 2]);
    const ring = fin > 0 ? rect(fin).subtract(rect(fin + fw)) : C.square([W, H], true).translate([0, H / 2]).subtract(rect(fw));
    m = m.add(ring.extrude(num(p, 'depth') || 0.8).translate([0, 0, T - 0.01]));
  }
  return settle(m);
}

/** Hose hanger: wall plate with a wide saddle the coiled hose hangs on (printed on its side). */
function hoseHanger(p: Params) {
  const hose = num(p, 'hose'), coils = Math.max(1, Math.round(num(p, 'coils'))), w = num(p, 'W'), t = nv(p, 'T', 6);
  const reach = coils * (hose + 2) + 10;
  const C = M().CrossSection;
  const back = stroke([[0, -reach * 0.45], [0, 60]], t);
  // The arm rises a little towards a rounded lip, so the coil slides back to the wall; a brace underneath.
  const rise = reach * Math.tan((5 * Math.PI) / 180);
  const arm = stroke([[0, 0], [reach, rise], ...arc(reach, rise + 10, 10, -90, 30, 8)], t);
  const brace = stroke([[0, -reach * 0.45], [reach * 0.55, rise * 0.55]], t);
  let m = onSide(C.union([back, arm, brace]), w);
  const sd = screwOf(p);
  if (sd) for (const y of [-reach * 0.3, 45]) m = m.subtract(csHoleX(y, w / 2, t, sd));
  return settle(m);
}

/** Plant clip: a ring on the support stick and an open ring round the stem, flat. */
function plantClip(p: Params) {
  const d1 = num(p, 'stick') + 0.4, d2 = num(p, 'stem') + 2, t = nv(p, 'wall', 1.8), h = num(p, 'H');
  const C = M().CrossSection;
  const ring = (d: number, open: number) =>
    C.circle(d / 2 + t, 48)
      .subtract(C.circle(d / 2, 48))
      .subtract(C.square([d * open, d], false).translate([-(d * open) / 2, 0]));
  const a = ring(d1, 0.7).rotate(90), b = ring(d2, 0.55).rotate(-90).translate([d1 / 2 + d2 / 2 + 2 * t, 0]);
  const link = C.square([2 * t + 0.6, t * 2], true).translate([d1 / 2 + t + 0.3, 0]);
  return settle(C.union([a, b, link]).extrude(h));
}

/** Tee or elbow for small hoses, barbs on every arm, lying with a flat underside. */
function hoseTee(p: Params) {
  const d = num(p, 'd'), bore = Math.max(1.5, d - 2.4), La = num(p, 'La');
  const arms = p.kind === 'elbow' ? [0, 90] : p.kind === 'cross' ? [0, 90, 180, 270] : p.kind === 'straight' ? [0, 180] : [0, 90, 180];
  const hub = d + 3, r0 = d / 2 - 0.2;
  // One arm along +X: a plain tube and barbs, each a cone wide towards the hub (the hose slides on, does not pull off).
  const along = (m: Manifold, x: number) => m.rotate([0, 90, 0]).translate([x, 0, 0]);
  const seg = Math.max(4, d * 0.9), k = Math.max(1, Math.floor((La - hub / 2) / seg));
  const parts: Manifold[] = [along(cyl(La, r0, r0, 48), 0)];
  for (let i = 0; i < k; i++) parts.push(along(cyl(seg, d / 2 + 0.6, r0, 48), hub / 2 + i * seg));
  const arm = union(parts);
  let m = M().Manifold.sphere(hub / 2, 48);
  for (const a of arms) m = m.add(arm.rotate([0, 0, a]));
  for (const a of arms) m = m.subtract(along(cyl(La + 1, bore / 2, bore / 2, 32), 0).rotate([0, 0, a]));
  // Flat underside where the rounds would overhang.
  const cut = r0 * 0.78;
  m = m.subtract(box(-La - hub, -La - hub, -hub, La + hub, La + hub, -cut));
  return settle(m);
}

/** Snap clip holding greenhouse film on a pipe: a C round the pipe with flared lips. */
function filmClip(p: Params) {
  const D = num(p, 'D'), w = num(p, 'W'), t = num(p, 'T');
  const Ri = D / 2 + 0.3, R = Ri + t / 2;
  // 260° of the pipe, then the lips turn outwards to push it on.
  const pts = arc(0, 0, R, 140, 400, 40);
  const a0 = (140 * Math.PI) / 180, a1 = (400 * Math.PI) / 180;
  const e0: P2 = [Math.cos(a0) * (R + 5), Math.sin(a0) * (R + 5)], e1: P2 = [Math.cos(a1) * (R + 5), Math.sin(a1) * (R + 5)];
  const cs = stroke([e0, ...pts, e1], t);
  return settle(onSide(cs, w));
}

/** Plastic bottle neck thread (PCO 1881, most water and soda bottles). */
const PCO: ThreadSpec = { d: 28, p: 2.7, angle: 60, af: 0, label: 'PCO 1881' };

/** Bottle dripper: screws onto a plastic bottle, its spike goes into the soil; water drips through the bore. */
function bottleDripper(p: Params) {
  const Ls = num(p, 'Ls'), bore = num(p, 'bore'), ro = PCO.d / 2 + 3, ht = 12;
  const rs = 5;
  const top = ht + 2 + (ro - rs) + Ls, rmn = PCO.d / 2 - 1.2, rmj = PCO.d / 2 + 0.4;
  let m = rev([[0, 0], [ro, 0], [ro, ht + 2], [rs, ht + 2 + (ro - rs)], [1.6, top], [0, top]]);
  // Bore at the thread's crest, a 45° flare over the last turn, then a 45° cone down to the drip hole.
  m = m.subtract(rev([[0, -1], [rmn, -1], [rmn, ht - (rmj - rmn)], [rmj, ht], [bore / 2, ht + rmj - bore / 2], [bore / 2, top + 1], [0, top + 1]]));
  m = m.subtract(internalThreadCut(PCO, ht, 0.35, true));
  return settle(m);
}

/** Bird feeder: a tray with a seed tube and feeding windows, and a cone roof that slides up the string. */
function birdFeeder(p: Params) {
  const D = num(p, 'D'), Ht = num(p, 'Ht'), rt = num(p, 'dt') / 2, t = 2.4;
  const R = D / 2;
  let base = cyl(3, R, R, 128).add(cyl(12, R, R, 128).subtract(cyl(14, R - t, R - t, 128).translate([0, 0, -1])));
  for (let i = 0; i < 8; i++) base = base.subtract(cyl(5, 1.5, 1.5, 12).translate([(R - 8) * Math.cos((i * Math.PI) / 4), (R - 8) * Math.sin((i * Math.PI) / 4), -1]));
  let tube = cyl(Ht, rt + t, rt + t, 96).subtract(cyl(Ht + 2, rt, rt, 96).translate([0, 0, -1]));
  const win = ccw([[-9, 0], [9, 0], [9, 12], [0, 21], [-9, 12]]).extrude(rt * 3, 0, 0, [1, 1], true).rotate([90, 0, 90]);
  for (let i = 0; i < 3; i++) tube = tube.subtract(win.translate([0, 0, 3]).rotate([0, 0, i * 120]));
  // Two ears at the top for the string.
  for (const s of [-1, 1]) {
    const ear = xzPrism([[rt + t - 1, Ht - 22], [rt + t + 12, Ht - 9], [rt + t + 12, Ht], [rt + t - 1, Ht]], -2.5, 2.5).subtract(tearY(2.5, -4, 4, rt + t + 6, Ht - 5));
    tube = tube.add(s > 0 ? ear : ear.rotate([0, 0, 180]));
  }
  const feeder = base.add(tube.translate([0, 0, 2.99]));
  // Roof: a 45° cone shell with a collar that sits on the tube and a hole at the top for the string.
  const Rr = Math.max(R * 0.85, rt + 30), rc = rt + t + 0.4, hr = Rr - 4;
  let roof = rev([[0, 0], [Rr, 0], [4, hr], [0, hr]]).subtract(rev([[0, -1], [Rr - 3.4, -1], [0, Rr - 4.4]]));
  roof = roof.add(rev([[rc, 0], [rc + 2.4, 0], [rc + 2.4, Rr - 3.4 - rc - 1], [rc, Rr - 3.4 - rc + 1]]));
  roof = roof.subtract(cyl(hr + 2, 2.5, 2.5, 24).translate([0, 0, -1]));
  return row([feeder, roof], 8);
}

/** Mesh clip: one C snaps on the wire of a fence or net, the other on a stake or pipe. */
function meshClip(p: Params) {
  const d1 = num(p, 'd1') + 0.3, d2 = num(p, 'd2') + 0.4, w = nv(p, 'W', 10), t1 = 2, t2 = 3;
  const r1 = d1 / 2, r2 = d2 / 2;
  const y1 = r1 + t1, y2 = -(r2 + t2);
  let cs = ringCS(r1 + t1, r1, 48).translate([0, y1]).add(ringCS(r2 + t2, r2, 96).translate([0, y2 - 1])).add(C().square([Math.min(d1, d2) + 2, 3]).translate([-(Math.min(d1, d2) + 2) / 2, -1.5]));
  cs = cs.subtract(C().square([d1 * 0.8, r1 + t1 + 1]).translate([-d1 * 0.4, y1 + r1 * 0.3]));
  cs = cs.subtract(C().square([d2 * 0.8, r2 + t2 + 1]).translate([-d2 * 0.4, y2 - 1 - r2 * 0.3 - (r2 + t2 + 1)]));
  return settle(cs.extrude(w));
}

/** Seeder: a cup, a lid with one opening and a dial with holes 1–3 mm that turns on a snap pin. */
function seeder(p: Params) {
  const Dc = num(p, 'Dc'), H = num(p, 'H'), t = 2;
  const ri = Dc / 2, ro = ri + t, rh = ri * 0.55;
  const cup = cyl(H, ro, ro, 96).subtract(cyl(H, ri, ri, 96).translate([0, 0, 2]));
  // Lid: a solid plug (printed down), a 45° flare, then the disc; the pin stands on the outer face.
  const pl = 6, fl = ro - (ri - 0.2), dt = 2;
  let lid = rev([[0, 0], [ri - 0.2, 0], [ri - 0.2, pl], [ro, pl + fl], [ro, pl + fl + dt], [0, pl + fl + dt]]);
  const zt = pl + fl + dt, dialT = 2.4;
  lid = lid.subtract(cyl(zt + 2, 2.6, 2.6, 24).translate([rh, 0, -1]));
  let pin = rev([[0, zt - 0.01], [2.4, zt - 0.01], [2.4, zt + dialT + 0.3], [3.0, zt + dialT + 0.9], [1.8, zt + dialT + 2.6], [0, zt + dialT + 2.6]], 48);
  pin = pin.subtract(box(-0.6, -4, zt + 0.8, 0.6, 4, zt + 10));
  lid = lid.add(pin);
  // Dial: holes on the same circle as the lid's opening, and one closed position.
  let dial = cyl(dialT, rh + 6, rh + 6, 96).subtract(cyl(dialT + 2, 2.6, 2.6, 32).translate([0, 0, -1]));
  [1, 1.5, 2, 3].forEach((d, i) => (dial = dial.subtract(cyl(dialT + 2, d / 2 + 0.1, d / 2 + 0.1, 24).translate([rh * Math.cos(((i * 72 + 72) * Math.PI) / 180), rh * Math.sin(((i * 72 + 72) * Math.PI) / 180), -1]))));
  return row([cup, lid, dial], 8);
}

/**
 * Drip stake for a thin irrigation tube: a barbed inlet, a stem with a channel and a small side outlet, and a point
 * that goes into the soil. Lies on its side with a flat underside, prints without supports. The outlet sets the flow.
 */
function dripStake(p: Params): Manifold {
  const d = nv(p, 'd', 4), L = nv(p, 'L', 70), out = nv(p, 'out', 1), La = Math.max(10, d * 2.5);
  const R = Math.max(3.5, d / 2 + 1.5), r0 = d / 2 - 0.2, bore = Math.max(1.2, d - 2.2);
  const along = (m: Manifold, x: number) => m.rotate([0, 90, 0]).translate([x, 0, 0]);
  const seg = Math.max(3.5, d * 0.9), k = Math.max(1, Math.floor((La - 2) / seg));
  const parts: Manifold[] = [along(cyl(La, r0, r0, 40), 0)];
  for (let i = 0; i < k; i++) parts.push(along(cyl(seg, d / 2 + 0.6, r0, 40), 2 + i * seg));
  // Stem with a collar under the barb, then the point.
  const stem = along(cyl(L * 0.65, R, R, 40), -L * 0.65);
  const point = along(cyl(L * 0.35, 0.6, R, 40), -L);
  const collar = along(cyl(2, R + 2, R + 2, 40), -2);
  let m = union([...parts, stem, point, collar]);
  m = m.subtract(along(cyl(La + L * 0.55 + 1, bore / 2, bore / 2, 24), -L * 0.55));
  // The outlet: a small hole through the side at the end of the channel.
  m = m.subtract(cyl(2 * R + 2, out / 2, out / 2, 16).rotate([90, 0, 0]).translate([-L * 0.55 + bore / 2, R + 1, 0]));
  m = m.subtract(box(-L - 5, -R - 5, -R - 5, La + 5, R + 5, -Math.min(R, r0) * 0.78));
  return settle(m);
}

export const GARDEN_DEFS: PartDef[] = [
  {
    type: 'plantLabel',
    tags: 'tabliczka znacznik nazwa napis doniczka grządka zioła',
    label: 'Etykieta do roślin',
    category: 'useful',
    hole: false,
    description: 'Wbijana tabliczka z wypukłym napisem w jednym albo dwóch wierszach, z wyborem kroju i wielkości liter, z ramką albo bez. Dla dwóch kolorów: zmiana filamentu na wysokości napisu.',
    params: [
      { key: 'text', label: 'Napis (1. wiersz)', type: 'text', def: 'Bazylia', max: 24 },
      { key: 'text2', label: '2. wiersz (opcjonalnie)', type: 'text', def: '', max: 24, hint: 'Np. odmiana albo data wysiewu. Puste = jeden wiersz.' },
      FONT,
      n('size', 'Wysokość liter', 0, 0, 40, 0.5, { hint: '0 = sama się dobiera do tabliczki. Większe litery powiększają tabliczkę.' }),
      n('depth', 'Wypukłość liter', 0.8, 0.4, 3, 0.2),
      { key: 'frame', label: 'Ramka', type: 'bool', def: false, hint: 'Wypukła ramka tej samej wysokości co litery, więc przy zmianie filamentu ma kolor napisu.' },
      n('frameW', 'Grubość ramki', 1.2, 0.8, 5, 0.2, { show: (p) => !!p.frame }),
      n('frameIn', 'Odstęp ramki od brzegu', 1.5, 0, 10, 0.5, { hint: '0 = ramka na samym brzegu tabliczki.', show: (p) => !!p.frame }),
      n('W', 'Szerokość tabliczki', 60, 30, 200),
      n('H', 'Wysokość tabliczki', 20, 10, 100),
      n('stake', 'Długość szpikulca', 80, 30, 200),
      adv('T', 'Grubość tabliczki', 2, 1, 5, 0.2),
    ],
    build: plantLabel,
  },
  {
    type: 'hoseHanger',
    tags: 'wieszak wąż ogrodowy hak ściana',
    label: 'Uchwyt na wąż ogrodowy',
    category: 'useful',
    hole: false,
    description: 'Ścienny wieszak na zwinięty wąż: szerokie siodło, żeby wąż się nie załamywał. Drukuje się na boku.',
    params: [n('hose', 'Średnica węża', 19, 10, 40, 0.5, { hint: '1/2 cala ok. 17, 3/4 cala ok. 24.' }), count('coils', 'Ile zwojów obok siebie', 6, 1, 15), n('W', 'Szerokość', 30, 15, 80), ...screwParams, adv('T', 'Grubość ramion', 6, 4, 12, 0.5)],
    build: hoseHanger,
  },
  {
    type: 'plantClip',
    options: { texture: false },
    tags: 'spinacz łodyga patyk podpora pomidory',
    label: 'Klips do roślin',
    category: 'useful',
    hole: false,
    description: 'Mocuje łodygę do patyka: jedno kółko na patyk, drugie otwarte na łodygę.',
    params: [n('stick', 'Średnica patyka', 8, 3, 25, 0.5), n('stem', 'Średnica łodygi', 6, 2, 30, 0.5), n('H', 'Wysokość', 6, 3, 15), adv('wall', 'Grubość kółek', 1.8, 1.2, 4, 0.1)],
    build: plantClip,
  },
  {
    type: 'hoseTee', label: 'Trójnik / kolanko na wężyk', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'złączka akwarium wężyk rozgałęźnik',
    description: 'Złączka do wężyków silikonowych i akwarystycznych: każde ramię z karbami. Leży płasko, spód ścięty, drukuje się bez podpór.',
    params: [{ ...select('kind', 'Kształt', 'tee', [['tee', 'Trójnik T'], ['elbow', 'Kolanko 90°'], ['cross', 'Czwórnik'], ['straight', 'Prosta złączka']]) }, n('d', 'Średnica wewnętrzna wężyka', 6, 3, 16, 0.5), n('La', 'Długość ramienia', 16, 8, 40)],
    build: hoseTee,
  },
  {
    type: 'filmClip', label: 'Klips na rurę do folii', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'tunel foliowy szklarnia folia rura',
    description: 'Zatrzaskowy klips trzymający folię na rurze (tunel foliowy, osłona): obejmuje rurę, rozchylone wargi ułatwiają wciśnięcie.',
    params: [n('D', 'Średnica rury', 20, 8, 60, 0.5), n('W', 'Szerokość', 25, 8, 60), n('T', 'Grubość', 2.4, 1.6, 5, 0.2)],
    build: filmClip,
  },
  {
    type: 'dripStake', label: 'Kroplownik na wężyk (szpilka)', category: 'useful', hole: false,
    tags: 'nawadnianie podlewanie kroplówka wężyk szpilka',
    description: 'Wbijasz w ziemię przy roślinie, wężyk nasuwasz na karby. Woda wypływa małym otworem z boku: im mniejszy, tym wolniej kapie. Drukuj z PETG.',
    params: [n('d', 'Wężyk: średnica wewnętrzna', 4, 3, 8, 0.5), n('L', 'Długość szpilki', 70, 40, 150), n('out', 'Otwór wypływu', 1, 0.6, 2, 0.1)],
    build: dripStake,
  },
  // ---- garden
  {
    type: 'bottleDripper', label: 'Kroplownik na butelkę PET', category: 'useful', hole: false,
    keepPose: true,
    options: { texture: false },
    tags: 'butelka nawadnianie podlewanie doniczka',
    description: 'Nakręcasz na zwykłą butelkę (gwint PCO 1881), odcinasz jej dno, wbijasz kolec w ziemię i dolewasz wodę od góry. Mniejszy otworek = wolniejsze kapanie.',
    params: [n('Ls', 'Długość kolca', 60, 30, 120), n('bore', 'Otworek', 1.4, 0.8, 3, 0.1)],
    build: bottleDripper,
  },
  {
    type: 'birdFeeder', label: 'Karmnik dla ptaków', category: 'useful', hole: false,
    tags: 'ptaki karmnik ziarno',
    description: 'Tacka z rurą na ziarno i trzema okienkami, daszek-stożek. Sznurek przewlecz przez uszka rury i otwór w daszku; daszek podnosisz po sznurku, żeby dosypać.',
    params: [n('D', 'Średnica tacki', 140, 90, 220), n('dt', 'Średnica rury', 60, 35, 100), n('Ht', 'Wysokość rury', 120, 60, 200)],
    build: birdFeeder,
  },
  {
    type: 'meshClip', label: 'Klips do siatki', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'siatka ogrodzenie drut palik',
    description: 'Jeden zatrzask na drut siatki albo sznurek, drugi na palik, rurkę lub tyczkę. Do siatki na ogrodzeniu, pod pnącza albo przeciw ptakom.',
    params: [n('d1', 'Średnica drutu siatki', 3, 1, 8, 0.1), n('d2', 'Średnica palika', 16, 6, 40, 0.5), adv('W', 'Szerokość', 10, 6, 20, 1)],
    build: meshClip,
  },
  {
    type: 'seeder', label: 'Siewnik do nasion', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'nasiona siew ogród',
    description: 'Kubek, pokrywka z otworem i obrotowa tarcza z otworkami 1, 1,5, 2 i 3 mm na zatrzaskowym trzpieniu. Kręcisz tarczą do otworka pod swoje nasiona i potrząsasz.',
    params: [n('Dc', 'Średnica kubka', 50, 35, 80), n('H', 'Wysokość kubka', 70, 40, 120)],
    build: seeder,
  },
];
