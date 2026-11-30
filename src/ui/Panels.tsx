import { StateIcon, WizardIcon } from './KindIcons';
import { useStore } from '../store';
import { groupBody, groupId } from '../model/bodies';
import { isBlock, mainOf } from '../simple';
import { NumberInput } from './panels/fields';
import { PartProperties } from './panels/PartProperties';
import { bodyFit } from './panels/PrinterPicker';

/** List of the printed parts of the model, each with its „drukuj” switch (the export menu; the phone's list tab). */
export function Outliner() {
  const parts = useStore((s) => s.parts);
  const selectedId = useStore((s) => s.selectedId);
  const hoveredId = useStore((s) => s.hoveredId);
  const select = useStore((s) => s.select);
  const setHover = useStore((s) => s.setHover);
  const setFlags = useStore((s) => s.setFlags);
  const bed = useStore((s) => s.bed);
  const bodies = [...new Set(parts.map((p) => p.body))].sort((a, b) => a - b);
  if (!parts.length) return null;
  const selBody = parts.find((p) => p.id === selectedId)?.body ?? groupBody(selectedId);
  const hovBody = parts.find((p) => p.id === hoveredId)?.body ?? groupBody(hoveredId);
  const off = bodies.filter((b) => parts.some((p) => p.body === b && p.noPrint)).length;
  return (
    <div className="outliner" onMouseLeave={() => setHover(null)}>
      <h4>
        Części do druku{' '}
        <span className="muted">
          {bodies.length - off} z {bodies.length}
        </span>
      </h4>
      <ul className="print-list">
        {bodies.map((b) => {
          const main = mainOf(parts, b);
          if (!main) return null;
          const on = !parts.some((p) => p.body === b && p.noPrint);
          return (
            <li key={b} className={`${selBody === b ? 'sel' : ''} ${hovBody === b ? 'hov' : ''} ${on ? '' : 'is-off'}`} onMouseEnter={() => setHover(main.id)} onClick={() => select(main.id)}>
              <input
                type="checkbox"
                checked={on}
                title={on ? 'Drukuj (odznacz, żeby pominąć tę część)' : 'Nie drukuj (zaznacz, żeby wrócić)'}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => setFlags([groupId(b)], { noPrint: !e.target.checked })}
              />
              <span className="dot" style={{ background: main.color }} />
              <span className="label">{main.name}</span>
              {on && !bodyFit(parts, b, bed).fits && (
                <span className="nofit" title="Nie mieści się na stole drukarki">
                  <StateIcon id="warn" />
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function CheckPanel() {
  const check = useStore((s) => s.check);
  const close = useStore((s) => s.closeCheck);
  const select = useStore((s) => s.select);
  const minWall = useStore((s) => s.settings.minWall);
  const setSettings = useStore((s) => s.setSettings);
  const run = useStore((s) => s.runCheck);
  const applyFixes = useStore((s) => s.applyFixes);
  if (!check) return null;
  const problems = check.issues.filter((i) => i.level !== 'info').length;
  const fixes = check.issues.flatMap((i) => (i.fix ? [i.fix] : []));
  return (
    <div className="checkres">
      <div className="checkres-head">
        <b>{!problems && <StateIcon id="ok" />} {check.title ? `${check.title}: ${problems ? `do poprawy ${problems}` : 'w porządku'}` : problems ? `Do poprawy: ${problems}` : 'Model gotowy do druku'}</b>
        <button className="mini" onClick={close}>
          <StateIcon id="close" />
        </button>
      </div>
      {!check.issues.length && <p className="desc">Siatki są szczelne (bez dziur i podwójnych ścianek), bryły nie nachodzą na siebie, nie ma ścianek cieńszych niż {String(minWall).replace('.', ',')} mm.</p>}
      <ul>
        {check.issues.map((i, k) => (
          <li key={k} className={i.level} onClick={() => i.select && select(i.select)}>
            <StateIcon id={i.level === 'info' ? 'info' : 'warn'} /> {i.text}
          </li>
        ))}
      </ul>
      {fixes.length > 0 && (
        <div className="row">
          <button className="action" onClick={() => applyFixes(fixes)}>
            Popraw wszystkie ({fixes.length})
          </button>
          <button className="small" onClick={() => select(check.issues.find((i) => i.fix)?.select ?? null)} title="Zaznacza pierwszy problem; kliknij wpis na liście, żeby zobaczyć inne">
            Pokaż
          </button>
          <button className="small" onClick={close}>
            Zostaw
          </button>
        </div>
      )}
      <label className="field" title="Najcieńsza ścianka, którą drukarka zrobi porządnie (zwykle 2 × średnica dyszy)">
        <span>Min. ścianka</span>
        <NumberInput value={minWall} min={0.2} max={5} step={0.1} unit="mm" onChange={(v) => setSettings({ minWall: v })} />
      </label>
      <button className="small" onClick={run}>
        Sprawdź ponownie
      </button>
    </div>
  );
}

function Welcome() {
  const tab = useStore((s) => s.tab);
  return (
    <div className="props empty">
      <h4>Jak zacząć</h4>
      {tab === 'fig' ? (
        <ol>
          <li>Wybierz figurkę z menu po lewej, np. <b>Królik</b>.</li>
          <li>Suwaki w tym panelu zmieniają kształt wszystkich jej części.</li>
          <li>Pobierz <b>STL/3MF</b>: każda część jest osobnym wydrukiem.</li>
        </ol>
      ) : (
        <ol>
          <li>Wybierz gotowy model w <b>Projektach</b> albo w <b>Częściach technicznych</b>, albo zacznij od <b><WizardIcon size={14} /> Kreatora</b>.</li>
          <li>Dopasuj wymiary: wpisz liczbę albo przesuń suwak. Na komputerze możesz też chwycić strzałkę wymiaru na modelu.</li>
          <li>Wybierz opcje: fakturę, napis, magnesy, kolor.</li>
          <li>Odznacz części, których nie chcesz drukować.</li>
          <li>Kliknij <b>Sprawdź model</b>, potem pobierz <b>STL/3MF</b>.</li>
        </ol>
      )}
    </div>
  );
}

/** Right panel; on a phone its two halves live in separate tabs of the bottom sheet. */
export function Properties({ show = 'all' }: { show?: 'all' | 'list' | 'props' }) {
  const picked = useStore((s) => s.parts.find((p) => p.id === s.selectedId));
  // A magnet pocket or a label picked on the model belongs to its part: show that part.
  const part = useStore((s) => (picked && isBlock(picked.type) && !picked.wiz ? mainOf(s.parts, picked.body) : picked));
  const body = useStore((s) => {
    const gb = groupBody(s.selectedId);
    return gb !== null && s.parts.some((p) => p.body === gb) ? gb : null;
  });
  const empty = useStore((s) => !s.parts.length);
  // A body picked on the model shows the part it is known by.
  const main = useStore((s) => (body !== null ? mainOf(s.parts, body) : undefined));
  return (
    <aside className="properties">
      {show !== 'props' && <CheckPanel />}
      {show === 'list' && <Outliner />}
      {show === 'list' && empty && <p className="desc pad">Projekt jest pusty. Dodaj element w zakładce ➕ Dodaj albo użyj kreatora.</p>}
      {show === 'list' ? null : part ? <PartProperties key={part.id} part={part} /> : main ? <PartProperties key={main.id} part={main} /> : empty ? <Welcome /> : <p className="desc pad">Kliknij element w modelu albo na liście, żeby zmienić jego wymiary.</p>}
    </aside>
  );
}
