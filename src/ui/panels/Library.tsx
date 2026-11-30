/** Left panel: ready projects and technical parts, with search, families and the model card on hover. */
import { Fragment, useEffect, useRef, useState } from 'react';
import { CatIcon, ReadyIcon, StateIcon, WizardIcon } from '../KindIcons';
import { DEFS } from '../../catalog';
import { useStore } from '../../store';
import { loadBed } from '../../model/bed';
import { FIG_MODELS, FIG_ORDER, XMAS_ORDER } from '../../parts/figurine';
import { Icon } from '../Icon';
import { FAMILIES, type Family } from '../../families';
import { PROJECT_ITEMS, USE_CATS, itemsIn, type ProjectItem } from '../../projects';
import { cardInfo, fmtMin, type CardInfo } from '../modelCard';
import { runProjectItem } from '../runItem';
import { withLoading } from '../loading';
import { GEAR_PAIR, isBlock, TECH_GROUPS } from '../../simple';
import { word } from '../../lib/format';
import { KEYS, readText, writeText, removeKey, readJSON, writeJSON } from '../../lib/storage';

const XMAS_ICON: Record<string, string> = { etykieta: 'xmasLabel', czubek: 'xmasTopper', foremka: 'xmasCutter', taca: 'xmasTray' };

type LibMode = 'projects' | 'parts';

/** Floating card next to a project tile: picture, size, filament, time and whether it fits the bed. */
function ModelCard({ item, top, left }: { item: ProjectItem; top: number; left: number }) {
  const [info, setInfo] = useState<CardInfo | null | undefined>(undefined);
  useEffect(() => {
    setInfo(undefined);
    if (item.kind === 'wizard' || item.kind === 'figurines') return setInfo(null);
    // Built after the card is on screen (a heavy model takes a moment).
    const t = window.setTimeout(() => setInfo(cardInfo(item)), 30);
    return () => window.clearTimeout(t);
  }, [item]);
  const bed = loadBed();
  const fits = info ? (() => {
    const a = [...info.size].sort((x, y) => x - y), b = [...bed].sort((x, y) => x - y);
    return a.every((v, i) => v <= b[i]);
  })() : true;
  return (
    <div className="model-card" style={{ top, left }} role="tooltip">
      <div className="mc-pic">{info ? <img src={info.thumb} alt="" /> : info === undefined ? <span className="mc-wait">…</span> : <Icon type={item.icon} hole={false} />}</div>
      <b>{item.label}</b>
      <p>{item.desc}</p>
      {item.kind === 'wizard' && <p className="mc-meta">Kreator krok po kroku: wymiary podasz w kolejnych krokach, na końcu zobaczysz filament i czas.</p>}
      {item.kind === 'figurines' && <p className="mc-meta">Osobna zakładka Figurki.</p>}
      {info && (
        <>
          <p className="mc-meta">
            {info.size.map((v) => Math.round(v)).join(' × ')} mm{info.parts > 1 ? ` · ${info.parts} części` : ''}
            <br />
            ok. {Math.max(1, Math.round(info.grams))} g PLA · ok. {fmtMin(info.minutes)}
          </p>
          <p className={fits ? 'mc-fit ok' : 'mc-fit no'}>{fits ? <><StateIcon id="ok" /> Mieści się na stole {bed[0]} × {bed[1]} mm</> : <><StateIcon id="warn" /> Większe niż stół {bed[0]} × {bed[1]} × {bed[2]} mm: zmniejsz albo podziel („Podziel na części”)</>}</p>
          <p className="mc-note">Dla wymiarów domyślnych; po wstawieniu zmienisz je w panelu po prawej.</p>
        </>
      )}
    </div>
  );
}

export function Library() {
  const add = useStore((s) => s.add);
  const addFigurine = useStore((s) => s.addFigurine);
  const tab = useStore((s) => s.tab);
  const startNew = useStore((s) => s.startNew);
  const matingGear = useStore((s) => s.matingGear);
  /** A new project from one ready-made part; gears come with their mating partner. */
  const startWith = (type: string) =>
    withLoading(() => {
      startNew();
      const id = add(type);
      if (GEAR_PAIR[type]) matingGear(id, GEAR_PAIR[type]);
    });
  const [open, setOpen] = useState<string | null>('box');
  const [q, setQ] = useState('');
  const [card, setCard] = useState<{ item: ProjectItem; top: number; left: number } | null>(null);
  const cardTimer = useRef<number | undefined>(undefined);
  const showCard = (item: ProjectItem, el: HTMLElement) => {
    window.clearTimeout(cardTimer.current);
    const r = el.getBoundingClientRect(), lib = el.closest('.library')?.getBoundingClientRect();
    // A short pause, so sweeping the mouse over the list does not build every model.
    cardTimer.current = window.setTimeout(() => setCard({ item, top: Math.max(8, Math.min(r.top - 20, window.innerHeight - 410)), left: (lib?.right ?? r.right) + 8 }), 350);
  };
  const hideCard = () => {
    window.clearTimeout(cardTimer.current);
    setCard(null);
  };
  const [mode, setModeState] = useState<LibMode>(() => (readText(KEYS.libraryMode) === 'parts' ? 'parts' : 'projects'));
  const setMode = (m: LibMode) => {
    setModeState(m);
    writeText(KEYS.libraryMode, m);
  };
  const addVariant = useStore((s) => s.addVariant);
  const startVariant = (f: Family, v: Family['variants'][number]) =>
    withLoading(() => {
      startNew();
      addVariant(f, v, 'M');
    });
  const [closed, setClosed] = useState<Set<string>>(() => {
    try {
      return new Set(readJSON<string[]>(KEYS.closedCategories, []));
    } catch {
      return new Set();
    }
  });
  const toggleCat = (id: string) => {
    const next = new Set(closed);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setClosed(next);
    writeJSON(KEYS.closedCategories, [...next]);
  };
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = 0;
  }, [tab, mode]);
  const query = norm(q.trim());
  const hit = (...texts: string[]) => !query || texts.some((t) => norm(t).includes(query));
  const figs = tab === 'fig' ? FIG_ORDER.filter((id) => hit(FIG_MODELS[id].n)) : [];
  const xmas = tab === 'fig' ? XMAS_ORDER.filter((id) => hit(FIG_MODELS[id].n, 'święta', 'boże narodzenie', 'christmas', 'taca', 'tray')) : [];
  // Ready-made technical parts only: bare blocks and features are gone (see simple.ts).
  const sections = tab !== 'tech' ? [] : TECH_GROUPS.map((g) => {
    const fams = g.fams
      .map((id) => FAMILIES.find((f) => f.id === id)!)
      .map((f) => ({ f, only: f.variants.filter((v) => !isBlock(v.type) && hit(f.label, v.label)) }))
      .filter((x) => x.only.length);
    const tiles = g.types.map((t) => DEFS[t]).filter((d) => d && hit(d.label));
    return { g, fams, tiles };
  });
  // Projects: by use (only the technical tab); while searching, every match once.
  const projectsOn = tab === 'tech' && (mode === 'projects' || !!query);
  const partsOn = tab === 'tech' && (mode === 'parts' || !!query);
  // Wizards have their own place above Projekty / Części; the project lists hold ready-made things only.
  const wizItems = tab === 'tech' ? PROJECT_ITEMS.filter((i) => i.kind === 'wizard' && (!query || hit(i.label, i.desc))) : [];
  const projHits = projectsOn && query ? PROJECT_ITEMS.filter((i) => i.kind !== 'wizard' && hit(i.label, i.desc, ...i.tags.map((t) => USE_CATS.find((c) => c.id === t)!.label))) : [];
  const nothing = !!query && !figs.length && !xmas.length && !projHits.length && !wizItems.length && (!partsOn || sections.every((x) => !x.fams.length && !x.tiles.length));
  // Main part groups start open; project categories start shut (the set lists the ones flipped).
  const shown = (id: string) => !!query || (id.startsWith('proj:') ? closed.has(id) : !closed.has(id));
  const runItem = runProjectItem;
  const itemTile = (i: ProjectItem, key: string, badge = true) => (
    <button key={key} className={i.kind === 'wizard' ? 'tile project by-wizard' : 'tile project'} onMouseEnter={(e) => showCard(i, e.currentTarget)} onMouseLeave={hideCard} onFocus={(e) => showCard(i, e.currentTarget)} onBlur={hideCard} onClick={() => { hideCard(); runItem(i); }}>
      <Icon type={i.icon} hole={false} />
      <span>{i.label}</span>
      {badge && i.kind === 'wizard' && <span className="badge" title="Kreator"><WizardIcon size={11} /></span>}
    </button>
  );
  const groups = sections.filter((x) => x.fams.length || x.tiles.length);
  const sectionBody = ({ g, fams, tiles }: (typeof sections)[number]) => (
    <Fragment key={g.id}>
      {fams.map(({ f, only }) => (
        <FamilyTile key={f.id} family={f} only={only.length < f.variants.length ? only : undefined} open={!!query || open === f.id} onToggle={() => setOpen(open === f.id ? null : f.id)} onPick={(v) => startVariant(f, v)} />
      ))}
      {tiles.map((d) => (
        <button key={d.type} className="tile" title={`${d.label}: ${d.description}`} onClick={() => startWith(d.type)}>
          <Icon type={d.type} hole={false} />
          <span>{d.label}</span>
        </button>
      ))}
    </Fragment>
  );
  /** A main category: a tile with its icon, name and number of elements, opening smoothly. */
  const category = (id: string, label: string, icon: string | React.ReactNode, count: number, groups: number, body: React.ReactNode) => {
    const isOpen = shown(id);
    return (
      <section key={id} className="cat">
        <button
          className={isOpen ? 'cat-tile open' : 'cat-tile'}
          onClick={() => toggleCat(id)}
          aria-expanded={isOpen}
          title={`${label}: ${count} ${elements(count)}${groups > 1 && groups !== count ? ` w ${groups} grupach` : ''}. Kliknij, żeby ${isOpen ? 'zwinąć' : 'rozwinąć'}.`}
        >
          {typeof icon === 'string' ? <Icon type={icon} hole={false} /> : icon}
          <span className="cat-name">{label}</span>
          <span className="count">{count}</span>
          <span className="chev"><StateIcon id="expand" size={12} /></span>
        </button>
        <Expand open={isOpen}>
          <div className="grid cat-grid">{body}</div>
        </Expand>
      </section>
    );
  };
  return (
    <aside className="library" ref={ref}>
      <input className="lib-search" placeholder={tab === 'tech' ? 'Szukaj projektu albo części…' : 'Szukaj elementu…'} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setQ('')} />
      {wizItems.length > 0 &&
        category(
          'proj:wizards',
          'Kreatory',
          <span className="cat-ico"><WizardIcon size={22} /></span>,
          wizItems.length,
          wizItems.length,
          wizItems.map((i) => itemTile(i, `wiz:${i.label}`, false)),
        )}
      {wizItems.length > 0 && tab === 'tech' && <div className="lib-sep" role="separator" />}
      {tab === 'tech' && (
        <div className="lib-mode" role="tablist">
          <button role="tab" aria-selected={mode === 'projects'} className={mode === 'projects' ? 'on' : ''} onClick={() => setMode('projects')} title="Gotowe rzeczy według miejsca: dom, kuchnia, ogród, warsztat…">
            <ReadyIcon size={14} /> Projekty
          </button>
          <button role="tab" aria-selected={mode === 'parts'} className={mode === 'parts' ? 'on' : ''} onClick={() => setMode('parts')} title="Części techniczne: pojemniki, listwy i łączniki, śruby, zawiasy, zębatki, sprężyny, uszczelki">
            Części
          </button>
        </div>
      )}

      {figs.length > 0 &&
        category(
          'figs',
          'Żebrowana kolekcja',
          'figurine',
          figs.length,
          figs.length,
          figs.map((id) => (
            <button key={id} className="tile fig" title={FIG_MODELS[id].desc} onClick={() => withLoading(() => (startNew(), addFigurine(id)))}>
              <Icon type="figurine" hole={false} />
              <span>{FIG_MODELS[id].n}</span>
            </button>
          )),
        )}
      {xmas.length > 0 &&
        category(
          'xmas',
          'Święta: etykieta, czubek, foremki, taca',
          'xmasTopper',
          xmas.length,
          xmas.length,
          xmas.map((id) => (
            <button key={id} className="tile fig" title={FIG_MODELS[id].desc} onClick={() => withLoading(() => (startNew(), addFigurine(id)))}>
              <Icon type={XMAS_ICON[id] ?? 'figurine'} hole={false} />
              <span>{FIG_MODELS[id].n}</span>
            </button>
          )),
        )}
      {projectsOn && query && projHits.length > 0 && category('proj:search', 'Projekty', projHits[0].icon, projHits.length, projHits.length, projHits.map((i) => itemTile(i, i.label)))}
      {projectsOn &&
        !query &&
        USE_CATS.map((c) => {
          const items = itemsIn(c.id).filter((i) => i.kind !== 'wizard');
          if (!items.length) return null;
          return category(`proj:${c.id}`, c.label, <CatIcon id={c.id} size={24} />, items.length, items.length, items.map((i) => itemTile(i, `${c.id}:${i.label}`)));
        })}
      {partsOn && tab === 'tech' && query && <div className="lib-head">Części</div>}
      {partsOn &&
        groups.map((x) =>
          category(
            `${tab}:t:${x.g.id}`,
            x.g.label,
            x.fams[0]?.f.icon ?? x.tiles[0].type,
            x.fams.reduce((n, f) => n + f.only.length, 0) + x.tiles.length,
            x.fams.length + x.tiles.length,
            sectionBody(x),
          ),
        )}
      {card && <ModelCard item={card.item} top={card.top} left={card.left} />}
      {nothing && <p className="lib-empty">Nic nie pasuje do „{q}”.</p>}
      <LibraryResize />
    </aside>
  );
}

const elements = (n: number) => word(n, 'element', 'elementy', 'elementów');

/** Content that slides open and shut (the grid row grows from 0 to its natural height). */
function Expand({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <div className={open ? 'expand open' : 'expand'} inert={!open}>
      <div className="expand-in">{children}</div>
    </div>
  );
}

const setLibWidth = (w: number) => document.documentElement.style.setProperty('--lib-w', `${w}px`);
{
  const w = Number(readText(KEYS.libraryWidth));
  if (w >= 200 && w <= 440) setLibWidth(w);
}

/** Drag the library's right edge to make it wider or narrower (double click: back to default). */
function LibraryResize() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const top = () => ref.current && document.documentElement.style.setProperty('--lib-top', `${ref.current.parentElement!.getBoundingClientRect().top}px`);
    top();
    window.addEventListener('resize', top);
    return () => window.removeEventListener('resize', top);
  }, []);
  const start = (e: React.PointerEvent) => {
    e.preventDefault();
    const lib = (e.currentTarget as HTMLElement).parentElement!;
    const x0 = e.clientX, w0 = lib.getBoundingClientRect().width;
    let w = w0;
    const move = (ev: PointerEvent) => {
      w = Math.round(Math.min(440, Math.max(200, w0 + ev.clientX - x0)));
      setLibWidth(w);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('resizing');
      writeText(KEYS.libraryWidth, String(w));
    };
    document.body.classList.add('resizing');
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const reset = () => {
    document.documentElement.style.removeProperty('--lib-w');
    removeKey(KEYS.libraryWidth);
  };
  return <div ref={ref} className="lib-resize" onPointerDown={start} onDoubleClick={reset} title="Przeciągnij, żeby poszerzyć panel (dwuklik: domyślna szerokość)" />;
}

/** Lower case without Polish diacritics, for the library search. */
const norm = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l');

/** A family of ready elements: a click on the tile opens its variants; a click on a variant starts a new project from it. */
function FamilyTile({ family, open, onToggle, only, onPick }: { family: Family; open: boolean; onToggle: () => void; only?: Family['variants']; onPick: (v: Family['variants'][number]) => void }) {
  return (
    <>
      <div className={open ? 'tile family open' : 'tile family'}>
        <button className="fam-main" title={open ? 'Zwiń' : `${family.label}: pokaż ${family.variants.length} odmian`} onClick={onToggle} aria-expanded={open}>
          <Icon type={family.icon} hole={false} />
          <span>{family.label}</span>
        </button>
        <button className="fam-more" onClick={onToggle} aria-expanded={open} title={open ? 'Zwiń' : `Pokaż ${family.variants.length} odmian`}>
          <span className="count">{(only ?? family.variants).length}</span>
          <span className="chev"><StateIcon id="expand" size={12} /></span>
        </button>
      </div>
      <Expand open={open}>
        <div className="variants">
          {(only ?? family.variants).map((v) => (
            <button key={v.label} className="variant pick" title={`${v.label}: ${v.hint ?? DEFS[v.type].description}`} onClick={() => onPick(v)}>
              <span className="vname">
                <Icon type={v.type} hole={false} />
                <span>{v.label}</span>
              </span>
              <span className="chip main">+</span>
            </button>
          ))}
        </div>
      </Expand>
    </>
  );
}
