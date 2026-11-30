/** A number as Polish text, rounded to `digits` decimals without trailing zeros: 12.25 → „12,3”, 12 → „12”. */
export const fmt = (v: number, digits = 1) => {
  const k = 10 ** digits;
  return String(Math.round(v * k) / k).replace('.', ',');
};
/** A number as Polish text with exactly `digits` decimals: 12 → „12,0”. */
export const fixed = (v: number, digits = 1) => v.toFixed(digits).replace('.', ',');
/** Polish „few” form: 2–4, 22–24…, but not 12–14 („2 kołki”, „5 kołków”). */
export const isFew = (n: number) => n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14);
/** The word that goes with n: one (1), few (2–4…) or many: word(3, 'element', 'elementy', 'elementów') → „elementy”. */
export const word = (n: number, one: string, few: string, many: string) => (n === 1 ? one : isFew(n) ? few : many);
/** n with its word: plural(3, 'element', 'elementy', 'elementów') → „3 elementy”. */
export const plural = (n: number, one: string, few: string, many: string) => `${n} ${word(n, one, few, many)}`;
