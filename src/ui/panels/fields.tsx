/** Fields of the right panel: a number with its slider, a text, one size row. */
import { useEffect, useRef, useState } from 'react';
import { type ParamDef } from '../../catalog';
import { useStore } from '../../store';

export function NumberInput({ value, onChange, min, max, step = 1, unit }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; unit?: string }) {
  const [text, setText] = useState(String(value));
  const [limit, setLimit] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => setText(String(value)), [value]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const commit = (raw: string) => {
    let v = parseFloat(raw.replace(',', '.'));
    if (!Number.isFinite(v)) return setText(String(value));
    // Out of range: the nearest allowed value, and a short note saying why.
    const want = v;
    if (min !== undefined) v = Math.max(min, v);
    if (max !== undefined) v = Math.min(max, v);
    if (v !== want) {
      setLimit(`${v > want ? 'min.' : 'maks.'} ${String(v).replace('.', ',')}${unit ? ` ${unit}` : ''}`);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setLimit(null), 2200);
    }
    if (v !== value) onChange(v);
    setText(String(v));
  };
  return (
    <span className="num">
      {limit && <span className="num-limit">{limit}</span>}
      <input
        value={text}
        inputMode="decimal"
        onChange={(e) => setText(e.target.value)}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit((e.target as HTMLInputElement).value);
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const d = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
            commit(String(Math.round((value + d) * 1000) / 1000));
          }
          e.stopPropagation();
        }}
      />
      {unit && <em>{unit}</em>}
    </span>
  );
}

/** Text field that rebuilds the part when typing pauses, not on every key. */
function TextInput({ value, max, onChange }: { value: string; max?: number; onChange: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  const timer = useRef<number>(undefined);
  useEffect(() => setDraft(value), [value]);
  const push = (v: string) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => v !== value && onChange(v), 350);
  };
  return (
    <input
      type="text"
      className="text-in"
      value={draft}
      maxLength={max}
      onChange={(e) => {
        setDraft(e.target.value);
        push(e.target.value);
      }}
      onBlur={() => draft !== value && onChange(draft)}
      onKeyDown={(e) => e.stopPropagation()}
    />
  );
}

/** One size: the exact value typed in the field, or set smoothly with the slider under it. */
export function SizeRow({ label, hint, value, min, max, step = 1, unit, onChange, onStart, onLive, hoverKey }: {
  label: string;
  /** Parameter key: hovering the row lights up its handle on the model, and the other way round. */
  hoverKey?: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
  /** Slider drag: called once when it starts, then on every move (no history per step). */
  onStart?: () => void;
  onLive?: (v: number) => void;
}) {
  const dragging = useRef(false);
  const hovered = useStore((s) => !!hoverKey && s.dimHover === hoverKey);
  const setDimHover = useStore((s) => s.setDimHover);
  return (
    <div className={hovered ? 'size-row hot' : 'size-row'} title={hint} onMouseEnter={() => hoverKey && setDimHover(hoverKey)} onMouseLeave={() => hoverKey && setDimHover(null)}>
      <label className="field">
        <span>{label}</span>
        <NumberInput value={value} min={min} max={max} step={step} unit={unit} onChange={onChange} />
      </label>
      <input
        type="range"
        className="size-slider"
        min={min}
        max={max}
        step={step}
        value={Math.min(max, Math.max(min, value))}
        style={{ '--p': `${max > min ? ((Math.min(max, Math.max(min, value)) - min) / (max - min)) * 100 : 0}%` } as React.CSSProperties}
        onPointerDown={() => {
          if (onLive && !dragging.current) {
            dragging.current = true;
            onStart?.();
          }
        }}
        onPointerUp={() => (dragging.current = false)}
        onKeyDown={(e) => e.stopPropagation()}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (dragging.current && onLive) onLive(v);
          else onChange(v);
        }}
      />
    </div>
  );
}

export function ParamField({ def, value, onChange, onStart, onLive }: { def: ParamDef; value: unknown; onChange: (v: number | string | boolean) => void; onStart?: () => void; onLive?: (v: number) => void }) {
  if (def.type === 'number')
    return <SizeRow label={def.label} hint={def.hint} value={Number(value)} min={def.min} max={def.max} step={def.step ?? 1} unit={def.unit} onChange={onChange} onStart={onStart} onLive={onLive} hoverKey={def.key} />;
  return (
    <label className="field" title={def.hint}>
      <span>{def.label}</span>
      {def.type === 'select' && (
        <select value={String(value)} onChange={(e) => onChange(e.target.value)}>
          {def.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
      {def.type === 'bool' && <input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />}
      {def.type === 'text' && <TextInput value={String(value ?? '')} max={def.max} onChange={onChange} />}
    </label>
  );
}
