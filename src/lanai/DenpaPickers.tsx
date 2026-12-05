// The <dialog>s the Denpa editor (DenpaEditor.tsx) picks a look with: colours as swatches (ColorData, the skin's and
// the hair's), the face parts and the antennas as pictures cut from their textures (denpaImages.tsx), the rest (pattern,
// head, body) as photos of the person with that one value changed, and the equipment of a slot from the items of the slot's kinds only.
import { type ReactNode } from 'react';
import { GridPicker, type GridEntry, type PickerChoice } from '../ui/GridPicker';
import { Photo } from '../ui/Photo';
import type { LanaiDenpaLook } from './animationModels';
import { AntennaGroupIcon, antennaGroupSkills, FacePartImage, type DenpaFacePart } from './denpaImages';
import { lanaiDenpaVariantModel } from './denpaSources';
import { isLanaiEquipment } from './equipment';
import { LANAI_ITEM_KINDS } from './items';
import { LanaiItemPicker } from './pickers';
import type { LanaiSession } from './session';

/** ColorData row of レア (a glow, not a colour; animationModels.ts). */
export const COLOR_RARE = 2;

/** A swatch of an RGB colour (the class of the pickers' pictures). */
export function Swatch({
  rgb,
  rare = false,
  large = false,
}: {
  rgb: readonly number[] | null;
  rare?: boolean;
  large?: boolean;
}): ReactNode {
  return (
    <span
      className={`photo${large ? ' photo-lg' : ''} color-swatch${rare ? ' color-rare' : ''}${rgb ? '' : ' color-none'}`}
      style={rgb && !rare ? { background: `rgb(${rgb.join(',')})` } : undefined}
    />
  );
}

/** ColorData row `row`'s RGB (+0x06〜+0x08), null when not there. */
export function colorRgb(session: LanaiSession, row: number): number[] | null {
  const t = session.need('ColorData');
  if (row < 0 || row >= t.rows) return null;
  const r = t.row(row);
  return [r[6]!, r[7]!, r[8]!];
}

export const colorName = (session: LanaiSession, row: number): string =>
  row < 0 ? '(表にない色)' : session.plain(session.need('ColorData'), row, 'name') || `色 ${row}`;

/** The swatch of ColorData row `row`. */
export const colorSwatch = (session: LanaiSession, row: number, large = false): ReactNode => (
  <Swatch rgb={row > 0 ? colorRgb(session, row) : null} rare={row === COLOR_RARE} large={large} />
);

/** Picks a ColorData row (the body's colours). */
export function DenpaColorPicker({
  session,
  title,
  current,
  onPick,
  onClose,
}: {
  session: LanaiSession;
  title: string;
  current: number;
  onPick: (row: number) => void;
  onClose: () => void;
}): ReactNode {
  const t = session.need('ColorData');
  const entries: GridEntry[] = Array.from({ length: t.rows }, (_, r) => ({
    id: r,
    name: colorName(session, r),
    sub: `#${r}`,
    icon: colorSwatch(session, r, true),
    tooltip:
      r === 0
        ? '色なし: 模様のない体なら、モデルの色のままです'
        : r === 1
          ? '脱色 (特別な行)'
          : r === COLOR_RARE
            ? 'レア: 2 つ目の色にすると、模様のない体が光ります'
            : undefined,
  }));
  return <GridPicker title={title} entries={entries} current={current} onPick={onPick} onClose={onClose} />;
}

/** Picks one of `colors` (the skin's or the hair's): the value is one-based, 0 (in `choices`) keeps the game's. */
export function DenpaSwatchPicker({
  title,
  colors,
  current,
  choices = [],
  onPick,
  onClose,
}: {
  title: string;
  colors: readonly (readonly number[])[];
  current: number;
  choices?: PickerChoice[];
  onPick: (value: number) => void;
  onClose: () => void;
}): ReactNode {
  const entries: GridEntry[] = colors.map((rgb, i) => ({
    id: i + 1,
    name: `${i + 1}`,
    icon: <Swatch rgb={rgb} large />,
  }));
  return (
    <GridPicker title={title} entries={entries} current={current} choices={choices} onPick={onPick} onClose={onClose} />
  );
}

export interface LookChoice {
  /** The value written. */
  value: number;
  name: string;
  sub?: string;
  /** Why it cannot be picked. */
  unavailable?: string | null;
}

/**
 * Picks a value from photos of the person with it (`vary` makes the look of a value from the row's); `keyBase` names
 * the row and the field (a photo is made once per value and revision).
 */
export function DenpaLookPicker({
  session,
  title,
  keyBase,
  values,
  vary,
  current,
  choices = [],
  onPick,
  onClose,
}: {
  session: LanaiSession;
  title: string;
  keyBase: string;
  values: readonly LookChoice[];
  vary: (value: number) => LanaiDenpaLook;
  current: number;
  choices?: PickerChoice[];
  onPick: (value: number) => void;
  onClose: () => void;
}): ReactNode {
  const entries: GridEntry[] = values.map((v) => ({
    id: v.value,
    name: v.name,
    sub: v.sub,
    unavailable: v.unavailable,
    icon: (
      <Photo
        model={lanaiDenpaVariantModel(session, `${keyBase}/${v.value}`, v.name, () => vary(v.value))}
        className="photo photo-lg"
        title={v.name}
      />
    ),
  }));
  return (
    <GridPicker
      title={title}
      entries={entries}
      current={current}
      choices={choices}
      wide={values.some((v) => (v.sub?.length ?? 0) > 12)}
      onPick={onPick}
      onClose={onClose}
    />
  );
}

/** The item kinds a slot takes (`slot` the kinds' high nibble; undefined any equipment). */
export function slotKinds(slot: number | undefined): number[] {
  return Object.keys(LANAI_ITEM_KINDS)
    .map(Number)
    .filter((k) => (slot === undefined ? isLanaiEquipment(k) : (k & 0xf0) === slot));
}

/** Picks the item of an equipment slot from the items of its kinds. */
export function DenpaEquipPicker({
  session,
  label,
  slot,
  current,
  onPick,
  onClose,
}: {
  session: LanaiSession;
  label: string;
  slot: number | undefined;
  current: number;
  onPick: (row: number) => void;
  onClose: () => void;
}): ReactNode {
  return (
    <LanaiItemPicker
      session={session}
      current={current}
      title={`${label}の装備を選ぶ`}
      kinds={slotKinds(slot)}
      onPick={onPick}
      onClose={onClose}
    />
  );
}

/** Picks a face part from its pictures (`first` the value of the first cell: 1 for the one-based fields, 0 the hair). */
export function DenpaFacePicker({
  session,
  title,
  part,
  count,
  first,
  skin,
  hair,
  current,
  choices = [],
  onPick,
  onClose,
}: {
  session: LanaiSession;
  title: string;
  part: DenpaFacePart;
  count: number;
  first: number;
  /** The skin and hair colours the pictures are drawn with (zero-based). */
  skin: number;
  hair: number;
  current: number;
  choices?: PickerChoice[];
  onPick: (value: number) => void;
  onClose: () => void;
}): ReactNode {
  const entries: GridEntry[] = Array.from({ length: count }, (_, i) => ({
    id: i + first,
    name: String(i + first),
    icon: <FacePartImage session={session} part={part} value={i} skin={skin} hair={hair} large />,
  }));
  return (
    <GridPicker title={title} entries={entries} current={current} choices={choices} onPick={onPick} onClose={onClose} />
  );
}

/** Picks an AntennaGroup row from the icon of the skill it grows last, with the names of its skills. */
export function DenpaAntennaPicker({
  session,
  current,
  onPick,
  onClose,
}: {
  session: LanaiSession;
  current: number;
  onPick: (group: number) => void;
  onClose: () => void;
}): ReactNode {
  const ag = session.need('AntennaGroup');
  const sk = session.need('SkillData');
  const entries: GridEntry[] = Array.from({ length: ag.rows }, (_, g) => {
    const names = antennaGroupSkills(session, g).map((s) => session.plain(sk, s, 'name'));
    return {
      id: g,
      name: g ? `グループ ${g}` : 'アンテナなし',
      sub: names.join('\n') || undefined,
      keywords: names.join(' '),
      icon: <AntennaGroupIcon session={session} group={g} large />,
    };
  });
  return (
    <GridPicker
      title="アンテナを選ぶ"
      entries={entries}
      current={current}
      wide
      placeholder="スキルの名前か番号で絞り込み"
      onPick={onPick}
      onClose={onClose}
    />
  );
}
