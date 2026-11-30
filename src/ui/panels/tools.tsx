/** Option tools of the right panel: magnets, texture, label, dividers, ends, lattice and the helpers of a part. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { OptIcon, type OptIconId, StateIcon } from '../KindIcons';
import { DEFS, MAGNETS, type ParamDef } from '../../catalog';
import { findLid, type FaceMagnetOptions, type MagnetOptions } from '../../geom/magnets';
import { opOff } from '../ops';
import { useStore } from '../../store';
import { isMerged } from '../../model/bodies';
import { WIZARDS } from '../../wizards';
import { DEFAULT_TEXTURE, FACE_LABELS, faceLabel, TEXTURE_LABELS } from '../../geom/texture';
import { DEFAULT_BEND } from '../../geom/bend';
import { DEFAULT_INFILL } from '../../geom/modify';
import { Infill, Part, PlainFace, Texture, TextureFace } from '../../types';
import { LATTICE_LABELS } from '../../geom/lattice';
import { buildBodies, texturesOf } from '../../geom/parts';
import { INFO, Info } from '../Info';
import { WALL_SIDES, sideOf, type WallSide } from '../../parts/connectors';
import { MIN_CELL, addInWidestGap, evenOut, layoutOf, layoutParams, moveLine, segmentsOf, toggleSegment, type DivLayout } from '../../geom/dividers';
import { fittingGeo } from '../../parts/couplings';
import { NumberInput } from './fields';

export function Helpers({ part }: { part: Part }) {
  const st = useStore();
  const b = (label: string, fn: () => void, info?: string, icon?: OptIconId) => (
    <div key={label} className="action-row">
      <button className="action" onClick={fn}>
        {icon && <OptIcon id={icon} />}
        {label}
      </button>
      {info && <Info text={info} />}
    </div>
  );
  const out = [];
  const wz = part.wiz && WIZARDS[part.wiz.w] ? part.wiz : undefined;
  if (wz) {
    out.push(b(`Edytuj w kreatorze „${WIZARDS[wz.w].label}”`, () => st.openWizard({ id: wz.w, values: wz.recipe?.values, run: wz.run }), INFO.wizard, 'wiz'));
    out.push(b('Instrukcja projektu', () => st.setManual(true), INFO.manual, 'manual'));
  }
  if (part.type === 'cabinet') out.push(b('+ Dodaj dopasowane szuflady', () => st.addDrawers(part.id), INFO.drawers));
  if (part.type === 'box') out.push(b('+ Dodaj pasującą pokrywkę', () => st.addLid(part.id), INFO.lid));
  if (part.type === 'box' && part.params.shape === 'round' && !part.params.screw) out.push(b('+ Gwint i zakręcana pokrywka z uszczelką', () => st.makeJar(part.id), INFO.jar));
  if (part.type === 'box' && part.params.shape === 'round' && part.params.screw && !st.parts.some((p) => p.type === 'gasket' && p.fitTo === part.id))
    out.push(b('+ Dodaj płaską uszczelkę', () => st.addGasket(part.id), INFO.jar));
  if (part.type === 'threadHole' || part.type === 'threadNut') out.push(b('+ Dodaj pasującą śrubę', () => st.matchingBolt(part.id), INFO.bolt));
  if (part.type === 'gear' || part.type === 'rack') out.push(b('+ Dodaj pasującą zębatkę', () => st.matingGear(part.id, 'gear'), INFO.mateGear));
  if (part.type === 'gear' && part.params.kind === 'spur') out.push(b('+ Dodaj listwę zębatą', () => st.matingGear(part.id, 'rack'), INFO.mateGear));
  if (part.type === 'bevelGear') out.push(b('+ Dodaj pasującą zębatkę stożkową', () => st.matingGear(part.id, 'bevel'), INFO.mateGear));
  if (part.type === 'worm') out.push(b('+ Dodaj ślimacznicę', () => st.matingGear(part.id, 'wheel'), INFO.mateGear));
  if (part.type === 'wormWheel') out.push(b('+ Dodaj ślimak', () => st.matingGear(part.id, 'worm'), INFO.mateGear));
  const driver = part.gearMate ? st.parts.find((p) => p.id === part.gearMate!.of) : undefined;
  if (driver) out.push(b(`Odepnij od „${driver.name}”`, () => st.update(part.id, { gearMate: undefined }), INFO.mateGear, 'unlink'));
  if (driver && driver.type === 'gear' && part.type === 'gear')
    out.push(
      <label key="mate-angle" className="field">
        <span>Położenie wokół pary</span>
        <NumberInput value={part.gearMate!.angle} min={-360} max={360} step={15} unit="°" onChange={(angle) => st.update(part.id, { gearMate: { of: driver.id, angle } })} />
      </label>,
    );
  if (part.type === 'text' && !st.parts.some((p) => p.body === part.body && p.bend)) {
    // Wrap around the largest round part in the model, otherwise a 40 mm cylinder (changed in Gięcie).
    const round = st.parts.filter((p) => !p.hole && ['cylinder', 'tube', 'pipeEnd', 'rod'].includes(p.type)).sort((a, c) => Number(c.params.D) - Number(a.params.D))[0];
    const D = round ? Number(round.params.D) : 40;
    out.push(b(`Owiń napis na walec (Ø ${D} mm)`, () => st.setBend(part.id, { ...DEFAULT_BEND, axis: 'x', dir: 'down', D, luz: 0 }), INFO.wrapText, 'wrap'));
  }
  if (part.type === 'bolt') {
    out.push(b('+ Dodaj pasującą nakrętkę', () => st.matchingNut(part.id), INFO.nut));
    out.push(b('+ Dodaj pasujący otwór z gwintem', () => st.matchingThreadHole(part.id), INFO.threadHole));
  }
  if (part.type === 'pipeFitting' || part.type === 'profileFitting') {
    const has = st.parts.some((p) => p.armOf?.of === part.id);
    const what = part.type === 'profileFitting' ? 'profile' : 'rury';
    out.push(b(has ? `Wstaw pasujące ${what} od nowa` : `+ Dodaj pasujące ${what}`, () => st.matchingPipes(part.id), INFO.pipes, has ? 'redo' : undefined));
  }
  if (part.type === 'tube')
    out.push(
      b('Końce A i B do łączników (gwint, bagnet, klik)', () =>
        st.update(part.id, {
          type: 'pipeEnd',
          name: part.name,
          params: { ...Object.fromEntries(DEFS.pipeEnd.params.map((d) => [d.key, d.def])), std: 'custom', D: part.params.D, T: part.params.T, L: part.params.H, end: 'socket', bell: 'none' },
        }), INFO.pipeEnds, 'ends'),
    );
  if (part.type === 'pipeEnd' || part.type === 'tube' || part.type === 'rhs') out.push(<FitPipeTo key="fit-pipe" part={part} />);
  if (part.type === 'oring' || ((part.type === 'pipeFitting') && part.params.oring === 'yes'))
    out.push(b('+ Dodaj o-ring do druku', () => st.addOrings(part.id), INFO.oringPart));
  const armFit = part.armOf ? st.parts.find((p) => p.id === part.armOf!.of) : undefined;
  if (armFit) {
    out.push(b(`Przejdź do łącznika „${armFit.name}”`, () => st.select(armFit.id), INFO.armOf, 'goto'));
    out.push(b('Odepnij od łącznika', () => st.update(part.id, { armOf: undefined }), INFO.armOf, 'unlink'));
  }
  const fitBox = part.fitTo ? st.parts.find((p) => p.id === part.fitTo) : undefined;
  if (fitBox && part.type !== 'boxHinge') out.push(b(`Odłącz od pudełka „${fitBox.name}”`, () => st.unfitLid(part.id), INFO.lidFit, 'unlink'));
  if (part.hole && !isMerged(st.parts, part.body) && st.parts.some((p) => p.body === part.body && !p.hole))
    out.push(b(`Pokaż gotowy element (bryła ${part.body})`, () => st.merge(part.body), INFO.merge, 'merge'));
  if (!out.length) return null;
  return (
    <div className="quick">
      <h4>Szybkie akcje</h4>
      {out}
    </div>
  );
}

/** Buttons that move a connector cut-out onto another wall of its body. */
export function ConnectorWalls({ part }: { part: Part }) {
  const toWall = useStore((s) => s.connectorToWall);
  const now = sideOf(part.rotation);
  return (
    <>
      <div className="action-row">
        <span className="desc">Wymiary złącza są typowe, zmierz swoje suwmiarką.</span>
        <Info text={INFO.connector} />
      </div>
      <h5>
        Na której ściance <Info text={INFO.connWall} />
      </h5>
      <div className="row">
        {WALL_SIDES.map((w) => (
          <button key={w.side} className={now === w.side ? 'small on' : 'small'} onClick={() => toWall(part.id, w.side)}>
            {w.label}
          </button>
        ))}
      </div>
    </>
  );
}

/** "Dodaj miejsca na magnesy" for a box, a box built from plates (whole body) or a lid. */
export function MagnetTool({ target, body }: { target: string; body: number }) {
  const st = useStore();
  const [opt, setOpt] = useState<MagnetOptions>({ size: '6x3', layout: '4', hidden: false, lid: 'flat' });
  const set = (p: Partial<MagnetOptions>) => setOpt((o) => ({ ...o, ...p }));
  const isLid = st.parts.find((p) => p.id === target)?.type === 'lid';
  const lid = isLid ? null : findLid(st.parts, body);
  const targetPart = st.parts.find((p) => p.id === target);
  const boxPart = targetPart?.type === 'lid' && targetPart.fitTo ? st.parts.find((p) => p.id === targetPart.fitTo) : st.parts.find((p) => p.body === body && p.type === 'box');
  const shape = isLid ? targetPart?.params.shape : boxPart?.params.shape;
  const ring = shape === 'round' || shape === 'hex';
  const layout = !ring && opt.layout === '3' ? '4' : opt.layout;
  return (
    <div className="tool">
      <p className="desc">Silnik znajdzie górną krawędź ścianek{ring ? ' i rozłoży gniazda równo po obwodzie' : ' i narożniki'}. Gdzie ścianka jest za cienka, dołoży słupek. W pokrywce zrobi lustrzane gniazda.</p>
      <label className="field">
        <span>Magnes (średnica × grubość)</span>
        <select value={opt.size} onChange={(e) => set({ size: e.target.value })}>
          {Object.keys(MAGNETS).map((k) => (
            <option key={k} value={k}>
              {k.replace('x', ' × ')} mm
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Ile i gdzie</span>
        <select value={layout} onChange={(e) => set({ layout: e.target.value as MagnetOptions['layout'] })}>
          {ring ? (
            <>
              <option value="3">3 równo po obwodzie</option>
              <option value="4">4 równo po obwodzie</option>
              <option value="6">{shape === 'hex' ? '6 w narożnikach' : '6 równo po obwodzie'}</option>
              <option value="8">8 równo po obwodzie</option>
            </>
          ) : (
            <>
              <option value="4">4 w narożnikach</option>
              <option value="6">6: narożniki i środki dłuższych boków</option>
              <option value="8">8: narożniki i środki wszystkich boków</option>
            </>
          )}
        </select>
      </label>
      <label className="field" title="Magnes zamknięty pod warstwą 0,6 mm. W slicerze ustaw pauzę na podanej wysokości i włóż magnesy.">
        <span>Magnesy ukryte (pauza w druku)</span>
        <input type="checkbox" checked={opt.hidden} onChange={(e) => set({ hidden: e.target.checked })} />
      </label>
      {isLid ? (
        <p className="desc">Gniazda dostanie pudełko pasujące do tej pokrywki i sama pokrywka.</p>
      ) : lid ? (
        <p className="desc">Pokrywka: „{lid.part.name}”. Dostanie lustrzane gniazda.</p>
      ) : (
        <label className="field">
          <span>Pokrywka (brak w projekcie)</span>
          <select value={opt.lid} onChange={(e) => set({ lid: e.target.value as MagnetOptions['lid'] })}>
            <option value="flat">Dodaj płaską</option>
            <option value="rim">Dodaj z rantem</option>
            <option value="none">Bez pokrywki</option>
          </select>
        </label>
      )}
      <button className="action" onClick={() => st.addMagnets(target, { ...opt, layout })}>
        <OptIcon id="mag" /> Dodaj miejsca na magnesy
      </button>
    </div>
  );
}

const ROUND_TYPES = new Set(['cylinder', 'tube', 'rod', 'cone', 'pipeEnd']);

const PLAIN_FACES: PlainFace[] = ['top', 'bottom', 'front', 'back', 'left', 'right'];

const SLOT_LETTERS = 'ABCDEFGH';

/** Pattern, relief and spacing of one texture. */
function TextureSettings({ t, onChange }: { t: Texture; onChange: (patch: Partial<Texture>) => void }) {
  const n = (key: keyof Texture, label: string, min: number, max: number, step: number, unit?: string) => (
    <label className="field">
      <span>{label}</span>
      <NumberInput value={Number(t[key])} min={min} max={max} step={step} unit={unit} onChange={(v) => onChange({ [key]: v })} />
    </label>
  );
  return (
    <div className="tex-set">
      <label className="field">
        <span>Wzór</span>
        <select value={t.pattern} onChange={(e) => onChange({ pattern: e.target.value as Texture['pattern'], mode: e.target.value === 'grooves' ? 'cut' : t.mode })}>
          {Object.entries(TEXTURE_LABELS).map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </label>
      {t.pattern !== 'grooves' && (
        <label className="field">
          <span>Relief</span>
          <select value={t.mode} onChange={(e) => onChange({ mode: e.target.value as Texture['mode'] })}>
            <option value="add">Wypukły</option>
            <option value="cut">Wklęsły (wycięty)</option>
          </select>
        </label>
      )}
      {n('depth', t.mode === 'add' && t.pattern !== 'grooves' ? 'Wysokość' : 'Głębokość', 0.2, 10, 0.1, 'mm')}
      {n('spacing', 'Odstęp', 0.8, 50, 0.2, 'mm')}
      {n('angle', 'Kierunek (0° = pionowo)', -180, 180, 15, '°')}
      {n('margin', 'Margines od krawędzi', 0, 50, 0.5, 'mm')}
    </div>
  );
}

/**
 * Textures of a part: shared textures A, B, C… set once, and a list of faces where each picks one of them
 * (or its own settings). With `face` it shows just that face (picked by a double click).
 */
export function TextureTool({ part, face: fixed }: { part: Part; face?: TextureFace }) {
  const setTextures = useStore((s) => s.setTextures);
  const setFaceHover = useStore((s) => s.setFaceHover);
  const picked = useStore((s) => (s.faceSel?.id === part.id ? s.faceSel.face : null));
  const list = texturesOf(part);
  const [edit, setEdit] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // A face picked by a double click: its row comes into view.
  useEffect(() => {
    if (picked && !fixed) box.current?.querySelector(`[data-face="${picked}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [picked, fixed]);
  const slots = [...new Set(list.map((t) => t.slot).filter((x): x is string => !!x))].sort();
  const def = (slot: string) => list.find((t) => t.slot === slot)!;
  const save = (next: Texture[]) => setTextures(part.id, next);
  const on = (face: TextureFace) => list.find((t) => t.face === face);
  const assign = (face: TextureFace, value: string) => {
    const rest = list.filter((t) => t.face !== face);
    const cur = on(face);
    if (value === 'none') return save(rest);
    if (value === 'own') return;
    if (value.startsWith('new:')) {
      const letter = [...SLOT_LETTERS].find((l) => !slots.includes(l)) ?? 'Z';
      const pattern = value.slice(4) as Texture['pattern'];
      save([...rest, { ...(cur ?? DEFAULT_TEXTURE), pattern, mode: pattern === 'grooves' ? 'cut' : (cur?.mode ?? 'add'), face, slot: letter }]);
      return;
    }
    save([...rest, { ...def(value), face, slot: value }]);
  };
  const editSlot = (slot: string, patch: Partial<Texture>) => save(list.map((t) => (t.slot === slot ? { ...t, ...patch } : t)));
  const editFace = (face: TextureFace, patch: Partial<Texture>) => save(list.map((t) => (t.face === face ? { ...t, ...patch } : t)));
  const faces: TextureFace[] = fixed
    ? [fixed]
    : [
        ...PLAIN_FACES,
        ...(ROUND_TYPES.has(part.type) || part.params.shape === 'round' || on('around') ? (['around'] as TextureFace[]) : []),
        ...list.filter((t) => t.face.startsWith('n:')).map((t) => t.face),
      ];
  const label = (face: TextureFace) => (face.startsWith('n:') ? `Skośna ${list.filter((t) => t.face.startsWith('n:')).findIndex((t) => t.face === face) + 1}` : FACE_LABELS[face as PlainFace].replace(' (walec, rura)', ''));
  const front = on('front');

  const row = (face: TextureFace) => {
    const t = on(face);
    const value = t ? (t.slot ?? 'own') : 'none';
    const own = !!t && !t.slot;
    const open = edit === `face:${face}` || (!!fixed && !!t);
    return (
      <div key={face} className={picked === face ? 'tex-row on' : 'tex-row'} onMouseEnter={() => setFaceHover({ id: part.id, face })} onMouseLeave={() => setFaceHover(null)} data-face={face}>
        <div className="tex-line">
          <span className="tex-face">{label(face)}</span>
          <select value={value} onChange={(e) => assign(face, e.target.value)}>
            <option value="none">Gładka</option>
            {slots.map((sl) => (
              <option key={sl} value={sl}>
                {sl}: {TEXTURE_LABELS[def(sl).pattern]}
              </option>
            ))}
            {own && <option value="own">Własna: {TEXTURE_LABELS[t!.pattern]}</option>}
            <optgroup label={`+ Nowa faktura ${[...SLOT_LETTERS].find((l) => !slots.includes(l)) ?? ''}`}>
              {Object.entries(TEXTURE_LABELS).map(([k, l]) => (
                <option key={k} value={`new:${k}`}>
                  {l}
                </option>
              ))}
            </optgroup>
          </select>
          {t && !fixed && (
            <button
              className={open ? 'mini on' : 'mini'}
              title={t.slot ? `Własne ustawienia tej ścianki (odłącza ją od faktury ${t.slot})` : 'Ustawienia faktury tej ścianki'}
              onClick={() => {
                if (t.slot) editFace(face, { slot: undefined });
                setEdit(open ? null : `face:${face}`);
              }}
            >
              <StateIcon id="settings" size={16} />
            </button>
          )}
        </div>
        {open && t && (
          <>
            {t.slot && <p className="desc">Zmiana zmienia fakturę {t.slot} na wszystkich jej ściankach.</p>}
            <TextureSettings t={t} onChange={(patch) => (t.slot ? editSlot(t.slot, patch) : editFace(face, patch))} />
          </>
        )}
      </div>
    );
  };

  return (
    <div className="tool">
      {!fixed && (
        <>
          <p className="desc">Ustaw fakturę raz jako A, B, C i wybieraj ją przy ściankach. Dwuklik w ściankę modelu pokazuje ją na liście.</p>
          {slots.length > 0 && (
            <div className="tex-slots">
              {slots.map((sl) => (
                <div key={sl} className="tex-slot">
                  <button className={edit === sl ? 'chip on' : 'chip'} onClick={() => setEdit(edit === sl ? null : sl)} title="Ustawienia tej faktury">
                    <b>{sl}</b> {TEXTURE_LABELS[def(sl).pattern]} <OptIcon id="texedit" size={14} />
                  </button>
                  <span className="desc">{list.filter((t) => t.slot === sl).map((t) => label(t.face)).join(', ')}</span>
                  {edit === sl && <TextureSettings t={def(sl)} onChange={(patch) => editSlot(sl, patch)} />}
                </div>
              ))}
            </div>
          )}
        </>
      )}
      <div className="tex-rows" ref={box}>
        {faces.map(row)}
      </div>
      {!fixed && list.length > 0 && (
        <div className="row">
          {front && (
            <button className="small" title="Przód, tył i oba boki z tą samą fakturą co przód" onClick={() => save([...list.filter((t) => !['back', 'left', 'right'].includes(t.face)), ...(['back', 'left', 'right'] as TextureFace[]).map((f) => ({ ...front, face: f }))])}>
              Wszystkie boki jak przód
            </button>
          )}
          <button className="small" onClick={() => (save([]), setEdit(null))}>
            Wyczyść
          </button>
        </div>
      )}
    </div>
  );
}

/** A label on the picked wall of the part's body. */
function LabelTool({ part, side }: { part: Part; side: WallSide }) {
  const addLabel = useStore((s) => s.addLabel);
  const [text, setText] = useState('');
  const [cut, setCut] = useState(true);
  return (
    <div className="tool">
      <label className="field">
        <span>Tekst</span>
        <input className="textin" value={text} maxLength={40} placeholder="np. ŚRUBY M3" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
      </label>
      <label className="field">
        <span>Litery</span>
        <select value={cut ? 'cut' : 'add'} onChange={(e) => setCut(e.target.value === 'cut')}>
          <option value="cut">Wycięte</option>
          <option value="add">Wypukłe</option>
        </select>
      </label>
      <button className="action" disabled={!text.trim()} onClick={() => (addLabel(part.id, side, text, cut), setText(''))}>
        + Dodaj napis na tej ściance
      </button>
    </div>
  );
}

/** Options of the face picked by a double click: texture, label and magnets right there. */
export function FaceSection({ part }: { part: Part }) {
  const fs = useStore((s) => s.faceSel);
  const setFaceSel = useStore((s) => s.setFaceSel);
  if (!fs || fs.id !== part.id) return null;
  const off = opOff(part, 'texture');
  const name = fs.face ? faceLabel(fs.face).replace(' (walec, rura)', '') : 'zakrzywiona';
  return (
    <div className="facesel">
      <div className="facesel-head">
        <span>
          <OptIcon id="face" /> Wybrana ścianka: <b>{name}</b>
        </span>
        <button className="mini" onClick={() => setFaceSel(null)} title="Zamknij (dwuklik w inną ściankę wybiera ją)">
          <StateIcon id="close" />
        </button>
      </div>
      {!off && <h5>Faktura</h5>}
      {off ? null : fs.face ? <TextureTool part={part} face={fs.face} /> : <p className="desc">Fakturę kładę na płaskich ściankach (także skośnych) i bokach walców, a ta ścianka jest zakrzywiona.</p>}
      {fs.side && !part.hole && (
        <>
          <h5><OptIcon id="text" /> Napis</h5>
          <LabelTool part={part} side={fs.side} />
          {!opOff(part, 'magnets') && (
            <>
              <h5>Magnesy</h5>
              <FaceMagnetTool key={fs.side} part={part} face={fs.side} />
            </>
          )}
        </>
      )}
    </div>
  );
}

const FACES: [FaceMagnetOptions['face'], string][] = [
  ['bottom', 'Spód'],
  ['top', 'Góra'],
  ['front', 'Przód'],
  ['back', 'Tył'],
  ['left', 'Lewy bok'],
  ['right', 'Prawy bok'],
];

/** Magnet pockets in one face of any element: a plate on a fridge, a figurine's base, blocks that snap together. */
export function FaceMagnetTool({ part, face }: { part: Part; face?: FaceMagnetOptions['face'] }) {
  const add = useStore((s) => s.addFaceMagnets);
  const [opt, setOpt] = useState<FaceMagnetOptions>({ size: '6x3', face: face ?? 'bottom', layout: part.type === 'figurine' ? 'center' : 'corners', n: 3, margin: 2 });
  const set = (p: Partial<FaceMagnetOptions>) => setOpt((o) => ({ ...o, ...p }));
  return (
    <div className="tool">
      {!face && <p className="desc">Kieszenie na magnesy w wybranej ściance bryły. Gniazdo, które wypadłoby poza materiał (np. na krzywiźnie), zostanie pominięte.</p>}
      <label className="field">
        <span>Magnes (średnica × grubość)</span>
        <select value={opt.size} onChange={(e) => set({ size: e.target.value })}>
          {Object.keys(MAGNETS).map((k) => (
            <option key={k} value={k}>
              {k.replace('x', ' × ')} mm
            </option>
          ))}
        </select>
      </label>
      {!face && <label className="field">
        <span>Ścianka</span>
        <select value={opt.face} onChange={(e) => set({ face: e.target.value as FaceMagnetOptions['face'] })}>
          {FACES.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </label>}
      <label className="field">
        <span>Ile i gdzie</span>
        <select value={opt.layout} onChange={(e) => set({ layout: e.target.value as FaceMagnetOptions['layout'] })}>
          <option value="center">1 na środku</option>
          <option value="corners">4 w narożnikach</option>
          <option value="row">Rząd wzdłuż dłuższego boku</option>
        </select>
      </label>
      {opt.layout === 'row' && (
        <label className="field">
          <span>Liczba w rzędzie</span>
          <NumberInput value={opt.n} min={2} max={20} onChange={(n) => set({ n })} />
        </label>
      )}
      {opt.layout !== 'center' && (
        <label className="field">
          <span>Odsunięcie od krawędzi</span>
          <NumberInput value={opt.margin} min={1.2} max={100} step={0.5} unit="mm" onChange={(margin) => set({ margin })} />
        </label>
      )}
      <button className="action" onClick={() => add(part.body, opt)}>
        + Dodaj gniazda na magnesy
      </button>
    </div>
  );
}

/** Top view of a box's dividers: click a segment to remove or restore it, drag it to move its line. */
export function DividerEditor({ part }: { part: Part }) {
  const update = useStore((s) => s.update);
  const p = part.params;
  const [drag, setDrag] = useState<{ axis: 'v' | 'h'; line: number; x0: number; y0: number; key: string; moved: boolean; l: DivLayout } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const shape = (p.shape as string) || 'rect';
  const radialMode = (shape === 'round' || shape === 'hex') && p.divMode === 'radial';
  const t = Number(p.T) || 2;
  const W = Number(p.W) || 0;
  const iw = W - 2 * t;
  const id = shape === 'rect' ? (Number(p.D) || 0) - 2 * t : iw;
  if (iw <= 0 || id <= 0) return null;
  const base = layoutOf(p);
  const l = drag?.l ?? base;
  const segs = segmentsOf({ ...p, ...layoutParams(l) }, iw, id);
  const save = (next: DivLayout) => update(part.id, { params: { ...p, ...layoutParams(next) } });
  const pad = t + 4;
  // Spokes start at the ring when there is one.
  const ringD = radialMode ? Number(p.ring) || 0 : 0;
  const hub = ringD > 2 * t ? ringD / 2 / (shape === 'hex' ? iw / Math.sqrt(3) : iw / 2) : 0;
  const sw = Math.max(t, Math.max(iw, id) / 70);
  const hexPts = Array.from({ length: 6 }, (_, i) => {
    const a = (i * Math.PI) / 3, r = iw / Math.sqrt(3);
    return `${(Math.cos(a) * r).toFixed(2)},${(-Math.sin(a) * r).toFixed(2)}`;
  }).join(' ');
  const outline =
    shape === 'round' ? <circle r={iw / 2} /> : shape === 'hex' ? <polygon points={hexPts} /> : <rect x={-iw / 2} y={-id / 2} width={iw} height={id} />;
  const ext = shape === 'hex' ? iw / Math.sqrt(3) : Math.max(iw, id) / 2;
  const world = (e: React.PointerEvent) => {
    const m = svg.current?.getScreenCTM();
    if (!m) return [0, 0];
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return [pt.x, -pt.y];
  };
  const down = (e: React.PointerEvent, key: string, axis: 'v' | 'h' | 'r', line: number) => {
    e.preventDefault();
    if (axis === 'r') return save(toggleSegment(base, key));
    (e.target as Element).setPointerCapture(e.pointerId);
    const [x, y] = world(e);
    setDrag({ axis, line, key, x0: x, y0: y, moved: false, l: base });
  };
  const move = (e: React.PointerEvent) => {
    if (!drag) return;
    const [x, y] = world(e);
    if (!drag.moved && Math.hypot(x - drag.x0, y - drag.y0) < sw) return;
    const f = drag.axis === 'v' ? (x + iw / 2) / iw : (y + id / 2) / id;
    setDrag({ ...drag, moved: true, l: moveLine(drag.l, drag.axis, drag.line, f, drag.axis === 'v' ? iw : id) });
  };
  const up = () => {
    if (!drag) return;
    save(drag.moved ? drag.l : toggleSegment(base, drag.key));
    setDrag(null);
  };
  const cells = (list: number[], size: number) => [0, ...list, 1].slice(1).map((v, i, a) => Math.round(((v - (i ? a[i - 1] : 0)) * size - t) * 10) / 10);
  return (
    <div className="div-editor">
      <svg
        ref={svg}
        viewBox={`${-ext - pad} ${-(shape === 'rect' ? id / 2 : ext) - pad} ${2 * (ext + pad)} ${2 * ((shape === 'rect' ? id / 2 : ext) + pad)}`}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => setDrag(null)}
      >
        <defs>
          <clipPath id={`clip-${part.id}`}>{outline}</clipPath>
        </defs>
        <g className="div-wall" style={{ strokeWidth: t }}>
          {outline}
        </g>
        <g clipPath={`url(#clip-${part.id})`}>
          {segs.map((s) => (
            <g key={s.key}>
              <line className={s.on ? 'div-seg on' : 'div-seg'} x1={s.axis === 'r' ? s.b[0] * hub : s.a[0]} y1={s.axis === 'r' ? -s.b[1] * hub : -s.a[1]} x2={s.b[0]} y2={-s.b[1]} style={{ strokeWidth: sw }} />
              <line
                className="div-hit"
                x1={s.a[0]}
                y1={-s.a[1]}
                x2={s.b[0]}
                y2={-s.b[1]}
                style={{ strokeWidth: sw * 4, cursor: s.axis === 'r' ? 'pointer' : s.axis === 'v' ? 'ew-resize' : 'ns-resize' }}
                onPointerDown={(e) => down(e, s.key, s.axis, s.line)}
              >
                <title>{s.on ? 'Klik: usuń ten odcinek' : 'Klik: przywróć ten odcinek'}{s.axis !== 'r' ? '. Przeciągnij: przesuń przegródkę.' : ''}</title>
              </line>
            </g>
          ))}
          {radialMode && Number(p.ring) > 2 * t && <circle className="div-seg on" r={Number(p.ring) / 2} style={{ strokeWidth: sw, fill: 'none' }} />}
        </g>
        <text className="div-front" x={0} y={(shape === 'rect' ? id / 2 : ext) + pad * 0.85} style={{ fontSize: Math.max(3, Math.max(iw, id) / 22) }}>
          przód
        </text>
      </svg>
      <p className="desc">
        {radialMode ? 'Klik w przegródkę usuwa ją albo przywraca.' : `Klik w odcinek usuwa go albo przywraca (łączy komory). Przeciągnij, żeby przesunąć. Komora min. ${MIN_CELL} mm.`}
      </p>
      {!radialMode && (
        <>
          <p className="desc">
            Komory wzdłuż X: {cells(l.xs, iw).join(' / ')} mm · wzdłuż Y: {cells(l.ys, id).join(' / ')} mm
          </p>
          <div className="row">
            <button className="small" onClick={() => save(addInWidestGap(base, 'v'))} title="Nowa przegródka od przodu do tyłu, w najszerszej komorze">
              + wzdłuż
            </button>
            <button className="small" onClick={() => save(addInWidestGap(base, 'h'))} title="Nowa przegródka od lewej do prawej, w najgłębszej komorze">
              + w poprzek
            </button>
            <button className="small" onClick={() => save(evenOut(base))}>
              Równe odstępy
            </button>
            <button className="small" onClick={() => save({ ...base, off: [] })} title="Przywraca wszystkie usunięte odcinki">
              Przywróć odcinki
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** One row per end of the element (A, B, C…), its letter lit up on the model while pointed at. */
export function EndsSection({ part, fields }: { part: Part; fields: ParamDef[] }) {
  const st = useStore();
  const setHover = useStore((s) => s.setEndHover);
  useEffect(() => () => setHover(null), [setHover]);
  const sel = fields.filter((f): f is Extract<ParamDef, { type: 'select' }> => f.type === 'select');
  const fit = part.armOf?.role === 'pipe' ? st.parts.find((p) => p.id === part.armOf!.of) : undefined;
  const a = sel[0];
  const likeA = () => {
    const v = String(part.params[a.key]);
    const plainA = a.options[0].value;
    const next = { ...part.params };
    for (const f of sel.slice(1)) {
      if (f.options.some((o) => o.value === 'same')) next[f.key] = 'same';
      else if (f.options.some((o) => o.value === v)) next[f.key] = v;
      else if (v === plainA) next[f.key] = f.options[0].value;
    }
    st.update(part.id, { params: next });
  };
  return (
    <div className="ends">
      <h5>
        <OptIcon id="ends" /> Końce <Info text={INFO.ends} />
      </h5>
      {fit && <p className="desc">Koniec A dobiera się sam do ramienia {'ABCDEF'[part.armOf!.i]} łącznika „{fit.name}”.</p>}
      {sel.map((f) => {
        const rest = f.label.replace(/^Koniec [A-F]\s*/, '');
        return (
          <label key={f.key} className="field end-row" title={f.hint} onMouseEnter={() => setHover(f.end!)} onMouseLeave={() => setHover(null)}>
            <span>
              <b className="end-letter">{f.end}</b> {rest}
            </span>
            <select value={String(part.params[f.key] ?? f.def)} onFocus={() => setHover(f.end!)} onBlur={() => setHover(null)} onChange={(e) => st.update(part.id, { params: { ...part.params, [f.key]: e.target.value } })}>
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        );
      })}
      {sel.length > 1 && (
        <button className="small" onClick={likeA} title="Pozostałe końce dostają to samo co koniec A">
          Wszystkie jak A
        </button>
      )}
    </div>
  );
}

/** Puts a pipe or profile into a chosen arm of a fitting in the model, with the matching end. */
function FitPipeTo({ part }: { part: Part }) {
  const st = useStore();
  const square = part.type === 'rhs';
  const fits = st.parts.filter((p) => p.type === (square ? 'profileFitting' : 'pipeFitting'));
  if (!fits.length) return null;
  const opts = fits.flatMap((f) => {
    const geo = fittingGeo(f.params, square);
    return geo.dirs.map((_, i) => {
      const taken = st.parts.find((p) => p.id !== part.id && p.armOf?.of === f.id && p.armOf.i === i && p.armOf.role === 'pipe');
      const closed = geo.ends[i] === 'closed';
      return { value: `${f.id}:${i}`, label: `${f.name}, ramię ${'ABCDEF'[i]}${closed ? ' (zaślepione)' : taken ? ' (zajęte)' : ''}`, off: closed };
    });
  });
  const now = part.armOf?.role === 'pipe' ? `${part.armOf.of}:${part.armOf.i}` : '';
  return (
    <label className="field" title={INFO.fitPipe}>
      <span>
        <OptIcon id="fit" /> Dopasuj do łącznika <Info text={INFO.fitPipe} />
      </span>
      <select
        value={now}
        onChange={(e) => {
          const [id, i] = e.target.value.split(':');
          if (id) st.fitPipeTo(part.id, id, Number(i));
        }}
      >
        <option value="">wybierz ramię…</option>
        {opts.map((o) => (
          <option key={o.value} value={o.value} disabled={o.off}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** "Wypełnienie": a see-through pattern cut into the whole body, with a solid frame. */
export function InfillTool({ body, prefer }: { body: number; prefer?: string }) {
  const st = useStore();
  const solids = st.parts.filter((p) => p.body === body && !p.hole);
  const holder = solids.find((p) => p.infill) ?? solids.find((p) => p.id === prefer) ?? solids[0];
  const saved = useInfillSaving(body, !!holder?.infill?.on);
  if (!holder) return null;
  const f = holder.infill;
  const set = (patch: Partial<Infill>) => st.setInfill(holder.id, { ...(f ?? DEFAULT_INFILL), ...patch });
  return (
    <div className="tool">
      <label className="field">
        <span>Wzór</span>
        <select value={f ? f.pattern : 'off'} onChange={(e) => (e.target.value === 'off' ? st.setInfill(holder.id, undefined) : set({ pattern: e.target.value as Infill['pattern'], on: true }))}>
          <option value="off">Pełne (bez ażuru)</option>
          {Object.entries(LATTICE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      {f && (
        <>
          <label className="field">
            <span>Kierunek</span>
            <select value={f.axis} onChange={(e) => set({ axis: e.target.value as Infill['axis'] })}>
              <option value="z">Z góry (płyta, dno)</option>
              <option value="x">Na wylot X (ścianki lewa/prawa)</option>
              <option value="y">Na wylot Y (ścianki przód/tył)</option>
            </select>
          </label>
          <label className="field">
            <span>Wielkość oczka</span>
            <NumberInput value={f.cell} min={3} max={200} step={1} unit="mm" onChange={(cell) => set({ cell })} />
          </label>
          <label className="field">
            <span>Grubość żebra</span>
            <NumberInput value={f.rib} min={0.8} max={50} step={0.2} unit="mm" onChange={(rib) => set({ rib })} />
          </label>
          <label className="field">
            <span>Pełna ramka</span>
            <NumberInput value={f.margin} min={0.4} max={100} step={0.5} unit="mm" onChange={(margin) => set({ margin })} />
          </label>
          <label className="field">
            <span>Rodzaj</span>
            <select value={f.mode} onChange={(e) => set({ mode: e.target.value as Infill['mode'] })}>
              <option value="through">Otwory na wylot</option>
              <option value="pocket">Kieszenie od spodu</option>
            </select>
          </label>
          {f.mode === 'pocket' && (
            <label className="field">
              <span>Głębokość kieszeni</span>
              <NumberInput value={f.depth} min={0.2} max={500} step={0.2} unit="mm" onChange={(depth) => set({ depth })} />
            </label>
          )}
          <label className="field">
            <span>Pokaż pełną (do edycji)</span>
            <input type="checkbox" checked={!f.on} onChange={(e) => set({ on: !e.target.checked })} />
          </label>
          {saved !== null && <p className="desc">Oszczędność materiału: ok. {saved}% objętości.</p>}
          <p className="desc">Przy krawędziach i wokół otworów, magnesów i gwintów zostaje pełna ramka. Żebro co najmniej 0,8 mm (2 ścieżki dyszy 0,4).</p>
        </>
      )}
    </div>
  );
}

/** Percent of volume the pattern removes from the body (null while off). */
function useInfillSaving(body: number, on: boolean): number | null {
  const parts = useStore((s) => s.parts);
  return useMemo(() => {
    if (!on) return null;
    try {
      const members = parts.filter((p) => p.body === body);
      const plain = members.map((p) => (p.infill ? { ...p, infill: undefined } : p));
      const a = buildBodies(members)[0]?.manifold.volume() ?? 0;
      const b = buildBodies(plain)[0]?.manifold.volume() ?? 0;
      return b > 0 ? Math.max(0, Math.round((1 - a / b) * 100)) : null;
    } catch {
      return null;
    }
  }, [parts, body, on]);
}
