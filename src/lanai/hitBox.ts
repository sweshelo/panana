// The boxes of the invisible things the game puts on a map (obj_invisible: no model to see), for the map page to draw
// so that it can be seen where they stand. Read in the Update's code.bin (v17408, 2026-11-27):
// - Section 8 kinds >= 100 are invisible walls, not ranges: 100 → MapObject row 508, 101 → 509, 102 → 510, any other
//   → 508 (0x21C3A8〜0x21C3E0). The rows are obj_invisible of 200 / 300 / 400 × 100 (MapObject +0x10 width, +0x18
//   depth, as RPG3's 0x1E6〜0x1E8: naauao oahu/map-models.md §3). The centre is 50 + 100 × (x + dx) world units as the
//   props', and +0x1C turns it: 1 → 0, 2 → π/2, 4 → π, 8 → 3π/2, else 0 (0x21C444〜0x21C478).
// - Section 3 exits whose model is obj_invisible: 10 (見えない出入口) → row 506 (200 × 140), 19 (裏口) → 507 (80 × 140),
//   68 (崖の降下点) → 685 (200 × 140), or EventObject +0x5A when it names an obj_invisible row (mapObjects.ts
//   lanaiExitDefaultRow). Kind 0x13 (19) is moved 350 and kind 0x44 (68) 80 world units along its facing (1 → +z,
//   2 → +x, 4 → −z, 8 → −x; 0x21D8AC〜0x21D964, the vector of 0x2AD730), past the cell and offset the record shows.
// - Section 2 props of an obj_invisible row (379〜381: 500 / 300 / 100 × 100) are boxes in the same way.
// Every turn is a multiple of 90°, so a box is a rectangle along the axes: facings 2 / 8 swap the width and the depth.
// That the box is what the party bumps into is read from RPG3 (the invisible walls) and from the sizes; the collision
// code of RPG FREE! itself has not been followed.
import { CELL, recCellPos, type Rec } from '../game/sections';
import { f32, u16, u32 } from '../util/bytes';
import { LANAI_LAYOUTS } from './maps';
import { lanaiObjectRef } from './mapObjects';
import type { LanaiTable } from './table';

/** Section 8 kinds at and above which the record is an invisible wall (rangeShape.ts LANAI_RANGE_PROP_KIND). */
const WALL_KIND = 100;
/** MapObject rows of the invisible walls by kind − 100 (0x21C3A8). */
const WALL_ROWS = [508, 509, 510] as const;
/** MapObject rows (row numbers) of the exit kinds whose model is obj_invisible and that do something when touched. */
const EXIT_ROWS: Record<number, number> = { 10: 506, 19: 507, 68: 685 };
/** World units an exit kind is moved along its facing (0x21D8AC: 0x13 → 350, 0x44 → 80). */
const EXIT_SHIFT: Record<number, number> = { 19: 350, 68: 80 };
/**
 * The unit vector (x, z; on the map page's grid x to the right, z down) of a facing byte (0x2AD730): the way a
 * character or a prop faces (mapObjects.ts QUARTER turns a model's front, +z, by it) and the way one walks into an
 * exit (a door stands on that edge of its cell: lanaiDoorOffset; an intro's party walks in the other way:
 * eventScript.ts INTRO_DIR).
 */
export const LANAI_FACING_VECTOR: Record<number, [number, number]> = { 1: [0, 1], 2: [1, 0], 4: [0, -1], 8: [-1, 0] };
/** EventObject +0x5A: the look (a MapObject row). */
const EO_LOOK = 0x5a;

export interface LanaiHitBox {
  /** The centre, in cells (500 world units). */
  cx: number;
  cy: number;
  /** Along x and along z (y on the grid), in cells, after the turn. */
  w: number;
  h: number;
  /** World units of the MapObject row before the turn: width (+0x10) × depth (+0x18). */
  width: number;
  depth: number;
  /** World units the game moves it from the record's place (0 for most). */
  shift: number;
  /** The MapObject row. */
  row: number;
}

/** Facings 2 / 8 turn the box by 90°. */
const sideways = (facing: number): boolean => facing === 2 || facing === 8;

function isInvisible(mo: LanaiTable, row: number): boolean {
  const ref = lanaiObjectRef(mo, row),
    wall = lanaiObjectRef(mo, WALL_ROWS[0]);
  return !!ref && !!wall && ref.archive === wall.archive && ref.entry === wall.entry;
}

/** The MapObject row of the invisible thing a record makes, or 0. */
export function lanaiHitBoxRow(
  section: number,
  raw: Uint8Array,
  mo: LanaiTable | undefined,
  events: LanaiTable | undefined,
): number {
  if (!mo) return 0;
  if (section === 8) {
    const kind = u32(raw, 0);
    return kind >= WALL_KIND ? (WALL_ROWS[kind - WALL_KIND] ?? WALL_ROWS[0]) : 0;
  }
  if (section === 2) {
    const row = u32(raw, 0);
    return row > 0 && row < mo.rows && isInvisible(mo, row) ? row : 0;
  }
  if (section === 3) {
    const ev = u32(raw, 4);
    const look = events && ev > 0 && ev < events.rows ? u16(events.row(ev), EO_LOOK) : 0;
    if (look > 0 && look < mo.rows) return isInvisible(mo, look) ? look : 0;
    const row = EXIT_ROWS[raw[0x15]!] ?? 0;
    return row && row < mo.rows ? row : 0;
  }
  return 0;
}

/** The box of the invisible thing a record makes (an invisible wall, a back door, …), or null when it makes none. */
export function lanaiHitBox(
  section: number,
  rec: Rec,
  mo: LanaiTable | undefined,
  events: LanaiTable | undefined,
): LanaiHitBox | null {
  const row = lanaiHitBoxRow(section, rec.raw, mo, events);
  if (!row || !mo) return null;
  const facing = rec.raw[section === 2 ? 0x10 : section === 3 ? 0x14 : 0x1c]!;
  const width = f32(mo.row(row), 0x10) || 0,
    depth = f32(mo.row(row), 0x18) || 0;
  let [cx, cy] = recCellPos(rec, LANAI_LAYOUTS[section]!);
  const shift = section === 3 ? (EXIT_SHIFT[rec.raw[0x15]!] ?? 0) : 0;
  const v = LANAI_FACING_VECTOR[facing];
  if (shift && v) {
    cx += (v[0] * shift) / CELL;
    cy += (v[1] * shift) / CELL;
  }
  const [a, b] = sideways(facing) ? [depth, width] : [width, depth];
  return { cx, cy, w: a / CELL, h: b / CELL, width, depth, shift: shift && v ? shift : 0, row };
}
