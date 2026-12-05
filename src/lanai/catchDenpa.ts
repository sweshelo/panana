// A イベントキャッチ candidate (LotRareDenpa, 0x78 bytes; naauao lanai/events.md §2): what FUN_002E97AC〜0x2EA31C makes
// of it, and its look drawn as a DenpaCustom row is (animationModels.ts). Some fields are candidates the game picks from
// when it makes the person (the pattern, the colours, the head, the level between two bounds, each equipment by its
// chance); the preview takes the first candidate and the lower bound.
import { u16, u32 } from '../util/bytes';
import { lanaiAntennaSkill, lanaiDenpaColors, lanaiDenpaLookModel, type LanaiDenpaLook } from './animationModels';
import { lanaiDenpaEquipment, lanaiDenpaGlasses } from './denpaEquipment';
import type { ModelRef } from '../pages/modelview';
import type { LanaiSession } from './session';
import type { LanaiTable } from './table';

export const CATCH_NAME = 0x00;
export const CATCH_VOICE = 0x04;
export const CATCH_UGC = 0x08;
/** +0x0C: flags and the generations (bits 5〜8 / 9〜12, 13〜16 / 17〜20); +0x10 a monster held; +0x50 an extra ID. */
export const CATCH_FLAGS = 0x0c;
export const CATCH_HELD = 0x10;
export const CATCH_EXTRA = 0x50;
/** +0x14 BodyPattern row ID; +0x18〜+0x20 the main colour's candidates, +0x24〜+0x2C the second's (ColorData row IDs). */
export const CATCH_PATTERN = 0x14;
export const CATCH_MAIN_COLORS = [0x18, 0x1c, 0x20] as const;
export const CATCH_SUB_COLORS = [0x24, 0x28, 0x2c] as const;
/** The equipment slots (ItemData row IDs, 0 none) and the chance of each (+0x70〜+0x77, % in 0〜100). */
export const CATCH_EQUIP: readonly { at: number; chance: number; label: string }[] = [
  { at: 0x30, chance: 0x70, label: '顔' },
  { at: 0x34, chance: 0x71, label: '首' },
  { at: 0x40, chance: 0x74, label: '背' },
  { at: 0x38, chance: 0x72, label: '腕' },
  { at: 0x3c, chance: 0x73, label: '脚' },
  { at: 0x44, chance: 0x75, label: '服' },
  { at: 0x48, chance: 0x76, label: '枠 6' },
  { at: 0x4c, chance: 0x77, label: '枠 7' },
];
/** +0x54 / +0x56 the level's bounds (u16, both included), +0x58 the AntennaGroup row (u16). */
export const CATCH_LEVEL_MIN = 0x54;
export const CATCH_LEVEL_MAX = 0x56;
export const CATCH_ANTENNA = 0x58;
/**
 * +0x5A (u16): bit 0 the pattern is drawn, bits 1〜2 / 3〜4 how many main / second colours are candidates (0〜3),
 * bits 5〜7 how many heads (0〜5), bit 11 the face fields (+0x66〜+0x6F) are used.
 */
export const CATCH_PICKS = 0x5a;
/** +0x5C: the personality (0〜6, 0xFF from the look); +0x5D: the growth column (low nibble, 0xF auto), the most equipment (high). */
export const CATCH_PERSONALITY = 0x5c;
export const CATCH_GROWTH = 0x5d;
export const CATCH_TABLE_MARK = 0x5e;
export const CATCH_WEIGHT = 0x5f;
export const CATCH_SPEED = 0x60;
/** +0x61〜+0x65 the head candidates (HeadData rows, zero-based). */
export const CATCH_HEADS = [0x61, 0x62, 0x63, 0x64, 0x65] as const;
/** The face fields (+0x66〜+0x6F): one-based but the hair, 0 keeps what the game made. */
export const CATCH_FACE: readonly { at: number; label: string; table?: string; zeroBased?: boolean }[] = [
  { at: 0x66, label: '体', table: 'BodyData' },
  { at: 0x67, label: '顔' },
  { at: 0x68, label: '髪', zeroBased: true },
  { at: 0x69, label: '肌の色' },
  { at: 0x6a, label: '髪の色' },
  { at: 0x6b, label: '眉' },
  { at: 0x6c, label: '目' },
  { at: 0x6d, label: '鼻' },
  { at: 0x6e, label: '口' },
  { at: 0x6f, label: 'ほお' },
];

/** A count in the bits of +0x5A. */
export const PICK_PATTERN = { shift: 0, bits: 1 } as const;
export const PICK_MAIN = { shift: 1, bits: 2 } as const;
export const PICK_SUB = { shift: 3, bits: 2 } as const;
export const PICK_HEADS = { shift: 5, bits: 3 } as const;
export const PICK_FACE = { shift: 11, bits: 1 } as const;
export type CatchPick = { shift: number; bits: number };

export const catchPick = (t: LanaiTable, row: number, p: CatchPick): number =>
  t.bits(row, CATCH_PICKS, p.shift, p.bits);

export const setCatchPick = (t: LanaiTable, row: number, p: CatchPick, v: number): void =>
  t.setBits(row, CATCH_PICKS, p.shift, p.bits, v);

/** The look of candidate `row` of `t` (a LotRareDenpa table): the first candidate of each pick, the lowest level. */
export function lanaiCatchDenpaLook(session: LanaiSession, t: LanaiTable, row: number): LanaiDenpaLook {
  const r = t.row(row);
  const find = (table: string, o: number): number => session.need(table).find(u32(r, o));
  const face = catchPick(t, row, PICK_FACE) === 1;
  // 0 keeps the generated value: the preview shows row 0
  const one = (o: number): number => (face ? Math.max(0, r[o]! - 1) : 0);
  const body = lanaiDenpaColors(
    Math.max(0, find('BodyPattern', CATCH_PATTERN)),
    catchPick(t, row, PICK_MAIN) ? find('ColorData', CATCH_MAIN_COLORS[0]) : 0,
    catchPick(t, row, PICK_SUB) ? find('ColorData', CATCH_SUB_COLORS[0]) : 0,
  );
  const level = Math.min(999, Math.max(1, u16(r, CATCH_LEVEL_MIN)));
  const antennaGroup = u16(r, CATCH_ANTENNA);
  const equipment = lanaiDenpaEquipment(
    session,
    r,
    CATCH_EQUIP.filter((e) => r[e.chance]! > 0).map((e) => e.at),
  );
  return {
    appearance: {
      antennaGroup,
      level,
      bodyColor: 0,
      head: catchPick(t, row, PICK_HEADS) ? r[CATCH_HEADS[0]]! : 0,
      body: one(0x66),
      face: one(0x67),
      hair: face ? r[0x68]! : 0,
      skinColor: one(0x69),
      hairColor: one(0x6a),
      brow: one(0x6b),
      eye: one(0x6c),
      nose: one(0x6d),
      mouth: one(0x6e),
      cheek: one(0x6f),
      glasses: lanaiDenpaGlasses(session, equipment),
    },
    headRow: catchPick(t, row, PICK_HEADS) ? r[CATCH_HEADS[0]]! : 0,
    bodyRow: one(0x66),
    ...body,
    antennaSkill: lanaiAntennaSkill(session, antennaGroup, level),
    equipment,
  };
}

/** The model of candidate `row` of the pool `file` (read again after each edit). */
export function lanaiCatchDenpaModel(session: LanaiSession, file: string, t: LanaiTable, row: number): ModelRef {
  return lanaiDenpaLookModel(
    session,
    `catch/${file}/${row}/${session.revision}`,
    session.plain(t, row, 'name') || `${file} ${row}`,
    () => lanaiCatchDenpaLook(session, t, row),
  );
}

/** An AntennaGroup row's label: the antenna skills it grows (SkillData +0x04 + 4k), the empty ones left out. */
export function lanaiAntennaGroupLabel(session: LanaiSession, group: number): string {
  const ag = session.need('AntennaGroup'),
    sk = session.need('SkillData');
  if (group <= 0 || group >= ag.rows) return 'アンテナなし';
  const names: string[] = [];
  for (let k = 1; k <= 6; k++) {
    const row = sk.find(ag.u32(group, 4 * k));
    const name = row > 1 ? session.plain(sk, row, 'name') : '';
    if (name && !names.includes(name)) names.push(name);
  }
  return names.join('・') || `グループ ${group}`;
}
