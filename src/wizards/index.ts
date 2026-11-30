import { FRAME_WIZARD } from './frame';
import { BOX_WIZARD, CABINET_WIZARD, ORGANIZER_WIZARD } from './containers';
import { CASE_WIZARD, JUNCTION_WIZARD, PANEL_WIZARD } from './electronics';
import { POT_WIZARD, STAND_WIZARD } from './home';
import { DOME_WIZARD } from './dome';
import { GEARBOX_WIZARD } from './gearbox';
import { STACK_WIZARD } from './stack';
import { HOLDERS_WIZARD } from './holders';
import { DOOR_WIZARD } from './door';
import { RACK_WIZARD } from './rack';
import { PROFILE_FRAME_WIZARD } from './profileFrame';
import { IRRIGATION_WIZARD } from './irrigation';
import { SLIDE_WIZARD } from './slide';
import { SPARE_WIZARD } from './spare';
import type { Wizard, WizardEntry } from './types';

export const WIZARDS: Record<string, Wizard> = Object.fromEntries([FRAME_WIZARD, ORGANIZER_WIZARD, BOX_WIZARD, CABINET_WIZARD, CASE_WIZARD, PANEL_WIZARD, JUNCTION_WIZARD, POT_WIZARD, STAND_WIZARD, DOME_WIZARD, GEARBOX_WIZARD, STACK_WIZARD, HOLDERS_WIZARD, DOOR_WIZARD, RACK_WIZARD, PROFILE_FRAME_WIZARD, IRRIGATION_WIZARD, SLIDE_WIZARD, SPARE_WIZARD].map((w) => [w.id, w]));
const entry = (w: Wizard): WizardEntry => ({ id: w.id, label: w.label, desc: w.desc, tags: w.tags });

/** The gallery, in groups. */
export const WIZARD_GROUPS: { label: string; items: WizardEntry[] }[] = [
  {
    label: 'Ramy i konstrukcje',
    items: [
      entry(FRAME_WIZARD),
      entry(PROFILE_FRAME_WIZARD),
      entry(DOME_WIZARD),
      entry(RACK_WIZARD),
    ],
  },
  {
    label: 'Pojemniki',
    items: [
      entry(ORGANIZER_WIZARD),
      entry(BOX_WIZARD),
      entry(CABINET_WIZARD),
      entry(STACK_WIZARD),
    ],
  },
  {
    label: 'Obudowy elektroniki',
    items: [
      entry(CASE_WIZARD),
      entry(PANEL_WIZARD),
      entry(JUNCTION_WIZARD),
    ],
  },
  {
    label: 'Mechanizmy',
    items: [
      entry(GEARBOX_WIZARD),
      entry(DOOR_WIZARD),
      entry(SLIDE_WIZARD),
    ],
  },
  {
    label: 'Dom i ogród',
    items: [
      entry(POT_WIZARD),
      entry(STAND_WIZARD),
      entry(HOLDERS_WIZARD),
      entry(IRRIGATION_WIZARD),
    ],
  },
  {
    label: 'Części zamienne',
    items: [entry(SPARE_WIZARD)],
  },
];
