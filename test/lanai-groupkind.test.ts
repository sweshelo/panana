// The kind of a group's maps (src/lanai/groupKind.ts: MapGroup +0x2E bits 0〜2), with the ROM: ウッキー大騒動's
// サルの里 is a dungeon (1) and 農場村 a village (4), and a change keeps the byte's other bits.
import { beforeAll, describe, expect, test } from 'bun:test';
import { lanaiContents } from '../src/lanai/contents';
import { lanaiGroupKind, setLanaiGroupKind } from '../src/lanai/groupKind';
import { lanaiMaps } from '../src/lanai/maps';
import { LanaiSession } from '../src/lanai/session';
import { openImages } from '../src/rom/dump';
import { hasLanai, LANAI_BASE, LANAI_UPDATE } from './env';

describe.skipIf(!hasLanai)('RPG FREE! kind of a map group', () => {
  let s: LanaiSession;
  beforeAll(async () => {
    const dump = await openImages(
      [Bun.file(LANAI_BASE), Bun.file(LANAI_UPDATE)],
      (f) => (f as unknown as { name: string }).name,
    );
    s = await LanaiSession.open(dump, { fresh: true });
  }, 300000);

  test('the ROM: サルの里 is a dungeon, 農場村 a village', async () => {
    const maps = await lanaiMaps(s, lanaiContents(s)[4]!);
    const t = maps.contentTable('MapGroup')!;
    expect([maps.groupName(1), lanaiGroupKind(t, 1)]).toEqual(['サルの里', 1]);
    expect([maps.groupName(2), lanaiGroupKind(t, 2)]).toEqual(['農場村', 4]);
  });

  test('setting the kind changes bits 0〜2 only', async () => {
    const maps = await lanaiMaps(s, lanaiContents(s)[4]!);
    const t = maps.contentTable('MapGroup')!;
    const was = t.u8(1, 0x2e);
    setLanaiGroupKind(t, 1, 4);
    expect(t.u8(1, 0x2e)).toBe((was & ~7) | 4);
    setLanaiGroupKind(t, 1, 1);
    expect(t.u8(1, 0x2e)).toBe(was);
    expect(t.changed).toBe(false);
  });
});
