// The contents (stages) of 電波人間のRPG FREE! (naauao lanai/contents.md): the master's Contents table (row = content
// number -> root archive), the stages of MapStageIntegration (+0x34 content number, +0x0C MessageMapStage row ID,
// +0x49 stamina) and what a content's archive holds (its tables, its MapStage, its CRO of event scripts).
import { entryBlob, unpackEntry, type Archive } from '../archive/gsarc';
import { zipEntryName } from '../archive/zip';
import { ascii, hex8, u32 } from '../util/bytes';
import type { LanaiSession, LanaiTableRef } from './session';
import type { LanaiCondition } from './conditions';

/** A stage: a row of MapStageIntegration (MapStage +0x00..+0x33, then the content, its archive, its TableResource). */
export interface LanaiStage {
  row: number;
  content: number;
  /** +0x00: steps of 0x64 (the order, 推定). */
  order: number;
  /** +0x04: Stage_symbol*.arc layout entry in the content's archive. */
  thumbnail: number;
  /** +0x42 (MapStage +0x36): recommended level, u16. Zero hides the level. */
  recommendedLevel: number;
  /** +0x0C: row ID of MessageMapStage. */
  messageId: number;
  name: string;
  mission: string;
  note: string;
  /** +0x1C / +0x20 / +0x24: display/unlock predicate. */
  visible: LanaiCondition;
  /** +0x28 / +0x2C / +0x30: hide predicate, which takes precedence. */
  hidden: LanaiCondition;
  /** +0x49 (MapStage +0x3D): stamina to enter the stage. */
  stamina: number;
  /**
   * +0x08 bit 0 (MapStage +0x08): the game asks whether to use a boost before the stage when the party has one (Update
   * v17408 0x1D8188 → the stage list's record +0x14D, 0x253158: the dialog 0x80000243). The ROM's stages without it
   * (0x1A0, 14 of 132) are the quiz, the fishing, the coliseums … (some of them have battles: it is not computed).
   */
  boost: boolean;
  /**
   * +0x4A (MapStage +0x3E): the tries the stage starts with, shown "あと N 回" on the stage list (MessageMenu 0x800003AF,
   * Update v17408 0x338CDC). The stage list (0x1D7ED4) puts it in the save's field 0x14; each departure takes one
   * (0x1D7114) and a stage at 0 leaves the list (0x2644F4). LANAI_TRIES_UNLIMITED (0x65) is not shown nor counted (114
   * of the ROM's 132 rows; 17 have 0: event stages opened by the server, content 99 among them).
   */
  tries: number;
}

/** LanaiStage.tries: no limit, nothing shown. */
export const LANAI_TRIES_UNLIMITED = 0x65;

export interface LanaiContent {
  index: number;
  /** Root archive of the content. */
  archive: string;
  /** Entry of its TableResource. */
  tableResource: number;
  stages: LanaiStage[];
}

export function lanaiContents(s: LanaiSession): LanaiContent[] {
  const contents = s.need('Contents');
  const msi = s.need('MapStageIntegration');
  const msg = s.need('MessageMapStage');
  const out: LanaiContent[] = Array.from({ length: contents.rows }, (_, i) => ({
    index: i,
    archive: hex8(contents.u32(i, 0)),
    tableResource: contents.u32(i, 4),
    stages: [],
  }));
  for (let r = 0; r < msi.rows; r++) {
    const row = msi.row(r);
    const messageId = u32(row, 0x0c);
    const m = msg.find(messageId);
    const stage: LanaiStage = {
      row: r,
      content: u32(row, 0x34),
      order: u32(row, 0),
      thumbnail: msi.u32(r, 4),
      recommendedLevel: msi.u16(r, 0x42),
      messageId,
      name: m < 0 ? '' : s.plain(msg, m, 'stage_name').trim(),
      mission: m < 0 ? '' : s.plain(msg, m, 'stage_mission').trim(),
      note: m < 0 ? '' : s.plain(msg, m, 'stage_exp'),
      visible: { kind: row[0x24]!, v1: u32(row, 0x1c), v2: u32(row, 0x20) },
      hidden: { kind: row[0x30]!, v1: u32(row, 0x28), v2: u32(row, 0x2c) },
      stamina: row[0x49]!,
      boost: (row[0x08]! & 1) === 1,
      tries: row[0x4a]!,
    };
    out[stage.content]?.stages.push(stage);
  }
  return out;
}

/** The name of a content for lists: its first stage, or "コンテンツ N". */
export const contentTitle = (c: LanaiContent): string =>
  c.stages.find((x) => x.name)?.name ?? (c.index === 0 ? '島・町' : `コンテンツ ${c.index}`);

/** What a CRO module holds: its classes, and the functions of the main program it calls. */
export interface CroInfo {
  module: string;
  /** Classes named in its RTTI ("D01001B01Npc0201", "D01Intro" …). */
  classes: string[];
  /** Imported functions, as "ScriptChara::MoveTo". */
  imports: string[];
  /**
   * The indexed exports that do something (not `mov r0, #0; bx lr` or `bx lr`). Every content's CRO has the same 41
   * exports, which the main program calls by index (FUN_002E7E4C → nn::ro; contents.md §4.3). Empty when the CRO
   * cannot be read.
   */
  hooks: number[];
}

/** The hooks every content's CRO has (common to all 127, contents.md §4.3). */
export const CRO_COMMON_HOOKS = [13, 14, 15, 16, 17, 18, 19, 33, 37, 39] as const;
/** The hook the field calls when it starts (FUN_00182324): the CRO returns the opening event or null. */
export const CRO_HOOK_START_EVENT = 3;

/** The indexed exports of a CRO that do something (see CroInfo.hooks). */
export function croHooks(b: Uint8Array): number[] {
  if (b.length < 0x138 || ascii(b, 0x80, 4) !== 'CRO0') return [];
  const segTable = u32(b, 0xc8),
    segs = u32(b, 0xcc),
    table = u32(b, 0xd8),
    n = u32(b, 0xdc);
  if (segTable + segs * 12 > b.length || table + n * 4 > b.length) return [];
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const v = u32(b, table + i * 4);
    const seg = v & 0xf;
    if (seg >= segs) continue;
    const at = u32(b, segTable + seg * 12) + (v >>> 4);
    if (at + 8 > b.length) continue;
    const empty = u32(b, at) === 0xe12fff1e || (u32(b, at) === 0xe3a00000 && u32(b, at + 4) === 0xe12fff1e);
    if (!empty) out.push(i);
  }
  return out;
}

/** "_ZN11ScriptChara6MoveToE…" -> "ScriptChara::MoveTo" (the nested name only; other names are kept as they are). */
export function demangleName(sym: string): string {
  let i = sym.startsWith('_ZNK') ? 4 : sym.startsWith('_ZN') ? 3 : -1;
  if (i < 0) return sym;
  const parts: string[] = [];
  for (let m = /^\d+/.exec(sym.slice(i)); m; m = /^\d+/.exec(sym.slice(i))) {
    i += m[0].length;
    parts.push(sym.slice(i, i + Number(m[0])));
    i += Number(m[0]);
  }
  return parts.length ? parts.join('::') : sym;
}

/** What a CRO tells by its strings: the module name (+0x84 points at it in the header), RTTI class names, imports. */
export function croInfo(b: Uint8Array): CroInfo {
  const strings: string[] = [];
  let cur = '';
  for (let i = 0; i < b.length; i++) {
    const c = b[i]!;
    if (c >= 0x20 && c < 0x7f) cur += String.fromCharCode(c);
    else {
      if (cur.length >= 4 && c === 0) strings.push(cur);
      cur = '';
    }
  }
  const nameOff = u32(b, 0x84);
  const module = nameOff && nameOff < b.length ? ascii(b, nameOff, Math.max(0, b.indexOf(0, nameOff) - nameOff)) : '';
  const classes: string[] = [];
  for (const s of strings) {
    const m = /^(\d+)([A-Z]\w+)$/.exec(s);
    if (m && Number(m[1]) === m[2]!.length) classes.push(m[2]!);
  }
  const imports = [...new Set(strings.filter((s) => s.startsWith('_ZN')).map(demangleName))].sort();
  return { module, classes: [...new Set(classes)].sort(), imports, hooks: croHooks(b) };
}

/** A content's archive read: its tables, its CRO, the other entries. */
export interface ContentArchive {
  archive: Archive;
  tables: LanaiTableRef[];
  cro: { name: string; info: CroInfo } | null;
  /** ContentsDef's values (u32 each). */
  def: number[];
}

export async function readContent(s: LanaiSession, c: LanaiContent): Promise<ContentArchive> {
  const archive = await s.archive(c.archive);
  const tables = await s.tablesIn(c.archive);
  let cro: ContentArchive['cro'] = null;
  for (const e of archive.entries) {
    if (e.comp !== 1) continue;
    const name = zipEntryName(entryBlob(archive, e));
    if (!name?.endsWith('.cro')) continue;
    cro = { name, info: croInfo(unpackEntry(archive, e).body) };
    break;
  }
  const def = tables.find((t) => t.table.name === 'ContentsDef')?.table;
  return { archive, tables, cro, def: def ? Array.from({ length: def.rows }, (_, i) => def.u32(i, 0)) : [] };
}
