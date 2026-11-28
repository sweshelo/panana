// The character an action of a range names (src/lanai/actionCharas.ts): 範囲に入ると店 (0x33) the clerk, 範囲に入ると
// キャラが話す (0x35 / 0x36) the speaker, as the EventObject row of a section 5 record of the same map.
import { afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { lanaiCharaArgs, lanaiCharaIssues, lanaiClerkLook, lanaiShopLookIssues } from '../src/lanai/actionCharas';
import { LANAI_SHOP_CLERK_LOOK, lanaiShops } from '../src/lanai/shops';
import { lanaiContents } from '../src/lanai/contents';
import { lanaiMaps } from '../src/lanai/maps';
import { LanaiSession } from '../src/lanai/session';
import { openImages } from '../src/rom/dump';
import { hasLanai, LANAI_BASE, LANAI_UPDATE } from './env';

test('the range actions name a character by one argument', () => {
  expect(lanaiCharaArgs(0x80000033)).toEqual([4]);
  expect(lanaiCharaArgs(0x80000035)).toEqual([3]);
  expect(lanaiCharaArgs(0x80000036)).toEqual([3]);
  expect(lanaiCharaArgs(0x80000032)).toEqual([]);
});

describe.skipIf(!hasLanai)('RPG FREE! range characters (ROM)', () => {
  let session: LanaiSession;
  beforeAll(async () => {
    const dump = await openImages(
      [Bun.file(LANAI_BASE), Bun.file(LANAI_UPDATE)],
      (f) => (f as unknown as { name: string }).name,
    );
    session = await LanaiSession.open(dump, { fresh: true });
  }, 300000);
  afterEach(() => session.revertAll());

  test('every shipped range names a character of its map', async () => {
    for (const c of lanaiContents(session)) expect(lanaiCharaIssues(await lanaiMaps(session, c))).toEqual([]);
  }, 300000);

  test('a range shop without its clerk is reported (the game crashes after the line)', async () => {
    const maps = await lanaiMaps(session, lanaiContents(session)[97]!);
    const t = maps.eventTable(1)!;
    expect(t.u32(1, 0x10)).toBe(0x80000033);
    expect(t.u32(1, 0x24)).not.toBe(0);
    t.setU32(1, 0x24, 0);
    const issues = lanaiCharaIssues(maps);
    expect(issues).toMatchObject([{ map: 'S01001F01', index: 0, event: 1, action: 0x10, arg: 4, value: 0 }]);
  }, 300000);

  test('every shipped range shop shows its clerk on the shop screen (Shop +0x0C = the clerk MapChara row)', async () => {
    for (const c of lanaiContents(session)) {
      const shops = (await lanaiShops(session, c))!;
      expect(lanaiShopLookIssues(await lanaiMaps(session, c), shops)).toEqual([]);
    }
  }, 300000);

  test('a range shop whose Shop +0x0C is 0 (an empty Denpa person) is reported with the look it needs', async () => {
    const c = lanaiContents(session)[97]!;
    const maps = await lanaiMaps(session, c);
    const shops = (await lanaiShops(session, c))!;
    const chara = maps.eventTable(1)!.u32(1, 0x24);
    const expected = lanaiClerkLook(maps, 1, chara);
    expect(expected).not.toBe(0);
    expect(shops.shopTable.u32(0, LANAI_SHOP_CLERK_LOOK)).toBe(expected);
    shops.shopTable.setU32(0, LANAI_SHOP_CLERK_LOOK, 0);
    expect(lanaiShopLookIssues(maps, shops)).toMatchObject([{ event: 1, shop: 0, chara, expected, actual: 0 }]);
  }, 300000);
});
