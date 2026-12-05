// The kind of a group's maps: MapGroup +0x2E bits 0〜2 (1 dungeon, 2 world map, 3 / 4 / 5 houses, villages, islands; the
// other bits of the byte are kept). Read in the Update's code.bin (v17408, 2026-11-28):
// - The bottom screen is picked by the kind alone (0x3E7220, table at 0x3E7230): 1 → MapMenuDungeon (the dungeon's
//   map), 2 → MapMenuField, 3 / 4 / 5 → the plain MapMenu (no map). No other field (the other bits of +0x2E, MapData,
//   the map table) turns the dungeon's map off while the kind is 1, so a group is given or spared the map by its kind.
// - More than the bottom screen follows the kind (the scene keeps a copy at 0x43F3C8): one way into battle
//   (FUN_001DAB34, 0x1DAC98) is skipped for 3 / 4 / 5, and a few kind-1-only steps (0x1A1044, 0x1A2168, 0x21E87C)
//   do not run. The field's music (FUN_0031E9BC) and walking encounters (FUN_0020FA08) go the same way for 1 and 4.
//   Saving, escape items and the stage's clear have not been followed.
// (Bits 3〜4 go into every cell's state when a map is made, 0x1E0548; they do not decide the map, and what they draw is
// not known.)
import type { LanaiTable } from './table';

/** MapGroup +0x2E: the kind of the group's maps in bits 0〜2. */
export const LANAI_MG_KIND = 0x2e;
const MASK = 7;

/** The kinds a group can be given on the map page. */
export const LANAI_GROUP_KINDS: { value: number; label: string }[] = [
  { value: 1, label: '1: ダンジョン (下画面にマップあり)' },
  { value: 4, label: '4: 村 (下画面にマップなし)' },
];

export const lanaiGroupKind = (t: LanaiTable, row: number): number => t.u8(row, LANAI_MG_KIND) & MASK;

export function setLanaiGroupKind(t: LanaiTable, row: number, kind: number): void {
  t.setU8(row, LANAI_MG_KIND, (t.u8(row, LANAI_MG_KIND) & ~MASK) | (kind & MASK));
}
