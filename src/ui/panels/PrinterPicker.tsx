/** Printer on the top bar: bed size, and whether the model fits it. */
import * as THREE from 'three';
import { StateIcon, ToolIcon } from '../KindIcons';
import { useStore } from '../../store';
import { bodyBox } from '../../model/bodies';
import { Part, Vec3 } from '../../types';
import { mainOf, printable } from '../../simple';
import { PRINTERS } from '../../printers';
import { NumberInput } from './fields';

/** Size of a printed body and whether it fits the bed (turned flat by 90° if that helps). */
export function bodyFit(parts: Part[], body: number, bed: Vec3) {
  const b = bodyBox(parts, body);
  const size = b.isEmpty() ? [0, 0, 0] : b.getSize(new THREE.Vector3()).toArray().map((v) => Math.round(v * 10) / 10);
  const [x, y, z] = size;
  const fits = z <= bed[2] + 0.01 && ((x <= bed[0] + 0.01 && y <= bed[1] + 0.01) || (x <= bed[1] + 0.01 && y <= bed[0] + 0.01));
  return { size, fits };
}

const mmTxt = (v: number[]) => v.map((x) => String(Math.round(x)).replace('.', ',')).join(' × ');

/** The printer of the whole page (top bar): its bed, and live whether every printed part fits it. */
export function PrinterPicker() {
  const printer = useStore((s) => s.printer);
  const bed = useStore((s) => s.bed);
  const setPrinter = useStore((s) => s.setPrinter);
  const parts = useStore((s) => s.parts);
  const own = !PRINTERS[printer] && printer !== 'none';
  const bad = printer === 'none' ? [] : [...new Set(printable(parts).map((p) => p.body))]
    .map((b) => ({ b, fit: bodyFit(parts, b, bed) }))
    .filter((x) => !x.fit.fits)
    .map((x) => `${mainOf(parts, x.b)?.name ?? 'część'} (${mmTxt(x.fit.size)} mm)`);
  return (
    <div className="printer-pick">
      <label title="Drukarka dla całej strony: wymiary zatrzymują się na granicy jej stołu, kreatory i eksport 3MF też z niej korzystają. „Bez limitu” wyłącza ograniczenie.">
        <ToolIcon id="printer" />
        <select value={own ? 'own' : printer} onChange={(e) => (e.target.value === 'own' || e.target.value === 'none' ? setPrinter(e.target.value, bed) : setPrinter(e.target.value, PRINTERS[e.target.value].bed))}>
          {Object.entries(PRINTERS).map(([k, pr]) => (
            <option key={k} value={k} title={`Stół ${mmTxt(pr.bed)} mm`}>
              {pr.label}
            </option>
          ))}
          <option value="own">Własna…</option>
          <option value="none">Bez limitu</option>
        </select>
      </label>
      {own && (
        <span className="bed-own" title="Stół własnej drukarki: szerokość, głębokość, wysokość">
          {(['szer.', 'gł.', 'wys.'] as const).map((l, i) => (
            <NumberInput
              key={l}
              value={bed[i]}
              min={50}
              max={1000}
              unit="mm"
              onChange={(v) => {
                const next = [...bed] as Vec3;
                next[i] = v;
                setPrinter('own', next);
              }}
            />
          ))}
        </span>
      )}
      {parts.length > 0 && printer !== 'none' && (
        <span
          className={bad.length ? 'fit bad' : 'fit ok'}
          title={bad.length ? `Większe niż stół ${mmTxt(bed)} mm: ${bad.join(', ')}. Zmniejsz wymiary albo wybierz większą drukarkę.` : `Wszystkie części mieszczą się na stole ${mmTxt(bed)} mm`}
        >
          {bad.length ? <><StateIcon id="warn" /> Nie mieści się: {bad.length}</> : <><StateIcon id="ok" /> Mieści się</>}
        </span>
      )}
    </div>
  );
}
