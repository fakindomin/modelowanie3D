/** Ready models („Projekty”) of the theme „Łazienka”. */
import type { CrossSection } from 'manifold-3d';
import { M, settle } from '../../geom/manifold';
import type { Params, PartDef } from '../def';
import { box, cyl, num, adv, count, n, nv, C } from '../util';
import { P2, arc, csHole, hookPlate, onSide, screwOf, screwParams, stroke, yzPrism } from './shared';

function brushHolder(p: Params) {
  const k = Math.max(1, Math.round(num(p, 'N'))), d = num(p, 'd'), H = num(p, 'H'), wall = nv(p, 'wall', 3);
  const pitch = d + wall, L = k * pitch + wall, Dd = d + 2 * wall;
  let m = M().Manifold.hull([box(0, 0, 0, L, Dd + 6, 3), box(0, 3, 0, L, Dd + 3, H)]);
  for (let i = 0; i < k; i++) m = m.subtract(cyl(H + 2, d / 2).translate([wall + d / 2 + i * pitch, (Dd + 6) / 2, -1]));
  return settle(m);
}

function soapDish(p: Params) {
  const W = num(p, 'W'), D = num(p, 'D'), h = nv(p, 'Hd', 10), t = nv(p, 'wall', 2.4), r = Math.max(t + 1, nv(p, 'r', 6));
  const C = M().CrossSection;
  const rr = (w: number, d: number, rad: number) => C.square([w - 2 * rad, d], true).add(C.square([w, d - 2 * rad], true)).add(C.union([-1, 1].flatMap((sx) => [-1, 1].map((sy) => C.circle(rad, 24).translate([sx * (w / 2 - rad), sy * (d / 2 - rad)])))));
  let m = rr(W, D, r).extrude(h).subtract(rr(W - 2 * t, D - 2 * t, r - t).extrude(h).translate([0, 0, 2]));
  // Ribs the soap rests on, with drain slots between them.
  const k = Math.max(2, Math.floor((W - 2 * t) / 8));
  const step = (W - 2 * t) / k;
  for (let i = 0; i < k; i++) {
    const x = -W / 2 + t + step * (i + 0.5);
    m = m.add(box(x - 1, -D / 2 + t, 1.9, x + 1, D / 2 - t, 6));
    if (i < k - 1) m = m.subtract(box(x + 2, -D / 2 + t + 4, -1, x + step - 2, D / 2 - t - 4, 2.1));
  }
  return settle(m);
}

/** Hook over a glass shower door: an upside-down U on the glass and a J hook outside (printed on its side). */
function showerHook(p: Params) {
  const g = num(p, 'glass') + 0.6, t = num(p, 'T'), w = num(p, 'W'), A1 = num(p, 'inner'), drop = num(p, 'drop'), R = num(p, 'R');
  const x2 = g + t / 2;
  const pts: P2[] = [[-t / 2, -A1], [-t / 2, t / 2], [x2, t / 2], [x2, -drop], ...arc(x2 + R, -drop, R, 180, 360, 14), [x2 + 2 * R, -drop + R * 0.7]];
  return settle(onSide(stroke(pts, t), w));
}

/** Corner shelf: a quarter disc with a lip and drain slots, two upright backs for the walls. */
function cornerShelf(p: Params) {
  const R = num(p, 'R'), t = nv(p, 'T', 4), Hb = num(p, 'Hb'), lip = num(p, 'lip'), bt = nv(p, 'bt', 3);
  const quarter = C().circle(R, 96).intersect(C().square([R, R]));
  let m = quarter.extrude(t);
  // Lip round the front with gaps for water.
  const rim = C().circle(R, 96).subtract(C().circle(R - 2.4, 96)).intersect(C().square([R, R]));
  let lipM = rim.extrude(lip).translate([0, 0, t - 0.01]);
  for (const a of [22.5, 45, 67.5]) lipM = lipM.subtract(box(R - 4, -3, t - 1, R + 2, 3, t + lip + 1).rotate([0, 0, a]));
  m = m.add(lipM);
  // Backs standing on the two straight edges.
  m = m.add(box(0, 0, 0, R, bt, Hb)).add(box(0, 0, 0, bt, R, Hb));
  // Drain holes.
  for (let r = R * 0.35; r < R - 8; r += 12) for (let a = 15; a < 90; a += 20 * (R / r) * 0.3) m = m.subtract(cyl(t + 2, 2.5, 2.5, 16).translate([r * Math.cos((a * Math.PI) / 180), r * Math.sin((a * Math.PI) / 180), -1]));
  const sd = screwOf(p);
  if (sd) {
    // Countersunk from the shelf side, through each back.
    m = m.subtract(csHole(0, 0, bt, sd).rotate([-90, 0, 0]).translate([R * 0.6, 0, Hb * 0.7]));
    m = m.subtract(csHole(0, 0, bt, sd).rotate([0, 90, 0]).translate([0, R * 0.6, Hb * 0.7]));
  }
  return settle(m);
}

/** Cosmetics organizer: round pockets for tubes and brushes at the back, a bin at the front. */
function cosmeticOrganizer(p: Params) {
  const k = Math.max(1, Math.round(num(p, 'N'))), d = num(p, 'd'), H = num(p, 'H'), binD = num(p, 'binD'), wall = nv(p, 'wall', 2), fl = nv(p, 'floor', 2);
  const W = Math.max(k * (d + wall) + wall, 60);
  const D = d + 2 * wall + binD + wall;
  let m = box(0, 0, 0, W, D, H);
  const x0 = (W - k * (d + wall) + wall) / 2;
  for (let i = 0; i < k; i++) m = m.subtract(cyl(H, d / 2, d / 2, 48).translate([x0 + d / 2 + i * (d + wall), D - wall - d / 2, fl]));
  // Front bin, lower than the back.
  const bh = (H * nv(p, 'front', 55)) / 100;
  m = m.subtract(box(wall, wall, fl, W - wall, wall + binD, H + 1)).subtract(box(-1, -1, bh, W + 1, wall + binD + wall * 0.5, H + 1));
  return settle(m);
}

/** Drain strainer: a perforated disc, a skirt that goes into the drain, a tab to lift it out. */
function drainStrainer(p: Params) {
  const D = num(p, 'D'), Ds = num(p, 'Ds'), hd = num(p, 'hole'), t = nv(p, 'T', 1.8);
  let disc = C().circle(D / 2, 96).add(C().circle(6, 32).translate([D / 2 + 3, 0]).add(C().square([8, 8], true).translate([D / 2, 0])));
  disc = disc.subtract(C().circle(3, 24).translate([D / 2 + 3, 0]));
  const holes: CrossSection[] = [];
  const pitch = hd + 1.6, rIn = Ds / 2 - 1.6;
  for (let y = -rIn; y <= rIn; y += pitch * 0.866)
    for (let x = -rIn + ((Math.round((y + rIn) / (pitch * 0.866)) % 2) * pitch) / 2; x <= rIn; x += pitch) if (Math.hypot(x, y) < rIn - hd / 2) holes.push(C().circle(hd / 2, 12).translate([x, y]));
  // Disc on the bed, skirt up (in use the disc lies on top, the skirt in the drain).
  let m = disc.subtract(C().union(holes)).extrude(t);
  m = m.add(C().circle(Ds / 2 - 0.3, 96).subtract(C().circle(Ds / 2 - 1.8, 96)).extrude(num(p, 'skirt')).translate([0, 0, t - 0.01]));
  return settle(m);
}

/** Toilet paper holder: an arm with a tip, optionally with a shelf on top for the phone. */
function toiletPaperHolder(p: Params) {
  const w = num(p, 'hookW'), H = num(p, 'H'), T = nv(p, 'T', 5), shelf = p.shelf === true, Ds = num(p, 'Ds');
  const L = shelf ? Math.max(num(p, 'Ls'), w + 40) : w + 24;
  let m = hookPlate({ ...p, L, T, screw: screwOf(p) }, [shelf ? w / 2 + 12 : L / 2]);
  if (shelf) m = m.add(box(0, H - 3, T - 0.01, L, H, Ds)).add(yzPrism([[H, Ds - 6], [H + 6, Ds], [H - 3, Ds]], 0, L));
  return settle(m);
}

export const BATH_DEFS: PartDef[] = [
  {
    type: 'brushHolder',
    tags: 'szczoteczka do zębów pasta kubek umywalka organizer',
    label: 'Stojak na szczoteczki',
    category: 'useful',
    hole: false,
    description: 'Blok z otworami na szczoteczki i pastę. Otwory na wylot, żeby woda spływała.',
    params: [count('N', 'Liczba otworów', 4, 1, 8), n('d', 'Średnica otworu', 16, 8, 40), n('H', 'Wysokość', 40, 15, 100), adv('wall', 'Grubość ścianki', 3, 1.6, 8, 0.2)],
    build: brushHolder,
  },
  {
    type: 'soapDish',
    options: { magnets: true },
    tags: 'mydło podstawka tacka umywalka prysznic',
    label: 'Mydelniczka z odpływem',
    category: 'useful',
    hole: false,
    description: 'Tacka z żeberkami i szczelinami: mydło leży suche, woda ścieka. Podaj wymiary kostki mydła.',
    params: [n('W', 'Szerokość', 110, 60, 200), n('D', 'Głębokość', 75, 40, 150), adv('Hd', 'Wysokość', 10, 5, 40, 1), adv('wall', 'Grubość ścianki', 2.4, 1.2, 5, 0.2), adv('r', 'Zaokrąglenie narożników', 6, 2, 30, 0.5)],
    build: soapDish,
  },
  {
    type: 'showerHook', label: 'Wieszak na drzwi kabiny', category: 'useful', hole: false,
    tags: 'prysznic hak ręcznik kabina',
    description: 'Zakładany na górną krawędź szklanych drzwi kabiny albo parawanu: ręcznik, gąbka, szlafrok. Podaj grubość szkła.',
    params: [n('glass', 'Grubość szkła', 6, 3, 12, 0.5), n('inner', 'Ramię od środka', 20, 8, 60), n('drop', 'Opuszczenie haczyka', 30, 5, 120), n('R', 'Promień haczyka', 12, 5, 30), n('T', 'Grubość', 4, 3, 8, 0.5), n('W', 'Szerokość', 18, 8, 40)],
    build: showerHook,
  },
  {
    type: 'cornerShelf', label: 'Półka narożna', category: 'useful', hole: false,
    options: { infill: true },
    tags: 'prysznic kosmetyki szampon narożnik',
    description: 'Ćwierć koła do narożnika prysznica: rant z przerwami na wodę, otwory odpływowe, dwie ścianki do kafelków (wkręty albo taśma).',
    params: [n('R', 'Promień półki', 150, 60, 250), n('lip', 'Wysokość rantu', 10, 0, 30), n('Hb', 'Wysokość ścianek', 40, 15, 100), ...screwParams, adv('T', 'Grubość półki', 4, 2, 10, 0.5), adv('bt', 'Grubość ścianek do muru', 3, 2, 8, 0.5)],
    build: cornerShelf,
  },
  {
    type: 'cosmeticOrganizer', label: 'Organizer na kosmetyki', category: 'useful', hole: false,
    options: { magnets: true, infill: true },
    tags: 'makijaż pędzle szminka pojemnik',
    description: 'Z tyłu okrągłe gniazda na pędzle, tusze i tubki, z przodu niższa przegroda na drobiazgi.',
    params: [count('N', 'Liczba gniazd', 5, 1, 12), n('d', 'Średnica gniazda', 22, 8, 60, 0.5), n('binD', 'Głębokość przegrody z przodu', 40, 15, 120), n('H', 'Wysokość', 70, 30, 150), adv('wall', 'Grubość ścianki', 2, 1.2, 5, 0.2), adv('floor', 'Grubość dna', 2, 1, 5, 0.2), adv('front', 'Wysokość przodu (% całości)', 55, 20, 100, 5)],
    build: cosmeticOrganizer,
  },
  {
    type: 'drainStrainer', label: 'Sitko do odpływu', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'odpływ sitko włosy wanna zlew brodzik',
    description: 'Zatrzymuje włosy w brodziku, wannie albo zlewie: dziurkowany krążek, kołnierz wchodzący w odpływ i uszko do wyjmowania.',
    params: [n('D', 'Średnica krążka', 70, 30, 150), n('Ds', 'Średnica odpływu', 40, 20, 120, 0.5), n('skirt', 'Głębokość kołnierza', 6, 0, 20), n('hole', 'Otworki', 2.5, 1.2, 5, 0.1), adv('T', 'Grubość krążka', 1.8, 1, 4, 0.2)],
    build: drainStrainer,
  },
  {
    type: 'toiletPaperHolder', label: 'Uchwyt na papier toaletowy', category: 'useful', hole: false,
    tags: 'papier toaleta rolka',
    description: 'Ramię z końcówką w górę, na wkręty albo taśmę. Opcjonalnie z półeczką na telefon nad rolką.',
    params: [n('D', 'Długość ramienia', 115, 90, 150, 1, { hint: 'Szerokość rolki (ok. 100 mm) i trochę zapasu.' }), n('hookW', 'Szerokość ramienia', 22, 15, 40), n('H', 'Wysokość płytki', 70, 50, 120), n('tip', 'Końcówka w górę', 10, 5, 20), { key: 'shelf', label: 'Półeczka na telefon', type: 'bool', def: false }, n('Ds', 'Głębokość półeczki', 70, 40, 100, 1, { show: (p) => p.shelf === true }), ...screwParams, adv('Ls', 'Szerokość z półeczką', 150, 100, 220, 1), adv('T', 'Grubość płytki', 5, 3, 8, 0.5)],
    build: toiletPaperHolder,
  },
];
