// Every table of Denpa people the editor (#/denpa, DenpaPage.tsx) opens, and the fields of their two layouts:
// - DenpaCustom (master, 0x50): the people of the maps (MapChara kind 3), one fixed look (animationModels.ts
//   lanaiDenpaCustomLook).
// - LotRareDenpa (0x78; naauao lanai/events.md §2): the candidates the game makes a person from (catchDenpa.ts). The
//   catch tables of EDFE0000, the イベントキャッチ pools of 1AC10000, the delivered ones of 7BF7000A and the
//   Colosseum's (DC530000) share the layout (the same fields in all their rows; naauao lanai/denpa-look.md).
import type { DenpaAppearance } from '../oahu/denpaModels';
import { u32 } from '../util/bytes';
import { lanaiDenpaCustomLook, lanaiDenpaLookModel, type LanaiDenpaLook } from './animationModels';
import { CATCH_EQUIP, CATCH_FACE, lanaiCatchDenpaLook } from './catchDenpa';
import type { ModelRef } from '../pages/modelview';
import type { LanaiSession } from './session';
import type { LanaiTable } from './table';

export type LanaiDenpaLayout = 'custom' | 'lot';

export interface LanaiDenpaSource {
  /** `<archive>.<file without .bin>` (the link's part, #/denpa/<key>.<row>). */
  key: string;
  archive: string;
  /** The table's file in the archive (the table's name for the master's DenpaCustom). */
  file: string;
  /** The heading it is listed under. */
  group: string;
  /** What the game makes of it. */
  label: string;
  layout: LanaiDenpaLayout;
  table: LanaiTable;
}

/** Where the tables are, in the order they are listed, and what each one is (by its file). */
const ARCHIVES: readonly { archive: string; group: string; layout: LanaiDenpaLayout; table: string }[] = [
  { archive: '2135000A', group: 'マップの電波人間', layout: 'custom', table: 'DenpaCustom' },
  { archive: 'EDFE0000', group: 'キャッチ', layout: 'lot', table: 'LotRareDenpa' },
  { archive: '1AC10000', group: 'イベントキャッチ', layout: 'lot', table: 'LotRareDenpa' },
  { archive: '7BF7000A', group: '配信', layout: 'lot', table: 'LotRareDenpa' },
  { archive: 'DC530000', group: 'コロシアム', layout: 'lot', table: 'ColosseumDenpa' },
];
const LABELS: Record<string, string> = {
  DenpaCustom: 'マップに置く電波人間 (MapChara の種類 3)',
  'lotRareDenpa_Normal.bin': 'キャッチの候補 (Normal)',
  'lotRareDenpa_Geki.bin': 'キャッチの候補 (Geki)',
  'lotRareDenpa_Mac.bin': 'Mac の候補 (同じアーカイブに MacConversion)',
  'lotRareDenpa_Collabo.bin': 'コラボの電波人間',
  'lotRareDenpa_Delivery.bin': '配信の電波人間',
  'colosseumDenpa.bin': 'コロシアムの相手',
};
const LIMITED = /^lotRareDenpa_Limited_(\d+)\.bin$/;

const baseName = (file: string): string => file.replace(/\.bin$/, '');

/** Every table of Denpa people (the archives are read once). */
export async function lanaiDenpaSources(session: LanaiSession): Promise<LanaiDenpaSource[]> {
  const out: LanaiDenpaSource[] = [];
  for (const a of ARCHIVES) {
    let refs;
    try {
      refs = await session.tablesIn(a.archive);
    } catch {
      continue; // not in this dump
    }
    for (const ref of refs) {
      if (ref.table.name !== a.table) continue;
      const file = ref.file ?? ref.table.name;
      const limited = LIMITED.exec(file);
      out.push({
        key: `${a.archive}.${baseName(file)}`,
        archive: a.archive,
        file,
        group: a.group,
        label: LABELS[file] ?? (limited ? `イベントキャッチの候補表 (季節 ${limited[1]})` : file),
        layout: a.layout,
        table: ref.table,
      });
    }
  }
  return out;
}

/** The source and row of a link's part (`<key>.<row>`, the row 0 when left out). */
export function parseDenpaArg(arg: string): { key: string; row: number } {
  const m = /^(.*)\.(\d+)$/.exec(arg);
  return m ? { key: m[1]!, row: Number(m[2]) } : { key: arg, row: 0 };
}

export interface DenpaStringField {
  at: number;
  label: string;
  multi?: boolean;
}
/** A face or body field: a byte, one-based (0 keeps what the game made in a LotRareDenpa) but the hair. */
export interface DenpaFaceField {
  at: number;
  label: string;
  /** The look's field it sets. */
  part: keyof DenpaAppearance;
  /** How many there are (the atlas' cells, the table's rows). */
  count: (session: LanaiSession) => number;
  zeroBased?: boolean;
  /** Picked from colours (the skin's, the hair's) and not from photos. */
  colors?: 'skin' | 'hair';
}
export interface DenpaEquipField {
  at: number;
  label: string;
  /** The item kinds' high nibble the slot takes (equipment.ts LANAI_EQUIP_SLOTS); undefined any equipment. */
  slot?: number;
  /** The chance (%) the person wears it (LotRareDenpa only). */
  chance?: number;
}

export interface DenpaFields {
  strings: readonly DenpaStringField[];
  pattern: number;
  /** The main and second colours (ColorData row IDs): one each, or the candidates of a LotRareDenpa. */
  main: readonly number[];
  sub: readonly number[];
  /** The heads (HeadData rows): one-based in DenpaCustom, zero-based candidates in LotRareDenpa. */
  heads: readonly number[];
  headOneBased: boolean;
  level: number;
  /** The level's upper bound (LotRareDenpa); DenpaCustom has one level (s16, 0 or below taken from the save). */
  levelMax?: number;
  antenna: number;
  /** The personality (0〜6, 0xFF from the look). */
  personality: number;
  face: readonly DenpaFaceField[];
  equip: readonly DenpaEquipField[];
}

/** The atlas cells of the face's parts (FUN_001EA958, the same atlas as RPG3's; oahu/denpaModels.ts). */
export const DENPA_FACE_COUNTS = { face: 12, hair: 40, brow: 20, eye: 48, nose: 32, mouth: 40, cheek: 12 } as const;
/** The skin's and hair's colours (oahu/denpaModels.ts; RPG FREE! uses the same face). */
export const DENPA_SKIN_COLORS: readonly (readonly number[])[] = [
  [248, 219, 199],
  [255, 215, 128],
  [255, 190, 170],
  [230, 140, 80],
  [210, 105, 70],
  [144, 60, 40],
];
export const DENPA_HAIR_COLORS: readonly (readonly number[])[] = [
  [40, 40, 40],
  [255, 255, 255],
  [128, 69, 7],
  [205, 144, 42],
  [148, 42, 0],
  [255, 221, 32],
  [0, 89, 255],
  [9, 166, 0],
  [161, 40, 255],
  [255, 110, 128],
  [247, 87, 0],
  [240, 0, 17],
];

const PARTS: Record<
  string,
  { part: keyof DenpaAppearance; count: (s: LanaiSession) => number; colors?: 'skin' | 'hair' }
> = {
  体: { part: 'body', count: (s) => s.need('BodyData').rows },
  顔: { part: 'face', count: () => DENPA_FACE_COUNTS.face },
  髪: { part: 'hair', count: () => DENPA_FACE_COUNTS.hair },
  肌の色: { part: 'skinColor', count: () => DENPA_SKIN_COLORS.length, colors: 'skin' },
  髪の色: { part: 'hairColor', count: () => DENPA_HAIR_COLORS.length, colors: 'hair' },
  眉: { part: 'brow', count: () => DENPA_FACE_COUNTS.brow },
  目: { part: 'eye', count: () => DENPA_FACE_COUNTS.eye },
  鼻: { part: 'nose', count: () => DENPA_FACE_COUNTS.nose },
  口: { part: 'mouth', count: () => DENPA_FACE_COUNTS.mouth },
  ほお: { part: 'cheek', count: () => DENPA_FACE_COUNTS.cheek },
};

/** The slot's item kinds (high nibble) by its label. */
const SLOT_KINDS: Record<string, number> = { 顔: 0x80, 首: 0x90, 腕: 0xa0, 脚: 0xb0, 背: 0xc0, 服: 0xd0 };

/** DenpaCustom +0x43〜+0x4C (animationModels.ts lanaiDenpaCustomLook). */
const CUSTOM_FACE = [
  [0x43, '体'],
  [0x44, '顔'],
  [0x45, '髪'],
  [0x46, '肌の色'],
  [0x47, '髪の色'],
  [0x48, '眉'],
  [0x49, '目'],
  [0x4a, '鼻'],
  [0x4b, '口'],
  [0x4c, 'ほお'],
] as const;

const face = (at: number, label: string): DenpaFaceField => ({
  at,
  label,
  ...PARTS[label]!,
  zeroBased: label === '髪' || undefined,
});

export const DENPA_FIELDS: Record<LanaiDenpaLayout, DenpaFields> = {
  custom: {
    strings: [
      { at: 0x00, label: '名前' },
      { at: 0x04, label: '声' },
    ],
    pattern: 0x0c,
    main: [0x10],
    sub: [0x14],
    heads: [0x41],
    headOneBased: true,
    level: 0x38,
    antenna: 0x3a,
    personality: 0x42,
    face: CUSTOM_FACE.map(([at, label]) => face(at, label)),
    // +0x18〜+0x2C (denpaEquipment.ts), shown in the LotRareDenpa's order
    equip: (
      [
        [0x18, '顔'],
        [0x1c, '首'],
        [0x28, '背'],
        [0x20, '腕'],
        [0x24, '脚'],
        [0x2c, '服'],
      ] as const
    ).map(([at, label]) => ({ at, label, slot: SLOT_KINDS[label] })),
  },
  lot: {
    strings: [
      { at: 0x00, label: '名前' },
      { at: 0x04, label: '声' },
      { at: 0x08, label: 'UGC', multi: true },
    ],
    pattern: 0x14,
    main: [0x18, 0x1c, 0x20],
    sub: [0x24, 0x28, 0x2c],
    heads: [0x61, 0x62, 0x63, 0x64, 0x65],
    headOneBased: false,
    level: 0x54,
    levelMax: 0x56,
    antenna: 0x58,
    personality: 0x5c,
    face: CATCH_FACE.map((f) => face(f.at, f.label)),
    equip: CATCH_EQUIP.map((e) => ({ at: e.at, label: e.label, chance: e.chance, slot: SLOT_KINDS[e.label] })),
  },
};

/** The look of row `row` of a source (the first candidates and the lowest level of a LotRareDenpa). */
export function lanaiDenpaSourceLook(session: LanaiSession, src: LanaiDenpaSource, row: number): LanaiDenpaLook {
  return src.layout === 'custom' ? lanaiDenpaCustomLook(session, row) : lanaiCatchDenpaLook(session, src.table, row);
}

/** The row's name, or '' (most catch candidates have none: the game names them). */
export const lanaiDenpaRowName = (session: LanaiSession, src: LanaiDenpaSource, row: number): string =>
  session.plain(src.table, row, 'name');

/** The model of row `row` of a source (read again after each edit). */
export function lanaiDenpaSourceModel(session: LanaiSession, src: LanaiDenpaSource, row: number): ModelRef {
  // the ROM's rows keep their photos across edits of other rows
  return lanaiDenpaLookModel(
    session,
    `src/${src.key}/${row}/${src.table.rowChanged(row) ? session.revision : 'rom'}`,
    lanaiDenpaRowName(session, src, row) || `${src.file} ${row}`,
    () => lanaiDenpaSourceLook(session, src, row),
  );
}

/** A look picker's photo: `look` under `key` (unique for the row, the field and the value at this revision). */
export function lanaiDenpaVariantModel(
  session: LanaiSession,
  key: string,
  name: string,
  look: () => LanaiDenpaLook,
): ModelRef {
  return lanaiDenpaLookModel(session, `variant/${key}/${session.revision}`, name, look);
}

/** The ColorData row of a row ID field (-1 when not there). */
export const colorRow = (session: LanaiSession, t: LanaiTable, row: number, at: number): number =>
  session.need('ColorData').find(u32(t.row(row), at));
