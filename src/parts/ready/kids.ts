/** Ready models („Projekty”) of the theme „Dzieci i zabawki”. */
import type { CrossSection, Manifold } from 'manifold-3d';
import { M, settle } from '../../geom/manifold';
import type { Params, PartDef } from '../def';
import { box, cyl, num, select, union, adv, count, n, nv, C, row, bool } from '../util';
import { FONT, textOutline } from '../text';
import { P2, ccw, fontP, rev } from './shared';

/** Spinning top, built upside down as it prints: stem on the bed, 45° cones, the tip at the top. */
function spinningTop(p: Params) {
  const D = num(p, 'D'), stem = num(p, 'stem'), sd = Math.max(5, D * 0.18);
  const R = D / 2, rim = 2;
  const prof = ccw([
    [0, 0],
    [sd / 2, 0],
    [sd / 2, stem],
    [R, stem + R - sd / 2],
    [R, stem + R - sd / 2 + rim],
    [0.6, stem + R - sd / 2 + rim + R - 0.6],
    [0, stem + R - sd / 2 + rim + R - 0.6],
  ]);
  return settle(M().Manifold.revolve(prof, 96));
}

/** Bookmark with a name standing on it (change filament at the letters for two colours). */
function bookmark(p: Params) {
  const L = num(p, 'L'), W = num(p, 'W'), t = nv(p, 'T', 1.2), font = String(p.font || 'sans-bold');
  const strip = C().square([W - 6, L - 6], true).offset(3, 'Round', undefined, 24);
  let m = strip.subtract(C().circle(2.5, 24).translate([0, L / 2 - 7])).extrude(t);
  const text = String(p.text ?? '').trim() || '?';
  let size = num(p, 'size');
  const probe = textOutline(text, font, 10, 0.8);
  const len = probe ? probe.bounds().max[0] - probe.bounds().min[0] : 10;
  if (!(size > 0)) size = Math.max(4, Math.min(W - 6, ((L - 22) / len) * 10));
  const cs = textOutline(text, font, size, size * 0.08);
  if (cs) m = m.add(cs.rotate(90).translate([0, -4]).extrude(num(p, 'depth') || 0.8).translate([0, 0, t - 0.01]));
  return settle(m);
}

/** Name puzzle: a tray with letter-shaped holes and the letters to put in them, side by side. */
function namePuzzle(p: Params) {
  const text = (String(p.text ?? '').trim() || 'ALA').toUpperCase(), size = num(p, 'size'), g = nv(p, 'gap', 0.25), T = nv(p, 'T', 6), base = nv(p, 'base', 2), m0 = nv(p, 'm0', 8);
  const font = String(p.font || 'sans-bold');
  const letters: { cs: CrossSection; x: number }[] = [];
  let x = 0;
  for (const ch of text) {
    if (ch === ' ') {
      x += size * 0.5;
      continue;
    }
    const raw = textOutline(ch, font, size, 0);
    if (!raw) continue;
    // A little bolder, so thin strokes of the letters are strong enough to handle.
    const cs = raw.offset(0.6, 'Round');
    const b = cs.bounds();
    letters.push({ cs: cs.translate([-b.min[0], -b.min[1]]), x });
    x += b.max[0] - b.min[0] + size * 0.25;
  }
  if (!letters.length) return settle(box(0, 0, 0, 10, 10, 2));
  const W = x - size * 0.25 + 2 * m0, H = size * 1.4 + 2 * m0;
  const r = 4;
  const trayCs = C().square([W - 2 * r, H - 2 * r], true).offset(r, 'Round', undefined, 24).translate([W / 2, H / 2]);
  const holes = C().union(letters.map((l) => l.cs.offset(g, 'Round').translate([m0 + l.x, m0])));
  const tray = trayCs.extrude(base).add(trayCs.subtract(holes).extrude(T).translate([0, 0, base - 0.01]));
  // Letters below the tray, as tall as the holes plus a little, to grip.
  const pieces = union(letters.map((l) => l.cs.extrude(T + 1).translate([m0 + l.x, -size * 1.4 - 6, 0])));
  return settle(union([tray, pieces]));
}

/** Whistle: a round chamber, a flat windway along its side and a sharp edge at the window. */
function whistle(p: Params) {
  const Rc = num(p, 'D') / 2, h = nv(p, 'H', 10), wall = nv(p, 'wall', 1.6), L = nv(p, 'L', 28);
  const R = Rc + wall;
  const wy0 = Rc - 1.2, wy1 = Rc;
  // Body: the chamber and a mouthpiece around the windway, a ring for a lanyard.
  let m = cyl(h, R, R, 64).add(box(-L, wy0 - 2.5, 0, 0, R, h)).add(cyl(h, R, R, 64).intersect(box(-R, -R, 0, 0, R, h)));
  m = m.add(cyl(3, 5, 5, 32).translate([R + 3, 0, 0]).subtract(cyl(5, 2.5, 2.5, 24).translate([R + 3, 0, -1])));
  m = m.subtract(cyl(h - 2 * 1.2, Rc, Rc, 64).translate([0, 0, 1.2]));
  // Windway: thin slot from the mouth to the chamber, tangent to its wall.
  m = m.subtract(box(-L - 1, wy0, 2, 0.01, wy1, h - 2));
  // Window: open from the end of the windway to where the chamber wall is half way into the jet (the edge).
  const xe = Math.sqrt(Rc * Rc - (Rc - 0.6) * (Rc - 0.6));
  m = m.subtract(box(0, wy0 + 0.6, 2, xe, R + 1, h - 2));
  // Sharpen the edge from outside (45°).
  m = m.subtract(ccw([[xe, wy0 + 0.6], [xe + 3, R + 0.5], [xe, R + 0.5]]).extrude(h - 4).translate([0, 0, 2]));
  return settle(m);
}

/** Tic-tac-toe: a board with raised lines, five crosses and five rings. */
function ticTacToe(p: Params) {
  const S = num(p, 'S'), cell = S / 3, t = nv(p, 'T', 3);
  let board = box(0, 0, 0, S, S, t);
  for (const i of [1, 2]) board = board.add(box(i * cell - 1, 4, t - 0.01, i * cell + 1, S - 4, t + 2)).add(box(4, i * cell - 1, t - 0.01, S - 4, i * cell + 1, t + 2));
  const pd = cell - 8, ph = nv(p, 'ph', 4);
  const ring = C().circle(pd / 2, 48).subtract(C().circle(pd / 2 - 3.5, 48)).extrude(ph);
  const bar = C().square([pd, 3.5], true);
  const cross = C().union([bar.rotate(45), bar.rotate(-45)]).extrude(ph);
  const ps: Manifold[] = [];
  for (let i = 0; i < 5; i++) {
    ps.push(cross.translate([pd / 2 + i * (pd + 4), -pd / 2 - 6, 0]));
    ps.push(ring.translate([pd / 2 + i * (pd + 4), -pd * 1.5 - 10, 0]));
  }
  return settle(union([board, ...ps]));
}

/** Die: rounded cube with spherical pips; one pip on the bed face. */
function die(p: Params) {
  const S = num(p, 'S'), r = (S * nv(p, 'pip', 8.5)) / 100, h = S / 2;
  let m = box(-h, -h, -h, h, h, h).intersect(M().Manifold.sphere(h * 1.38, 96));
  const o = S * 0.25;
  const faces: [number[], [number, number][]][] = [
    [[0, 0, -1], [[0, 0]]],
    [[0, 0, 1], [[-o, -o], [-o, 0], [-o, o], [o, -o], [o, 0], [o, o]]],
    [[1, 0, 0], [[-o, -o], [o, o]]],
    [[-1, 0, 0], [[-o, -o], [-o, o], [o, -o], [o, o], [0, 0]]],
    [[0, 1, 0], [[-o, -o], [0, 0], [o, o]]],
    [[0, -1, 0], [[-o, -o], [-o, o], [o, -o], [o, o]]],
  ];
  const pips: Manifold[] = [];
  for (const [nrm, spots] of faces)
    for (const [u, v] of spots) {
      const c: [number, number, number] = nrm[0] ? [nrm[0] * h, u, v] : nrm[1] ? [u, nrm[1] * h, v] : [u, v, nrm[2] * h];
      pips.push(M().Manifold.sphere(r, 24).translate(c));
    }
  m = m.subtract(union(pips));
  return settle(m);
}

/** One print-in-place joint between two segments: A holds the knuckle, B the hourglass pin. */
const PIP = { Rk: 6.5, h: 6, rm: 2.2, swing: 35 };

function flexi(p: Params) {
  const k = Math.max(2, Math.round(num(p, 'N'))), Ls = nv(p, 'Ls', 16), g = nv(p, 'gap', 0.4), chain = p.mode === 'chain';
  const { Rk, h, rm, swing } = PIP;
  const gr = g * Math.SQRT2;
  const hourglass = (r0: number, z0: number, z1: number) => rev([[0, z0], [r0 + h / 2, z0], [r0, h / 2], [r0 + h / 2, z1], [0, z1]], 48);
  const hole = hourglass(rm, -0.01, h + 0.01);
  const pin = hourglass(rm - gr, 0, h);
  // Room for the web to swing: the web strip turned through ±swing, widened by the gap.
  const sw: CrossSection[] = [];
  for (let a = -swing; a <= swing; a += 5) sw.push(C().square([Rk + 3, 2.4 + 2 * g]).translate([0, -1.2 - g]).rotate(a));
  const sweep = C().union(sw).extrude(h + 2).translate([0, 0, -1]);
  const knuckleCut = hole.add(sweep);
  const J = (j: number) => j * Ls;
  const segs: Manifold[] = [];
  for (let i = 0; i < k; i++) {
    const front = i > 0, rear = i < k - 1;
    // Outline in plan.
    let cs: CrossSection;
    if (chain) cs = C().hull([C().circle(Rk, 48).translate([J(i), 0]), C().circle(Rk, 48).translate([J(i + 1), 0])]);
    else if (i === 0) cs = C().hull([C().circle(Rk + 3, 48).translate([J(1) - Rk - 6, 0]), C().circle(Rk + 2, 48).translate([J(1) - Rk - 14, 0])]).add(C().square([Rk + 7, 2 * Rk]).translate([J(1) - Rk - 7, -Rk])).add(C().circle(Rk, 48).translate([J(1), 0]));
    else if (!rear) cs = ccw([[J(i), -Rk], [J(i) + Ls * 1.6, 0], [J(i), Rk]]);
    else cs = C().square([Ls, 2 * Rk]).translate([J(i), -Rk]).add(C().circle(Rk, 48).translate([J(i + 1), 0]));
    if (chain && i === 0) cs = cs.subtract(C().square([1, 1]).translate([-1e4, 0]));
    let m = cs.extrude(h);
    if (front) m = m.subtract(cyl(h + 2, Rk + 0.6, Rk + 0.6, 64).translate([J(i), 0, -1]));
    if (rear) m = m.subtract(knuckleCut.translate([J(i + 1), 0, 0]));
    if (front) m = m.add(pin.translate([J(i), 0, 0])).add(box(J(i), -1.2, 0, J(i) + Rk + 2, 1.2, h));
    if (i === 0 && !chain) for (const s of [-1, 1]) m = m.subtract(M().Manifold.sphere(1.4, 16).translate([J(1) - Rk - 16, s * 4, h]));
    segs.push(m);
  }
  return settle(union(segs));
}

/** Marble maze: walls on a board from a seeded random maze; the ball (steel, 6–8 mm) is bought. */
function marbleMaze(p: Params) {
  const N = Math.max(3, Math.round(num(p, 'N'))), bd = num(p, 'ball'), seed = Math.round(num(p, 'seed'));
  const wt = 2, cell = bd + 2.5 + wt, base = 2, wh = bd * 0.75;
  let s = (seed * 2654435761) >>> 0 || 1;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  // Depth-first maze: right[x][y] and up[x][y] tell whether that wall stands.
  const right = Array.from({ length: N }, () => Array(N).fill(true)), up = Array.from({ length: N }, () => Array(N).fill(true));
  const seen = Array.from({ length: N }, () => Array(N).fill(false));
  const stack: [number, number][] = [[0, 0]];
  seen[0][0] = true;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const nb = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as [number, number][]).filter(([dx, dy]) => x + dx >= 0 && y + dy >= 0 && x + dx < N && y + dy < N && !seen[x + dx][y + dy]);
    if (!nb.length) {
      stack.pop();
      continue;
    }
    const [dx, dy] = nb[Math.floor(rnd() * nb.length)];
    if (dx === 1) right[x][y] = false;
    if (dx === -1) right[x - 1][y] = false;
    if (dy === 1) up[x][y] = false;
    if (dy === -1) up[x][y - 1] = false;
    seen[x + dx][y + dy] = true;
    stack.push([x + dx, y + dy]);
  }
  const S = N * cell + wt;
  const walls: Manifold[] = [box(0, 0, 0, S, S, base)];
  const top = base + wh;
  walls.push(box(0, 0, 0, S, wt, top), box(0, S - wt, 0, S, S, top), box(0, 0, 0, wt, S, top), box(S - wt, 0, 0, S, S, top));
  for (let x = 0; x < N; x++)
    for (let y = 0; y < N; y++) {
      if (right[x][y] && x < N - 1) walls.push(box((x + 1) * cell, y * cell, 0, (x + 1) * cell + wt, (y + 1) * cell + wt, top));
      if (up[x][y] && y < N - 1) walls.push(box(x * cell, (y + 1) * cell, 0, (x + 1) * cell + wt, (y + 1) * cell + wt, top));
    }
  let m = union(walls);
  // Start mark and a pocket at the goal for the ball to drop into.
  const c = (i: number) => wt + i * cell + (cell - wt) / 2;
  m = m.add(cyl(0.8, 2, 2, 24).translate([c(0), c(0), base - 0.01]));
  m = m.subtract(M().Manifold.sphere(bd / 2 + 0.3, 32).translate([c(N - 1), c(N - 1), base + bd / 2 - 1.2]));
  if (p.printBall !== true) return settle(m);
  // Printed ball: two halves flat side down, glued together; a 45° cone inside each for lead shot or a nut.
  const r = bd / 2, rc = r * 0.55;
  const half = M().Manifold.sphere(r, 64).intersect(box(-r - 1, -r - 1, 0, r + 1, r + 1, r + 1)).subtract(cyl(rc, rc, 0.01, 32).translate([0, 0, -0.01]));
  return row([m, half, half], 4);
}

/** Name stamp: mirrored raised letters on a plate, a handle that widens at 45° (printed handle down). */
function stamp(p: Params) {
  const text = String(p.text ?? '').trim() || 'ZOSIA', font = String(p.font || 'sans-bold'), size = num(p, 'size'), dep = nv(p, 'depth', 1.5), hh = nv(p, 'hh', 25);
  const cs0 = textOutline(text, font, size, size * 0.08);
  if (!cs0) return settle(box(0, 0, 0, 20, 20, 5));
  const b = cs0.bounds(), tw = b.max[0] - b.min[0], th = b.max[1] - b.min[1];
  const cs = cs0.translate([-(b.min[0] + b.max[0]) / 2, -(b.min[1] + b.max[1]) / 2]).mirror([1, 0]);
  const W = tw + 8, D = th + 8, pt = 3;
  const bw = Math.max(14, W - 2 * hh), bdp = Math.max(14, D - 2 * hh);
  let m = M().Manifold.hull([box(-bw / 2, -bdp / 2, 0, bw / 2, bdp / 2, 0.1), box(-W / 2, -D / 2, hh - 0.1, W / 2, D / 2, hh)]);
  m = m.add(box(-W / 2, -D / 2, hh - 0.01, W / 2, D / 2, hh + pt)).add(cs.extrude(dep).translate([0, 0, hh + pt - 0.01]));
  return settle(m);
}

/** Sand molds: cups shaped like a star, heart, circle or fish; the walls taper so the sand comes out. */
function moldShape(kind: string, S: number): CrossSection {
  const r = S / 2;
  if (kind === 'star') return ccw(Array.from({ length: 10 }, (_, i) => [(i % 2 ? r * 0.48 : r) * Math.cos(Math.PI / 2 + (i * Math.PI) / 5), (i % 2 ? r * 0.48 : r) * Math.sin(Math.PI / 2 + (i * Math.PI) / 5)] as P2)).offset(-1.5, 'Round', undefined, 12).offset(1.5, 'Round', undefined, 12);
  if (kind === 'heart') {
    const pts = Array.from({ length: 72 }, (_, i) => {
      const t = (i / 72) * 2 * Math.PI;
      return [16 * Math.sin(t) ** 3, 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)] as P2;
    });
    return ccw(pts.map(([x, y]) => [(x * r) / 17, (y * r) / 17 + r * 0.15] as P2));
  }
  if (kind === 'fish') {
    const body = C().circle(1, 64).scale([r * 0.7, r * 0.45]).translate([r * 0.22, 0]);
    const tail = ccw([[-r * 0.35, 0], [-r, r * 0.42], [-r, -r * 0.42]]).offset(-1.5, 'Round', undefined, 12).offset(1.5, 'Round', undefined, 12);
    return body.add(tail);
  }
  return C().circle(r, 96);
}

function sandMolds(p: Params) {
  const S = num(p, 'S'), H = num(p, 'H'), t = nv(p, 'wall', 2), fl = nv(p, 'floor', 2), draft = nv(p, 'draft', 8);
  const one = (kind: string) => {
    const sh = moldShape(kind, S);
    const k = 1 + (2 * H * Math.tan((draft * Math.PI) / 180)) / S;
    const outer = sh.offset(t, 'Round', undefined, 16).extrude(H, 0, 0, [k, k]);
    const s0 = 1 + ((k - 1) * fl) / H, s1 = 1 + ((k - 1) * (H + 1)) / H;
    const inner = sh.scale([s0, s0]).extrude(H + 1 - fl, 0, 0, [s1 / s0, s1 / s0]).translate([0, 0, fl]);
    return outer.subtract(inner);
  };
  const kind = String(p.shape ?? 'star');
  return kind === 'set' ? row(['star', 'heart', 'circle', 'fish'].map(one), 6) : settle(one(kind));
}

export const KIDS_DEFS: PartDef[] = [
  {
    type: 'spinningTop',
    tags: 'zabawka wirowanie wirujący',
    label: 'Bączek',
    category: 'useful',
    hole: false,
    description: 'Zabawka: bączek z trzonkiem. Zbudowany tak, jak się drukuje: trzonkiem w dół, stożki pod 45°, bez podpór.',
    params: [n('D', 'Średnica', 45, 20, 100), n('stem', 'Długość trzonka', 15, 6, 40)],
    build: spinningTop,
  },
  {
    type: 'bookmark', label: 'Zakładka z imieniem', category: 'useful', hole: false,
    tags: 'zakładka do książki imię prezent',
    description: 'Płaska zakładka z wypukłym imieniem wzdłuż i otworem na chwost. Dla dwóch kolorów: zmiana filamentu na wysokości liter.',
    params: [{ key: 'text', label: 'Napis', type: 'text', def: 'Zosia', max: 20 }, FONT, n('size', 'Wysokość liter', 0, 0, 40, 0.5, { hint: '0 = sama się dobiera.' }), n('depth', 'Wypukłość liter', 0.8, 0.4, 2, 0.2), n('L', 'Długość', 150, 80, 220), n('W', 'Szerokość', 30, 15, 60), adv('T', 'Grubość zakładki', 1.2, 0.6, 3, 0.2)],
    build: bookmark,
  },
  {
    type: 'namePuzzle', label: 'Puzzle z imieniem', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'układanka litery imię prezent dziecko',
    description: 'Tacka z otworami w kształcie liter i litery do włożenia, drukowane obok siebie. Litery lekko pogrubione, żeby się nie łamały.',
    params: [{ key: 'text', label: 'Imię', type: 'text', def: 'ZOSIA', max: 12 }, FONT, n('size', 'Wysokość liter', 30, 15, 80), adv('T', 'Grubość liter', 6, 3, 15, 0.5), adv('base', 'Grubość dna tacki', 2, 1, 5, 0.5), adv('gap', 'Luz liter w tacce', 0.25, 0.1, 1, 0.05), adv('m0', 'Margines tacki', 8, 4, 25, 1)],
    build: namePuzzle,
  },
  {
    type: 'whistle', label: 'Gwizdek', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'gwizdać sygnał trener',
    description: 'Gwizdek z okrągłą komorą, płaskim kanałem i ostrą krawędzią; uszko na smycz. Krótkie mostki nad kanałem drukują się bez podpór. Mniejsza komora = wyższy dźwięk.',
    params: [n('D', 'Średnica komory', 14, 10, 24, 0.5), adv('H', 'Wysokość', 10, 7, 20, 0.5), adv('wall', 'Grubość ścianki', 1.6, 1, 3, 0.1), adv('L', 'Długość ustnika', 28, 15, 60, 1)],
    build: whistle,
  },
  {
    type: 'ticTacToe', label: 'Kółko i krzyżyk', category: 'useful', hole: false,
    tags: 'gra planszowa kółko krzyżyk',
    description: 'Plansza z wypukłymi liniami i po pięć krzyżyków i kółek. Pionki w dwóch kolorach drukuj osobno albo zmień filament.',
    params: [n('S', 'Bok planszy', 120, 60, 220), adv('T', 'Grubość planszy', 3, 2, 8, 0.5), adv('ph', 'Wysokość pionków', 4, 2, 10, 0.5)],
    build: ticTacToe,
  },
  {
    type: 'die', label: 'Kostka do gry', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'kość gra planszowa',
    description: 'Klasyczna kostka z zaokrąglonymi krawędziami i oczkami (1 naprzeciw 6, 2 naprzeciw 5, 3 naprzeciw 4).',
    params: [n('S', 'Bok', 16, 8, 40), adv('pip', 'Wielkość oczek (% boku)', 8.5, 5, 12, 0.5)],
    build: die,
  },
  // ---- kids
  {
    type: 'flexiSnake', label: 'Wąż i łańcuch (drukowany w całości)', category: 'useful', hole: false,
    keepPose: true,
    options: { texture: false },
    tags: 'zabawka wąż łańcuch przeguby',
    description: 'Segmenty połączone przegubami drukowanymi od razu na miejscu: po wydruku wystarczy je delikatnie poruszać. Wąż albo łańcuch z okrągłych ogniw.',
    params: [select('mode', 'Rodzaj', 'snake', [['snake', 'Wąż'], ['chain', 'Łańcuch']]), count('N', 'Liczba segmentów', 12, 2, 30), adv('Ls', 'Długość segmentu', 16, 14, 30, 0.5), adv('gap', 'Luz przegubu', 0.4, 0.3, 0.6, 0.05)],
    build: flexi,
  },
  {
    type: 'marbleMaze', label: 'Labirynt na kulkę', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'gra labirynt kulka zręcznościowa',
    description: 'Losowy labirynt ze ściankami na płytce; kulkę (kupioną stalową 6–8 mm albo wydrukowaną z dwóch połówek) prowadzisz od znaczka startu do dołka na mecie. Inny numer = inny labirynt.',
    params: [count('N', 'Liczba pól w rzędzie', 8, 4, 20), n('ball', 'Średnica kulki', 8, 5, 16, 0.5), count('seed', 'Numer labiryntu', 1, 1, 999), bool('printBall', 'Kulka do druku', false, { hint: 'Dwie połówki do sklejenia, w środku miejsce na śrut albo nakrętkę (ciężar). Stalowa toczy się lepiej.' })],
    build: marbleMaze,
  },
  {
    type: 'stamp', label: 'Stempel z imieniem', category: 'useful', hole: false,
    options: { texture: false },
    tags: 'pieczątka imię stempel',
    description: 'Lustrzany napis na płytce i rączka. Odbija się prosto: na tuszu, w plastelinie albo w piasku.',
    params: [{ key: 'text', label: 'Napis', type: 'text', def: 'ZOSIA', max: 16 }, fontP, n('size', 'Wysokość liter', 12, 5, 40, 0.5), adv('depth', 'Wysokość liter nad płytką', 1.5, 0.8, 4, 0.1), adv('hh', 'Wysokość rączki', 25, 15, 50, 1)],
    build: stamp,
  },
  {
    type: 'sandMolds', label: 'Foremki do piasku', category: 'useful', hole: false,
    tags: 'piasek piaskownica foremka plaża',
    description: 'Gwiazdka, serce, kółko, rybka albo komplet czterech. Ścianki rozchylają się ku górze, więc piasek łatwo wychodzi.',
    params: [select('shape', 'Kształt', 'set', [['set', 'Komplet 4 foremek'], ['star', 'Gwiazdka'], ['heart', 'Serce'], ['circle', 'Kółko'], ['fish', 'Rybka']]), n('S', 'Wielkość', 70, 40, 120), n('H', 'Wysokość', 35, 15, 60), adv('wall', 'Grubość ścianki', 2, 1.2, 4, 0.2), adv('floor', 'Grubość dna', 2, 1, 4, 0.2), adv('draft', 'Pochylenie ścianek (°)', 8, 3, 20, 1)],
    build: sandMolds,
  },
];
