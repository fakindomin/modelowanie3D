/** Recommended slicer settings of one print: shown in the manual and written into the 3MF for the slicer. */
import type { Manifold } from 'manifold-3d';
import { DEFS } from './catalog';
import type { Part } from './types';

export interface PrintSettings {
  /** Layer height, mm. */
  layer: number;
  /** Wall loops (perimeters). */
  walls: number;
  /** Sparse infill, %. */
  infill: number;
  supports: boolean;
  brim: boolean;
}

/** Printed springs and the springy pieces of spring mechanisms (bend many times: solid, no infill pattern). */
const springy = (p: Part) =>
  DEFS[p.type]?.category === 'springs' ||
  ['springFlat', 'springCoil', 'springTorsion', 'springSpiral', 'springClip', 'clicker', 'clampClip'].includes(p.type) ||
  (['pushButton', 'pushPush', 'springLatch', 'springHinge'].includes(p.type) && p.params.piece === 'spring');

const threaded = (p: Part) =>
  ['threads', 'gears'].includes(DEFS[p.type]?.category ?? '') ||
  Object.entries(p.params).some(([k, v]) => /^thread$/i.test(k) && (typeof v === 'string' ? v !== 'none' && v !== 'off' : v === true));

/** Ready models that hold weight (hooks, shelves, holders, mounts). */
const LOAD = new Set(['wallHook', 'hookRail', 'shelfHook', 'showerHook', 'pegHook', 'broomHolder', 'cornerShelf', 'keyShelf', 'spoolHolder', 'headphoneStand', 'vesaMount', 'wrench', 'clampSquare', 'toolRail', 'furnitureFoot', 'furnitureHandle', 'powerStripMount', 'paperTowelHolder', 'toiletPaperHolder', 'hoseHanger', 'linearSlide', 'linearRail', 'boardJoint', 'standoff', 'mountWedge', 'doorStop']);

/** Parts that carry load or fit others: one wall more and denser infill. */
const sturdy = (p: Part) => LOAD.has(p.type) || ['hinges', 'joints', 'couplings', 'fittings', 'connectors', 'profile'].includes(DEFS[p.type]?.category ?? '');

/**
 * Settings for the body whose biggest part is `main`, printed from `material`; `m` = the body in its print pose
 * (brim judged from it), `how` = the manual's printing note. Supports only where the design says so (the note or
 * the model's description): the export already lays each part in the pose needing the least support, and an area
 * of downward faces cannot tell a bridged ceiling (accessory box) from a real overhang.
 */
export function printSettingsOf(main: Part, material: string, m?: Manifold, how = ''): PrintSettings {
  const s: PrintSettings = { layer: 0.2, walls: 2, infill: 15, supports: false, brim: false };
  if (DEFS[main.type]?.category === 'figurines') Object.assign(s, { layer: 0.12, walls: 2, infill: 15 });
  else if (threaded(main)) Object.assign(s, { layer: 0.16, walls: 3, infill: 25 });
  else if (sturdy(main)) Object.assign(s, { walls: 3, infill: 25 });
  if (material === 'PETG') Object.assign(s, { walls: Math.max(s.walls, 3), infill: Math.max(s.infill, 20) });
  if (springy(main) || material === 'TPU') Object.assign(s, { walls: 3, infill: 100 });
  if (m) {
    const b = m.boundingBox();
    const w = b.max[0] - b.min[0], d = b.max[1] - b.min[1], h = b.max[2] - b.min[2];
    // Tall and slim on a small footprint: a brim keeps it from tipping or lifting.
    s.brim = h > 40 && h > 3 * Math.min(w, d);
  }
  const said = `${how} ${DEFS[main.type]?.description ?? ''}`;
  s.supports = /podpory drzewkowe|z podporami pod|druk z podporami/i.test(said);
  if (/brim/i.test(how)) s.brim = true;
  return s;
}

const pl = (n: number) => String(n).replace('.', ',');

/** One line for people: "warstwa 0,2 mm · 3 ściany · wypełnienie 25% · podpory drzewkowe". */
export function settingsText(s: PrintSettings) {
  return [
    `warstwa ${pl(s.layer)} mm`,
    `${s.walls} ${s.walls === 1 ? 'ściana' : s.walls < 5 ? 'ściany' : 'ścian'}`,
    s.infill >= 100 ? 'wypełnienie 100% (pełna)' : `wypełnienie ${s.infill}%`,
    ...(s.supports ? ['podpory drzewkowe'] : []),
    ...(s.brim ? ['brim 5 mm'] : []),
  ].join(' · ');
}

/** Per-object keys of Bambu Studio and OrcaSlicer (Metadata/model_settings.config). */
export function slicerKeys(s: PrintSettings): [string, string][] {
  return [
    ['layer_height', String(s.layer)],
    ['wall_loops', String(s.walls)],
    ['sparse_infill_density', `${s.infill}%`],
    // Without supports the user's own support setting stays (off by default).
    ...(s.supports ? ([['enable_support', '1'], ['support_type', 'tree(auto)']] as [string, string][]) : []),
    // No brim needed: the user's own (usually automatic) brim setting stays.
    ...(s.brim ? ([['brim_type', 'outer_only'], ['brim_width', '5']] as [string, string][]) : []),
  ];
}
