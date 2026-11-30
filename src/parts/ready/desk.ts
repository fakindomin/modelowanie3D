/** Ready models („Projekty”) of the theme „Biurko”. */
import type { CrossSection, Manifold } from 'manifold-3d';
import { M, settle } from '../../geom/manifold';
import type { Params, PartDef } from '../def';
import { box, cyl, hex, num, select, union, adv, count, n, nv, C, ringCS, row, bool } from '../util';
import { P2, arc, ccw, csHole, onSide, screwOf, screwParams, stroke, yzPrism } from './shared';

/** Cable clip: a plate on the wall or desk and snap rings for the cables (side profile, printed on its side). */
function cableClip(p: Params) {
  const k = Math.max(1, Math.round(num(p, 'N'))), d = num(p, 'd') + 0.3, t = nv(p, 'wall', 1.6), w = num(p, 'W');
  const C = M().CrossSection;
  const pitch = d + 2 * t + 1.5;
  const L = k * pitch + 14;
  let cs = C.square([L, 3]);
  for (let i = 0; i < k; i++) {
    const cx = 7 + pitch / 2 + i * pitch;
    const ring = C.circle(d / 2 + t, 48).subtract(C.circle(d / 2, 48));
    // Open at the top by 70 % of the cable: it snaps in.
    const open = C.square([d * 0.7, d], true).translate([0, d / 2 + t]);
    cs = cs.add(ring.subtract(open).translate([cx, 3 + d / 2 - 0.4]));
  }
  let m = onSide(cs, w);
  const sd = screwOf(p);
  if (sd) for (const x of p.holes === '1' ? [3.5] : [3.5, L - 3.5]) m = m.subtract(cyl(4, sd / 2 + 0.2).rotate([-90, 0, 0]).translate([x, -0.5, w / 2]));
  return settle(m);
}

function penCup(p: Params) {
  const D = num(p, 'D'), H = num(p, 'H'), t = nv(p, 'wall', 2.2), k = Math.max(0, Math.round(num(p, 'parts')));
  const round = p.shape !== 'hex';
  const outer = round ? cyl(H, D / 2, D / 2, 96) : hex(D, H);
  const inner = round ? cyl(H, D / 2 - t, D / 2 - t, 96) : hex(D - 2 * t, H);
  let m = outer.subtract(inner.translate([0, 0, nv(p, 'floor', 2.4)]));
  for (let i = 0; i < k; i++) m = m.add(box(-t / 2, 0, 0, t / 2, D / 2 - t / 2, H * 0.75).rotate([0, 0, (360 / k) * i]));
  return settle(m);
}

/** Adhesive clip with a latch: a flexible arm over the cable whose tip snaps behind a bead on a post. */
function cableLatch(p: Params) {
  const d = num(p, 'd') + 0.4, W = num(p, 'W'), t = nv(p, 'arm', 1.3), base = nv(p, 'base', 2.4);
  const R = d / 2 + t / 2, cx = R + t / 2 + 3, cy = base + d / 2;
  const tipY = cy - d * 0.2;
  const arm = stroke([[cx - R, base - 0.2], [cx - R, cy], ...arc(cx, cy, R, 180, 0, 18).slice(1), [cx + R, tipY]], t);
  // The tip turns out into a small foot; a lip on the post closes over it (0.45 mm gap): it clicks in.
  const foot = stroke([[cx + R, tipY], [cx + R + 1.6, tipY]], t);
  const xp = cx + R + 1.6 + t / 2 + 0.45;
  const lipY = tipY + t / 2 + 0.45;
  const post = C().square([2, lipY + 1.2]).translate([xp, 0]);
  const lip = C().square([xp + 2 - (cx + R + t / 2 + 0.45), 1.2]).translate([cx + R + t / 2 + 0.45, lipY]);
  const L = xp + 2 + 3;
  const cs = C().union([C().square([L, base]), arm, foot, post, lip]);
  return settle(onSide(cs, W));
}

/** Desk-edge clip: a C on the desk top's edge and cable rings under it (printed on its side). */
function deskEdgeClip(p: Params) {
  const T = num(p, 'T') - nv(p, 'press', 0.3), A = num(p, 'A'), t = nv(p, 't', 3), w = num(p, 'W'), k = Math.max(1, Math.round(num(p, 'N'))), d = num(p, 'd') + 0.3;
  const drop = A * Math.tan((nv(p, 'grip', 2) * Math.PI) / 180);
  // The upper arm leans 2° down: it grips the desk top.
  const c = stroke([[A, T + t / 2 - drop], [0, T + t / 2], [0, -t / 2], [A, -t / 2]], t);
  const parts: CrossSection[] = [c];
  const pitch = d + 2 * 1.6 + 1;
  for (let i = 0; i < k; i++) {
    const x = 2 + d / 2 + i * pitch, y = -t - d / 2 + 0.4;
    parts.push(ringCS(d / 2 + 1.6, d / 2).subtract(C().square([d * 0.7, d], true).translate([0, -d / 2 - 0.8])).translate([x, y]));
  }
  return settle(onSide(C().union(parts), w));
}

/** 90° corner of a cable duct lying on the desk or wall, with a snap-on lid. */
function cableCorner(p: Params) {
  const Wi = num(p, 'W'), Hi = num(p, 'H'), A = num(p, 'A'), t = nv(p, 'wall', 1.6);
  const Wo = Wi + 2 * t;
  const L = (w: number, o: number) => C().union([C().square([A - o, w]).translate([o, o]), C().square([w, A - o]).translate([o, o])]);
  let body = L(Wo, 0).extrude(Hi + t).subtract(L(Wi, t).extrude(Hi + 1).translate([0, 0, t]));
  const parts = [body];
  if (p.lid !== false) {
    const plate = L(Wo, 0).extrude(1.2);
    const g = 0.15;
    const lipOut = L(Wi - 2 * g, t + g), lipIn = L(Wi - 2 * g - 2, t + g + 1);
    const lip = lipOut.subtract(lipIn).extrude(3).translate([0, 0, 1.2]);
    parts.push(plate.add(lip).translate([A + 5, 0, 0]));
  }
  return settle(union(parts));
}

/** Desk grommet: a sleeve with a flange and a lid with a cable notch, two pieces. */
function deskGrommet(p: Params) {
  const D = num(p, 'D'), T = num(p, 'T'), slot = num(p, 'slot'), wall = nv(p, 'wall', 2);
  const Ro = D / 2 - 0.3, Ri = Ro - wall, Rf = D / 2 + nv(p, 'rim', 6), f = nv(p, 'f', 2.4);
  const L = Math.min(T, 30);
  // Flange on the bed, sleeve up; a 2 mm seat inside the flange for the lid.
  let sleeve = cyl(f, Rf, Rf, 96).add(cyl(L, Ro, Ro, 96)).subtract(cyl(L + 2, Ri, Ri, 96).translate([0, 0, -1])).subtract(cyl(1.5, Ri + 1.5, Ri - 0.01, 96).translate([0, 0, -0.01]));
  // Lid: a 45° cone that sits in the sleeve's seat, a ring plug inside the sleeve.
  let lid = cyl(1.5, Ri + 1.3, Ri - 0.2, 96).add(cyl(5, Ri - 0.25, Ri - 0.25, 96).subtract(cyl(7, Ri - 1.65, Ri - 1.65, 96).translate([0, 0, -1])).translate([0, 0, 1.49]));
  lid = lid.subtract(box(Ri - slot - 1, -slot / 2, -1, Ri + 3, slot / 2, 10)).subtract(cyl(3, slot / 2, slot / 2, 32).translate([Ri - slot - 1, 0, -1]));
  // Sleeve is used flange up; printed flange down. Lid printed top down.
  return row([sleeve, lid], 6);
}

/** Modular cable sleeve: C-shaped segments that snap over cables and plug into each other. */
function cableSleeve(p: Params) {
  const d = num(p, 'd'), Ls = num(p, 'L'), k = Math.max(1, Math.round(num(p, 'N'))), t = nv(p, 'wall', 1.6), spig = nv(p, 'spig', 6);
  const Ri = d / 2, Ro = Ri + t;
  // Segment upright: body, a 45° step inside, then a thinner spigot that goes into the next one.
  const sp = Ri - 0.15;
  const prof = ccw([[Ri, 0], [Ro, 0], [Ro, Ls], [sp, Ls], [sp, Ls + spig], [sp - t, Ls + spig], [sp - t, Ls], [Ri, Ls - t - 0.15]]);
  const seg = M().Manifold.revolve(prof, 64).subtract(box(-d * 0.275, 0, -1, d * 0.275, Ro + 2, Ls + 8));
  const segs: Manifold[] = [];
  const cols = Math.ceil(Math.sqrt(k));
  for (let i = 0; i < k; i++) segs.push(seg.translate([(i % cols) * (2 * Ro + 4), Math.floor(i / cols) * (2 * Ro + 4), 0]));
  return settle(union(segs));
}

/** Bin that links to its neighbours: vertical dovetail rails on two walls, slots on the other two. */
function linkBin(p: Params) {
  const W = num(p, 'W'), D = num(p, 'D'), H = num(p, 'H'), t = nv(p, 'wall', 1.8), r = nv(p, 'r', 3);
  const tail = (g: number) => ccw([[-3 - g, 0], [3 + g, 0], [4.5 + g, 2.5 + g * 0.5], [-4.5 - g, 2.5 + g * 0.5]]);
  const rr = (w: number, d: number, rad: number) => C().square([w - 2 * rad, d - 2 * rad], true).offset(rad, 'Round', undefined, 16);
  // Walls thick enough to carry the slots; rails stand out on +X and +Y.
  const outer = rr(W, D, r), inner = rr(W - 2 * t - 6, D - 2 * t - 6, r);
  let cs = outer.subtract(inner);
  const g = 0.25;
  const rails = C().union([tail(0).rotate(-90).translate([W / 2 - 0.01, 0]), tail(0).translate([0, D / 2 - 0.01])]);
  const slots = C().union([tail(g).rotate(-90).translate([-W / 2 - 0.01, 0]), tail(g).translate([0, -D / 2 - 0.01])]);
  cs = cs.add(rails).subtract(slots);
  const m = cs.extrude(H).add(inner.extrude(t));
  return settle(m);
}

/** Power strip mount: U brackets screwed under the desk, the strip slides in from the end. */
function powerStripMount(p: Params) {
  const Ws = num(p, 'Ws') + 0.8, Hs = num(p, 'Hs') + 0.6, w = nv(p, 'W', 20), t = 3, lip = nv(p, 'lip', 10), k = Math.max(1, Math.round(num(p, 'N')));
  const fx = Ws / 2 + t + 12;
  let cs = C().square([2 * fx, t]).translate([-fx, -t]);
  cs = cs.add(C().square([t, Hs + 2 * t]).translate([-Ws / 2 - t, -Hs - 2 * t])).add(C().square([t, Hs + 2 * t]).translate([Ws / 2, -Hs - 2 * t]));
  const lw = Math.min(lip, Ws / 2 - 0.01);
  cs = cs.add(C().square([lw + t, t]).translate([-Ws / 2 - t, -Hs - 2 * t])).add(C().square([lw + t, t]).translate([Ws / 2 - lw, -Hs - 2 * t]));
  let m = cs.extrude(w);
  const sd = screwOf(p);
  if (sd) for (const s of [-1, 1]) m = m.subtract(csHole(0, 0, t, Math.min(sd, w - 6)).rotate([90, 0, 0]).translate([s * (Ws / 2 + t + 6), 0, w / 2]));
  return row(Array.from({ length: k }, () => m), 6);
}

/** Headphone stand: an upright with a curved saddle, its tab pressed into a base slot. */
function headphoneStand(p: Params) {
  const H = num(p, 'H'), D = num(p, 'D'), Tu = nv(p, 'Tu', 18), Rs = nv(p, 'Rs', 55), Tb = 10;
  const tabW = 30, tabL = Tb - 3;
  let up = ccw([[-25, 0], [25, 0], [15, H - 6], [-15, H - 6]]).add(C().square([tabW, tabL]).translate([-tabW / 2, -tabL]));
  up = up.add(stroke(arc(0, H - Rs - 2, Rs, 30, 150, 24), 12));
  const upright = up.extrude(Tu);
  const base = cyl(Tb, D / 2, D / 2, 128).subtract(box(-(tabW + 0.3) / 2, -(Tu + 0.3) / 2, 3, (tabW + 0.3) / 2, (Tu + 0.3) / 2, Tb + 1));
  return row([base, upright], 8);
}

/**
 * Phone / tablet stand as one solid: the side profile (base, front lip, leaning back and a gusset behind it)
 * drawn in (y, z) and stretched along X, so the pieces meet as one body and not as boxes stuck together.
 * The device stands on the base between the lip and the back; y = 0 is the front.
 */
export function phoneStandProfile(p: Params) {
  const T = num(p, 'T'), t = num(p, 't'), L = num(p, 'L'), lipH = num(p, 'lip');
  const a = Math.min(85, Math.max(45, num(p, 'angle')));
  const baseT = 5;
  const rad = ((90 - a) * Math.PI) / 180, sn = Math.sin(rad), cs = Math.cos(rad), tn = Math.tan(rad);
  const yDev = T + t + 0.5;
  const Db = yDev + T * cs + L * sn + 8;
  return { T, t, L, lipH, baseT, rad, sn, cs, tn, yDev, Db };
}

function phoneStand(p: Params): Manifold {
  const W = num(p, 'W');
  const { T, L, lipH, baseT, sn, cs, tn, yDev, Db } = phoneStandProfile(p);
  const x0 = -W / 2, x1 = W / 2;
  const base: P2[] = [[0, 0], [Db, 0], [Db, baseT], [0, baseT]];
  const lip: P2[] = [[0, 0], [T, 0], [T, baseT + lipH], [0, baseT + lipH]];
  // The back: its front face starts where the device's back stands on the base, and it runs down into the base.
  const down = (baseT + 2) / cs;
  const f0: P2 = [yDev - down * sn, baseT - down * cs];
  const f1: P2 = [yDev + L * sn, baseT + L * cs];
  const back: P2[] = [f0, [f0[0] + T * cs, f0[1] - T * sn], [f1[0] + T * cs, f1[1] - T * sn], f1];
  // A gusset behind the back, so it doesn't snap off at the base.
  const g = Math.min(2 * T, L * 0.3);
  const yR = yDev + T * cs + T * tn * sn; // rear face at the base top
  const gusset: P2[] = [[yR - tn - 1, baseT - 1], [yR + g * tn + g + 1, baseT - 1], [yR + g * tn - 1, baseT + g]];
  let m = union([base, lip, back, gusset].map((pts) => yzPrism(pts, x0, x1)));
  m = m.intersect(box(x0, 0, 0, x1, Db, baseT + L + lipH + 10));
  if (p.slot) m = m.subtract(box(-7, -1, baseT - 1, 7, T + 1, baseT + lipH + 1));
  return settle(m);
}

export const DESK_DEFS: PartDef[] = [
  {
    type: 'cableClip',
    options: { texture: false },
    tags: 'kabel przewód klips spinacz ładowarka porządek',
    label: 'Uchwyt na kable',
    category: 'useful',
    hole: false,
    description: 'Klips z zatrzaskowymi kółkami na kable: pod blat, na ścianę albo listwę. Kabel wciska się od góry.',
    params: [count('N', 'Liczba kabli', 3, 1, 10), n('d', 'Średnica kabla', 6, 2, 20, 0.5), n('W', 'Szerokość klipsa', 10, 5, 30), ...screwParams, { ...select('holes', 'Otwory na wkręt', '2', [['1', 'Jeden (z jednego końca)'], ['2', 'Dwa (oba końce)']]), show: (p: Params) => p.screwS !== 'tape' }, adv('wall', 'Grubość kółek', 1.6, 1, 3, 0.1)],
    build: cableClip,
  },
  {
    type: 'penCup',
    options: { magnets: true },
    tags: 'przybornik pojemnik długopis ołówek pisaki pędzle',
    label: 'Kubek na długopisy',
    category: 'useful',
    hole: false,
    description: 'Okrągły albo sześciokątny pojemnik na biurko, z przegrodami albo bez.',
    params: [{ ...select('shape', 'Kształt', 'round', [['round', 'Okrągły'], ['hex', 'Sześciokątny']]) }, n('D', 'Średnica', 75, 30, 200), n('H', 'Wysokość', 100, 30, 250), count('parts', 'Przegrody (0 = bez)', 3, 0, 6), adv('wall', 'Grubość ścianki', 2.2, 1.2, 5, 0.2), adv('floor', 'Grubość dna', 2.4, 1, 6, 0.2)],
    build: penCup,
  },
  {
    type: 'cableLatch', label: 'Klips samoprzylepny z zapinką', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'kabel przewód taśma klej uchwyt',
    description: 'Płaska podkładka pod taśmę i sprężyste ramię nad kablem; koniec ramienia zapina się za ząbek na słupku. Drukuje się na boku.',
    params: [n('d', 'Średnica kabla (wiązki)', 6, 2, 25, 0.5), n('W', 'Szerokość', 10, 6, 30), adv('arm', 'Grubość ramienia', 1.3, 0.8, 2.5, 0.1, { hint: 'Cieńsze = łatwiej zapiąć.' }), adv('base', 'Grubość podkładki', 2.4, 1.2, 5, 0.2)],
    build: cableLatch,
  },
  {
    type: 'deskEdgeClip', label: 'Klips na krawędź blatu', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'kabel przewód biurko blat stół',
    description: 'Wsuwana na krawędź blatu litera C z kółkami na kable pod spodem. Bez wkrętów; górne ramię lekko pochylone, żeby trzymało.',
    params: [n('T', 'Grubość blatu', 18, 8, 50, 0.5, { hint: 'Zmierz suwmiarką. Klips ma 0,3 mm wcisku.' }), n('A', 'Głębokość wsunięcia', 25, 10, 60), count('N', 'Liczba kabli', 2, 1, 6), n('d', 'Średnica kabla', 6, 2, 15, 0.5), n('W', 'Szerokość', 12, 6, 30), adv('t', 'Grubość klipsa', 3, 2, 6, 0.2), adv('press', 'Wcisk na blat', 0.3, 0, 1, 0.05), adv('grip', 'Pochylenie górnego ramienia', 2, 0, 6, 0.5, { hint: 'Stopnie. Większe = mocniej ściska.' })],
    build: deskEdgeClip,
  },
  {
    type: 'cableCorner', label: 'Narożnik kanału kablowego 90°', category: 'useful', hole: false,
    tags: 'kanał kablowy listwa róg kąt kable',
    description: 'Kanał w kształcie L do poprowadzenia kabli za róg biurka lub ściany, z zatrzaskową pokrywką. Wnętrze jak w kupnych listwach.',
    params: [n('W', 'Szerokość kanału (wnętrze)', 16, 6, 60), n('H', 'Wysokość kanału (wnętrze)', 10, 5, 40), n('A', 'Długość ramion', 60, 30, 200), { key: 'lid', label: 'Pokrywka', type: 'bool', def: true }, adv('wall', 'Grubość ścianki', 1.6, 1, 4, 0.2)],
    build: cableCorner,
  },
  {
    type: 'deskGrommet', label: 'Przelotka w blacie', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'otwór biurko blat kable przepust maskownica',
    description: 'Tuleja z kołnierzem do otworu w blacie i pokrywka z wycięciem na kable. Dwie części.',
    params: [n('D', 'Średnica otworu w blacie', 60, 25, 120, 1, { hint: 'Typowo 60 lub 80 mm (otwornica).' }), n('T', 'Grubość blatu', 25, 10, 50), n('slot', 'Szerokość wycięcia na kable', 14, 6, 40), adv('wall', 'Ścianka tulei', 2, 1.2, 5, 0.2), adv('rim', 'Szerokość kołnierza', 6, 2, 20, 0.5), adv('f', 'Grubość kołnierza', 2.4, 1.2, 5, 0.2)],
    build: deskGrommet,
  },
  {
    type: 'cableSleeve', label: 'Osłona kabli modułowa', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'kable wąż osłona kręgosłup biurko',
    description: 'Segmenty w kształcie C zatrzaskiwane na wiązce i wkładane jeden w drugi: dowolna długość. Najlepiej z PETG lub TPU.',
    params: [n('d', 'Średnica wiązki', 12, 4, 40, 0.5), n('L', 'Długość segmentu', 40, 15, 150), count('N', 'Liczba segmentów', 4, 1, 30), adv('wall', 'Grubość ścianki', 1.6, 0.8, 4, 0.1), adv('spig', 'Długość wpustu', 6, 3, 20, 0.5)],
    build: cableSleeve,
  },
  {
    type: 'linkBin', label: 'Pojemnik łączony (jaskółczy ogon)', category: 'useful', hole: false,
    options: { magnets: true, infill: true },
    tags: 'organizer pudełko łączenie moduł',
    description: 'Pojemnik z pionowymi wpustami na dwóch ściankach i rowkami na dwóch pozostałych: wsuwasz jeden w drugi i budujesz organizer z kilku.',
    params: [n('W', 'Szerokość', 60, 30, 200), n('D', 'Głębokość', 60, 30, 200), n('H', 'Wysokość', 40, 10, 150), adv('wall', 'Grubość ścianki', 1.8, 1.2, 4, 0.2), adv('r', 'Zaokrąglenie narożników', 3, 0.5, 15, 0.5)],
    build: linkBin,
  },
  {
    type: 'phoneStand', label: 'Stojak na telefon lub tablet', category: 'useful', hole: false,
    options: { infill: true },
    tags: 'podstawka smartfon komórka ipad podpórka',
    description: 'Podstawa z rantem i pochylonym oparciem w jednej bryle, z żebrem za oparciem i wycięciem na kabel. Drukuje się tak, jak stoi, bez podpór (oparcie pochyla się najwyżej o 45°).',
    params: [
      n('W', 'Szerokość', 70, 40, 250),
      n('t', 'Grubość urządzenia z etui', 12, 6, 45, 0.5),
      n('L', 'Wysokość oparcia', 80, 40, 220),
      { key: 'angle', label: 'Kąt oparcia', type: 'number', def: 65, min: 45, max: 85, step: 1, unit: '°', hint: '60–70° do oglądania, 75° do rozmów wideo.' },
      n('lip', 'Wysokość rantu', 8, 3, 25),
      bool('slot', 'Wycięcie na kabel', true),
      adv('T', 'Grubość ścianek', 5, 3, 8, 0.5),
    ],
    build: phoneStand,
  },
  // ---- electronics
  {
    type: 'powerStripMount', label: 'Uchwyt listwy pod blat', category: 'useful', hole: false,
    options: { infill: true },
    tags: 'listwa zasilająca przedłużacz biurko',
    description: 'Wsporniki w kształcie U przykręcane pod biurkiem; listwa wsuwa się z boku, gniazda zostają dostępne między rantami.',
    params: [n('Ws', 'Szerokość listwy', 55, 30, 90, 0.5), n('Hs', 'Wysokość listwy', 40, 25, 60, 0.5), count('N', 'Liczba wsporników', 2, 1, 4), ...screwParams, adv('W', 'Szerokość wspornika', 20, 12, 40, 1), adv('lip', 'Szerokość rantów', 10, 3, 30, 1)],
    build: powerStripMount,
  },
  {
    type: 'headphoneStand', label: 'Stojak na słuchawki', category: 'useful', hole: false,
    options: { infill: true },
    tags: 'słuchawki podstawka biurko',
    description: 'Okrągła podstawa i słupek z łukiem pod pałąk. Słupek drukuje się na płasko i wciska w gniazdo w podstawie.',
    params: [n('H', 'Wysokość', 230, 150, 250), n('D', 'Średnica podstawy', 110, 80, 160), adv('Tu', 'Grubość słupka', 18, 10, 30, 1), adv('Rs', 'Promień łuku', 55, 30, 80, 1)],
    build: headphoneStand,
  },
];
