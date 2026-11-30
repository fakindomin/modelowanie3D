import { useEffect, useRef, useState } from 'react';
import { Viewport } from './scene/Viewport';
import { LogoMark, ToolIcon } from './ui/KindIcons';
import { Outliner, Properties } from './ui/Panels';
import { Library } from './ui/panels/Library';
import { PrinterPicker } from './ui/panels/PrinterPicker';
import { WIZARDS } from './wizards';
import { mainOf } from './simple';
import { MeasurePanel } from './ui/MeasurePanel';
import { WizardDialog } from './ui/WizardDialog';
import { Manual } from './ui/Manual';
import { useStore } from './store';
import { DEFS } from './catalog';
import type { Tab } from './types';
import { MobileApp } from './ui/Mobile';
import { useMobile } from './ui/useMobile';
import { useProjectActions } from './ui/projectActions';
import { CornerSuggest } from './ui/CornerSuggest';
import { ReviewBar, useReview } from './ui/Review';
import { LoadingSpinner, MotionBar, ZoneTip } from './ui/MotionBar';


const REVIEW_ON = typeof location !== 'undefined' && /przeglad/.test(location.search + location.hash);

function Toolbar() {
  const st = useStore();
  const review = useReview();
  const act = useProjectActions();

  return (
    <header className="toolbar">
      <a className="brand" href="#start" title="Strona startowa: gotowe projekty i kreatory">
        <LogoMark className="logo" /> <span className="brand-name">Modelowanie 3D</span>
      </a>
      <div className="tabs" role="tablist">
        {(['tech', 'fig'] as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={st.tab === t} className={st.tab === t ? 'on' : ''} onClick={() => st.setTab(t)}>
            {t === 'tech' ? 'Techniczne' : 'Figurki'}
          </button>
        ))}
      </div>
      <span className="sep" />
      <div className="group">
        <button onClick={st.undo} disabled={!st.past.length} title="Cofnij (Ctrl+Z)" aria-label="Cofnij"><ToolIcon id="undo" /></button>
        <button onClick={st.redo} disabled={!st.future.length} title="Ponów (Ctrl+Y)" aria-label="Ponów"><ToolIcon id="redo" /></button>
      </div>
      <span className="sep" />
      <FileMenu act={act} />
      <div className="group right">
        <PrinterPicker />
        {/* Model review (internal): opened with ?przeglad in the address. */}
        {REVIEW_ON && (
          <button className={review.open ? 'toggle on' : 'toggle'} onClick={() => review.setOpen(!review.open)} title="Przegląd: wszystkie elementy po kolei, każdy z 3MF do slicera i oceną OK / do zmiany z uwagą">
            🔍 Przegląd
          </button>
        )}
        <button onClick={() => st.runCheck()} title="Szuka nachodzących brył, za cienkich ścianek i otworów, które nic nie wycinają"><ToolIcon id="check" /> Sprawdź model</button>
        <button onClick={act.manual} title="Co wydrukować, co kupić, co do czego pasuje i jak złożyć. Do wydruku albo PDF">
          <ToolIcon id="manual" /> Instrukcja
        </button>
        <ExportMenu onGo={act.exportAs} />
      </div>
    </header>
  );
}

/** Closes a drop-down on a click elsewhere or Esc. */
function useDismiss(open: boolean, close: () => void) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) close();
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('pointerdown', out);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointerdown', out);
      window.removeEventListener('keydown', key);
    };
  }, [open, close]);
  return box;
}

/** „Plik ▾”: Nowy, Otwórz, Zapisz. */
function FileMenu({ act }: { act: ReturnType<typeof useProjectActions> }) {
  const [open, setOpen] = useState(false);
  const box = useDismiss(open, () => setOpen(false));
  const run = (f: () => void) => () => {
    setOpen(false);
    f();
  };
  return (
    <div className="drop" ref={box}>
      <button className={open ? 'toggle on' : 'toggle'} onClick={() => setOpen(!open)} aria-expanded={open}>
        Plik <span className="caret">▾</span>
      </button>
      {open && (
        <div className="drop-pop" role="menu">
          <button role="menuitem" onClick={run(act.fresh)}><ToolIcon id="new" /> Nowy</button>
          <button role="menuitem" onClick={run(act.open)} title="Otwiera zapisany projekt (.json)"><ToolIcon id="open" /> Otwórz</button>
          <button role="menuitem" onClick={run(act.save)}><ToolIcon id="save" /> Zapisz</button>
        </div>
      )}
      {act.input}
    </div>
  );
}

/** Tools for looking at the model, as a column of icons on the view's left edge (name on hover). */
function ViewTools() {
  const st = useStore();
  const tools: { id: Parameters<typeof ToolIcon>[0]['id']; label: string; on?: boolean; go: () => void; tip: string }[] = [
    { id: 'fit', label: 'Całość', go: st.fit, tip: 'Pokaż cały model (F)' },
    { id: 'layout', label: 'Ułóż', go: st.layoutOnBed, tip: 'Obraca każdą bryłę tak, żeby potrzebowała jak najmniej podpór, i rozkłada je obok siebie na stole' },
    { id: 'measure', label: 'Wymiary', on: st.measure, go: () => st.setMeasure(!st.measure), tip: 'Najedź na ściankę lub krawędź, żeby zobaczyć jej wymiary; kliknij dwa elementy, żeby zmierzyć odległość (W)' },
    { id: 'section', label: 'Przekrój', on: st.section, go: () => st.setSection(!st.section), tip: 'Ucina przednią połowę zaznaczonej części, żeby zobaczyć wnętrze. Tylko widok, wydruk się nie zmienia.' },
    { id: 'preview', label: 'Podgląd', on: st.preview, go: () => st.setPreview(!st.preview), tip: 'Podgląd wydruku: wynik po wycięciu otworów i sklejeniu brył' },
  ];
  return (
    <div className="view-tools" onPointerDown={(e) => e.stopPropagation()}>
      {tools.map((t) => (
        <button key={t.id} className={t.on ? 'on' : ''} onClick={t.go} aria-label={t.label} aria-pressed={t.on}>
          <ToolIcon id={t.id} size={18} />
          <span className="vt-tip">
            <b>{t.label}</b> {t.tip}
          </span>
        </button>
      ))}
    </div>
  );
}

/** Eksport STL / 3MF: a menu with the parts to print (each can be left out), then the download. */
function ExportMenu({ onGo }: { onGo: (fmt: 'stl' | '3mf') => void }) {
  const [open, setOpen] = useState(false);
  const [fmt, setFmt] = useState<'stl' | '3mf'>('stl');
  const box = useDismiss(open, () => setOpen(false));
  const label = (f: 'stl' | '3mf') => (f === 'stl' ? 'STL' : '3MF');
  return (
    <div className="export-menu" ref={box}>
      <button className="primary" onClick={() => setOpen(!open)} aria-expanded={open}>
        <ToolIcon id="export" /> Eksport <span className="caret">▾</span>
      </button>
      {open && (
        <div className="export-pop" role="dialog" aria-label="Eksport">
          <div className="export-fmt" role="radiogroup" aria-label="Format pliku">
            {(['stl', '3mf'] as const).map((f) => (
              <button key={f} role="radio" aria-checked={fmt === f} className={fmt === f ? 'on' : ''} onClick={() => setFmt(f)}>
                {label(f)}
              </button>
            ))}
          </div>
          <Outliner />
          <div className="row end">
            <button className="small" onClick={() => setOpen(false)}>
              Anuluj
            </button>
            <button
              className="primary"
              onClick={() => {
                onGo(fmt);
                setOpen(false);
              }}
            >
              Pobierz {label(fmt)}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Name of the model above the view: the wizard it came from, or the kind of its main part. */
function ModelTitle() {
  const name = useStore((s) => {
    const w = s.parts.find((p) => p.wiz)?.wiz;
    if (w && WIZARDS[w.w]) return WIZARDS[w.w].label;
    const bodies = [...new Set(s.parts.filter((p) => !p.hole).map((p) => p.body))];
    if (!bodies.length) return null;
    const main = mainOf(s.parts, bodies[0]);
    return main ? (DEFS[main.type]?.label ?? main.name) : null;
  });
  if (!name) return null;
  return <div className="model-title">{name}</div>;
}

/** Mouse and keyboard hints behind a small "?" in the corner of the scene. */
function Help() {
  const [open, setOpen] = useState(false);
  return (
    <div className={open ? 'help open' : 'help'} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button className="help-btn" onClick={() => setOpen(!open)} aria-label="Podpowiedzi">
        ?
      </button>
      {open && (
        <div className="help-pop">
          <ul>
            <li><b>Chwyć kropkę</b> na ściance modelu i przeciągnij: zmienia ten wymiar (co 1 mm, z <b>Shift</b> co 0,1 mm, <b>Esc</b> anuluje)</li>
            <li><b>Kliknij kropkę</b>: wpisz dokładną wartość</li>
            <li><b>Dwuklik w ściankę</b>: faktura, napis i magnesy na tej ściance (panel po prawej)</li>
            <li><b>Tło</b>: obrót widoku · <b>prawy przycisk</b>: przesuń widok · <b>kółko</b>: zoom</li>
            <li><b>F</b>: widok całości · <b>W</b>: pomiar · <b>Ctrl+Z / Ctrl+Y</b>: cofnij, ponów</li>
          </ul>
        </div>
      )}
    </div>
  );
}

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA') return;
      const st = useStore.getState();
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.shiftKey ? st.redo() : st.undo();
      } else if (ctrl && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        st.redo();
      } else if (e.key.toLowerCase() === 'f' && !ctrl) {
        st.fit();
      } else if (e.key.toLowerCase() === 'w' && !ctrl) {
        st.setMeasure(!st.measure);
      } else if (e.key === 'Escape') {
        if (st.measure) {
          if (st.pins.length) st.clearPins();
          else st.setMeasure(false);
        } else st.select(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

export function App() {
  useShortcuts();
  useEffect(() => {
    // Frame whatever was restored from the last session.
    const t = setTimeout(() => useStore.getState().fit(), 50);
    return () => clearTimeout(t);
  }, []);
  const toast = useStore((s) => s.toast);
  const mobile = useMobile();
  if (mobile) return <MobileApp />;
  return (
    <div className="app">
      <Toolbar />
      <Library />
      <main className="viewport">
        <Viewport />
        <ModelTitle />
        <ViewTools />
        <Help />
        {toast && <div className="toast">{toast}</div>}
        <MeasurePanel />
        <CornerSuggest />
        <ReviewBar />
        <MotionBar />
        <ZoneTip />
        <LoadingSpinner />
      </main>
      <Properties />
      <WizardDialog />
      <Manual />
    </div>
  );
}
