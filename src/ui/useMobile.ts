import { useSyncExternalStore } from 'react';

/** Phones, and tablets held upright: the scene fills the screen and the panels slide up from the bottom. */
const PHONE = '(max-width: 760px), (pointer: coarse) and (orientation: portrait) and (max-width: 1100px)';

const query = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(PHONE) : null;
const subscribe = (cb: () => void) => {
  query?.addEventListener('change', cb);
  return () => query?.removeEventListener('change', cb);
};

/** True on a phone or an upright tablet. */
export function useMobile() {
  return useSyncExternalStore(subscribe, () => !!query?.matches);
}
