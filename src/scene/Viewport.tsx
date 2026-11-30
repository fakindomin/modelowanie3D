import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
import { Edges, GizmoHelper, GizmoViewport, Grid, Html, OrbitControls, TransformControls } from '@react-three/drei';
import * as THREE from 'three';
import { DEFS } from '../catalog';
import { assembly, bodyBox, groupBody, groupId, isLocked, useStore } from '../store';
import { built, buildBodies, partMatrix, segments, worldBox, type BodyResult } from '../geom/parts';
import { baseOf, focusGroup, hoverZone, motionPoint, motionPose, noteRest, pickZone, rigFor, rigOf, setMotion, shownOf, useMotion, zoneAt, zonesOf, motionsOf, type ZoneHover } from '../ui/motion';
import type { Motion } from '../parts/def';
import { toGeometry } from '../geom/manifold';
import { finishing, warped } from '../geom/modify';
import { moverFor, snapMover, snapPosition } from '../geom/snap';
import type { Part, TextureFace, Vec3 } from '../types';
import type { WallSide } from '../parts/connectors';
import { distance, featureAt, type Feature } from './measure';
import { slopeFace } from '../geom/texture';
import { SketchHandles } from './SketchHandles';
import { DimHandles } from './DimHandles';
import { useMobile } from '../ui/Mobile';
import { PRINTERS } from '../wizards/frame';

const DEG = Math.PI / 180;
const BED = 220;
const noRaycast = () => null;

/**
 * Przekrój (tylko widok): pionowa płaszczyzna przez środek zaznaczonej części (bez zaznaczenia: całego modelu) ucina przednią połowę,
 * żeby było widać wnętrze. Ścianki rysują się z obu stron, więc przekrojona ścianka wygląda na pustą od środka. Wydruku i eksportu nie zmienia.
 */
function useSection(): { planes: THREE.Plane[] | undefined; side: THREE.Side } {
  const on = useStore((s) => s.section);
  const parts = useStore((s) => s.parts);
  const selectedId = useStore((s) => s.selectedId);
  const y = useMemo(() => {
    if (!on) return null;
    const shown = parts.filter((p) => !p.hole && !p.hidden);
    const sel = shown.find((p) => p.id === selectedId);
    const box = new THREE.Box3();
    for (const p of sel ? [sel] : shown) box.union(worldBox(p));
    return box.isEmpty() ? 0 : (box.min.y + box.max.y) / 2;
  }, [on, parts, selectedId]);
  return useMemo(() => (y === null ? { planes: undefined, side: THREE.FrontSide } : { planes: [new THREE.Plane(new THREE.Vector3(0, 1, 0), -y)], side: THREE.DoubleSide }), [y]);
}

/** The arrow gizmo: while one of its handles is under the pointer, clicks belong to it, not to the parts behind. */
const gizmo: { controls: { axis: string | null; dragging: boolean } | null; pick: { prev: string | null } | null } = { controls: null, pick: null };
(globalThis as unknown as { __gizmo: typeof gizmo }).__gizmo = gizmo;
export const gizmoBusy = () => !!gizmo.controls && (gizmo.controls.axis !== null || gizmo.controls.dragging);

interface Look {
  selected: boolean;
  hovered: boolean;
  /** Linked copy of the selection (edits go to both). */
  sibling: boolean;
  snap: boolean;
}

/** Above this many vertices, outlines cost too much: highlight with a tint instead. */
const EDGE_LIMIT = 60000;
/** Parts are not moved or turned by hand: the app adjusts ready-made models. */
const FIXED = true;

/** Bodies shown as the finished print (holes cut): every body with a hole in it, plus merged and finished ones. */
function shownCut(parts: Part[]): Set<number> {
  const holes = new Set(parts.filter((p) => p.hole).map((p) => p.body));
  return new Set(parts.filter((p) => !p.hole && (p.merged || finishing(p) || (FIXED && holes.has(p.body)))).map((p) => p.body));
}

function PartMesh({ part, look, ghost }: { part: Part; look: Look; ghost: boolean }) {
  const segs = segments(part);
  // A part moved as part of an assembly (a lid onto its box): its whole pose follows that element.
  const w = motionsOf(part).find((m) => m.world) ?? null;
  const rig = w ? w.rig! : rigOf(part);
  if (w) noteRest(rig, w);
  const shown = useMotion((s) => s.shown[rig]);
  const wv = useMotion((s) => (w ? shownOf(s, rig, w.key) : 0));
  const wpose = w ? motionPose(w, wv) : null;
  const hov = useMotion((s) => (s.hover && s.hover.rig === rig ? s.hover : null));
  const picked = useMotion((s) => (s.picked && s.picked.rig === rig ? s.picked : null));
  const zh = hov ?? picked;
  const sec = useSection();
  const zoned = !!(DEFS[part.type]?.motions || DEFS[part.type]?.zones || w);
  // A model with named places outlines the place under the pointer, not the whole piece.
  const hovered = look.hovered && !(zoned && zh && (zh.box || zh.motion));
  return (
    <group position={wpose?.position ?? [0, 0, 0]} quaternion={wpose?.quaternion}>
    <group name={part.id} position={part.position} rotation={part.rotation.map((r) => r * DEG) as Vec3}>
      {segs.map((sg, i) => {
        const { geometry } = sg;
        const heavy = geometry.attributes.position.count > EDGE_LIMIT;
        const segKey = w ? w.key : sg.motion;
        const zone = !!segKey && (hov?.motion === segKey || picked?.motion === segKey);
        // In a model with named places only the pointed or clicked place is lit, never the whole piece or its set.
        const quiet = zoned;
        const edge = heavy ? null : zone ? '#ffffff' : quiet ? null : look.selected ? '#ffffff' : look.snap ? '#8a9440' : hovered ? '#ff9a5c' : look.sibling ? '#c94f10' : null;
        const tint = zone && heavy ? '#5a5a5a' : quiet ? '#000000' : look.selected && heavy ? '#5a3c22' : hovered ? '#3e3a36' : '#000000';
        const pose = sg.m ? motionPose(sg.m, shown?.[sg.m.key] ?? 0) : null;
        return (
          <mesh key={i} position={pose?.position ?? [0, 0, 0]} quaternion={pose?.quaternion} geometry={geometry} castShadow={!part.hole} receiveShadow renderOrder={part.hole ? 2 : 1} userData={{ pick: part.id, seg: segKey }}>
            {part.hole ? (
              <meshStandardMaterial color={look.hovered || look.selected ? '#d6d8da' : part.color} transparent opacity={ghost ? (look.hovered || look.selected ? 0.3 : 0.1) : look.hovered ? 0.6 : 0.42} depthWrite={false} roughness={0.6} />
            ) : (
              <meshStandardMaterial
                key={part.noPrint ? 'off' : 'on'}
                color={part.color}
                roughness={0.55}
                metalness={0.05}
                emissive={tint}
                emissiveIntensity={tint === '#000000' ? 0 : 0.55}
                // Switched off with „drukuj”: see-through, so it is clear it will not be printed.
                transparent={!!part.noPrint}
                opacity={part.noPrint ? 0.22 : 1}
                depthWrite={!part.noPrint}
                clippingPlanes={sec.planes}
                side={sec.side}
              />
            )}
            {edge && !sec.planes && <Edges threshold={20} color={edge} lineWidth={zone || look.selected ? 2 : 1.5} />}
            {!edge && ghost && !heavy && <Edges threshold={20} color="#8b939e" lineWidth={1} />}
          </mesh>
        );
      })}
      {[hov, picked].map((z, i) =>
        z && z.part === part.id && z.box && !(i === 1 && hov && hov.part === z.part && hov.label === z.label) ? (
          z.solid ? <ZoneShape key={i} part={part} label={z.label} /> : <ZoneBox key={i} box={z.box} />
        ) : null,
      )}
    </group>
    </group>
  );
}

const shapeCache = new Map<string, THREE.BufferGeometry>();
/** A place's own shape (the grinder's round socket): orange edges plus a faint fill of the recess. */
function ZoneShape({ part, label }: { part: Part; label: string }) {
  const k = part.type + JSON.stringify(part.params) + label;
  let geo = shapeCache.get(k);
  if (!geo) {
    const z = zonesOf(part).find((q) => q.label === label);
    const m = z?.solid?.();
    if (!m) return null;
    geo = toGeometry(m);
    m.delete();
    shapeCache.set(k, geo);
    if (shapeCache.size > 60) {
      const first = shapeCache.keys().next().value!;
      shapeCache.get(first)!.dispose();
      shapeCache.delete(first);
    }
  }
  return (
    <mesh geometry={geo} raycast={noRaycast} renderOrder={10}>
      <meshBasicMaterial color="#ffffff" transparent opacity={0.22} depthWrite={false} side={THREE.DoubleSide} />
      <Edges threshold={25} color="#ffffff" lineWidth={2} renderOrder={11} />
    </mesh>
  );
}

/** Outline of a named place of the model (a grinder socket) under the pointer. */
function ZoneBox({ box }: { box: [Vec3, Vec3] }) {
  const geo = useMemo(() => {
    const [a, b] = box;
    const g = new THREE.BoxGeometry(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    const e = new THREE.EdgesGeometry(g);
    g.dispose();
    return e;
  }, [box]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <lineSegments geometry={geo} raycast={noRaycast} renderOrder={10}>
      <lineBasicMaterial color="#ffffff" depthTest={false} transparent opacity={0.9} />
    </lineSegments>
  );
}

/** Solid of a merged body: invisible pick-through anchor for gizmos, outline when selected. */
function MergedMember({ part, look }: { part: Part; look: Look }) {
  const { geometry } = built(part);
  return (
    <group name={part.id} position={part.position} rotation={part.rotation.map((r) => r * DEG) as Vec3}>
      {(look.selected || look.hovered) && geometry.attributes.position.count <= EDGE_LIMIT && (
        <mesh geometry={geometry} raycast={noRaycast}>
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          <Edges threshold={20} color={look.selected ? '#ffffff' : '#ff9a5c'} lineWidth={1.5} />
        </mesh>
      )}
    </group>
  );
}

/** Builds the cut result of the given bodies in the background of edits (debounced). */
function useBodies(parts: Part[], only: number[] | undefined, key: string) {
  const [bodies, setBodies] = useState<BodyResult[]>([]);
  // Results on screen; the ones they replace are freed after the new ones are committed (not inside a
  // state updater, which React may call twice).
  const shown = useRef<BodyResult[]>([]);
  useEffect(() => {
    const t = setTimeout(() => setBodies(only && !only.length ? [] : buildBodies(parts, only)), 30);
    return () => clearTimeout(t);
  }, [parts, key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const prev = shown.current;
    shown.current = bodies;
    if (prev !== bodies) prev.forEach(freeBody);
  }, [bodies]);
  useEffect(
    () => () => {
      shown.current.forEach(freeBody);
      shown.current = [];
    },
    [],
  );
  return bodies;
}

function freeBody(b: BodyResult) {
  b.geometry.dispose();
  b.manifold.delete();
}

function MergedBodies({ selectedBody, hoveredBody }: { selectedBody: number | null; hoveredBody: number | null }) {
  const parts = useStore((s) => s.parts);
  const sec = useSection();
  const merged = useMemo(() => [...shownCut(parts)].sort((a, b) => a - b), [parts]);
  const bodies = useBodies(parts, merged, merged.join(','));
  const hidden = new Set(merged.filter((b) => parts.filter((p) => p.body === b && !p.hole).every((p) => p.hidden)));
  const off = new Set(parts.filter((p) => p.noPrint).map((p) => p.body));
  const shown = useMotion((s) => s.shown);
  // A body that is part of a moving element (a lid on its hinge) is drawn where that element is now.
  const moving = (body: number) => {
    for (const p of parts) {
      if (p.body !== body) continue;
      const m = motionsOf(p).find((q) => q.world);
      if (m) {
        noteRest(m.rig!, m);
        return { p, m, pose: motionPose(m, shownOf({ shown }, m.rig!, m.key)) };
      }
    }
    return null;
  };
  return (
    <>
      {bodies.filter((b) => !hidden.has(b.body)).map((b) => {
        const mv = moving(b.body);
        return (
        <group key={b.body} position={mv?.pose.position ?? [0, 0, 0]} quaternion={mv?.pose.quaternion}>
        <mesh geometry={b.geometry} castShadow receiveShadow userData={{ pick: groupId(b.body), seg: mv?.m.key, segPart: mv?.p.id }}>
          <meshStandardMaterial
            key={off.has(b.body) ? 'off' : 'on'}
            color={b.color}
            roughness={0.5}
            emissive={selectedBody === b.body && b.geometry.attributes.position.count > EDGE_LIMIT ? '#5a3c22' : hoveredBody === b.body ? '#3e3a36' : '#000000'}
            emissiveIntensity={hoveredBody === b.body || selectedBody === b.body ? 0.55 : 0}
            transparent={off.has(b.body)}
            opacity={off.has(b.body) ? 0.22 : 1}
            depthWrite={!off.has(b.body)}
            clippingPlanes={sec.planes}
            side={sec.side}
          />
          {selectedBody === b.body && !sec.planes && b.geometry.attributes.position.count <= EDGE_LIMIT && <Edges threshold={20} color="#ffffff" lineWidth={2} />}
        </mesh>
        </group>
        );
      })}
    </>
  );
}

/** Pick ids under the pointer, best first: holes of the body under the cursor win over its solids. */
function candidates(e: ThreeEvent<PointerEvent>): string[] {
  const parts = useStore.getState().parts;
  const hits: { id: string; d: number }[] = [];
  const seen = new Set<string>();
  for (const it of e.intersections) {
    let o: THREE.Object3D | null = it.object;
    while (o && o.userData.pick === undefined) o = o.parent;
    const id = o?.userData.pick as string | undefined;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    hits.push({ id, d: it.distance });
  }
  if (!hits.length) return [];
  const byId = new Map(parts.map((p) => [p.id, p]));
  const bodyOf = (id: string) => groupBody(id) ?? byId.get(id)?.body ?? null;
  const front = bodyOf(hits[0].id);
  const isHole = (id: string) => byId.get(id)?.hole === true;
  const preferred = hits.filter((h) => isHole(h.id) && bodyOf(h.id) === front);
  return [...preferred.map((h) => h.id), ...hits.filter((h) => !preferred.includes(h)).map((h) => h.id)];
}

/** The named place (or moving element) of the model under the pointer, from the first surface hit. */
function zoneHit(e: ThreeEvent<PointerEvent>): ZoneHover | null {
  const it = e.intersections.find((i) => i.object instanceof THREE.Mesh && i.object.userData.pick !== undefined);
  if (!it) return null;
  const id = (it.object.userData.segPart as string | undefined) ?? it.object.userData.pick;
  const part = useStore.getState().parts.find((p) => p.id === id);
  const def = part && DEFS[part.type];
  const x = e.nativeEvent.clientX, y = e.nativeEvent.clientY;
  const seg = it.object.userData.seg as string | null | undefined;
  if (part && seg) {
    const ms = motionsOf(part);
    const m = ms.find((q) => q.key === seg && q.world) ?? ms.find((q) => q.key === seg);
    if (m) return { part: part.id, rig: rigFor(part, m), label: m.label, group: m.group, motion: m.key, box: null, solid: false, x, y };
  }
  if (!part || !def || !(def.motions || def.zones)) return null;
  const l = it.object.worldToLocal(it.point.clone());
  const z = zoneAt(part, [l.x, l.y, l.z]);
  if (!z) return null;
  // The catch-all place (the whole box) outlines the piece itself.
  const bb = built(part).box;
  const whole = z.box[0].every((v, i) => v <= bb.min.getComponent(i)) && z.box[1].every((v, i) => v >= bb.max.getComponent(i));
  return { part: part.id, rig: rigOf(part), label: z.label, group: z.group, motion: z.motion ?? null, box: whole ? null : z.box, solid: !!z.solid, x, y };
}

let cancelDrag = () => {};
/** Sliding a picked lid or drawer with the pointer: screen travel `sv` (px) is 100 %. */
let mdrag: { rig: string; part: string; m: Motion; local: THREE.Vector3; v: number; x: number; y: number } | null = null;
/** First surface hit of a pointer event. */
const it0 = (e: ThreeEvent<PointerEvent>) => e.intersections.find((i) => i.object instanceof THREE.Mesh && i.object.userData.pick !== undefined) ?? e.intersections[0];

interface Drag {
  /** Part id, or group id for a whole body. */
  target: string;
  plane: THREE.Plane;
  offset: THREE.Vector3;
  startX: number;
  startY: number;
  moved: boolean;
  /** Clicking again (without moving) on the selection picks the next thing under the cursor. */
  cycle: string[] | null;
  start: Record<string, Vec3>;
  anchor: Vec3;
}

function Scene() {
  const parts = useStore((s) => s.parts);
  // Podgląd: the finished model, nothing picked; only the moving elements (lid, drawers) can still be moved.
  const preview = useStore((s) => s.preview);
  const selectedId = useStore((s) => (s.preview ? null : s.selectedId));
  const hoveredId = useStore((s) => s.hoveredId);
  const snapTargets = useStore((s) => s.snapTargets);
  const { camera, gl, controls } = useThree();
  if (import.meta.env.DEV) (globalThis as unknown as { __camera: THREE.Camera }).__camera = camera;
  const drag = useRef<Drag | null>(null);
  cancelDrag = () => (drag.current = null);

  useEffect(() => {
    const ray = new THREE.Raycaster();
    const hit = new THREE.Vector3();
    const move = (ev: PointerEvent) => {
      if (mdrag) {
        // The element follows the pointer along its own path (a straight run or a turn): step by the screen direction of travel here.
        const md = mdrag;
        const part = useStore.getState().parts.find((p) => p.id === md.part);
        if (!part) return;
        const mat = md.m.world ? new THREE.Matrix4() : partMatrix(part.position, part.rotation);
        const rect = gl.domElement.getBoundingClientRect();
        const scr = (v: number) => {
          const q = motionPoint(md.m, v, md.local).applyMatrix4(mat).project(camera);
          return new THREE.Vector2(((q.x + 1) / 2) * rect.width, ((1 - q.y) / 2) * rect.height);
        };
        // At the end of the track (a lid lying on the bed, a lid fully open) the path stops there: look back instead.
        const top = md.m.max ?? 1;
        const dv = md.v + 0.02 > top ? -0.02 : 0.02;
        const tan = scr(md.v + dv).sub(scr(md.v)).divideScalar(dv);
        const dx = ev.clientX - md.x, dy = ev.clientY - md.y;
        md.x = ev.clientX;
        md.y = ev.clientY;
        if (tan.lengthSq() < 1) return;
        md.v = Math.min(md.m.max ?? 1, Math.max(0, md.v + (dx * tan.x + dy * tan.y) / tan.lengthSq()));
        setMotion(md.rig, { [md.m.key]: md.v });
        return;
      }
      const d = drag.current;
      if (!d) return;
      if (!d.moved) {
        if (Math.hypot(ev.clientX - d.startX, ev.clientY - d.startY) < 4) return;
        d.moved = true;
        useStore.getState().beginGesture();
        if (controls) (controls as unknown as { enabled: boolean }).enabled = false;
      }
      const rect = gl.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1), camera);
      if (!ray.ray.intersectPlane(d.plane, hit)) return;
      const st = useStore.getState();
      const opt = { grid: st.settings.grid, snap: st.settings.snap && !ev.altKey, stick: st.settings.stick && !ev.shiftKey, axes: [true, true, false] as [boolean, boolean, boolean] };
      const proposed: Vec3 = [hit.x + d.offset.x, hit.y + d.offset.y, d.anchor[2]];
      const gb = groupBody(d.target);
      if (gb !== null) {
        const group = st.parts.filter((p) => d.start[p.id]);
        const startParts = group.map((p) => ({ ...p, position: d.start[p.id] }));
        const { position, targets } = snapMover(moverFor(startParts, d.anchor), proposed, st.parts.filter((p) => !d.start[p.id]), opt);
        st.setSnapTargets(targets);
        st.moveManyLive(d.start, [position[0] - d.anchor[0], position[1] - d.anchor[1], position[2] - d.anchor[2]]);
        return;
      }
      const cur = st.parts.find((p) => p.id === d.target);
      if (!cur) return;
      const { position, targets } = snapPosition(cur, [proposed[0], proposed[1], cur.position[2]], st.parts, opt);
      st.setSnapTargets(targets);
      st.updateLive(cur.id, { position });
    };
    // A second finger means pinch or pan: the element stays where it was.
    const down = (ev: PointerEvent) => {
      if (ev.pointerType !== 'touch') return;
      touches.add(ev.pointerId);
      if (touches.size > 1 && drag.current) {
        const d = drag.current;
        drag.current = null;
        if (controls) (controls as unknown as { enabled: boolean }).enabled = true;
        if (d.moved) {
          const st = useStore.getState();
          st.setSnapTargets([]);
          st.undo();
        }
      }
    };
    const lift = (ev: PointerEvent) => touches.delete(ev.pointerId);
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', lift, true);
    window.addEventListener('pointercancel', lift, true);
    const up = () => {
      if (mdrag) {
        mdrag = null;
        if (controls) (controls as unknown as { enabled: boolean }).enabled = true;
      }
      const d = drag.current;
      drag.current = null;
      if (controls) (controls as unknown as { enabled: boolean }).enabled = true;
      if (!d) return;
      const st = useStore.getState();
      if (d.moved) {
        st.setSnapTargets([]);
        if (groupBody(d.target) === null) st.afterMove(d.target);
        else st.fixHoles();
      } else if (d.cycle && d.cycle.length > 1) {
        const i = d.cycle.indexOf(d.target);
        st.select(d.cycle[(i + 1) % d.cycle.length]);
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', lift, true);
      window.removeEventListener('pointercancel', lift, true);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, [camera, gl, controls]);

  /** "Wymiary" mode: the feature under the pointer (first surface hit). */
  const measureAt = (e: ThreeEvent<PointerEvent>): Feature | null => {
    const it = e.intersections.find((i) => i.object instanceof THREE.Mesh && i.faceIndex != null);
    if (!it) return null;
    let o: THREE.Object3D | null = it.object;
    while (o && o.userData.pick === undefined) o = o.parent;
    const mesh = it.object as THREE.Mesh;
    const rect = gl.domElement.getBoundingClientRect();
    const toScreen = (v: THREE.Vector3) => {
      const q = v.clone().project(camera);
      return new THREE.Vector2(((q.x + 1) / 2) * rect.width, ((1 - q.y) / 2) * rect.height);
    };
    return featureAt({
      geometry: mesh.geometry,
      matrix: mesh.matrixWorld,
      faceIndex: it.faceIndex!,
      point: it.point,
      pick: (o?.userData.pick as string) ?? '',
      toScreen,
      cursor: new THREE.Vector2(e.nativeEvent.clientX - rect.left, e.nativeEvent.clientY - rect.top),
    });
  };

  const onDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0 || touches.size > 1) return;
    // A point or edge of the selected sketch takes the press, even behind the solid.
    if (e.intersections.some((i) => i.object.userData.sketchHandle || i.object.userData.handle)) return;
    e.stopPropagation();
    if (gizmoBusy()) return;
    if (useStore.getState().measure) {
      const f = measureAt(e);
      if (f) useStore.getState().addPin(f);
      return;
    }
    const cands = candidates(e);
    if (!cands.length) return;
    const st = useStore.getState();
    const sel = st.selectedId;
    // Touch has no hover: if the gizmo turns out to take this press, it undoes this pick (see Gizmo).
    gizmo.pick = { prev: sel };
    setTimeout(() => (gizmo.pick = null), 0);
    const zh = zoneHit(e);
    if (st.preview && !zh?.motion) return;
    // A named place or moving element (a drawer in front of the selected body) is picked itself; elsewhere a click on
    // the selection keeps it (repeated clicks cycle through what lies under the pointer).
    const target = zh ? (cands.includes(zh.part) ? zh.part : cands[0]) : sel && cands.includes(sel) ? sel : cands[0];
    const was = useMotion.getState().picked;
    if (!st.preview) {
      st.select(target);
      pickZone(zh);
      if (zh) focusGroup(zh.group);
    }
    // A moving element (lid, drawer) under the pointer slides along its track right away; on a touch screen
    // (no hover) only once it is picked, so the view can still be turned over it.
    if (zh?.motion && (e.nativeEvent.pointerType !== 'touch' || st.preview || (was && was.rig === zh.rig && was.motion === zh.motion))) {
      const part = st.parts.find((p) => p.id === zh.part)!;
      const ms = motionsOf(part);
      const m = ms.find((q) => q.key === zh.motion && q.world) ?? ms.find((q) => q.key === zh.motion);
      if (m) {
        const v = baseOf(useMotion.getState(), zh.rig, m.key);
        let local: THREE.Vector3;
        if (m.world) {
          // The point where it would be with the element closed: undo the element's pose now.
          const pose = motionPose(m, v);
          local = e.point.clone().sub(new THREE.Vector3(...pose.position)).applyQuaternion(pose.quaternion.clone().invert());
        } else local = it0(e).object.worldToLocal(e.point.clone());
        mdrag = { rig: zh.rig, part: part.id, m, local, v, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY };
        if (controls) (controls as unknown as { enabled: boolean }).enabled = false;
        return;
      }
    }
    // Ready-made models stay where they are: a click only picks (sizes change with the handles and the panel).
    if (FIXED) return;
    if (isLocked(st.parts, target)) return;
    // On a touch screen the first tap only picks; dragging an element needs it picked first, so the view can still be turned over it.
    if (e.nativeEvent.pointerType === 'touch' && target !== sel && !(sel && groupBody(sel) === groupBody(target) && groupBody(target) !== null)) return;
    const gb = groupBody(target);
    const members = gb !== null ? assembly(st.parts, gb) : [];
    const part = st.parts.find((p) => p.id === target);
    const anchor: Vec3 = gb !== null ? [...(members.find((p) => !p.hole) ?? members[0]).position] : [...part!.position];
    drag.current = {
      target,
      plane: new THREE.Plane(new THREE.Vector3(0, 0, 1), -e.point.z),
      offset: new THREE.Vector3(anchor[0] - e.point.x, anchor[1] - e.point.y, 0),
      startX: e.nativeEvent.clientX,
      startY: e.nativeEvent.clientY,
      moved: false,
      cycle: target === sel ? cands : null,
      start: Object.fromEntries(members.map((p) => [p.id, [...p.position] as Vec3])),
      anchor,
    };
  };

  /** Double click on a face: pick the part and that face (texture, label and magnets in the panel). */
  const onDouble = (e: ThreeEvent<MouseEvent>) => {
    const st = useStore.getState();
    if (st.measure || st.preview || gizmoBusy()) return;
    const it = e.intersections.find((i) => i.object instanceof THREE.Mesh && i.faceIndex != null && i.face && !i.object.userData.sketchHandle && !i.object.userData.handle);
    if (!it) return;
    e.stopPropagation();
    let o: THREE.Object3D | null = it.object;
    while (o && o.userData.pick === undefined) o = o.parent;
    const pick = (o?.userData.pick as string) ?? '';
    let part = st.parts.find((p) => p.id === pick);
    const gb = groupBody(pick) ?? (part?.hole ? part.body : null);
    if (gb !== null) {
      // A group or a hole: the face belongs to the body's largest solid.
      const solids = st.parts.filter((p) => p.body === gb && !p.hole);
      part = solids.sort((a, b) => worldBox(b).getSize(new THREE.Vector3()).length() - worldBox(a).getSize(new THREE.Vector3()).length())[0];
    }
    if (!part) return;
    const mesh = it.object as THREE.Mesh;
    const nWorld = it.face!.normal.clone().transformDirection(mesh.matrixWorld);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(part.rotation.map((r) => (r * Math.PI) / 180) as Vec3)));
    const nLocal = nWorld.clone().applyQuaternion(q.invert());
    const rect = gl.domElement.getBoundingClientRect();
    const toScreen = (v: THREE.Vector3) => {
      const p = v.clone().project(camera);
      return new THREE.Vector2(((p.x + 1) / 2) * rect.width, ((1 - p.y) / 2) * rect.height);
    };
    // Far from the cursor, so the face is taken, never an edge.
    const f = featureAt({ geometry: mesh.geometry, matrix: mesh.matrixWorld, faceIndex: it.faceIndex!, point: it.point, pick, toScreen, cursor: new THREE.Vector2(-1e6, -1e6) });
    st.select(part.id);
    st.setFaceSel({ id: part.id, face: faceOf(nLocal, isFlat(f?.tris ?? [])), side: sideOfNormal(nWorld), tris: f?.tris ?? [] });
  };

  const onMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (drag.current?.moved) return;
    if (gizmoBusy()) return useStore.getState().setHover(null);
    if (useStore.getState().measure) {
      const f = measureAt(e);
      const rect = gl.domElement.getBoundingClientRect();
      useStore.getState().setMeasureHover(f ? { ...f, x: e.nativeEvent.clientX - rect.left, y: e.nativeEvent.clientY - rect.top } : null);
      useStore.getState().setHover(f ? f.pick : null);
      return;
    }
    const zh = zoneHit(e);
    if (useStore.getState().preview) return hoverZone(zh?.motion ? zh : null);
    const cands = candidates(e);
    const sel = useStore.getState().selectedId;
    useStore.getState().setHover(cands.length ? (sel && cands.includes(sel) ? sel : cands[0]) : null);
    hoverZone(zh);
  };

  const multi = useStore((s) => s.multi);
  const selectedPart = parts.find((p) => p.id === selectedId);
  const selBody = groupBody(selectedId);
  const hovBody = groupBody(hoveredId);
  const mergedBodies = shownCut(parts);
  const bentBodies = new Set(parts.filter(warped).map((p) => p.body));
  const look = (p: Part): Look => ({
    selected: p.id === selectedId || multi.includes(p.id) || (((selBody !== null && p.body === selBody) || multi.includes(groupId(p.body))) && !mergedBodies.has(p.body)),
    hovered: p.id === hoveredId || (hovBody !== null && p.body === hovBody && !mergedBodies.has(p.body)),
    sibling: !!selectedPart?.link && p.link === selectedPart.link && p.id !== selectedPart.id,
    snap: snapTargets.includes(p.id),
  });

  return (
    <group
      onPointerDown={onDown}
      onDoubleClick={onDouble}
      onPointerMove={onMove}
      onPointerOut={() => {
        useStore.getState().setHover(null);
        hoverZone(null);
        useStore.getState().setMeasureHover(null);
      }}
    >
      {parts.map((p) =>
        p.hidden && p.id !== selectedId ? null : preview && p.hole ? null : // A bent body's flat holes would float beside the bent shape: shown only when picked.
        bentBodies.has(p.body) && p.hole && p.id !== selectedId ? null : FIXED && p.hole && mergedBodies.has(p.body) ? null : mergedBodies.has(p.body) && !p.hole ? (
          <MergedMember key={p.id} part={p} look={look(p)} />
        ) : (
          <PartMesh key={p.id} part={p} look={look(p)} ghost={mergedBodies.has(p.body)} />
        ),
      )}
      <MergedBodies selectedBody={selBody ?? multi.map(groupBody).find((b) => b !== null) ?? null} hoveredBody={hovBody} />
      {selBody !== null && <GroupAnchor body={selBody} />}
    </group>
  );
}

/** Empty object at a group's reference point, so the gizmo can grab a whole group. */
function GroupAnchor({ body }: { body: number }) {
  const parts = useStore((s) => s.parts);
  const anchor = parts.find((p) => p.body === body && !p.hole) ?? parts.find((p) => p.body === body);
  if (!anchor) return null;
  return <group name={groupId(body)} position={anchor.position} />;
}

/** Fingers on the screen right now; a second one turns the gesture into pinch or pan. */
const touches = new Set<number>();

/** Fingers need bigger arrows than a mouse. */
const coarse = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

/** Arrow gizmo on the selection, mainly for lifting it up/down and precise axis moves. */
function Gizmo() {
  const selectedId = useStore((s) => s.selectedId);
  const parts = useStore((s) => s.parts);
  const grid = useStore((s) => s.settings.grid);
  const { scene } = useThree();
  const [target, setTarget] = useState<THREE.Object3D | null>(null);
  const dragging = useRef<{ start: Record<string, Vec3>; anchor: Vec3 } | null>(null);

  useEffect(() => {
    setTarget(selectedId ? (scene.getObjectByName(selectedId) ?? null) : null);
  }, [selectedId, parts, scene]);

  if (!target || !selectedId || scene.getObjectByName(selectedId) !== target || isLocked(parts, selectedId)) return null;
  const gb = groupBody(selectedId);
  return (
    <TransformControls
      ref={(c) => {
        gizmo.controls = c as unknown as typeof gizmo.controls;
      }}
      object={target}
      mode="translate"
      size={coarse ? 1.5 : 0.85}
      translationSnap={grid > 0 ? grid : null}
      onMouseDown={() => {
        const st = useStore.getState();
        if (gizmo.pick) {
          // The same press also hit a part behind the arrow: keep the selection and skip the part drag.
          cancelDrag();
          if (st.selectedId !== gizmo.pick.prev) st.select(gizmo.pick.prev);
          gizmo.pick = null;
        }
        st.beginGesture();
        const members = gb !== null ? assembly(st.parts, gb) : [];
        dragging.current = { start: Object.fromEntries(members.map((p) => [p.id, [...p.position] as Vec3])), anchor: target.position.toArray() as Vec3 };
      }}
      onObjectChange={() => {
        const d = dragging.current;
        if (!d) return;
        const st = useStore.getState();
        const proposed = target.position.toArray() as Vec3;
        if (gb !== null) {
          const delta: Vec3 = [proposed[0] - d.anchor[0], proposed[1] - d.anchor[1], proposed[2] - d.anchor[2]];
          st.moveManyLive(d.start, delta);
          return;
        }
        const cur = st.parts.find((p) => p.id === selectedId);
        if (!cur) return;
        const axes = proposed.map((v, i) => Math.abs(v - cur.position[i]) > 1e-6) as [boolean, boolean, boolean];
        const { position, targets } = snapPosition(cur, proposed, st.parts, { grid: 0, snap: st.settings.snap, stick: false, axes });
        target.position.set(...position);
        st.setSnapTargets(targets);
        st.updateLive(cur.id, { position });
      }}
      onMouseUp={() => {
        dragging.current = null;
        useStore.getState().setSnapTargets([]);
        if (gb === null) useStore.getState().afterMove(selectedId);
        else useStore.getState().fixHoles();
      }}
    />
  );
}

/** Texture face (in the part's own axes) for a normal; round sides give "around", slopes nothing. */
function faceOf(n: THREE.Vector3, flat: boolean): TextureFace | null {
  const a = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
  if (a[2] > 0.9) return n.z > 0 ? 'top' : 'bottom';
  if (a[0] > 0.9) return n.x > 0 ? 'right' : 'left';
  if (a[1] > 0.9) return n.y > 0 ? 'back' : 'front';
  // A flat slanted face gets its own texture; a curved side (cylinder, pipe) is textured all around.
  if (flat) return slopeFace(n);
  return a[2] < 0.3 ? 'around' : null;
}

/** All triangles of the picked face (flat list of world vertex coordinates) point the same way: a flat face. */
function isFlat(tris: number[]) {
  let first: THREE.Vector3 | null = null;
  const v = (k: number) => new THREE.Vector3(tris[k], tris[k + 1], tris[k + 2]);
  for (let k = 0; k + 8 < tris.length && k < 9 * 400; k += 9) {
    const n = new THREE.Triangle(v(k), v(k + 3), v(k + 6)).getNormal(new THREE.Vector3());
    if (n.lengthSq() < 0.5) continue;
    if (!first) first = n;
    else if (n.dot(first) < 0.9995) return false;
  }
  return !!first;
}

/** World wall side a normal points to (labels and magnets go there), or nothing for a slope. */
function sideOfNormal(n: THREE.Vector3): WallSide | null {
  const a = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
  if (a[2] > 0.9) return n.z > 0 ? 'top' : 'bottom';
  if (a[0] > 0.9) return n.x > 0 ? 'right' : 'left';
  if (a[1] > 0.9) return n.y > 0 ? 'back' : 'front';
  return null;
}

/** The face picked by a double click, tinted while its part stays selected. */
function FaceSelMark() {
  const fs = useStore((s) => s.faceSel);
  const sel = useStore((s) => s.selectedId);
  const f = useMemo(() => (fs && fs.tris.length ? ({ kind: 'face', pick: fs.id, label: '', values: [], tris: fs.tris, anchor: [0, 0, 0] } as Feature) : null), [fs]);
  if (!f || fs!.id !== sel) return null;
  return <FeatureMark f={f} color="#f26419" />;
}

/** Letters A and B on the two ends of the selected pipe, matching "Koniec A / Koniec B" in the panel. */
/** Letters of the selected element's ends (A, B, C…), the one pointed at in the panel lit up. */
function EndMarks() {
  const part = useStore((s) => s.parts.find((p) => p.id === s.selectedId));
  const hover = useStore((s) => s.endHover);
  const def = part && DEFS[part.type];
  if (!part || !def || (!def.endMarks && part.type !== 'tube')) return null;
  const g = built(part).geometry;
  if (!g.boundingBox) g.computeBoundingBox();
  const bb = g.boundingBox!;
  const m = partMatrix(part.position, part.rotation);
  // An old plain tube shows its ends too: they become A and B once it gets ends.
  const marks = def.endMarks ? def.endMarks(part.params, bb) : [{ l: 'A', at: [0, 0, bb.min.z] as Vec3 }, { l: 'B', at: [0, 0, bb.max.z] as Vec3 }];
  return (
    <>
      {marks.map((k) => (
        <Html key={k.l} position={new THREE.Vector3(...k.at).applyMatrix4(m).toArray() as Vec3} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <span className={hover === k.l ? 'end-mark on' : 'end-mark'}>{k.l}</span>
        </Html>
      ))}
    </>
  );
}

const FACE_DIR: Record<string, [number, number, number]> = { top: [0, 0, 1], bottom: [0, 0, -1], front: [0, -1, 0], back: [0, 1, 0], left: [-1, 0, 0], right: [1, 0, 0] };

/** The face a row of the texture list points at, lit up on the part (outermost triangles facing that way). */
function FaceHoverMark() {
  const fh = useStore((s) => s.faceHover);
  const parts = useStore((s) => s.parts);
  const { scene } = useThree();
  const tris = useMemo(() => {
    const part = fh && parts.find((p) => p.id === fh.id);
    const obj = fh && scene.getObjectByName(fh.id);
    if (!fh || !part || !obj) return null;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(part.rotation.map((r) => (r * Math.PI) / 180) as Vec3)));
    const around = fh.face === 'around';
    const dir = (fh.face.startsWith('n:') ? new THREE.Vector3(...fh.face.slice(2).split(',').map(Number)) : new THREE.Vector3(...(FACE_DIR[fh.face] ?? [0, 0, 1]))).normalize().applyQuaternion(q);
    const axis = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const found: { level: number; v: number[] }[] = [];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    obj.updateWorldMatrix(true, true);
    obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry?.attributes.position || m.userData.handle || m.userData.sketchHandle) return;
      const pos = m.geometry.attributes.position, idx = m.geometry.index;
      const n = idx ? idx.count : pos.count;
      for (let i = 0; i + 2 < n; i += 3) {
        const at = (k: number, v: THREE.Vector3) => v.fromBufferAttribute(pos, idx ? idx.getX(k) : k).applyMatrix4(m.matrixWorld);
        at(i, a), at(i + 1, b), at(i + 2, c);
        const nn = new THREE.Triangle(a, b, c).getNormal(new THREE.Vector3());
        if (around ? Math.abs(nn.dot(axis)) > 0.3 : nn.dot(dir) < 0.97) continue;
        found.push({ level: around ? 0 : (a.dot(dir) + b.dot(dir) + c.dot(dir)) / 3, v: [a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z] });
      }
    });
    if (!found.length) return null;
    // Only the outer face, not inner walls facing the same way; texture relief stays within a couple of mm.
    const top = Math.max(...found.map((f) => f.level));
    return found.filter((f) => around || f.level > top - 2.5).flatMap((f) => f.v);
  }, [fh, parts, scene]);
  const f = useMemo(() => (tris ? ({ kind: 'face', pick: fh!.id, label: '', values: [], tris, anchor: [0, 0, 0] } as Feature) : null), [tris, fh]);
  if (!f) return null;
  return <FeatureMark f={f} color="#ffd54a" />;
}

const HOVER_COLOR = '#ffd54a';
const PIN_COLOR = '#8a9440';

/** Highlight of one measured feature: its faces, or its edge line. */
function FeatureMark({ f, color }: { f: Feature; color: string }) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(f.tris ?? f.line ?? [], 3));
    return g;
  }, [f]);
  useEffect(() => () => geo.dispose(), [geo]);
  if (f.tris)
    return (
      <mesh geometry={geo} raycast={noRaycast} renderOrder={10}>
        <meshBasicMaterial color={color} transparent opacity={0.45} depthTest={false} side={THREE.DoubleSide} />
      </mesh>
    );
  if (f.line) return <LineOf geo={geo} color={color} />;
  return null;
}

function LineOf({ geo, color }: { geo: THREE.BufferGeometry; color: string }) {
  const line = useMemo(() => {
    const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, depthTest: false }));
    l.renderOrder = 11;
    l.raycast = noRaycast;
    return l;
  }, [geo, color]);
  useEffect(() => () => (line.material as THREE.Material).dispose(), [line]);
  return <primitive object={line} />;
}

function Segment({ from, to }: { from: Vec3; to: Vec3 }) {
  const geo = useMemo(() => new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...from), new THREE.Vector3(...to)]), [from, to]);
  useEffect(() => () => geo.dispose(), [geo]);
  return <LineOf geo={geo} color="#ffffff" />;
}

function MeasureMarks() {
  const hover = useStore((s) => s.measureHover);
  const pins = useStore((s) => s.pins);
  const on = useStore((s) => s.measure);
  if (!on) return null;
  return (
    <>
      {hover && <FeatureMark f={hover} color={HOVER_COLOR} />}
      {pins.map((p, i) => (
        <FeatureMark key={i} f={p} color={PIN_COLOR} />
      ))}
      {pins.map((p, i) => {
        if (i % 2 === 0 || !pins[i - 1]) return null;
        const d = distance(pins[i - 1], p);
        return <Segment key={`d${i}`} from={d.from} to={d.to} />;
      })}
    </>
  );
}

/** Frames all parts (or the bed when empty) whenever a fit is requested. */
/** The plane where the split tool will cut, across the body it cuts. */
function CutPlane() {
  const cut = useStore((s) => s.cutPlane);
  const parts = useStore((s) => s.parts);
  if (!cut) return null;
  const b = bodyBox(parts, cut.body);
  if (b.isEmpty()) return null;
  const c = b.getCenter(new THREE.Vector3());
  const sz = b.getSize(new THREE.Vector3()).addScalar(16);
  c.setComponent(cut.axis, cut.at);
  const size: [number, number] = cut.axis === 0 ? [sz.z, sz.y] : cut.axis === 1 ? [sz.x, sz.z] : [sz.x, sz.y];
  const rot: [number, number, number] = cut.axis === 0 ? [0, Math.PI / 2, 0] : cut.axis === 1 ? [Math.PI / 2, 0, 0] : [0, 0, 0];
  return (
    <mesh position={c.toArray()} rotation={rot} raycast={noRaycast} renderOrder={5}>
      <planeGeometry args={size} />
      <meshBasicMaterial color="#f26419" transparent opacity={0.28} side={THREE.DoubleSide} depthWrite={false} />
    </mesh>
  );
}

function CameraFit() {
  const fitRequest = useStore((s) => s.fitRequest);
  const { camera, controls } = useThree();
  useEffect(() => {
    if (!fitRequest) return;
    const parts = useStore.getState().parts;
    const box = new THREE.Box3();
    parts.forEach((p) => box.union(worldBox(p)));
    if (box.isEmpty()) {
      const [bw, bd] = useStore.getState().bed;
      box.set(new THREE.Vector3(-bw / 2, -bd / 2, 0), new THREE.Vector3(bw / 2, bd / 2, 20));
    }
    const center = box.getCenter(new THREE.Vector3());
    const radius = Math.max(box.getSize(new THREE.Vector3()).length() / 2, 30);
    const dist = radius / Math.sin(((camera as THREE.PerspectiveCamera).fov * DEG) / 2);
    camera.position.copy(center).add(new THREE.Vector3(0.55, -0.75, 0.6).normalize().multiplyScalar(dist * 1.15));
    const c = controls as unknown as { target: THREE.Vector3; update(): void } | null;
    if (c) {
      c.target.copy(center);
      c.update();
    } else camera.lookAt(center);
  }, [fitRequest, camera, controls]);
  return null;
}

/** Name of the bed lying on the scene's floor in front of the bed's front edge (a texture, so it stays put and never covers the model). */
function BedLabel({ text, y }: { text: string; y: number }) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d')!;
    const font = "700 56px Manrope, system-ui, sans-serif";
    ctx.font = font;
    c.width = Math.ceil(ctx.measureText(text).width) + 48;
    c.height = 84;
    ctx.font = font;
    ctx.fillStyle = '#b3b6aa';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 24, 44);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 8;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [text]);
  useEffect(() => () => tex.dispose(), [tex]);
  const h = 16, w = (h * tex.image.width) / tex.image.height;
  return (
    <mesh position={[0, y, -0.02]} raycast={noRaycast}>
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial map={tex} transparent toneMapped={false} depthWrite={false} />
    </mesh>
  );
}

/** The printer's bed (size of the printer picked on the top bar): a plate with a border and its name at the front edge. */
function Bed() {
  const printer = useStore((s) => s.printer);
  const bed = useStore((s) => s.bed);
  const show = printer !== 'none';
  const [w, d] = show ? [bed[0], bed[1]] : [BED, BED];
  const name = PRINTERS[printer]?.label ?? 'własna drukarka';
  const e = 1.2;
  return (
    <group>
      <Grid
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, -0.01]}
        args={[BED, BED]}
        cellSize={5}
        sectionSize={50}
        cellColor="#30342b"
        sectionColor="#4a4f40"
        cellThickness={0.6}
        sectionThickness={1.1}
        fadeDistance={2000}
        infiniteGrid
      />
      {show && (
        <group raycast={noRaycast}>
          <mesh position={[0, 0, -0.05]} receiveShadow raycast={noRaycast}>
            <planeGeometry args={[w, d]} />
            <meshStandardMaterial color="#3a3d34" roughness={1} transparent opacity={0.55} />
          </mesh>
          {[
            [0, -d / 2, w + e, e],
            [0, d / 2, w + e, e],
            [-w / 2, 0, e, d + e],
            [w / 2, 0, e, d + e],
          ].map(([x, y, sx, sy], i) => (
            <mesh key={i} position={[x, y, -0.03]} raycast={noRaycast}>
              <planeGeometry args={[sx, sy]} />
              <meshBasicMaterial color="#6b7530" toneMapped={false} />
            </mesh>
          ))}
          <BedLabel text={`Stół drukarki: ${name} · ${w} × ${d} mm`} y={-d / 2 - 12} />
        </group>
      )}
    </group>
  );
}

export function Viewport() {
  const mobile = useMobile();
  const preview = useStore((s) => s.preview);
  const measure = useStore((s) => s.measure);
  const select = useStore((s) => s.select);
  const lights = useMemo(
    () => (
      <>
        <hemisphereLight args={['#ffffff', '#4a4946', 1.6]} />
        <directionalLight position={[150, -200, 300]} intensity={1.6} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-250} shadow-camera-right={250} shadow-camera-top={250} shadow-camera-bottom={-250} shadow-bias={-0.0004} shadow-normalBias={0.6} />
        <directionalLight position={[-200, 150, 120]} intensity={0.5} />
      </>
    ),
    [],
  );
  return (
    <Canvas
      shadows
      frameloop="demand"
      camera={{ position: [125, -175, 140], fov: 40, near: 1, far: 10000, up: [0, 0, 1] }}
      onPointerMissed={(e) => { if (e.button === 0 && !gizmoBusy()) { select(null); pickZone(null); } }}
      gl={{ antialias: true, preserveDrawingBuffer: true, localClippingEnabled: true }}
    >
      <color attach="background" args={['#1a1c19']} />
      {lights}
      <Bed />
      <Scene />
      {!preview && !measure && !FIXED && <Gizmo />}
      {!preview && !measure && !FIXED && <SketchHandles />}
      {!preview && !measure && !mobile && <DimHandles />}
      <MeasureMarks />
      <FaceSelMark />
      <FaceHoverMark />
      {!preview && <EndMarks />}
      <CutPlane />
      <OrbitControls makeDefault enableDamping={false} />
      <CameraFit />
      <GizmoHelper alignment="bottom-right" margin={[70, 70]}>
        <GizmoViewport axisColors={['#e05555', '#55c065', '#5580e0']} labelColor="#fff" />
      </GizmoHelper>
    </Canvas>
  );
}
