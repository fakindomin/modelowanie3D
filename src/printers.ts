import type { Vec3 } from './types';

/** Printers the app knows (top bar, wizards, bed in the view): bed size X × Y × Z, mm. */
export const PRINTERS: Record<string, { label: string; bed: Vec3 }> = {
  p1s: { label: 'Bambu P1S / X1C', bed: [256, 256, 256] },
  a1m: { label: 'Bambu A1 mini', bed: [180, 180, 180] },
  a1: { label: 'Bambu A1', bed: [256, 256, 256] },
  mk4: { label: 'Prusa MK4', bed: [250, 210, 220] },
  mini: { label: 'Prusa MINI', bed: [180, 180, 180] },
  ender: { label: 'Ender 3', bed: [220, 220, 250] },
};
