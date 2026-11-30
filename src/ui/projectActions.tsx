/** Project-wide actions (file, export, manual) shared by the desktop toolbar, the phone menu and the review bar. */
import { printable } from '../simple';
import { swietaFileName } from '../figurines/swieta';
import { useRef } from 'react';
import { useStore } from '../store';
import { loadBed } from '../model/bed';
import { buildBodies, built } from '../geom/parts';
import * as THREE from 'three';
import { type ColoredBody, export3MF, exportSTL, groupPrintWith, saveJSON } from '../export';
import { bestPose, keepsPose, turnManifold } from '../geom/orient';
import { DEFS } from '../catalog';
import { makeManual } from '../manual';
import { encodeMeshes } from '../geom/meshes';
import type { Part, Project, Tab } from '../types';

function projectOf(): Project {
  const s = useStore.getState();
  const of = (t: Tab): Part[] => (s.tab === t ? s.parts : s.stash[t].parts);
  const tech = of('tech'), fig = of('fig');
  const refs = new Set([...tech, ...fig].filter((p) => p.type === 'mesh').map((p) => String(p.params.ref)));
  return { version: 2, tech, fig, ...(refs.size ? { meshes: encodeMeshes(refs) } : {}) };
}

/** Bodies of the parts ready to print: each in its own print frame and in the pose needing the least support. */
export function printBodies(parts: Part[]) {
  let bodies: ColoredBody[] = buildBodies(parts);
  // Each body is named after its biggest solid part (the one the user knows it by).
  const names = new Map<number, string>();
  const mains = new Map<number, Part>();
  for (const b of bodies) {
    const solids = parts.filter((p) => p.body === b.body && !p.hole);
    const main = solids.reduce<(typeof solids)[number] | undefined>((a, p) => (!a || built(p).box.getSize(new THREE.Vector3()).length() > built(a).box.getSize(new THREE.Vector3()).length() ? p : a), undefined);
    if (!main) continue;
    names.set(b.body, main.name);
    mains.set(b.body, main);
    // Printed as designed: the part's own frame (pipes standing, fittings on an arm, clips flat), not as turned in the assembly.
    if (main.rotation.some((r) => r)) {
      const inv = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...(main.rotation.map((r) => (r * Math.PI) / 180) as [number, number, number]))).invert();
      const turned = b.manifold.transform(inv.elements as unknown as Parameters<typeof b.manifold.transform>[0]);
      b.manifold.delete();
      b.manifold = turned;
    }
  }
  // Each body in the pose that needs the least support (kept as designed unless another pose clearly saves supports).
  let turnedN = 0;
  for (const b of bodies) {
    // A piece can name its own print pose (a lid printed top-down); that beats the automatic one.
    const own = parts.find((p) => p.body === b.body && !p.hole && DEFS[p.type]?.printTurn?.(p.params));
    const turn = own && DEFS[own.type].printTurn!(own.params);
    if (turn) {
      const t = turnManifold(b.manifold, turn);
      b.manifold.delete();
      b.manifold = t;
      turnedN++;
      continue;
    }
    if (keepsPose(parts.filter((p) => p.body === b.body && !p.hole))) continue;
    const pose = bestPose(b.manifold);
    if (!pose) continue;
    const t = turnManifold(b.manifold, pose.turn);
    b.manifold.delete();
    b.manifold = t;
    turnedN++;
  }
  // A piece that prints with another (the lid's inlay) joins that body as a second coloured part.
  const info = new Map<number, { group: string; piece: string; printWith?: string; name: string }>();
  for (const [body, m] of mains) {
    const pd = DEFS[m.type]?.pieces?.find((x) => x.value === m.params.piece);
    info.set(body, { group: m.rigid ?? '', piece: String(m.params.piece ?? ''), printWith: pd?.printWith, name: pd?.label ?? m.name });
  }
  bodies = groupPrintWith(bodies, info);
  return { bodies, names, turnedN };
}

/** File, export and other project-wide actions shared by the desktop toolbar and the phone menu. */
export function useProjectActions() {
  const st = useStore();
  const file = useRef<HTMLInputElement>(null);
  const exportAs = (fmt: 'stl' | '3mf', fileName?: string) => {
    const { bodies, names, turnedN } = printBodies(printable(st.parts));
    if (!bodies.length) return st.notify('Brak brył do eksportu. Dodaj jakiś element.');
    // Jeden świąteczny element (etykieta, czubek, foremka): plik nazwany od niego, np. „Dla Ania.stl”.
    const base = fileName ?? (st.tab === 'fig' ? swietaFileName(printable(st.parts)) : null) ?? (st.tab === 'fig' ? 'figurki' : 'model');
    // STL: one file per kind of print (as in the manual: number, name, how many to print), not one per copy.
    let out = bodies;
    let plateN = 0;
    const items = makeManual(printable(st.parts)).items;
    if (fmt === '3mf') {
      // Each material on its own plates (PETG clips, TPU seals, PLA the rest).
      const groups = new Map<number, string>();
      for (const it of items) for (const b of it.bodies) groups.set(b, it.material);
      const bed = loadBed();
      plateN = export3MF(bodies, base, names, false, [bed[0], bed[1]], new Set(groups.values()).size > 1 ? groups : new Map());
    } else {
      out = items.flatMap((it) => {
        const b = bodies.find((x) => x.body === it.bodies[0]);
        if (!b) return [];
        names.set(b.body, `${/^\d+$/.test(it.no) ? it.no.padStart(2, '0') : it.no} ${it.name}${it.qty > 1 ? ` x${it.qty}` : ''}`);
        return [b];
      });
      exportSTL(out, base, names, true);
    }
    bodies.forEach((b) => {
      b.geometry.dispose();
      b.manifold.delete();
    });
    const hidden = st.parts.filter((p) => p.hidden).length;
    st.notify(
      (fmt === 'stl' && bodies.length > 1
        ? `Wyeksportowano ${out.length} ${out.length === 1 ? 'rodzaj części' : 'rodzajów części'} (${bodies.length} wydruków): każdy rodzaj raz, w osobnym pliku STL, w nazwie numer z Instrukcji i ile sztuk wydrukować („x4”).${hidden ? ' Ukryte elementy też są w plikach.' : ''}`
        : fmt === '3mf'
          ? `Wyeksportowano ${bodies.length} ${bodies.length === 1 ? 'część' : 'części'} do 3MF na ${plateN} ${plateN === 1 ? 'stole' : 'stołach'} (stół ${loadBed()[0]} × ${loadBed()[1]} mm z ustawień, każdy materiał osobno). ${plateN > 1 ? 'Każdy stół to osobny plik 3MF w archiwum .zip: otwórz jeden plik na jedną płytę.' : ''}${hidden ? ' Ukryte elementy też są w pliku.' : ''}`
          : `Wyeksportowano ${bodies.length} ${bodies.length === 1 ? 'bryłę' : 'bryły'} do ${fmt.toUpperCase()}.${hidden ? ' Ukryte elementy też są w pliku.' : ''}`) +
        (turnedN ? ` ${turnedN === 1 ? 'Jedną część obrócono' : `Obrócono ${turnedN} części`} na stole tak, żeby potrzebowały jak najmniej podpór.` : ''),
    );
  };
  const fresh = () => {
    st.reset();
    st.notify('Scena wyczyszczona. „Cofnij” przywróci poprzedni model.');
  };
  const open = () => file.current?.click();
  const save = () => saveJSON(JSON.stringify(projectOf(), null, 1), 'projekt');
  const manual = () => (st.parts.length ? st.setManual(true) : st.notify('Model jest pusty. Dodaj elementy albo użyj kreatora.'));
  const input = (
    <input
      ref={file}
      type="file"
      accept=".json,application/json"
      hidden
      onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        if (/\.stl$/i.test(f.name)) return st.notify('Pliki STL nie są tu edytowane: wybierz gotowy model albo kreator i dopasuj jego wymiary.');
        try {
          st.load(JSON.parse(await f.text()) as Project);
        } catch {
          st.notify('Nie udało się wczytać pliku projektu.');
        }
      }}
    />
  );
  return { exportAs, fresh, open, save, manual, input };
}
