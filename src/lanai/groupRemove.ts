// Taking out a monster group (a row of the content's MonsterGroup) that an edit added, wherever it is in the table: the
// rows after it move up one place (LanaiTable.removeRow keeps the row IDs with the places), so what names a later row
// is turned to its new ID or number:
// - the maps' section 6 (the map's group and the cells: row IDs; map.md §5.7),
// - the chests' battle entries of TreasureGroup (kind 4: a row ID),
// - the boss battles of the EventObject tables (action 0x8000000C, argument 0: a row number).
// The stage's event script names groups by number (ScriptMap.EncountBoss); a script that names the row or a later one
// keeps the group from being taken out (the text is the person's: it is not rewritten). The native CRO of a ROM content
// cannot name an added row.
import { u32, w32 } from '../util/bytes';
import { LANAI_EVENT_ACTIONS, type LanaiMaps } from './maps';
import { LANAI_TREASURE_BATTLE, LANAI_TREASURE_SLOTS } from './treasure';

/** The action of a boss battle (a range walked into): argument 0 is the MonsterGroup row number. */
const BOSS_ACTION = 0x8000000c;
const ROW_ID = 0x80000000;

/** The ScriptMap.EncountBoss values written in a script's text (numbers, decimal or hex). */
function scriptGroups(source: string): number[] {
  const out: number[] = [];
  for (const m of source.matchAll(/EncountBoss\s*\(\s*(0[xX][0-9a-fA-F]+|\d+)/g)) out.push(Number(m[1]) >>> 0);
  return out;
}

/**
 * What names the MonsterGroup rows other than the maps' section 6 (LanaiMaps.monsterGroupUses): the chests' battles,
 * the boss battles and the stage's script. Row → what names it.
 */
export function lanaiMonsterGroupRefs(maps: LanaiMaps): Map<number, string[]> {
  const out = new Map<number, string[]>();
  const t = maps.monsterGroup;
  if (!t) return out;
  const add = (row: number, what: string): void => {
    if (row >= 0) out.set(row, [...(out.get(row) ?? []), what]);
  };
  const tg = maps.contentTable('TreasureGroup');
  for (let r = 0; tg && r < tg.rows; r++)
    for (let i = 0; i < LANAI_TREASURE_SLOTS; i++)
      if (tg.u8(r, i * 8 + 6) === LANAI_TREASURE_BATTLE)
        add(t.find(tg.u32(r, i * 8)), `宝箱の中身 (TreasureGroup ${r})`);
  maps.groups.forEach((g, group) => {
    const events = group > 0 ? maps.eventTable(group) : undefined;
    for (let r = 1; events && r < events.rows; r++)
      for (const o of LANAI_EVENT_ACTIONS)
        if (events.u32(r, o) === BOSS_ACTION)
          add(t.find(events.u32(r, o + 4)), `ボス戦 (MapGroup ${g.row} のイベント ${r})`);
  });
  const source = maps.session.stageScripts.get(maps.content.archive.toUpperCase())?.source ?? '';
  for (const v of scriptGroups(source)) add(t.find(v), 'スクリプトの ScriptMap.EncountBoss');
  return out;
}

/** Why a group cannot be taken out ('' = it can). */
export function lanaiGroupRemoveProblem(maps: LanaiMaps, row: number): string {
  const t = maps.monsterGroup;
  if (!t || row <= 0 || row >= t.rows) return 'この群れは消せません';
  if (row < t.originalRows) return 'ROM から読んだ群れは消せません (消せるのは追加した群れです)';
  const source = maps.session.stageScripts.get(maps.content.archive.toUpperCase())?.source ?? '';
  const later = scriptGroups(source).filter((v) => t.find(v) > row);
  if (later.length)
    return `スクリプトの ScriptMap.EncountBoss が後ろの群れ (${[...new Set(later)].join(', ')}) を指しているので、行がずれないように消せません`;
  return '';
}

/**
 * Take out an added group (lanaiGroupRemoveProblem says when it cannot; what names it should be checked before with
 * monsterGroupUses and lanaiMonsterGroupRefs) and turn what names the rows after it to their new places.
 */
export function removeLanaiMonsterGroup(maps: LanaiMaps, row: number): void {
  const problem = lanaiGroupRemoveProblem(maps, row);
  if (problem) throw new Error(problem);
  const t = maps.monsterGroup!;
  const moved = t.removeRow(row);
  /** A value naming a row (an ID, or a number below 0x80000000) as it names it now. */
  const next = (v: number): number => (v >= ROW_ID ? (moved.get(v) ?? v) : v > row && v < t.rows + 1 ? v - 1 : v);
  for (const m of maps.maps) {
    if (m.world) continue;
    const doc = maps.doc(m);
    const header = doc.sec6Header.length >= 4 ? u32(doc.sec6Header, 0) : 0;
    const touched = (header && next(header) !== header) || doc.cells6.some((c) => next(c.value) !== c.value);
    if (!touched) continue;
    const copy = structuredClone(doc);
    if (header && next(header) !== header) w32(copy.sec6Header, 0, next(header) >>> 0);
    for (const c of copy.cells6) c.value = next(c.value) >>> 0;
    maps.setDoc(m, copy);
  }
  const tg = maps.contentTable('TreasureGroup');
  for (let r = 0; tg && r < tg.rows; r++)
    for (let i = 0; i < LANAI_TREASURE_SLOTS; i++) {
      if (tg.u8(r, i * 8 + 6) !== LANAI_TREASURE_BATTLE) continue;
      const v = tg.u32(r, i * 8);
      if (next(v) !== v) tg.setU32(r, i * 8, next(v) >>> 0);
    }
  maps.groups.forEach((_, group) => {
    const events = group > 0 ? maps.eventTable(group) : undefined;
    for (let r = 1; events && r < events.rows; r++)
      for (const o of LANAI_EVENT_ACTIONS) {
        if (events.u32(r, o) !== BOSS_ACTION) continue;
        const v = events.u32(r, o + 4);
        if (next(v) !== v) events.setU32(r, o + 4, next(v) >>> 0);
      }
  });
  maps.changed();
  maps.session.edited();
}

/**
 * Where the content's maps start battles: the MonsterGroup rows other than row 0 (the empty group every content has)
 * that a map's section 6, a chest, a boss battle or the stage's script names. Empty: the stage has no battle (then
 * the boost's question before it, LanaiStage.boost, is of no use).
 */
export function lanaiBattleUses(maps: LanaiMaps): string[] {
  const out: string[] = [];
  for (const [row, uses] of maps.monsterGroupUses())
    if (row > 0) for (const u of uses) out.push(`${u.map} (群れ #${row})`);
  for (const [row, refs] of lanaiMonsterGroupRefs(maps))
    if (row > 0) for (const r of refs) out.push(`${r} (群れ #${row})`);
  return out;
}
