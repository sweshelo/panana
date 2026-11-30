// RPG FREE!'s seasonal events (naauao lanai/events.md): the イベントキャッチ (a limited set of 電波人間 to catch) and the
// イベントショップ (limited shops on the island).
// - When: rows of CheckinData (A9DF0000, checkin.md §5) share their conditions (a date range, events.md §4) and come in
//   bundles: rows whose reward (0x13 / 0x1E / 0x21 / 0x25) opens a feature for a while by its number in the value
//   (0x88 イベントキャッチ, 0x86 イベントショップ, 0xA1 福袋ショップ; save keys 0x17 / 0x18 [number]), a row that writes
//   the season number 1〜12 to FlagData key 0x52 [0x1B9] (reward 0x09) and notice rows (お知らせ).
// - Who: the first 12 rows of CheckinDeliVersion (reward 0x1C, value 0x88) name, for the same dates, the hash of the
//   pool in 1AC10000 (+0x44): lotRareDenpa_Limited_1〜12.bin (LotRareDenpa, 6 rows × 0x78). The season number is not
//   what picks it. Each denpa is drawn by its weight (+0x5F, all 1) among the ones not caught yet (FUN_001EAD40).
// - What is sold: master ShopIsland (8 rows × 0x2C): +0x00 the Shop row ID of content 0 (the island), +0x10 the text,
//   +0x14 / +0x18 / +0x1C the condition that opens it (kind 0x16: a feature's time is running) and +0x20〜+0x28 the
//   one that closes it. The stock is content 0's ShopItem.
import { u32 } from '../util/bytes';
import {
  CHECKIN_ARCHIVE,
  CHECKIN_TABLES,
  rewardRows,
  TIMED_FEATURE_REWARDS,
  type RewardCondition,
  type RewardRow,
} from './codes';
import { lanaiContents } from './contents';
import { lanaiShops, type LanaiContentShops, type LanaiShopRow } from './shops';
import type { LanaiSession } from './session';
import type { LanaiTable } from './table';

/** The feature numbers the event rows open (the reward's value; ShopIsland +0x14). */
export const EVENT_CATCH = 0x88;
export const EVENT_SHOP = 0x86;
export const EVENT_JEWEL_SHOP = 0x87;
export const EVENT_LUCKY_BAG_SHOP = 0xa1;
export const EVENT_FEATURES: Record<number, string> = {
  [EVENT_CATCH]: 'イベントキャッチ',
  [EVENT_SHOP]: 'イベントショップ',
  [EVENT_JEWEL_SHOP]: '特別ショップ',
  [EVENT_LUCKY_BAG_SHOP]: '福袋ショップ',
};
/** FlagData key 0x52 [0x1B9]: the season number (reward 0x09), the N of lotRareDenpa_Limited_<N>. */
export const SEASON_KEY = 0x52;
export const SEASON_INDEX = 0x1b9;
const SEASON_REWARD = 0x09;

export const EVENT_CATCH_ARCHIVE = '1AC10000';
const POOL_FILE = /^lotRareDenpa_Limited_(\d+)\.bin$/;
export const EVENT_SHOP_TABLE = 'ShopIsland';
const SHOP_ISLAND_SHOP = 0x00;
const SHOP_ISLAND_OPEN = 0x14;
const SHOP_ISLAND_CLOSE = 0x20;
/** The condition kind of a feature's time (FUN_002FD124). */
export const TIMED_FEATURE_CONDITION = 0x16;
/** CheckinDeliVersion: the rows that pick the catch pool (reward 0x1C, value 0x88, +0x44 the pool's hash). */
const POOL_TABLE = 'CheckinDeliVersion';
const POOL_REWARD = 0x1c;
/** LotRareDenpa +0x5F: the draw weight. */
export const DENPA_WEIGHT = 0x5f;

/** A feature a row opens, or undefined. */
export const openedFeature = (r: RewardRow): number | undefined =>
  TIMED_FEATURE_REWARDS.has(r.reward) && EVENT_FEATURES[r.value] ? r.value : undefined;

/** The season number a row writes, or undefined. */
export const writtenSeason = (r: RewardRow): number | undefined =>
  r.reward === SEASON_REWARD && r.value === SEASON_INDEX ? r.count & 0xff : undefined;

export interface LanaiEventBundle {
  /** The checkin table (CheckinData …). */
  table: string;
  /** Its rows in the bundle (in order). */
  rows: RewardRow[];
  /** The conditions every row of the bundle has (the empty ones left out). */
  conditions: RewardCondition[];
  /** The season number written (1〜12), or undefined. */
  season?: number;
  /** The features opened (EVENT_FEATURES). */
  opens: number[];
  /** The bundle's name: the first line of its first notice after 「お知らせ」 (「お正月イベント開催中！」). */
  title: string;
  /** The CheckinDeliVersion row of the same conditions that picks the catch pool, and the pool's hash. */
  pool?: { row: RewardRow; entry: number };
}

const condKey = (r: RewardRow): string => r.conditions.map((c) => `${c.kind}:${c.a}:${c.b}`).join(' ');

/** The title of a notice: its first line that is not the heading 「お知らせ」. */
function noticeTitle(message: string): string {
  return (
    message
      .split('\n')
      .map((l) => l.trim())
      .find((l) => l && l !== 'お知らせ') ?? ''
  );
}

/** Groups a table's rows into runs of the same conditions and keeps the runs that open an event or set the season. */
export function eventBundles(table: string, rows: RewardRow[]): LanaiEventBundle[] {
  const out: LanaiEventBundle[] = [];
  let run: RewardRow[] = [];
  const flush = (): void => {
    const opens = [...new Set(run.map(openedFeature).filter((f) => f !== undefined))];
    const season = run.map(writtenSeason).find((s) => s !== undefined);
    if (opens.length || season !== undefined) {
      const notice = run.find((r) => r.message.trim());
      out.push({
        table,
        rows: run,
        conditions: run[0]!.conditions.filter((c) => c.kind || c.a || c.b),
        season,
        opens,
        title: notice ? noticeTitle(notice.message) : '',
      });
    }
    run = [];
  };
  for (const r of rows) {
    if (run.length && condKey(run[0]!) !== condKey(r)) flush();
    run.push(r);
  }
  if (run.length) flush();
  return out;
}

/** The rows that pick a catch pool (CheckinDeliVersion: reward 0x1C, value 0x88). */
export const poolPicks = (rows: RewardRow[]): RewardRow[] =>
  rows.filter((r) => r.reward === POOL_REWARD && r.value === EVENT_CATCH);

/** Puts each bundle that opens the catch with the pool pick of the same conditions. */
export function attachPools(bundles: LanaiEventBundle[], picks: RewardRow[]): void {
  for (const b of bundles) {
    if (!b.opens.includes(EVENT_CATCH)) continue;
    const pick = picks.find((p) => condKey(p) === condKey(b.rows[0]!));
    if (pick) b.pool = { row: pick, entry: pick.args[0] >>> 0 };
  }
}

/** The event bundles of every checkin table (A9DF0000), with the pools CheckinDeliVersion picks. */
export async function lanaiEventSchedule(session: LanaiSession): Promise<LanaiEventBundle[]> {
  const tables = await session.tablesIn(CHECKIN_ARCHIVE);
  const rowsOf = (name: string): RewardRow[] => {
    const t = tables.find((r) => r.table.name === name)?.table;
    return t ? rewardRows(session, t) : [];
  };
  const out = CHECKIN_TABLES.flatMap((name) => eventBundles(name, rowsOf(name)));
  attachPools(out, poolPicks(rowsOf(POOL_TABLE)));
  return out;
}

export interface LanaiCatchDenpa {
  row: number;
  id: number;
  name: string;
  voice: string;
  ugc: string;
  /** The draw weight (+0x5F). */
  weight: number;
  /** The row's bytes (the look and abilities after the strings, not read yet). */
  bytes: Uint8Array;
}

export interface LanaiCatchPool {
  /** N of lotRareDenpa_Limited_<N> (the season number). */
  season: number;
  file: string;
  entry: number;
  table: LanaiTable;
  denpa: LanaiCatchDenpa[];
}

/** The catch pools of 1AC10000, by season number. */
export async function lanaiCatchPools(session: LanaiSession): Promise<LanaiCatchPool[]> {
  const refs = await session.tablesIn(EVENT_CATCH_ARCHIVE);
  const out: LanaiCatchPool[] = [];
  for (const ref of refs) {
    const m = POOL_FILE.exec(ref.file ?? '');
    if (!m) continue;
    const t = ref.table;
    out.push({
      season: Number(m[1]),
      file: ref.file!,
      entry: ref.entry,
      table: t,
      denpa: Array.from({ length: t.rows }, (_, row) => ({
        row,
        id: t.rowId(row),
        name: session.plain(t, row, 'name'),
        voice: session.plain(t, row, 'voice'),
        ugc: session.plain(t, row, 'UGC'),
        weight: t.u8(row, DENPA_WEIGHT),
        bytes: t.row(row),
      })),
    });
  }
  return out.sort((a, b) => a.season - b.season);
}

export interface LanaiEventShop {
  /** Row of ShopIsland. */
  row: number;
  /** The feature that opens it (EVENT_FEATURES): the open condition is kind 0x16 on it. */
  feature: number;
  /** The conditions that open and close it (a, b, kind). */
  open: RewardCondition;
  close: RewardCondition;
  /** The Shop row ID it names, and its row in content 0's Shop (-1: not found). */
  shopId: number;
  shopRow: number;
  text: string;
  stock: LanaiShopRow[];
}

/** The shops of ShopIsland that a feature opens, with their stock (content 0's Shop / ShopItem). */
export async function lanaiEventShops(session: LanaiSession): Promise<LanaiEventShop[]> {
  const t = session.table(EVENT_SHOP_TABLE);
  if (!t) return [];
  const island = lanaiContents(session)[0];
  const shops: LanaiContentShops | null = island ? await lanaiShops(session, island) : null;
  const out: LanaiEventShop[] = [];
  for (let row = 0; row < t.rows; row++) {
    const cond = (at: number): RewardCondition => ({
      a: t.u32(row, at),
      b: t.u32(row, at + 4),
      kind: t.u8(row, at + 8),
    });
    const open = cond(SHOP_ISLAND_OPEN);
    if (open.kind !== TIMED_FEATURE_CONDITION) continue;
    const feature = open.a;
    const shopId = u32(t.row(row), SHOP_ISLAND_SHOP);
    const shopRow = shops ? shops.shopTable.find(shopId) : -1;
    out.push({
      row,
      feature,
      open,
      close: cond(SHOP_ISLAND_CLOSE),
      shopId,
      shopRow,
      text: session.plain(t, row, 'flavor_msg'),
      stock: shops && shopRow >= 0 ? shops.rows(shopRow) : [],
    });
  }
  return out;
}
