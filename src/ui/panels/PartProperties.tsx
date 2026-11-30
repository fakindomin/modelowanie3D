/** Right panel of one part: its sizes in groups, options and notes. */
import { useEffect, useRef, useState } from 'react';
import { OptIcon, StateIcon, WizardIcon } from '../KindIcons';
import { DEFS, paramsOf, type ParamDef } from '../../catalog';
import { opOff, type Op } from '../ops';
import { useStore } from '../../store';
import { WIZARDS } from '../../wizards';
import { FIG_MODELS } from '../../parts/figurine';
import { Part } from '../../types';
import { texturesOf } from '../../geom/parts';
import { INFO, Info } from '../Info';
import { groupFields, shortLabel, type FieldGroup } from '../paramGroups';
import { motionsOf, rigFor, setMotion, useMotion } from '../motion';
import { pickGroup } from '../pickGroup';
import { KEYS, readText, writeText, readJSON, writeJSON } from '../../lib/storage';
import { NumberInput, ParamField } from './fields';
import { Helpers, ConnectorWalls, MagnetTool, TextureTool, FaceSection, FaceMagnetTool, DividerEditor, EndsSection, InfillTool } from './tools';

/** Rarely changed fields (gaps, thread fit, per-arm ends…) go under "Więcej wymiarów". */
const MORE_KEYS = new Set(['luz', 'fit', 'fw', 'chamfer']);

const isMore = (p: ParamDef) => !!p.more || MORE_KEYS.has(p.key) || /^e\d$/.test(p.key);

const PATTERN_LABEL = { linear: 'w rzędzie', circle: 'po okręgu', sym: 'symetryczny' } as const;

function Section({ title, children, open = false, info }: { title: React.ReactNode; children: React.ReactNode; open?: boolean; info?: string }) {
  return (
    <details className="section" open={open}>
      <summary>
        {title} {info && <Info text={info} />}
      </summary>
      {children}
    </details>
  );
}

/** An operation's section; left out when the operation makes no sense for the element (see ops.ts). */
function OpSection({ part, op, title, info, open, children }: { part: Part; op: Op; title: React.ReactNode; info?: string; open?: boolean; children?: React.ReactNode }) {
  if (opOff(part, op)) return null;
  return (
    <Section title={title} open={open} info={info}>
      {children}
    </Section>
  );
}

export function PartProperties({ part }: { part: Part }) {
  const st = useStore();
  const def = DEFS[part.type];
  const linked = part.link ? st.parts.filter((p) => p.link === part.link && p.id !== part.id && (!part.rigid || p.rigid !== part.rigid)).length : 0;
  const patterned = part.pattern ? st.parts.filter((p) => p.pattern?.id === part.pattern!.id && p.id !== part.id).length : 0;
  const pieces = part.rigid ? st.parts.filter((p) => p.rigid === part.rigid).length : 1;
  const [height, setHeight] = useState(150);
  // Moving elements (lid, drawers) are shown with the bar under the model, not as sizes.
  const moving = new Set(motionsOf(part).map((m) => m.key));
  const fields = paramsOf(def, part.params).filter((p) => (!p.show || p.show(part.params)) && !moving.has(p.key));
  const ends = fields.filter((p) => p.end && p.type === 'select');
  const main = fields.filter((p) => !p.end && !isMore(p));
  const more = fields.filter((p) => !p.end && isMore(p));
  const groups = groupFields(fields.filter((p) => !p.end));
  const field = (p: ParamDef, sub?: string | null) => (
    <div key={p.key}>
      {!groups && p.group && <h5>{p.group}</h5>}
      <ParamField
        def={groups ? { ...p, label: shortLabel(p.label, sub ?? null) } : p}
        value={part.params[p.key]}
        onChange={(v) => st.update(part.id, { params: { ...part.params, [p.key]: v } })}
        onStart={() => st.beginGesture()}
        onLive={(v) => {
          const cur = useStore.getState().parts.find((x) => x.id === part.id);
          if (cur) st.updateLive(part.id, { params: { ...cur.params, [p.key]: v } });
        }}
      />
    </div>
  );
  // Extra sizes open by default; folding them is remembered for all parts.
  const [moreOpen, setMoreOpenState] = useState(() => readText(KEYS.moreDims) !== 'closed');
  const setMoreOpen = (v: boolean) => {
    setMoreOpenState(v);
    writeText(KEYS.moreDims, v ? 'open' : 'closed');
  };
  const wiz = part.wiz && WIZARDS[part.wiz.w];
  const status = [];
  if (part.locked)
    status.push(
      <div key="lock" className="linkbar">
        <OptIcon id="lock" /> Zablokowany: nie przesuniesz go ani nie usuniesz.
        <button className="small" onClick={() => st.setFlags([part.id], { locked: false })}>
          Odblokuj
        </button>
      </div>,
    );
  if (linked > 0 || patterned > 0)
    status.push(
      <div key="link" className="linkbar">
        <OptIcon id="copies" size={14} /> {linked > 0 ? `Powiązany z ${linked} ${linked === 1 ? 'kopią' : 'kopiami'}: zmiana wymiarów zmienia wszystkie.` : ''}
        {patterned > 0 && ` Szyk (${PATTERN_LABEL[part.pattern!.kind]}): przesuń ten element, a ${patterned === 1 ? 'druga kopia przesunie się' : `${patterned} pozostałe przesuną się`} ${part.pattern!.kind === 'linear' ? 'razem z nim' : 'symetrycznie'}.`}
        <button className="small" onClick={() => st.unlink(part.id)}>
          Odłącz
        </button>
      </div>,
    );
  if (pieces > 1) status.push(<div key="set" className="linkbar"><OptIcon id="link" size={14} /> Część zestawu ({pieces} elementy): przesuwają się razem, a zmiana wymiarów dotyczy wszystkich.</div>);
  if (wiz) status.push(<div key="wiz" className="linkbar"><WizardIcon size={14} /> Z kreatora „{wiz.label}”{part.wiz!.role ? `, część ${part.wiz!.role}` : ''}.</div>);
  def.notes?.(part.params).forEach((n, i) =>
    status.push(
      <div key={`note${i}`} className={n.level === 'ok' ? 'linkbar' : 'warn-line'}>
        <StateIcon id={n.level === 'ok' ? 'ok' : 'warn'} /> {n.text}
      </div>,
    ),
  );

  return (
    <div className="props">
      <FaceSection part={part} />
      <Helpers part={part} />

      <h4>
        Wymiary <Info text={INFO.dims} />
      </h4>
      {groups && <DimGroups part={part} groups={groups} field={field} />}
      {!groups && main.map((p) => field(p))}
      {!groups && more.length > 0 && (
        <details className="more-dims" open={moreOpen} onToggle={(e) => setMoreOpen((e.currentTarget as HTMLDetailsElement).open)}>
          <summary>
            Wymiary dodatkowe <Info text={INFO.moreDims} />
          </summary>
          {more.map((p) => field(p))}
        </details>
      )}
      {ends.length > 0 && <EndsSection part={part} fields={ends} />}
      {!part.hole && (
        <label className="field">
          <span><OptIcon id="color" /> Kolor</span>
          <input type="color" value={part.color} onChange={(e) => st.update(part.id, { color: e.target.value })} />
        </label>
      )}
      {part.type === 'figurine' && FIG_MODELS[String(part.params.model)]?.tune && (
        <div className="row">
          <NumberInput value={height} min={30} max={300} unit="mm" onChange={setHeight} />
          <button className="small" onClick={() => st.fitFigurine(part.id, height)} title="Dobiera suwak wysokości tak, by cała figurka miała podaną wysokość">
            Całość na {height} mm
          </button>
        </div>
      )}
      {(part.type === 'box' || part.type === 'drawer') && (
        <Section title={<><OptIcon id="div" /> Układ przegródek</>} info={INFO.dividers} open={typeof part.params.div === 'string' && part.params.div.length > 0}>
          <DividerEditor part={part} />
        </Section>
      )}
      {part.type === 'connector' && <ConnectorWalls part={part} />}

      {/* The same operations in the same order; the ones that make no sense for the element are left out. */}
      <OpSection part={part} op="magnets" title={<><OptIcon id="mag" /> Miejsca na magnesy</>} info={INFO.magnets}>
        {part.type === 'box' || part.type === 'lid' ? <MagnetTool target={part.id} body={part.body} /> : <FaceMagnetTool part={part} />}
      </OpSection>
      <OpSection part={part} op="infill" title={<><OptIcon id="infill" /> Wypełnienie (ażur)</>} open={st.parts.some((p) => p.body === part.body && p.infill)} info={INFO.infill}>
        <InfillTool body={part.body} prefer={part.id} />
      </OpSection>
      <OpSection part={part} op="texture" title={<><OptIcon id="tex" /> Faktura powierzchni</>} open={texturesOf(part).length > 0} info={INFO.texture}>
        <TextureTool part={part} />
      </OpSection>
      {status.length > 0 && (
        <details className="desc-bar">
          <summary>Opis</summary>
          <div className="statusbar">{status}</div>
        </details>
      )}

    </div>
  );
}

const focusDone = { n: 0 };

/**
 * The sizes of a model in named, foldable groups: one group open at a time (opening another closes it), remembered per
 * model. A click on a place of the model (a drawer, the grinder socket) opens its group and shows it.
 */
function DimGroups({ part, groups, field }: { part: Part; groups: FieldGroup[]; field: (p: ParamDef, sub?: string | null) => React.ReactNode }) {
  const type = part.type;
  const read = () => readJSON<Record<string, string | null>>(KEYS.dimOpen, {});
  const [openMap, setOpenMap] = useState<Record<string, string | null>>(read);
  const open = type in openMap ? openMap[type] : (groups[0]?.name ?? null);
  const setOpen = (name: string | null) => {
    const next = { ...openMap, [type]: name };
    setOpenMap(next);
    writeJSON(KEYS.dimOpen, next);
  };
  // Named sub-groups (Młynek, Bibułki…) fold too: closed at first, one open at a time inside their group.
  const [openSub, setOpenSubMap] = useState<Record<string, string | null>>({});
  const setOpenSub = (group: string, sub: string | null) => setOpenSubMap((m) => ({ ...m, [`${type}/${group}`]: sub }));
  const subOpen = (group: string, sub: string) => openSub[`${type}/${group}`] === sub;
  const focus = useMotion((s) => s.focus);
  const [lit, setLit] = useState<{ g: string; s: string | null } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The click may also pick another piece, so the panel opens anew: the request waits until a panel takes it.
    if (!focus || focus.n === focusDone.n) return;
    focusDone.n = focus.n;
    const [top, sub = null] = focus.group.split('›').map((x) => x.trim());
    if (!groups.some((g) => g.name === top)) return;
    setOpen(top);
    if (sub) setOpenSub(top, sub);
    setLit({ g: top, s: sub });
    const t = setTimeout(() => setLit(null), 1600);
    requestAnimationFrame(() => {
      const el = root.current?.querySelector(sub ? `[data-sub="${CSS.escape(top + '/' + sub)}"]` : `[data-group="${CSS.escape(top)}"]`);
      el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
    return () => clearTimeout(t);
  }, [focus]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="dim-groups" ref={root}>
      {groups.map((g) => (
        <details key={g.name} data-group={g.name} className={lit?.g === g.name && !lit.s ? 'dim-group focus' : 'dim-group'} open={open === g.name}>
          <summary
            onClick={(e) => {
              e.preventDefault();
              setOpen(open === g.name ? null : g.name);
              if (open !== g.name) pickGroup(g.name);
              // Sizes of the inside: the lid slides out of the way so they can be seen.
              if (open !== g.name)
                for (const m of motionsOf(part)) if (m.reveals?.includes(g.name)) setMotion(rigFor(part, m), { [m.key]: 1 }, true);
            }}
          >
            {g.name} <span className="count">{g.count}</span>
          </summary>
          {g.subs.map((s) =>
            s.name ? (
              <details key={s.name} data-sub={`${g.name}/${s.name}`} className={lit?.g === g.name && lit.s === s.name ? 'dim-sub focus' : 'dim-sub'} open={subOpen(g.name, s.name)}>
                <summary
                  onClick={(e) => {
                    e.preventDefault();
                    setOpenSub(g.name, subOpen(g.name, s.name!) ? null : s.name);
                    if (!subOpen(g.name, s.name!)) pickGroup(`${g.name} › ${s.name}`);
                  }}
                >
                  {s.name} <span className="count">{s.fields.length}</span>
                </summary>
                {s.fields.map((p) => field(p, s.name))}
              </details>
            ) : (
              <div key="">{s.fields.map((p) => field(p, g.name))}</div>
            ),
          )}
        </details>
      ))}
    </div>
  );
}
