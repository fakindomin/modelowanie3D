/** Ready models („Projekty”) of the theme „Zwierzęta”. */
import { M, settle } from '../../geom/manifold';
import type { Params, PartDef } from '../def';
import { box, cyl, num, adv, count, n, nv, row } from '../util';
import { textOutline } from '../text';
import { ccw, fontP, hookPlate, rev, screwOf, screwParams, tearX, tearY, xzPrism, yzPrism } from './shared';

/** Pet bowl: sloped walls (30°) and an optional stand with a seat that the bowl drops into. */
function petBowl(p: Params) {
  const D = num(p, 'D'), H = num(p, 'H'), t = nv(p, 'wall', 2.4), fl = nv(p, 'floor', 3), Hs = num(p, 'Hs');
  const k = Math.tan((30 * Math.PI) / 180);
  const rt = D / 2 + t, rb = rt - H * k;
  const bowl = rev([[0, 0], [rb, 0], [rt, H], [rt - t, H], [rb - t + fl * k, fl], [0, fl]]);
  if (!(Hs > 0)) return settle(bowl);
  // Stand: legs ring up to Hs, then a cone parallel to the bowl that it sits in.
  const hs = H * 0.55, g = 0.4;
  const stand0 = rev([[rb - 6, 0], [rb + 6, 0], [rb + 6, Hs], [rb + g + 3 + hs * k, Hs + hs], [rb + g + hs * k, Hs + hs], [rb + g, Hs], [rb - 6, Hs]]);
  // Pointed windows between the legs.
  let stand = stand0;
  const wW = Math.min(40, (2 * Math.PI * rb) / 6 - 14), wH = Hs - 12;
  if (wH > wW / 2 + 6) {
    const win = ccw([[-wW / 2, 6], [wW / 2, 6], [wW / 2, 6 + wH - wW / 2], [0, 6 + wH], [-wW / 2, 6 + wH - wW / 2]]).extrude(40, 0, 0, [1, 1], true).rotate([90, 0, 90]);
    for (let i = 0; i < 6; i++) stand = stand.subtract(win.translate([rb, 0, 0]).rotate([0, 0, i * 60]));
  }
  return row([bowl, stand], 8);
}

/** Leash hanger: hooks on a plate with a raised name above them. */
function leashHook(p: Params) {
  const k = Math.max(1, Math.round(num(p, 'N'))), w = num(p, 'hookW'), gap = num(p, 'gap'), H = num(p, 'H'), T = nv(p, 'T', 5);
  const L = k * w + (k - 1) * gap + 30;
  const x0 = 15 + w / 2;
  let m = hookPlate({ ...p, L, T, screw: screwOf(p) }, Array.from({ length: k }, (_, i) => x0 + i * (w + gap)));
  const text = String(p.text ?? '').trim();
  if (text) {
    const font = String(p.font || 'sans-bold');
    const probe = textOutline(text, font, 10, 0.8);
    const len = probe ? probe.bounds().max[0] - probe.bounds().min[0] : 10;
    const size = Math.max(5, Math.min(H * 0.22, ((L - 60) / len) * 10));
    const cs = textOutline(text, font, size, size * 0.08);
    if (cs) {
      const b = cs.bounds();
      m = m.add(cs.translate([L / 2 - (b.min[0] + b.max[0]) / 2, H * 0.47 - (b.min[1] + b.max[1]) / 2]).extrude(1.2).translate([0, 0, T - 0.01]));
    }
  }
  return settle(m);
}

/** Treat ball: two halves that press together; treats fall out of the holes as it rolls. */
function treatBall(p: Params) {
  const R = num(p, 'D') / 2, t = nv(p, 'wall', 2.4), hd = num(p, 'hole'), nh = Math.max(1, Math.round(num(p, 'nh')));
  // Each half: a sphere whose bottom turns into a 45° cone, so the half prints open side up.
  const c = R * Math.SQRT2 - 4;
  const shell = (r: number, z0: number, r0: number) => M().Manifold.hull([M().Manifold.sphere(r, 96).translate([0, 0, c]), cyl(0.01, r0, r0, 32).translate([0, 0, z0])]);
  const cut = box(-R - 1, -R - 1, c, R + 1, R + 1, c + R + 1);
  const half = shell(R, 0, 4).subtract(cut).subtract(shell(R - t, t, Math.max(0.6, 4 - t * 0.4)));
  // Lip on half A that goes into half B.
  const rin = Math.sqrt((R - t) ** 2 - 25) - 0.2;
  const lip = cyl(5, rin, rin, 96).subtract(cyl(7, rin - 1.6, rin - 1.6, 96).translate([0, 0, -1])).translate([0, 0, c - 0.01]);
  // A 45° band inside the rim carries the lip.
  const wb = R - t + 0.3 - (rin - 1.6);
  const band = rev([[rin - 1.6, c], [R - t + 0.3, c - wb], [R - t + 0.3, c]]);
  let A = half.add(band).add(lip);
  const zh = c * 0.62, rh = Math.sqrt(R * R - (c - zh) ** 2);
  for (let i = 0; i < nh; i++) A = A.subtract(tearX(hd / 2, rh - t - 4, rh + 4, 0, zh).rotate([0, 0, (i * 360) / nh]));
  return row([A, half], 8);
}

/** Poop bag dispenser: a tube for the roll with a slot to pull bags through, a lid and an ear for the leash. */
function bagDispenser(p: Params) {
  const dr = num(p, 'dr'), Lr = num(p, 'Lr'), t = nv(p, 'wall', 2);
  const ri = dr / 2 + 1, ro = ri + t, L = Lr + 4;
  let tube = cyl(L, ro, ro, 96).subtract(cyl(L, ri, ri, 96).translate([0, 0, 2]));
  // Slot along the side, pointed at the top.
  const sw = nv(p, 'slot', 4);
  const z1 = L - 6, z0 = Math.min(10, L * 0.2);
  tube = tube.subtract(yzPrism([[-sw / 2, z0], [sw / 2, z0], [sw / 2, z1 - sw / 2], [0, z1], [-sw / 2, z1 - sw / 2]], 0, ro + 2));
  // Ear opposite the slot, its underside at 45°, with a teardrop hole for the leash clip.
  const ear = xzPrism([[-ro + 1, L - 24], [-ro - 14, L - 9], [-ro - 14, L], [-ro + 1, L]], -2.5, 2.5).subtract(tearY(3, -4, 4, -ro - 8, L - 5.5));
  tube = tube.add(ear);
  // Lid: a disc and a ring that plugs into the tube.
  const lid = cyl(2, ro, ro, 96).add(cyl(6, ri - 0.2, ri - 0.2, 96).subtract(cyl(8, ri - 1.8, ri - 1.8, 96)).translate([0, 0, 1.99]));
  return row([tube, lid], 8);
}

export const PETS_DEFS: PartDef[] = [
  // ---- pets
  {
    type: 'petBowl', label: 'Miska dla zwierzaka', category: 'useful', hole: false,
    tags: 'pies kot karma woda miska',
    description: 'Miska ze ściankami pochylonymi o 30° (drukuje się bez podpór). Opcjonalny stojak z oknami podnosi ją dla dużego psa; miska wpada w stożkowe gniazdo.',
    params: [n('D', 'Średnica u góry', 150, 60, 230), n('H', 'Głębokość', 50, 20, 90), n('Hs', 'Wysokość stojaka', 0, 0, 150, 5, { hint: '0 = bez stojaka.' }), adv('wall', 'Grubość ścianki', 2.4, 1.6, 5, 0.2), adv('floor', 'Grubość dna', 3, 1.6, 6, 0.2)],
    build: petBowl,
  },
  {
    type: 'leashHook', label: 'Wieszak na smycze', category: 'useful', hole: false,
    options: { magnets: true },
    tags: 'pies smycz szelki hak',
    description: 'Haczyki na smycze i szelki, nad nimi wypukły napis (imię psa). Na wkręty albo taśmę.',
    params: [{ key: 'text', label: 'Napis', type: 'text', def: 'BUREK', max: 20 }, fontP, count('N', 'Liczba haczyków', 3, 1, 8), n('H', 'Wysokość płytki', 60, 40, 120), n('D', 'Wysięg haczyka', 30, 15, 60), n('hookW', 'Szerokość haczyka', 14, 8, 30), n('gap', 'Odstęp haczyków', 40, 20, 80), n('tip', 'Końcówka w górę', 8, 3, 20), ...screwParams, adv('T', 'Grubość płytki', 5, 3, 8, 0.5)],
    build: leashHook,
  },
  {
    type: 'treatBall', label: 'Kula na smakołyki', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'pies zabawka smakołyki',
    description: 'Dwie połówki wciskane jedna w drugą; smakołyki wypadają przez otwory, kiedy zwierzak toczy kulę. Spody są stożkowe, więc obie drukują się bez podpór.',
    params: [n('D', 'Średnica', 70, 40, 120), n('hole', 'Otwory', 14, 6, 25, 0.5), count('nh', 'Liczba otworów', 2, 1, 4), adv('wall', 'Grubość ścianki', 2.4, 1.6, 4, 0.2)],
    build: treatBall,
  },
  {
    type: 'bagDispenser', label: 'Pojemnik na woreczki', category: 'useful', hole: false,
    tags: 'pies woreczki kupa spacer',
    description: 'Rurka na rolkę woreczków z bocznym wycięciem do wyciągania, pokrywka i uszko na karabińczyk smyczy.',
    params: [n('dr', 'Średnica rolki', 30, 20, 50, 0.5), n('Lr', 'Długość rolki', 60, 30, 90), adv('wall', 'Grubość ścianki', 2, 1.6, 4, 0.2), adv('slot', 'Szerokość wycięcia', 4, 2, 8, 0.5)],
    build: bagDispenser,
  },
];
