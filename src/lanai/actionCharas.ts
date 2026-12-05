// The arguments of an action that name a character of the map: 範囲に入ると店 (0x33) names the clerk, 範囲に入るとキャラが
// 話す (0x35 / 0x36) the speaker, by the EventObject row of a section 5 record of the same map. Every shipped range
// (45 of type 0x33) names such a record; with none (0, or a row no section 5 record of the map has) the game shows the
// line and then crashes on the missing character (an object of 0 whose method it calls: PC 0, from 0x00303984).
import { recCellPos } from '../game/sections';
import { u32 } from '../util/bytes';
import { LANAI_ACTIONS } from './actions';
import { LANAI_EVENT_ACTIONS, LANAI_LAYOUTS, type LanaiMapInfo, type LanaiMaps } from './maps';
import { LANAI_EO_MODEL } from './mapObjects';
import { LANAI_SHOP_CLERK_LOOK, LANAI_SHOP_RANGE_ACTION, lanaiClerks, type LanaiContentShops } from './shops';

/** The section of the characters (NPCs) the argument names. */
export const LANAI_CHARA_SECTION = 5;
/** The section of the ranges whose actions name them. */
export const LANAI_RANGE_SECTION = 8;

/** The arguments of an action type that name a character (actions.ts `pick` 'chara'). */
export function lanaiCharaArgs(type: number): number[] {
  const pick = LANAI_ACTIONS[type]?.pick ?? {};
  return Object.entries(pick)
    .filter(([, kind]) => kind === 'chara')
    .map(([a]) => Number(a));
}

/** A character of a map: a section 5 record and the EventObject row it places. */
export interface LanaiMapChara {
  /** EventObject row. */
  row: number;
  /** Index of the record in section 5. */
  index: number;
  x: number;
  y: number;
}

/** The characters (section 5 records) of a map. */
export function lanaiMapCharas(maps: LanaiMaps, info: LanaiMapInfo): LanaiMapChara[] {
  const recs = maps.doc(info).recs[LANAI_CHARA_SECTION] ?? [];
  return recs.map((r, index) => {
    const [x, y] = recCellPos(r, LANAI_LAYOUTS[LANAI_CHARA_SECTION]!);
    return { row: u32(r.raw, 4), index, x, y };
  });
}

/** What is wrong with a character argument on a map, or null when a section 5 record of the map places that row. */
export function lanaiCharaProblem(maps: LanaiMaps, info: LanaiMapInfo, value: number): string | null {
  if (lanaiMapCharas(maps, info).some((c) => c.row === value && value !== 0)) return null;
  return value === 0
    ? 'キャラが選ばれていません。ゲームは台詞のあと止まります (クラッシュ)。このマップの区画 5 のキャラを選んでください。'
    : `イベント #${value} を置いた区画 5 のレコードがこのマップにありません。ゲームは台詞のあと止まります (クラッシュ)。`;
}

/** A range of a map whose action names a character the map does not have. */
export interface LanaiCharaIssue {
  map: string;
  /** Index of the range in section 8. */
  index: number;
  group: number;
  /** EventObject row of the range. */
  event: number;
  /** Offset of the action's type. */
  action: number;
  type: number;
  /** The argument (0-based) and its value. */
  arg: number;
  value: number;
  problem: string;
}

/** Every range of the content's maps whose character argument names no character of its map. */
export function lanaiCharaIssues(maps: LanaiMaps): LanaiCharaIssue[] {
  const out: LanaiCharaIssue[] = [];
  for (const info of maps.maps) {
    if (info.world) continue;
    const t = maps.eventTable(info.dungeon);
    if (!t) continue;
    (maps.doc(info).recs[LANAI_RANGE_SECTION] ?? []).forEach((r, index) => {
      // types 100+ of section 8 are props, not ranges (EventSelect.tsx)
      if (u32(r.raw, 0) >= 100) return;
      const event = u32(r.raw, 4);
      if (event <= 0 || event >= t.rows) return;
      for (const action of LANAI_EVENT_ACTIONS) {
        const type = t.u32(event, action);
        for (const arg of lanaiCharaArgs(type)) {
          const value = t.u32(event, action + 4 + arg * 4);
          const problem = lanaiCharaProblem(maps, info, value);
          if (problem)
            out.push({ map: info.name, index, group: info.dungeon, event, action, type, arg, value, problem });
        }
      }
    });
  }
  return out;
}

/** The argument of 範囲に入ると店 that names its clerk. */
export const LANAI_RANGE_SHOP_CLERK_ARG = 4;

/**
 * The look the shop's screen should show for a range shop's clerk: the MapChara row (EventObject +0x5A) of the character
 * its argument 5 names, which Shop +0x0C must hold (LANAI_SHOP_CLERK_LOOK).
 */
export function lanaiClerkLook(maps: LanaiMaps, group: number, chara: number): number {
  const t = maps.eventTable(group);
  return t && chara > 0 && chara < t.rows ? t.u16(chara, LANAI_EO_MODEL) : 0;
}

/** A shop a range opens whose Shop +0x0C is not its clerk's look. */
export interface LanaiShopLookIssue {
  group: number;
  /** EventObject row of the range, and the offset of its action. */
  event: number;
  action: number;
  /** The Shop row it opens. */
  shop: number;
  /** The clerk (EventObject row) and the MapChara row it looks like. */
  chara: number;
  expected: number;
  /** Shop +0x0C now. */
  actual: number;
}

/** The range shops (範囲に入ると店) whose Shop +0x0C is not the look of the clerk they name. */
export function lanaiShopLookIssues(maps: LanaiMaps, shops: LanaiContentShops): LanaiShopLookIssue[] {
  const out: LanaiShopLookIssue[] = [];
  for (const c of lanaiClerks(maps, shops)) {
    if (c.type !== LANAI_SHOP_RANGE_ACTION) continue;
    const t = maps.eventTable(c.group)!;
    const chara = t.u32(c.event, c.action + 4 + LANAI_RANGE_SHOP_CLERK_ARG * 4);
    if (chara <= 0 || chara >= t.rows || c.shop < 0 || c.shop >= shops.shopTable.rows) continue;
    const expected = lanaiClerkLook(maps, c.group, chara);
    const actual = shops.shopTable.u32(c.shop, LANAI_SHOP_CLERK_LOOK);
    if (expected !== actual)
      out.push({ group: c.group, event: c.event, action: c.action, shop: c.shop, chara, expected, actual });
  }
  return out;
}

/** The message for a shop whose screen would show another clerk than its range names. */
export function lanaiShopLookProblem(i: LanaiShopLookIssue): string {
  return `店 ${i.shop} の画面の店員 (Shop +0x0C) が MapChara 行 ${i.actual} で、範囲が選んだ店員 (イベント #${i.chara}) の見た目 (行 ${i.expected}) と違います。${i.actual === 0 ? '0 では空の電波人間が出ます。' : ''}`;
}
