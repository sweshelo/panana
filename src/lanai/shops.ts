// RPG FREE!'s shops (naauao lanai/shops.md): every content's archive has a Shop table (0x1C a row: +0x00 the ShopItem
// row ID of the shop's head row, +0x04 / +0x08 the room's model and camera …) and a ShopItem table (0x2C a row) where a
// head row (+0x00 = 0, +0x24 = 1) is followed by the shop's items (+0x00 item ID, +0x26 how many can be bought, …) up
// to the next head row. The EventObject rows of type 0x80000032 (店の人: a line, then the shop) and 0x80000033 (a range
// that opens the shop) open the Shop row their second argument names (a row number, or a row ID; one not found is row 0:
// FUN_0031C038, FUN_00474734 / FUN_0045B4B0). A content can have many shops, each opened by its own clerks (content 97).
//
// The stock of a shop is edited by laying the ShopItem rows out again in their order: the rows keep their places and
// row IDs, so a shop that grows or shrinks moves the shops after it (their Shop +0x00 is pointed at their head rows'
// new places). The table never gets fewer rows than it had: rows left over at the end become head rows of no shop.
import { equalBytes, u32, w32 } from '../util/bytes';
import type { LanaiContent } from './contents';
import { lanaiItems, type LanaiItem } from './items';
import { LANAI_EVENT_ACTIONS, LANAI_EVENT_SECTIONS, type LanaiMaps } from './maps';
import type { LanaiSession } from './session';
import { isRowId, type LanaiTable } from './table';

/** The action type of the clerks (actions.ts 店の人). */
export const LANAI_SHOP_ACTION = 0x80000032;
/** The action type of a range (section 8) whose clerk opens the shop when entered (actions.ts 範囲に入ると店). */
export const LANAI_SHOP_RANGE_ACTION = 0x80000033;
/** The offset in an action of the argument that names the shop (its second: the first is the line). */
export const LANAI_SHOP_ARG = 8;
/**
 * The shops whose bought counts (+0x26) are kept one by one: the save keeps 10 shops × 50 places (FlagData 0x99) by the
 * Shop row (FUN_001325DC); row 10 is not kept and a row above it is kept as the row modulo 10 (with that shop's counts).
 */
export const LANAI_SHOP_SAVE_SHOPS = 10;
/**
 * Shop +0x0C: the clerk the shop's screen shows, a MapChara row of the content (as EventObject +0x5A). Every shop a range
 * (範囲に入ると店) opens has its clerk's +0x5A here (45 of 45), as have the 33 clerks' shops (店の人) that are not 0; 0
 * is MapChara row 0, which shows an empty Denpa person (seen in Azahar).
 */
export const LANAI_SHOP_CLERK_LOOK = 0x0c;
export const LANAI_SHOP_TABLE = 'Shop';
export const LANAI_SHOP_ITEM_TABLE = 'ShopItem';

/**
 * ShopItem (naauao lanai/shops.md §2, read in FUN_002233EC and the code that buys): the item ID (or a random slot's
 * kind), a price passed to the price code (推定: its override), the display condition (+0x10 its type, +0x08 its number,
 * +0x0C the value compared), the head mark, the random slot's save index, the most one can buy (counted per shop and
 * place) and the most one can buy counted by +0x28 (shared by the rows with the same +0x28; it wins over +0x26).
 */
export const SHOP_ITEM = 0x00;
export const SHOP_PRICE = 0x04;
export const SHOP_COND_NUMBER = 0x08;
export const SHOP_COND_VALUE = 0x0c;
export const SHOP_COND = 0x10;
export const SHOP_HEAD = 0x24;
export const SHOP_SLOT = 0x25;
export const SHOP_LIMIT = 0x26;
export const SHOP_SHARED_LIMIT = 0x27;
export const SHOP_SHARED_COUNTER = 0x28;
/** The usual value of +0x20 (not known; the same in nearly every row). */
const SHOP_ITEM_20 = 0x800001bf;

/**
 * The kind (ItemDataCore +0x32) a row draws an item of, or -1: a row whose +0x00 is not 0 nor a row ID and whose +0x25 is
 * not 0 is a random slot. The game picks one of the items of that kind (ItemDataCore +0x30 bit 0 set, not in the list
 * yet; 0x55 and 0x56 are one kind) once a day and keeps it in the save at +0x25.
 */
export const lanaiShopSlotKind = (b: Uint8Array): number => {
  const v = u32(b, SHOP_ITEM);
  return v && !isRowId(v) && b[SHOP_SLOT] ? v & 0xff : -1;
};

/** A row of a shop's stock: the item and the row's bytes (the fields not known are kept). */
export interface LanaiShopRow {
  item: number;
  bytes: Uint8Array;
}

export interface LanaiShop {
  /** Row of the Shop table. */
  row: number;
  /** Its row ID. */
  id: number;
}

const isHead = (b: Uint8Array): boolean => u32(b, SHOP_ITEM) === 0 && b[SHOP_HEAD] === 1;

/** A stock row of `item` (a copy of `template`, the other fields as in an item row with no limit). */
export function lanaiShopRowBytes(template: Uint8Array | undefined, item: number): Uint8Array {
  const b = template && !isHead(template) ? template.slice() : defaultItemRow();
  w32(b, SHOP_ITEM, item >>> 0);
  b[SHOP_HEAD] = 0;
  return b;
}

/** A row of `item` from `template` with the fields of the row (not of the item) cleared: no condition, no slot, no limit. */
export function lanaiShopItemRow(template: Uint8Array | undefined, item: number): Uint8Array {
  const b = lanaiShopRowBytes(template, item);
  for (const o of [SHOP_PRICE, SHOP_COND_NUMBER, SHOP_COND_VALUE]) w32(b, o, 0);
  for (const o of [SHOP_COND, SHOP_SLOT, SHOP_LIMIT, SHOP_SHARED_LIMIT, SHOP_SHARED_COUNTER]) b[o] = 0;
  return b;
}

/** An item row as the shops of the stages have them: 0 except +0x20, the 0xD0 padding of the packed words. */
function defaultItemRow(): Uint8Array {
  const b = new Uint8Array(0x2c);
  for (const o of [0x10, 0x1c, 0x28]) b.fill(0xd0, o + 1, o + 4);
  w32(b, 0x20, SHOP_ITEM_20);
  return b;
}

const rowOf = (item: number, bytes: Uint8Array): LanaiShopRow => ({ item, bytes });

/** The rows of a table as they are now, or as read (`original`; rows an edit added are left out). */
function tableRows(t: LanaiTable, original: boolean): Uint8Array[] {
  const out: Uint8Array[] = [];
  for (let i = 0; i < (original ? t.originalRows : t.rows); i++)
    out.push((original ? t.originalRow(i) : t.row(i))?.slice() ?? new Uint8Array(t.rowSize));
  return out;
}

/** The head rows of a list of ShopItem rows, each with the rows of its stock. */
function segments(rows: Uint8Array[]): {
  prefix: Uint8Array[];
  heads: { at: number; head: Uint8Array; stock: Uint8Array[] }[];
} {
  const prefix: Uint8Array[] = [];
  const heads: { at: number; head: Uint8Array; stock: Uint8Array[] }[] = [];
  rows.forEach((b, at) => {
    if (isHead(b)) heads.push({ at, head: b, stock: [] });
    else (heads.at(-1)?.stock ?? prefix).push(b);
  });
  return { prefix, heads };
}

/** The ShopItem row a reference names in a list of rows (row IDs from the table; a small value is a row number). */
function findIn(t: LanaiTable, ref: number, count: number): number {
  if (!isRowId(ref)) return ref < count ? ref : -1;
  for (let i = 0; i < count; i++) if (t.rowId(i) === ref) return i;
  return -1;
}

/** The shops of one content (its Shop and ShopItem tables). */
export class LanaiContentShops {
  constructor(
    readonly session: LanaiSession,
    readonly content: LanaiContent,
    readonly shopTable: LanaiTable,
    readonly items: LanaiTable,
  ) {}

  /** The Shop rows (with the ones an edit added). */
  get shops(): LanaiShop[] {
    return Array.from({ length: this.shopTable.rows }, (_, row) => ({ row, id: this.shopTable.rowId(row) }));
  }

  /** The Shop row a clerk's argument names (a row number or a row ID; the game opens row 0 for one not found). */
  shopOf(selector: number): number {
    const at = this.shopTable.find(selector >>> 0);
    return at < 0 ? 0 : at;
  }

  /** Whether a Shop row was added by an edit (it can be removed again while it is the last). */
  added(shop: number): boolean {
    return shop >= this.shopTable.originalRows;
  }

  /**
   * Adds a shop with no stock: a copy of Shop row `from` (its room, camera …) whose +0x00 names a new head row at the
   * end of ShopItem. Returns its row.
   */
  addShop(from = 0): number {
    const t = this.items;
    const heads = Array.from({ length: t.rows }, (_, i) => i).filter((i) => isHead(t.row(i)));
    const at = t.addRow(heads[0]);
    if (heads[0] === undefined) {
      const b = defaultItemRow();
      b[SHOP_HEAD] = 1;
      t.setRow(at, b);
    }
    const row = this.shopTable.addRow(from);
    const id = t.rowId(at);
    this.shopTable.setU32(row, 0, isRowId(id) && t.rowIds.filter((x) => x === id).length === 1 ? id : at);
    return row;
  }

  /** Removes the last Shop row when an edit added it, with its head row and stock (the table is laid out again). */
  removeShop(shop: number): void {
    if (shop !== this.shopTable.rows - 1 || !this.added(shop)) throw new Error(`Shop の行 ${shop} は消せません`);
    if (this.editable(shop)) this.set(shop, []);
    this.shopTable.removeLastRow();
    // lay the table out again: the head row of no shop at the end goes
    const first = this.shops.find((s) => this.editable(s.row));
    if (first) this.set(first.row, this.rows(first.row));
  }

  /** The content's shop tables (null when its archive has none). */
  static async load(session: LanaiSession, content: LanaiContent): Promise<LanaiContentShops | null> {
    const tables = await session.tablesIn(content.archive);
    const shop = tables.find((t) => t.table.name === LANAI_SHOP_TABLE)?.table;
    const items = tables.find((t) => t.table.name === LANAI_SHOP_ITEM_TABLE)?.table;
    return shop && items ? new LanaiContentShops(session, content, shop, items) : null;
  }

  /** Shop +0x00 now / as read. */
  headRef(shop: number, original = false): number {
    return original
      ? u32(this.shopTable.originalRow(shop) ?? this.shopTable.row(shop), 0)
      : this.shopTable.u32(shop, 0);
  }

  private stockIn(rows: Uint8Array[], shop: number, original: boolean): LanaiShopRow[] {
    const at = findIn(this.items, this.headRef(shop, original), rows.length);
    if (at < 0 || !isHead(rows[at]!)) return [];
    const out: LanaiShopRow[] = [];
    for (let i = at + 1; i < rows.length && !isHead(rows[i]!); i++) out.push(rowOf(u32(rows[i]!, SHOP_ITEM), rows[i]!));
    return out;
  }

  /** The stock of a Shop row (empty when +0x00 names no head row). */
  rows(shop: number): LanaiShopRow[] {
    return this.stockIn(tableRows(this.items, false), shop, false);
  }

  originalRows(shop: number): LanaiShopRow[] {
    return this.stockIn(tableRows(this.items, true), shop, true);
  }

  /** The head row of a shop as it is now (-1: none). */
  headRow(shop: number): number {
    const at = this.items.find(this.headRef(shop));
    return at >= 0 && isHead(this.items.row(at)) ? at : -1;
  }

  /** Whether a Shop row names a head row (the others are shown, not edited). */
  editable(shop: number): boolean {
    return this.headRow(shop) >= 0;
  }

  /** The most items a shop of the content's archive had when read. */
  get originalMax(): number {
    return Math.max(0, ...this.shops.map((s) => this.originalRows(s.row).length));
  }

  /**
   * A row for an item added to a shop: a copy of the shop's first item row (or the content's), always shown, with no
   * limit. A kind (`item` below 0x80000000) makes a random slot with the next unused slot number.
   */
  newRow(shop: number, item: number): LanaiShopRow {
    const t = this.rows(shop).find((r) => r.item) ?? this.shops.flatMap((s) => this.rows(s.row)).find((r) => r.item);
    const b = lanaiShopItemRow(t?.bytes, item);
    if (item && !isRowId(item)) b[SHOP_SLOT] = this.nextSlot();
    return rowOf(item, b);
  }

  /** The lowest slot number no row of the content's ShopItem uses (the save keeps one item per number: 1〜99). */
  nextSlot(): number {
    const used = new Set<number>();
    for (let i = 0; i < this.items.rows; i++)
      if (lanaiShopSlotKind(this.items.row(i)) >= 0) used.add(this.items.u8(i, SHOP_SLOT));
    let n = 1;
    while (used.has(n) && n < LANAI_SHOP_SLOTS) n++;
    return n;
  }

  /** Writes a shop's stock (see the top of the file). */
  set(shop: number, stock: LanaiShopRow[]): void {
    const t = this.items;
    const { prefix, heads } = segments(tableRows(t, false));
    const k = heads.findIndex((h) => h.at === this.headRow(shop));
    if (k < 0) throw new Error(`Shop の行 ${shop} の品揃えの頭の行がありません`);
    // which segment each shop names (by its head row now)
    const named = this.shops.map((s) => heads.findIndex((h) => h.at === this.headRow(s.row)));
    heads[k]!.stock = stock.map((r) => lanaiShopRowBytes(r.bytes, r.item));
    // head rows of no shop at the end are the padding of an earlier edit (the ROM has none: one head row per Shop row)
    while (heads.length > 1 && !heads.at(-1)!.stock.length && !named.includes(heads.length - 1)) heads.pop();
    const flat: Uint8Array[] = [...prefix];
    const placed: number[] = [];
    for (const h of heads) {
      placed.push(flat.length);
      flat.push(h.head, ...h.stock);
    }
    // the table keeps at least the rows it was read with (the saved edits are rows by place)
    while (t.rows > Math.max(flat.length, t.originalRows)) t.removeLastRow();
    const pad = heads[0]!.head;
    while (flat.length < t.rows) flat.push(pad.slice());
    while (t.rows < flat.length) t.addRow();
    flat.forEach((b, i) => {
      const was = t.originalRow(i);
      if (was && equalBytes(was, b)) t.revertRow(i);
      else if (!equalBytes(t.row(i), b)) t.setRow(i, b);
    });
    // point the shops at their head rows' places
    this.shops.forEach((s, i) => {
      const seg = named[i]!;
      if (seg < 0) return;
      const at = placed[seg]!;
      const id = t.rowId(at);
      const was = this.headRef(s.row, true);
      const next =
        findIn(t, was, t.rows) === at ? was : isRowId(id) && t.rowIds.filter((x) => x === id).length === 1 ? id : at;
      if (next !== this.headRef(s.row)) this.shopTable.setU32(s.row, 0, next);
    });
  }

  /** Whether a shop's stock differs from the ROM's. */
  changed(shop: number): boolean {
    const a = this.rows(shop);
    const b = this.originalRows(shop);
    return a.length !== b.length || a.some((r, i) => !equalBytes(r.bytes, b[i]!.bytes));
  }
}

const loaded = new WeakMap<LanaiSession, Map<number, Promise<LanaiContentShops | null>>>();

/** The shops of a content, read once per session. */
export function lanaiShops(session: LanaiSession, content: LanaiContent): Promise<LanaiContentShops | null> {
  const m = loaded.get(session) ?? new Map<number, Promise<LanaiContentShops | null>>();
  loaded.set(session, m);
  let p = m.get(content.index);
  if (!p) {
    p = LanaiContentShops.load(session, content);
    p.catch(() => m.delete(content.index));
    m.set(content.index, p);
  }
  return p;
}

/** A clerk: an EventObject row with the 店の人 (or 範囲に入ると店) action, and the records of the maps that place it. */
export interface LanaiClerk {
  group: number;
  /** EventObject row. */
  event: number;
  /** Offset of the action's type (0x10 / 0x28 / 0x40). */
  action: number;
  /** The action's type (LANAI_SHOP_ACTION or LANAI_SHOP_RANGE_ACTION). */
  type: number;
  /** The talk table row of its line (the action's first argument). */
  talk: number;
  /** The action's second argument: the Shop row (or its row ID) it opens. */
  selector: number;
  /** The Shop row it opens (`shopOf`; the selector as a row number when the shops are not given). */
  shop: number;
  /** The records that place it: map name, section, index in the section. */
  places: { map: string; section: number; index: number }[];
}

/** The clerks of a content's maps (every MapGroup's EventObject rows with the 店の人 / 範囲に入ると店 action). */
export function lanaiClerks(maps: LanaiMaps, shops?: LanaiContentShops | null): LanaiClerk[] {
  const out: LanaiClerk[] = [];
  for (let group = 0; group < maps.groups.length; group++) {
    const t = maps.eventTable(group);
    if (!t) continue;
    for (let event = 1; event < t.rows; event++)
      for (const action of LANAI_EVENT_ACTIONS) {
        const type = t.u32(event, action);
        if (type !== LANAI_SHOP_ACTION && type !== LANAI_SHOP_RANGE_ACTION) continue;
        const selector = t.u32(event, action + LANAI_SHOP_ARG);
        const shop = shops ? shops.shopOf(selector) : isRowId(selector) ? 0 : selector;
        out.push({ group, event, action, type, talk: t.u32(event, action + 4), selector, shop, places: [] });
      }
  }
  if (!out.length) return out;
  for (const m of maps.maps) {
    if (m.world) continue;
    const doc = maps.doc(m);
    for (const section of LANAI_EVENT_SECTIONS)
      (doc.recs[section] ?? []).forEach((r, index) => {
        const event = u32(r.raw, 4);
        for (const c of out)
          if (c.group === m.dungeon && c.event === event) c.places.push({ map: m.name, section, index });
      });
  }
  return out;
}

/**
 * The numbers of the shared limits (ShopItem +0x28): the save keeps one count per number for the whole game (FlagData
 * 0x9A, 200 values, indexed by +0x28 alone: FUN_002AEED4 reads it at 0x002AEF18, the purchase writes it at 0x0045F0A8),
 * so the rows of one number share it across shops and contents. A number of 200 or more is not kept.
 */
export const LANAI_SHARED_COUNTERS = 200;

/** A row of a shop that has a shared limit (+0x27) or a number of one (+0x28). */
export interface LanaiSharedCounterUse {
  counter: number;
  limit: number;
  content: number;
  shop: number;
  /** Place in the shop's stock. */
  index: number;
  item: number;
}

/** The rows of the contents' shops with a shared limit or its number (by number, then content, shop and place). */
export async function lanaiSharedCounterUses(
  session: LanaiSession,
  contents: LanaiContent[],
): Promise<LanaiSharedCounterUse[]> {
  const out: LanaiSharedCounterUse[] = [];
  for (const c of contents) {
    const s = await lanaiShops(session, c);
    for (const sh of s?.shops ?? [])
      s!.rows(sh.row).forEach((r, index) => {
        const counter = r.bytes[SHOP_SHARED_COUNTER]!;
        const limit = r.bytes[SHOP_SHARED_LIMIT]!;
        if (counter || limit) out.push({ counter, limit, content: c.index, shop: sh.row, index, item: r.item });
      });
  }
  return out.sort((a, b) => a.counter - b.counter || a.content - b.content || a.shop - b.shop || a.index - b.index);
}

/** The lowest number (1〜199) no row of `uses` has (-1: none left). */
export function lanaiFreeSharedCounter(uses: LanaiSharedCounterUse[]): number {
  const used = new Set(uses.map((u) => u.counter));
  for (let n = 1; n < LANAI_SHARED_COUNTERS; n++) if (!used.has(n)) return n;
  return -1;
}

/** The random slots the save keeps (FlagData 0x97: 100 values; number 0 is no slot). */
export const LANAI_SHOP_SLOTS = 99;

/** ItemDataCore +0x30 bit 0: the item can be drawn by a random slot (FUN_001BDD1C). */
export const LANAI_SLOT_POOL_BIT = 1;

/** Whether an item is in the pool of the random slots of its kind. */
export const lanaiInSlotPool = (session: LanaiSession, it: LanaiItem): boolean =>
  !!(session.need('ItemDataCore').u8(it.core, 0x30) & LANAI_SLOT_POOL_BIT);

/** Puts an item in (or out of) the pool of the random slots of its kind (ItemDataCore +0x30 bit 0; shared by every item of the same ItemDataCore row). */
export function lanaiSetSlotPool(session: LanaiSession, it: LanaiItem, on: boolean): void {
  const core = session.need('ItemDataCore');
  const v = core.u8(it.core, 0x30);
  core.setU8(it.core, 0x30, on ? v | LANAI_SLOT_POOL_BIT : v & ~LANAI_SLOT_POOL_BIT);
}

/** The items of a kind a random slot can draw (0x55 and 0x56 are one kind); `pool` false: the others of the kind. */
export function lanaiSlotKindItems(session: LanaiSession, kind: number): LanaiItem[] {
  const same = (k: number): boolean => k === kind || (kind === 0x55 && k === 0x56) || (kind === 0x56 && k === 0x55);
  return lanaiItems(session).filter((it) => same(it.kind));
}

/** The items a random slot of `kind` draws from: shown in shops (ItemDataCore +0x30 bit 0) and of the kind (0x55 = 0x56). */
export function lanaiShopSlotItems(session: LanaiSession, kind: number): LanaiItem[] {
  return lanaiSlotKindItems(session, kind).filter((it) => lanaiInSlotPool(session, it));
}

/** A display condition (ShopItem +0x10 / +0x08 / +0x0C), as words. */
export function lanaiShopConditionText(b: Uint8Array): string {
  const type = b[SHOP_COND]!;
  const n = u32(b, SHOP_COND_NUMBER);
  const v = u32(b, SHOP_COND_VALUE);
  switch (type) {
    case 0:
      return '';
    case 1:
      return `フラグ ${n} が立っている`;
    case 2:
      return `フラグ ${n} が立っていない`;
    case 3:
      return `スイッチ ${n} が真 (推定)`;
    case 4:
      return `スイッチ ${n} が偽 (推定)`;
    case 5:
      return `値 ${n} が ${v}`;
    case 0x27:
      // FUN_002FD440: content 24 (レッツ！フィッシング！) or 74 (釣りチャレンジ！) cleared (naauao lanai/events.md §3)
      return '釣りのステージ (コンテンツ 24 か 74) をクリアしている';
    default:
      return `種類 0x${type.toString(16)} (${n}, ${v}) 未解析`;
  }
}
