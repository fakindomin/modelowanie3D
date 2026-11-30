/** Ready models („Projekty”) of the theme „Rower i auto”. */
import type { CrossSection, Manifold } from 'manifold-3d';
import { settle } from '../../geom/manifold';
import type { Params, PartDef } from '../def';
import { box, cyl, num, select, adv, n, nv, C, row, bool } from '../util';
import { P2, arc, ccw, stroke, tearX, xzPrism, yzPrism } from './shared';

/** Split ring round a bar with two ears for an M4 bolt and nut (side profile, bar along Z, `w` wide). */
function barClamp(bar: number, w: number, extra: CrossSection[] = []): Manifold {
  const ri = bar / 2 + 0.2, ro = ri + 4, slit = 3, ear = slit / 2 + 6;
  let cs = C().circle(ro, 96).add(C().square([2 * ear, 12]).translate([-ear, -ro - 9]));
  for (const e of extra) cs = cs.add(e);
  cs = cs.subtract(C().circle(ri, 96)).subtract(C().square([slit, ro + 12]).translate([-slit / 2, -ro - 11]));
  let m = cs.extrude(w);
  const y = -ro - 3.5;
  m = m.subtract(tearX(2.2, -ear - 1, ear + 1, y, w / 2));
  // Nut pocket (corner up and down, so it prints) and a seat for the bolt head.
  const rc = 7.3 / Math.sqrt(3);
  const nut = C().hull([C().circle(rc, 6).rotate(90), C().square([0.02, 0.02], true).translate([0, rc * 1.366])]);
  m = m.subtract(nut.extrude(3.6).rotate([90, 0, 90]).translate([ear - 3, y, w / 2]));
  m = m.subtract(tearX(3.8, -ear - 1, -ear + 3, y, w / 2));
  return m;
}

/** Dovetail with a pointed top (45°), so the groove printed into the bed face of the cradle needs no support. */
const dove = (a: number, b: number, h: number, g = 0): P2[] => [[-(a / 2 - g), 0], [a / 2 - g, 0], [b / 2 - g, h - g], [0, h + b / 2 - g * 2], [-(b / 2 - g), h - g]];

/** Phone holder on a handlebar: a clamp with a dovetail rail and a cradle that slides onto it. */
function barPhoneMount(p: Params) {
  const bar = num(p, 'bar'), PW = num(p, 'PW') + 1, PT = num(p, 'PT'), Hc = num(p, 'Hc'), w = 22;
  const ro = bar / 2 + 4.2, a = 9, b = 12, hd = 3.5;
  const yp = ro + 3;
  const rail = ccw(dove(a, b, hd, 0.25)).translate([0, yp]);
  const clamp = barClamp(bar, w, [C().square([24, 5]).translate([-12, yp - 5]), rail]);
  // Cradle: back plate with a raised band holding the groove, lips round the phone.
  const tb = 3, zb = hd + b / 2 + 2.5;
  let cr = box(-PW / 2 - 3.5, -Hc / 2, 0, PW / 2 + 3.5, Hc / 2, tb).add(box(-PW / 2 - 3.5, -b / 2 - 4, 0, PW / 2 + 3.5, b / 2 + 4, zb));
  const zt = zb + PT + 3.2;
  for (const s of [-1, 1]) {
    for (const y of [-Hc * 0.3, Hc * 0.3]) {
      const x0 = s * (PW / 2), x1 = s * (PW / 2 + 3.5);
      cr = cr.add(box(Math.min(x0, x1), y - 8, 0, Math.max(x0, x1), y + 8, zt));
      // 45° lip over the phone's edge.
      cr = cr.add(xzPrism(s > 0 ? [[x0, zt - 3], [x0, zt], [x0 - 3, zt]] : [[x0, zt - 3], [x0 + 3, zt], [x0, zt]], y - 8, y + 8));
    }
  }
  // Ledge the phone stands on.
  cr = cr.add(box(-20, -Hc / 2, 0, 20, -Hc / 2 + 3.5, zt)).add(yzPrism([[-Hc / 2 + 3.5, zt - 3], [-Hc / 2 + 3.5, zt], [-Hc / 2 + 6.5, zt]], -20, 20));
  // Groove along X from the bed face, closed at +X so the cradle stops on the rail.
  cr = cr.subtract(yzPrism(dove(a, b, hd).map(([x, y]) => [x, y - 0.01] as P2), -PW / 2 - 5, PW / 2 - 4));
  return row([clamp, cr], 8);
}

/** Bike light or camera mount: a clamp on the bar with a tab (M5 hole) or two action-camera fingers. */
function lightMount(p: Params) {
  const bar = num(p, 'bar'), w = nv(p, 'W', 15), ro = bar / 2 + 4.2;
  if (p.kind === 'gopro') {
    // Two fingers 3 mm thick with a 3.2 mm gap, the hole across them (sideways in print, teardrop).
    const fh = 16;
    const fingers = C().square([3, fh]).translate([-4.6, ro - 1]).add(C().square([3, fh]).translate([1.6, ro - 1])).add(C().square([12, 4]).translate([-6, ro - 1.5]));
    let m = barClamp(bar, w, [fingers]);
    m = m.subtract(tearX(2.65, -6, 6, ro + fh - 7, w / 2));
    return settle(m);
  }
  const L = nv(p, 'L', 18);
  const tab = C().hull([C().square([14, 1]).translate([-7, ro - 2]), C().circle(7, 40).translate([0, ro + L])]).subtract(C().circle(2.7, 32).translate([0, ro + L]));
  return settle(barClamp(bar, w, [tab]));
}

/** Car headrest hook: snaps onto the headrest post and hangs a bag below it. */
function headrestHook(p: Params) {
  const rp = num(p, 'post') / 2 + 0.2, t = 3.2, lc = nv(p, 'Lc', 20), drop = num(p, 'drop'), R = num(p, 'R'), tz = nv(p, 'T', 6);
  // Clip round the post (post along X, lying): flat bottom on the bed, opening on top narrower than the post.
  const zc = rp + t;
  let clip = C().hull([C().circle(rp + t, 64).translate([0, zc]), C().square([2 * (rp + t), 0.1]).translate([-(rp + t), 0])]);
  clip = clip.subtract(C().circle(rp, 64).translate([0, zc])).subtract(C().square([rp * 1.5, rp + t + 2]).translate([-rp * 0.75, zc]));
  let m = clip.extrude(lc).rotate([90, 0, 90]);
  // J hook beside the clip, lying flat.
  const Y0 = rp + t + 1.5;
  const pts: P2[] = [[lc, Y0], [-drop, Y0], ...arc(-drop, Y0 + R, R, 270, 90, 16), [-drop + 6, Y0 + 2 * R]];
  m = m.add(stroke(pts, 5).extrude(tz));
  return settle(m);
}

/** Cup holder for the air vent: a ring with a half-dovetail channel and a clip that hooks on a louver. */
function ventCupHolder(p: Params) {
  const dc = num(p, 'dc') + 1, Hr = num(p, 'Hr'), t = 2.4, lg = num(p, 'lg') + 0.3, dv = num(p, 'dv');
  const ri = dc / 2, ro = ri + t;
  // Ring with a ledge for the cup's bottom and a slot for a handle.
  let ring = cyl(Hr, ro, ro, 128).subtract(cyl(Hr + 1, ri, ri, 128).translate([0, 0, 2.4])).subtract(cyl(4, ri - 8, ri - 8, 96).translate([0, 0, -1]));
  if (p.handle !== false) ring = ring.subtract(box(-11, 0, 14, 11, ro + 1, Hr + 1));
  const sh = 14, sn = 9, dF = 6, g = 0.3, Ws = sh + 8, y0 = -ro - dF - 4;
  ring = ring.add(box(-Ws / 2, y0, 0, Ws / 2, -ri + 1, Hr));
  ring = ring.subtract(ccw([[-sh / 2 - g, y0 - 0.1], [-sh / 2 + sn + g, y0 - 0.1], [sh / 2 + g, y0 + dF + g], [-sh / 2 - g, y0 + dF + g]]).extrude(Hr).translate([0, 0, 4]));
  ring = ring.subtract(cyl(Hr + 1, ri, ri, 128).translate([0, 0, 2.4]));
  // Clip on its side: back bar, a fork for the louver at the top, the rail on the front face.
  const tb = 4;
  let prof = C().square([tb, Hr]).translate([-tb, 0]);
  prof = prof.add(C().square([dv + tb, 3]).translate([-dv - tb, Hr - 3])).add(C().square([3, 9]).translate([-dv - tb, Hr - 9]));
  prof = prof.add(C().square([dv * 0.7, 3]).translate([-dv * 0.7 - tb, Hr - 6 - lg]));
  let clip = prof.extrude(sh);
  clip = clip.add(xzPrism([[-0.01, 0], [-0.01, sn], [dF, sh], [dF, 0]], 4.2, Hr));
  return row([ring, clip], 8);
}

export const VEHICLE_DEFS: PartDef[] = [
  // ---- bike and car
  {
    type: 'barPhoneMount', label: 'Uchwyt na telefon na kierownicę', category: 'useful', hole: false,
    tags: 'rower telefon kierownica hulajnoga',
    description: 'Obejma na kierownicę (śruba M4 z nakrętką) z prowadnicą na jaskółczy ogon i kołyska na telefon, która się na nią wsuwa. Podaj średnicę kierownicy i wymiary telefonu z etui.',
    params: [n('bar', 'Średnica kierownicy', 25.4, 15, 40, 0.1, { hint: 'Przy chwytach 22,2, przy mostku 25,4 albo 31,8.' }), n('PW', 'Szerokość telefonu', 75, 55, 95, 0.5), n('PT', 'Grubość telefonu', 9, 6, 16, 0.5), n('Hc', 'Wysokość kołyski', 90, 60, 160)],
    build: barPhoneMount,
  },
  {
    type: 'lightMount', label: 'Uchwyt lampki na rurę', category: 'useful', hole: false,
    tags: 'rower lampka kierownica wózek',
    description: 'Obejma na rurę (kierownicę, sztycę, rurę wózka) skręcana śrubą M4 i ucho z otworem M5 na lampkę albo dwa palce mocowania kamerki sportowej.',
    params: [select('kind', 'Mocowanie', 'hole', [['hole', 'Ucho z otworem M5'], ['gopro', 'Palce kamerki sportowej']]), n('bar', 'Średnica rury', 25.4, 12, 45, 0.1), adv('W', 'Szerokość', 15, 10, 30, 1), adv('L', 'Wysięg ucha', 18, 10, 40, 1)],
    build: lightMount,
  },
  {
    type: 'headrestHook', label: 'Haczyk na zagłówek', category: 'useful', hole: false,
    tags: 'auto samochód torba zagłówek',
    description: 'Zatrzaskuje się na pręcie zagłówka w aucie; na haczyku torba z zakupami albo plecak. Pasuje też na pręt w bagażniku.',
    params: [n('post', 'Średnica pręta', 14, 8, 20, 0.5), n('drop', 'Długość ramienia', 40, 15, 100), n('R', 'Promień haczyka', 14, 8, 30), adv('Lc', 'Długość zatrzasku', 20, 12, 40, 1), adv('T', 'Grubość', 6, 4, 10, 0.5)],
    build: headrestHook,
  },
  {
    type: 'ventCupHolder', label: 'Uchwyt na kubek do kratki', category: 'useful', hole: false,
    tags: 'auto samochód kubek napój nawiew',
    description: 'Pierścień na kubek albo puszkę i klips na lamelkę kratki nawiewu, połączone wsuwaną prowadnicą. Podaj średnicę kubka i grubość lamelki.',
    params: [n('dc', 'Średnica kubka', 70, 50, 100, 0.5, { hint: 'Puszka 0,33 l: 66, kubek termiczny: 70–80.' }), n('Hr', 'Wysokość pierścienia', 45, 30, 80), n('lg', 'Grubość lamelki', 2, 1, 5, 0.1), n('dv', 'Głębokość klipsa', 18, 10, 30), bool('handle', 'Wycięcie na ucho', true)],
    build: ventCupHolder,
  },
];
