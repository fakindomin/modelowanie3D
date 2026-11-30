/**
 * All ready models („Projekty”), one file per place of use (as in the Projekty tab; a model used in several places
 * sits with the first one). Each is sized from what the user can measure (a shelf, a jar, a hose, a screwdriver)
 * and the rest follows; all print without supports in the position they are built in.
 */
import type { PartDef } from '../def';
import { HOME_DEFS } from './home';
import { KITCHEN_DEFS } from './kitchen';
import { BATH_DEFS } from './bath';
import { GARDEN_DEFS } from './garden';
import { WORKSHOP_DEFS } from './workshop';
import { DESK_DEFS } from './desk';
import { ELECTRONICS_DEFS } from './electronics';
import { KIDS_DEFS } from './kids';
import { PRINTER_DEFS } from './printer';
import { PETS_DEFS } from './pets';
import { VEHICLE_DEFS } from './vehicle';

export const READY_DEFS: PartDef[] = [...HOME_DEFS, ...KITCHEN_DEFS, ...BATH_DEFS, ...GARDEN_DEFS, ...WORKSHOP_DEFS, ...DESK_DEFS, ...ELECTRONICS_DEFS, ...KIDS_DEFS, ...PRINTER_DEFS, ...PETS_DEFS, ...VEHICLE_DEFS];
