// 電波人間のRPG FREE! (lanai) seasonal events (naauao lanai/events.md): the bundles of CheckinData, the catch pools of
// 1AC10000 and the event shops of ShopIsland. The grouping needs no ROM; the rest needs the Base and Update CIAs
// (test/env.ts) and is skipped without them.
import { beforeAll, describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { CATCH_EQUIP, CATCH_NAME, CATCH_WEIGHT, lanaiCatchDenpaLook } from '../src/lanai/catchDenpa';
import type { RewardRow } from '../src/lanai/codes';
import { LANAI_EQUIP_SLOTS } from '../src/lanai/equipment';
import {
  EVENT_CATCH,
  EVENT_LUCKY_BAG_SHOP,
  EVENT_SHOP,
  attachPools,
  eventBundles,
  lanaiCatchPools,
  lanaiEventSchedule,
  lanaiEventShops,
  SEASON_INDEX,
} from '../src/lanai/events';
import { LanaiEventView, loadLanaiEvents } from '../src/lanai/EventPage';
import { LanaiSession } from '../src/lanai/session';
import { openImages } from '../src/rom/dump';
import { hasLanai, LANAI_BASE, LANAI_UPDATE } from './env';

const row = (n: number, a: number, reward: number, value: number, count = 0, message = ''): RewardRow => ({
  row: n,
  id: 0x80000000 | n,
  kind: 0x80000000,
  conditions: [
    { kind: 0x61, a, b: 769 },
    { kind: 0, a: 0, b: 0 },
    { kind: 0, a: 0, b: 0 },
    { kind: 0, a: 0, b: 0 },
  ],
  message,
  reward,
  value,
  count,
  args: [0, 0, 0],
  group: 0xffff,
});

describe('lanai events (no ROM)', () => {
  test('the equipment slots are 顔・首・背・腕・脚・服, and a candidate has a field for each', () => {
    expect([0x80, 0x90, 0xc0, 0xa0, 0xb0, 0xd0].map((k) => LANAI_EQUIP_SLOTS[k]!.label)).toEqual([
      '顔',
      '首',
      '背',
      '腕',
      '脚',
      '服',
    ]);
    expect(CATCH_EQUIP.slice(0, 6).map((e) => [e.label, e.at])).toEqual([
      ['顔', 0x30],
      ['首', 0x34],
      ['背', 0x40],
      ['腕', 0x38],
      ['脚', 0x3c],
      ['服', 0x44],
    ]);
  });

  test('rows of the same conditions make a bundle; runs without an event are left out', () => {
    const b = eventBundles('CheckinData', [
      row(0, 101, 0x02, 0x80000001, 1),
      row(1, 214, 0x25, EVENT_CATCH, 214),
      row(2, 214, 0x25, EVENT_SHOP, 214),
      row(3, 214, 0x09, SEASON_INDEX, 2),
      row(4, 214, 0x06, 0, 0, 'お知らせ\nバレンタインイベント開催中！\n…'),
      row(5, 318, 0x00, 100),
    ]);
    expect(b).toHaveLength(1);
    expect(b[0]!.rows.map((r) => r.row)).toEqual([1, 2, 3, 4]);
    expect(b[0]!.opens).toEqual([EVENT_CATCH, EVENT_SHOP]);
    expect(b[0]!.season).toBe(2);
    expect(b[0]!.title).toBe('バレンタインイベント開催中！');
    expect(b[0]!.conditions).toHaveLength(1);
    // CheckinDeliVersion's row of the same dates picks the pool by its hash (+0x44)
    const pick = { ...row(9, 214, 0x1c, EVENT_CATCH), args: [0x93cdc400, 0, 0] as [number, number, number] };
    attachPools(b, [{ ...row(8, 318, 0x1c, EVENT_CATCH), args: [1, 0, 0] }, pick]);
    expect(b[0]!.pool?.entry).toBe(0x93cdc400);
    expect(b[0]!.pool?.row.row).toBe(9);
  });
});

describe.skipIf(!hasLanai)('lanai events (ROM)', () => {
  let session: LanaiSession;
  beforeAll(async () => {
    const dump = await openImages(
      [Bun.file(LANAI_BASE), Bun.file(LANAI_UPDATE)],
      (f) => (f as { name?: string }).name ?? '',
    );
    session = await LanaiSession.open(dump);
  });

  test('CheckinData has the 12 seasons (catch and shop) and the 福袋 shop', async () => {
    const all = await lanaiEventSchedule(session);
    const seasons = all.filter((b) => b.season !== undefined);
    expect(seasons.map((b) => b.season)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    for (const b of seasons) expect(b.opens).toEqual([EVENT_CATCH, EVENT_SHOP]);
    expect(seasons[0]!.title).toBe('お正月イベント開催中！');
    expect(seasons[11]!.title).toBe('クリスマスイベント開催中！');
    expect(seasons.every((b) => b.rows.some((r) => r.message.includes('イベントキャッチへGo')))).toBe(true);
    expect(all.filter((b) => b.opens.includes(EVENT_LUCKY_BAG_SHOP))).toHaveLength(2);
    // each season's pool is the Limited table of its number (picked by CheckinDeliVersion, not by the season number)
    const pools = await lanaiCatchPools(session);
    for (const b of seasons) expect(pools.find((p) => p.entry === b.pool?.entry)?.season).toBe(b.season!);
  });

  test('1AC10000 has lotRareDenpa_Limited_1〜12 of 6 rows', async () => {
    const pools = await lanaiCatchPools(session);
    expect(pools.map((p) => p.season)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    for (const p of pools) expect(p.denpa).toHaveLength(6);
    expect(pools.every((p) => p.denpa.every((d) => d.weight === 1))).toBe(true);
    expect(pools[0]!.denpa[0]!.name).toBe('ダイコク');
    expect(pools[11]!.denpa.map((d) => d.name)).toContain('サンタ');
  });

  test('ShopIsland rows 0〜2 open island Shop rows 5〜7', async () => {
    const shops = await lanaiEventShops(session);
    expect(shops.map((s) => [s.row, s.feature, s.shopRow])).toEqual([
      [0, EVENT_SHOP, 5],
      [1, 0x87, 6],
      [2, EVENT_LUCKY_BAG_SHOP, 7],
    ]);
    for (const s of shops) expect([s.open.kind, s.open.a, s.close.kind]).toEqual([0x16, s.feature, 0]);
    expect(shops[0]!.stock.length).toBeGreaterThan(100);
    expect(shops[2]!.stock).toHaveLength(8);
  });

  test('the page shows a season with its pool and shop, and a shop with its stock', async () => {
    const data = await loadLanaiEvents(session);
    const season = renderToString(createElement(LanaiEventView, { session, data, arg: 'CheckinData.3' }));
    expect(season).toContain('お正月イベント開催中！');
    expect(season).toContain('lotRareDenpa_Limited_1.bin');
    expect(season).toContain('ダイコク');
    expect(season).toContain('1/1〜1/8');
    expect(season).toContain('16.7%');
    expect(season).toContain('#/events/shop.0');
    const shop = renderToString(createElement(LanaiEventView, { session, data, arg: 'shop.2' }));
    expect(shop).toContain('福袋ショップ');
    expect(shop).toContain('#/shops/0.7');
  });

  test('the look of a candidate: ダイコク of Limited_1 (pattern, colours, head, body, level, equipment)', async () => {
    const pool = (await lanaiCatchPools(session))[0]!;
    const look = lanaiCatchDenpaLook(session, pool.table, 0);
    expect([look.pattern, look.colors, look.headRow, look.bodyRow]).toEqual([4, [0x21, 3], 14, 19]);
    expect(look.appearance.level).toBe(48);
    expect(look.appearance.antennaGroup).toBe(4);
    expect(look.equipment.map((i) => i.id >>> 0)).toEqual([0x8000094f, 0x800009a1, 0x800009d1]); // 顔 だいこくのおめん, 背 たからぶね, 腕 うちでのこづち
  });

  test('editing a candidate goes to 1AC10000, and the page shows its editor', async () => {
    const s = await LanaiSession.open(
      await openImages([Bun.file(LANAI_BASE), Bun.file(LANAI_UPDATE)], (f) => (f as { name?: string }).name ?? ''),
    );
    const data = await loadLanaiEvents(s);
    const t = data.pools[0]!.table;
    s.setText(t, 1, CATCH_NAME, 'テスト');
    t.setU8(1, CATCH_WEIGHT, 3);
    s.edited();
    expect(s.plain(t, 1, 'name')).toBe('テスト');
    expect(s.modFiles().has('1AC10000')).toBe(true);
    const html = renderToString(createElement(LanaiEventView, { session: s, data, arg: 'catch.1.1' }));
    expect(html).toContain('テスト');
    expect(html).toContain('装備');
    expect(html).toContain('#/events/catch.1.0');
    // weights 1 + 3 + 1 × 4: the edited one is first 3/8
    expect(html).toContain('37.5%');
  });
});
