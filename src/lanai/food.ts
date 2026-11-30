// The foods of RPG FREE!'s "ふれあい" (電波人間ボックス): the FoodData table (archive CF3F0000, 146 × 0x18, row IDs). Its
// list (menuHouseFriendship's FoodItemDataAccessor, 0x404A70) shows an owned item only when a FoodData row holds its
// ItemData ID at +0x00; the tab is the item's kind (0x39 → 2, 0x3A → 3, 0x43 → 4, else 1). +0x04 holds flags and
// +0x08〜+0x16 eight s16 (the happiness by temper, the feeding result 0x40685C reads them). せだいサガール (0x80000243)
// has no row, so it can be bought (the count is kept) but never shown anywhere.
import { lanaiItems, type LanaiItem } from './items';
import type { LanaiSession } from './session';
import type { LanaiTable } from './table';

export const FOOD_ARCHIVE = 'CF3F0000';
export const FOOD_TABLE = 'FoodData';

/** FoodData (read once by tablesIn), or null when the archive lacks it. */
export async function lanaiFoodTable(session: LanaiSession): Promise<LanaiTable | null> {
  const tables = await session.tablesIn(FOOD_ARCHIVE);
  return tables.find((t) => t.table.name === FOOD_TABLE)?.table ?? null;
}

/** The FoodData row of an item ID, or -1. */
export function lanaiFoodRow(food: LanaiTable, id: number): number {
  for (let r = 0; r < food.rows; r++) if (food.u32(r, 0) >>> 0 === id >>> 0) return r;
  return -1;
}

/**
 * The row a new food copies: the food of the same kind with the nearest item ID (せだいサガール → ドリドリタケノコ),
 * else the nearest food of any kind. -1 when the table has no item rows.
 */
export function lanaiFoodTemplate(session: LanaiSession, food: LanaiTable, item: LanaiItem): number {
  const kinds = new Map(lanaiItems(session).map((it) => [it.id >>> 0, it.kind]));
  let best = -1;
  let score = Infinity;
  for (let r = 0; r < food.rows; r++) {
    const id = food.u32(r, 0) >>> 0;
    const kind = kinds.get(id);
    if (kind === undefined || id === item.id >>> 0) continue;
    const s = (kind === item.kind ? 0 : 0x100000) + Math.abs((id & 0xfffff) - (item.id & 0xfffff));
    if (s < score) [best, score] = [r, s];
  }
  return best;
}

/** Makes the item a food: a copy of the template row with the item's ID. Returns the new row. Call edited() after. */
export function lanaiAddFood(session: LanaiSession, food: LanaiTable, item: LanaiItem): number {
  const have = lanaiFoodRow(food, item.id);
  if (have >= 0) return have;
  const from = lanaiFoodTemplate(session, food, item);
  const row = food.addRow(from >= 0 ? from : undefined);
  food.setU32(row, 0, item.id >>> 0);
  return row;
}

/** Drops the item's food row when an edit added it (the ROM's rows stay). Call edited() after. */
export function lanaiRemoveFood(food: LanaiTable, item: LanaiItem): boolean {
  const row = lanaiFoodRow(food, item.id);
  if (row < food.originalRows) return false;
  food.removeRow(row);
  return true;
}
