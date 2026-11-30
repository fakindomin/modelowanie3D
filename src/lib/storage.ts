/**
 * The browser's localStorage, safe in a private window or with storage blocked: reads give the fallback,
 * writes are skipped. Every key the app keeps is listed here.
 */
export const KEYS = {
  project: 'modelowanie3d.project',
  meshes: 'modelowanie3d-meshes',
  recent: 'modelowanie3d.recent',
  printer: 'm3d-printer',
  bed: 'm3d-bed',
  libraryMode: 'modelowanie3d.libraryMode',
  libraryWidth: 'modelowanie3d.libraryWidth',
  closedCategories: 'modelowanie3d.closedCategories',
  moreDims: 'modelowanie3d.moreDims',
  dimOpen: 'modelowanie3d.dimOpen',
  review: 'modelowanie3d.review',
  startCat: 'modelowanie3d.startCat',
  theme: 'modelowanie3d.theme',
} as const;

export function readText(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeText(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable or full */
  }
}

export function removeKey(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* storage unavailable */
  }
}

/** Stored JSON, or `fallback` when there is none or it does not parse. */
export function readJSON<T>(key: string, fallback: T): T {
  try {
    const s = localStorage.getItem(key);
    return s === null ? fallback : (JSON.parse(s) as T);
  } catch {
    return fallback;
  }
}

export function writeJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable or full */
  }
}
