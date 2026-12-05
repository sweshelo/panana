// RPG FREE!'s foods of ふれあい (src/lanai/food.ts): せだいサガール has no FoodData row (so it is never listed), and
// making it a food adds a row that the MOD's CF3F0000 carries.
import { beforeAll, describe, expect, test } from 'bun:test';
import { parseArchive } from '../src/archive/gsarc';
import {
  FOOD_ARCHIVE,
  FOOD_TABLE,
  lanaiAddFood,
  lanaiFoodRow,
  lanaiFoodTable,
  lanaiRemoveFood,
} from '../src/lanai/food';
import { lanaiItems } from '../src/lanai/items';
import { archiveTables, LanaiSession } from '../src/lanai/session';
import { openImages } from '../src/rom/dump';
import { hasLanai, LANAI_BASE, LANAI_UPDATE } from './env';

const SAGAR = 0x80000243;
const DORIDORI = 0x80000242;

describe.skipIf(!hasLanai)('RPG FREE! foods (ROM)', () => {
  let session: LanaiSession;
  beforeAll(async () => {
    const dump = await openImages(
      [Bun.file(LANAI_BASE), Bun.file(LANAI_UPDATE)],
      (f) => (f as unknown as { name: string }).name,
    );
    session = await LanaiSession.open(dump, { fresh: true });
  }, 300000);

  test('せだいサガール becomes a food, copying ドリドリタケノコ, and the MOD carries the row', async () => {
    const food = (await lanaiFoodTable(session))!;
    expect(food.rows).toBe(146);
    expect(lanaiFoodRow(food, SAGAR)).toBe(-1);
    const doridori = lanaiFoodRow(food, DORIDORI);
    expect(doridori).toBeGreaterThan(0);
    const sagar = lanaiItems(session).find((it) => it.id >>> 0 === SAGAR)!;

    const row = lanaiAddFood(session, food, sagar);
    session.edited();
    expect(row).toBe(146);
    expect(food.u32(row, 0) >>> 0).toBe(SAGAR);
    expect(food.row(row).slice(4)).toEqual(food.row(doridori).slice(4));

    const arc = parseArchive(session.modFiles().get(FOOD_ARCHIVE)!);
    const out = archiveTables(FOOD_ARCHIVE, arc).find((t) => t.table.name === FOOD_TABLE)!.table;
    expect(out.rows).toBe(147);
    expect(lanaiFoodRow(out, SAGAR)).toBe(146);

    expect(lanaiRemoveFood(food, sagar)).toBe(true);
    session.edited();
    expect(food.rows).toBe(146);
    expect(session.modFiles().has(FOOD_ARCHIVE)).toBe(false);
    // the ROM's rows stay
    const dori = lanaiItems(session).find((it) => it.id >>> 0 === DORIDORI)!;
    expect(lanaiRemoveFood(food, dori)).toBe(false);
  }, 300000);
});
