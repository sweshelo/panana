// The editor of one Denpa person of any table (denpaSources.ts): its strings, its look drawn as the field draws it, the
// pattern, colours, head, body, face, antenna and equipment picked in <dialog>s (DenpaPickers.tsx), and for the
// LotRareDenpa layout the candidates the game picks from, the level's bounds, each equipment's chance and the draw.
// Edits go to the table's archive (session.modFiles).
import { useEffect, useState, type ReactNode } from 'react';
import { NumberInput, TextBox } from '../ui/book';
import { InfoTip } from '../ui/InfoTip';
import { ModelView } from '../ui/ModelView';
import { Photo } from '../ui/Photo';
import { f32, hex8, u32 } from '../util/bytes';
import { lanaiAntennaSkill, lanaiDenpaColors, type LanaiDenpaLook } from './animationModels';
import {
  CATCH_GROWTH,
  CATCH_SPEED,
  CATCH_TABLE_MARK,
  CATCH_WEIGHT,
  catchPick,
  lanaiAntennaGroupLabel,
  PICK_FACE,
  PICK_HEADS,
  PICK_MAIN,
  PICK_PATTERN,
  PICK_SUB,
  setCatchPick,
  type CatchPick,
} from './catchDenpa';
import {
  colorName,
  colorSwatch,
  DenpaAntennaPicker,
  DenpaColorPicker,
  DenpaEquipPicker,
  DenpaFacePicker,
  DenpaLookPicker,
  DenpaSwatchPicker,
  Swatch,
  type LookChoice,
} from './DenpaPickers';
import {
  DENPA_FIELDS,
  DENPA_HAIR_COLORS,
  DENPA_SKIN_COLORS,
  lanaiDenpaRowName,
  lanaiDenpaSourceLook,
  lanaiDenpaSourceModel,
  lanaiDenpaVariantModel,
  type DenpaEquipField,
  type DenpaFaceField,
  type LanaiDenpaSource,
} from './denpaSources';
import { AntennaGroupIcon, AntennaIcon, FacePartImage, isDenpaFacePart } from './denpaImages';
import { lanaiItemHref } from './hrefs';
import { useLanaiRevision } from './MonsterEditor';
import { lanaiItemEntry } from './pickers';
import type { LanaiSession } from './session';

const PICK_HELP =
  'ゲームは電波人間を作るとき、候補の中から 1 つを無作為に選びます (模様は「抽選」のときだけ)。候補の数が 0 のときは、ゲームが作った値のままです。上の 3D と写真は 1 番目の候補と最低のレベルで描きます。';
const FACE_HELP_LOT =
  '+0x5A bit 11 が立っているときだけ使います。0 はゲームが作った値のまま。写真の顔は小さいので、選んだあと上の 3D で確かめてください。';
const FACE_HELP_CUSTOM = '写真の顔は小さいので、選んだあと上の 3D で確かめてください。';
const EQUIP_HELP_LOT =
  '欄ごとのアイテムと、身に付けて現れる確率 (乱数 % 100 < 値)。付いた装備が「装備の上限」を超えると、無作為に外します (FUN_002E97AC、0x2EA018〜)。枠 6・7 は ROM では使われていません。選べるのは欄の種類の装備だけです。';
const EQUIP_HELP_CUSTOM = '欄ごとのアイテム。選べるのは欄の種類の装備だけです。';
const DRAW_HELP =
  '重みは抽選の重み (まだ捕まえていない候補の重みの和に対する比が確率)。表の識別はイベントキャッチの Limited_N の全行が 82 + N。移動速度は % (100 で 1 倍)。';
const LEVEL_HELP_CUSTOM = '0 以下はセーブの値を使います (3D は 1 で描きます)。';

type Picking =
  | { kind: 'pattern' }
  | { kind: 'color'; at: number; label: string }
  | { kind: 'head'; at: number }
  | { kind: 'face'; field: DenpaFaceField }
  | { kind: 'antenna' }
  | { kind: 'equip'; field: DenpaEquipField };

const hx = (o: number): string => `+0x${o.toString(16).toUpperCase()}`;

/** The editor of row `row` of `src`. */
export function DenpaEditor({
  session,
  src,
  row,
}: {
  session: LanaiSession;
  src: LanaiDenpaSource;
  row: number;
}): ReactNode {
  useLanaiRevision(session);
  const [picking, setPicking] = useState<Picking | null>(null);
  const [bare, setBare] = useState(false);
  // the viewer is a WebGL canvas: made in the browser only (not when the page is rendered to a string)
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const t = src.table;
  const f = DENPA_FIELDS[src.layout];
  const lot = src.layout === 'lot';
  const edit = (fn: () => void): void => {
    fn();
    session.edited();
  };
  const orig = t.originalRow(row);
  const changed = (o: number, size: number): boolean => {
    if (!orig) return false;
    const cur = t.row(row);
    for (let i = 0; i < size; i++) if (cur[o + i] !== orig[o + i]) return true;
    return false;
  };
  const ed = (o: number, size: number): string | undefined => (changed(o, size) ? 'edited' : undefined);
  const num = (o: number, size: 1 | 2, min = 0, max = size === 1 ? 255 : 65535, signed = false): ReactNode => {
    const raw = size === 1 ? t.u8(row, o) : t.u16(row, o);
    return (
      <NumberInput
        value={signed && size === 2 ? (raw << 16) >> 16 : raw}
        min={min}
        max={max}
        className={`num-input${changed(o, size) ? ' edited' : ''}`}
        title={hx(o)}
        onCommit={(v) => edit(() => (size === 1 ? t.setU8(row, o, v) : t.setU16(row, o, v & 0xffff)))}
      />
    );
  };
  const count = (p: CatchPick, max: number): ReactNode => (
    <label className="muted">
      {'候補 '}
      <NumberInput
        value={catchPick(t, row, p)}
        min={0}
        max={max}
        className={`num-input${changed(0x5a, 2) ? ' edited' : ''}`}
        title="候補の数 (+0x5A)"
        onCommit={(v) => edit(() => setCatchPick(t, row, p, v))}
      />
      {' 個'}
    </label>
  );
  const flag = (p: CatchPick, label: string): ReactNode => (
    <label>
      <input
        type="checkbox"
        checked={catchPick(t, row, p) === 1}
        onChange={(e) => edit(() => setCatchPick(t, row, p, e.target.checked ? 1 : 0))}
      />
      {label}
    </label>
  );
  const text = (o: number, multi = false): ReactNode => (
    <TextBox
      value={session.field(t, row, o)?.text ?? ''}
      multi={multi}
      edited={t.stringChanged(row, o)}
      onCommit={(v) => edit(() => session.setText(t, row, o, v))}
    />
  );

  const worn = lanaiDenpaSourceLook(session, src, row);
  // the preview (and the photos of the pickers) without the equipment: the glasses are a cell of the face, the clothes
  // a texture of the body (denpaEquipment.ts)
  const base: LanaiDenpaLook = bare ? { ...worn, equipment: [], appearance: { ...worn.appearance, glasses: 0 } } : worn;
  const keyBase = `${src.key}/${row}${bare ? '/bare' : ''}`;
  const colors = session.need('ColorData');
  const heads = session.need('HeadData');
  const patterns = session.need('BodyPattern');
  const ag = session.need('AntennaGroup');
  const items = session.need('ItemData');
  const findAt = (table: string, o: number): number => session.need(table).find(u32(t.row(row), o));
  // the colours the look is drawn with (the first candidates; none when a LotRareDenpa has 0 of them)
  const mainRow = lot && !catchPick(t, row, PICK_MAIN) ? 0 : findAt('ColorData', f.main[0]!);
  const subRow = lot && !catchPick(t, row, PICK_SUB) ? 0 : findAt('ColorData', f.sub[0]!);
  const level = base.appearance.level;
  const name = lanaiDenpaRowName(session, src, row);

  /** A button that opens a picker, with a picture and a label. */
  const pickButton = (
    icon: ReactNode,
    label: string,
    onClick: () => void,
    edited?: string,
    title?: string,
  ): ReactNode => (
    <button
      type="button"
      className={`loot-item denpa-pick${edited ? ` ${edited}` : ''}`}
      title={title}
      onClick={onClick}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
  const variantPhoto = (key: string, look: () => LanaiDenpaLook): ReactNode => (
    <Photo model={lanaiDenpaVariantModel(session, `${keyBase}/${key}`, name, look)} title={name} />
  );

  // ---- the values of the pickers and the looks they make
  const patternLook = (p: number): LanaiDenpaLook => ({ ...base, ...lanaiDenpaColors(p, mainRow, subRow) });
  const headValue = (v: number): number => (f.headOneBased ? Math.max(0, v - 1) : v);
  const headLook = (v: number): LanaiDenpaLook => ({
    ...base,
    headRow: headValue(v),
    appearance: { ...base.appearance, head: headValue(v) },
  });
  const faceValue = (field: DenpaFaceField, v: number): number => (field.zeroBased ? v : Math.max(0, v - 1));
  const faceLook = (field: DenpaFaceField, v: number): LanaiDenpaLook => ({
    ...base,
    ...(field.part === 'body' ? { bodyRow: faceValue(field, v) } : {}),
    appearance: { ...base.appearance, [field.part]: faceValue(field, v) },
  });
  /** The skills the group grows and the level of each (AntennaGroup +0x04 + 4k, +0x22 + 2(k − 1); lanaiAntennaSkill). */
  const antennaSteps = (g: number): { skill: number; level: number }[] => {
    const sk = session.need('SkillData');
    if (g <= 0 || g >= ag.rows) return [];
    const out: { skill: number; level: number }[] = [];
    for (let k = 1; k <= 6; k++) {
      const skill = sk.find(ag.u32(g, 4 * k));
      if (skill > 1 && !out.some((x) => x.skill === skill)) out.push({ skill, level: ag.u16(g, 0x22 + 2 * (k - 1)) });
    }
    return out;
  };
  const bodies = session.need('BodyData');
  /** BodyData +0x00 / +0x04 / +0x08: the head's scale, the body's height and width (naauao lanai/denpa-look.md). */
  const bodyScales = (r: number): string | undefined => {
    if (r < 0 || r >= bodies.rows) return undefined;
    const b = bodies.row(r);
    return `頭 ×${f32(b, 0).toFixed(2)} 高さ ×${f32(b, 4).toFixed(2)} 幅 ×${f32(b, 8).toFixed(2)}`;
  };
  const faceUsed = !lot || catchPick(t, row, PICK_FACE) === 1;
  /** A face field's value as shown: its number (and 0 the game's in a LotRareDenpa). */
  const faceText = (field: DenpaFaceField): string => {
    const v = t.u8(row, field.at);
    if (lot && v === 0 && !field.zeroBased) return 'ゲームが作る';
    return field.part === 'body' ? `${v} (BodyData ${faceValue(field, v)})` : String(v);
  };

  const picker = ((): ReactNode => {
    if (!picking) return null;
    const close = (): void => setPicking(null);
    const done = (fn: () => void): void => {
      close();
      edit(fn);
    };
    switch (picking.kind) {
      case 'pattern':
        return (
          <DenpaLookPicker
            session={session}
            title="模様を選ぶ"
            keyBase={`${keyBase}/pattern/${mainRow}/${subRow}`}
            values={Array.from({ length: patterns.rows }, (_, r) => ({
              value: r,
              name: r ? `模様 ${r}` : '模様なし',
              sub: hex8(patterns.u32(r, 0)),
            }))}
            vary={patternLook}
            current={findAt('BodyPattern', f.pattern)}
            onPick={(r) => done(() => t.setU32(row, f.pattern, patterns.rowId(r)))}
            onClose={close}
          />
        );
      case 'color':
        return (
          <DenpaColorPicker
            session={session}
            title={`${picking.label}を選ぶ`}
            current={findAt('ColorData', picking.at)}
            onPick={(r) => done(() => t.setU32(row, picking.at, colors.rowId(r)))}
            onClose={close}
          />
        );
      case 'head': {
        const values: LookChoice[] = [];
        for (let r = 0; r < heads.rows; r++)
          values.push({
            value: f.headOneBased ? r + 1 : r,
            name: `頭 ${r}`,
            sub: hex8(heads.u32(r, 4)),
            unavailable: heads.u32(r, 4) ? null : 'モデルのない行',
          });
        return (
          <DenpaLookPicker
            session={session}
            title="頭を選ぶ"
            keyBase={`${keyBase}/head`}
            values={values}
            vary={headLook}
            current={t.u8(row, picking.at)}
            onPick={(v) => done(() => t.setU8(row, picking.at, v))}
            onClose={close}
          />
        );
      }
      case 'face': {
        const field = picking.field;
        const n = field.count(session);
        const first = field.zeroBased ? 0 : 1;
        const choices = lot && !field.zeroBased ? [{ value: 0, label: 'ゲームが作る' }] : [];
        const write = (v: number): void => done(() => t.setU8(row, field.at, v));
        if (field.colors)
          return (
            <DenpaSwatchPicker
              title={`${field.label}を選ぶ`}
              colors={field.colors === 'skin' ? DENPA_SKIN_COLORS : DENPA_HAIR_COLORS}
              current={t.u8(row, field.at)}
              choices={choices}
              onPick={write}
              onClose={close}
            />
          );
        if (isDenpaFacePart(field.part))
          return (
            <DenpaFacePicker
              session={session}
              title={`${field.label}を選ぶ`}
              part={field.part}
              count={n}
              first={first}
              skin={base.appearance.skinColor}
              hair={base.appearance.hairColor}
              current={t.u8(row, field.at)}
              choices={choices}
              onPick={write}
              onClose={close}
            />
          );
        return (
          <DenpaLookPicker
            session={session}
            title={`${field.label}を選ぶ`}
            keyBase={`${keyBase}/face/${field.at}`}
            values={Array.from({ length: n }, (_, i) => ({
              value: i + first,
              name: `${field.label} ${i + first}`,
              sub: field.part === 'body' ? bodyScales(i + first - (field.zeroBased ? 0 : 1)) : undefined,
            }))}
            vary={(v) => faceLook(field, v)}
            current={t.u8(row, field.at)}
            choices={choices}
            onPick={write}
            onClose={close}
          />
        );
      }
      case 'antenna':
        return (
          <DenpaAntennaPicker
            session={session}
            current={t.u16(row, f.antenna)}
            onPick={(g) => done(() => t.setU16(row, f.antenna, g))}
            onClose={close}
          />
        );
      case 'equip':
        return (
          <DenpaEquipPicker
            session={session}
            label={picking.field.label}
            slot={picking.field.slot}
            current={items.find(u32(t.row(row), picking.field.at))}
            onPick={(r) => done(() => t.setU32(row, picking.field.at, items.rowId(r)))}
            onClose={close}
          />
        );
    }
  })();

  /** The colour buttons of a list of fields (the candidates of a LotRareDenpa). */
  const colorButtons = (fields: readonly number[], label: string, used: number): ReactNode =>
    fields.map((o, i) => {
      const r = findAt('ColorData', o);
      return (
        <span key={o} className={i < used ? undefined : 'denpa-unused'}>
          {pickButton(
            colorSwatch(session, r),
            colorName(session, r),
            () => setPicking({ kind: 'color', at: o, label }),
            ed(o, 4),
            `${hx(o)}: ${hex8(u32(t.row(row), o))}`,
          )}
        </span>
      );
    });
  const patternRow = findAt('BodyPattern', f.pattern);
  const groupNow = t.u16(row, f.antenna);

  return (
    <section className="denpa-editor">
      <h3>{`${name || '(名前なし)'} (${src.file} 行 ${row}、${hex8(t.rowId(row))})`}</h3>
      <div>
        {mounted && (
          <ModelView
            model={
              bare
                ? lanaiDenpaVariantModel(session, `${keyBase}/preview`, name || src.file, () => base)
                : lanaiDenpaSourceModel(session, src, row)
            }
            name={name || src.file}
          />
        )}
      </div>
      <label className="small">
        <input type="checkbox" checked={bare} onChange={(e) => setBare(e.target.checked)} />
        装備を外して表示 (プレビューだけ。データは変えません)
      </label>
      <table className="small">
        <tbody>
          {f.strings.map((s) => (
            <tr key={s.at}>
              <td className="muted">{s.label}</td>
              <td>{text(s.at, s.multi)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h4 className="with-info">
        {lot ? '見た目の候補' : '見た目'}
        {lot && <InfoTip text={PICK_HELP} />}
      </h4>
      <table className="small denpa-look">
        <tbody>
          <tr>
            <td className="muted">模様</td>
            <td>
              {pickButton(
                variantPhoto(`pattern/${patternRow}/${mainRow}/${subRow}`, () => patternLook(Math.max(0, patternRow))),
                patternRow > 0
                  ? `模様 ${patternRow}`
                  : patternRow === 0
                    ? '模様なし'
                    : `(${hex8(u32(t.row(row), f.pattern))})`,
                () => setPicking({ kind: 'pattern' }),
                ed(f.pattern, 4),
              )}{' '}
              {lot && flag(PICK_PATTERN, '抽選する')}
            </td>
          </tr>
          <tr>
            <td className="muted">色</td>
            <td>
              {lot && count(PICK_MAIN, 3)} {colorButtons(f.main, '色', lot ? catchPick(t, row, PICK_MAIN) : 1)}
            </td>
          </tr>
          <tr>
            <td className="muted">2 つ目の色</td>
            <td>
              {lot && count(PICK_SUB, 3)} {colorButtons(f.sub, '2 つ目の色', lot ? catchPick(t, row, PICK_SUB) : 1)}
            </td>
          </tr>
          <tr>
            <td className="muted">頭</td>
            <td>
              {lot && count(PICK_HEADS, 5)}{' '}
              {f.heads.map((o, i) => {
                const v = t.u8(row, o);
                const used = !lot || i < catchPick(t, row, PICK_HEADS);
                return (
                  <span key={o} className={used ? undefined : 'denpa-unused'}>
                    {pickButton(
                      variantPhoto(`head/${v}`, () => headLook(v)),
                      `頭 ${headValue(v)}`,
                      () => setPicking({ kind: 'head', at: o }),
                      ed(o, 1),
                      hx(o),
                    )}
                  </span>
                );
              })}
            </td>
          </tr>
          <tr>
            <td className="muted">アンテナ</td>
            <td>
              {pickButton(
                <AntennaGroupIcon session={session} group={groupNow} />,
                `${groupNow}: ${lanaiAntennaGroupLabel(session, groupNow)}`,
                () => setPicking({ kind: 'antenna' }),
                ed(f.antenna, 2),
                `AntennaGroup ${hx(f.antenna)}`,
              )}
              <span className="denpa-steps">
                {antennaSteps(groupNow).map((x) => (
                  <span
                    key={x.skill}
                    className={x.skill === lanaiAntennaSkill(session, groupNow, level) ? 'current' : undefined}
                    title={`${session.plain(session.need('SkillData'), x.skill, 'name')} (レベル ${x.level} から)`}
                  >
                    <AntennaIcon session={session} skill={x.skill} />
                    <span className="muted">{`Lv${x.level}`}</span>
                  </span>
                ))}
              </span>
            </td>
          </tr>
          <tr>
            <td className="muted with-info">
              レベル
              {!lot && <InfoTip text={LEVEL_HELP_CUSTOM} />}
            </td>
            <td>
              {lot ? (
                <>
                  {num(f.level, 2, 1, 999)}
                  {' 〜 '}
                  {num(f.levelMax!, 2, 1, 999)}
                </>
              ) : (
                num(f.level, 2, -32768, 999, true)
              )}
            </td>
          </tr>
          <tr>
            <td className="muted">性格</td>
            <td>
              {num(f.personality, 1)}
              <span className="muted">{' 0〜6、255 は見た目から'}</span>
            </td>
          </tr>
          {lot && (
            <>
              <tr>
                <td className="muted">成長・装備の上限</td>
                <td>
                  <NumberInput
                    value={t.u8(row, CATCH_GROWTH) & 15}
                    min={0}
                    max={15}
                    className={`num-input${changed(CATCH_GROWTH, 1) ? ' edited' : ''}`}
                    title="+0x5D の下位: LevelStatusData の列 (15 は自動)"
                    onCommit={(v) => edit(() => t.setU8(row, CATCH_GROWTH, (t.u8(row, CATCH_GROWTH) & 0xf0) | v))}
                  />
                  {' / '}
                  <NumberInput
                    value={t.u8(row, CATCH_GROWTH) >> 4}
                    min={0}
                    max={15}
                    className={`num-input${changed(CATCH_GROWTH, 1) ? ' edited' : ''}`}
                    title="+0x5D の上位: 付ける装備の数の上限"
                    onCommit={(v) =>
                      edit(() => t.setU8(row, CATCH_GROWTH, (t.u8(row, CATCH_GROWTH) & 0x0f) | (v << 4)))
                    }
                  />
                </td>
              </tr>
            </>
          )}
        </tbody>
      </table>

      <h4 className="with-info">
        顔と体
        <InfoTip text={lot ? FACE_HELP_LOT : FACE_HELP_CUSTOM} />
      </h4>
      {lot && <div className="small">{flag(PICK_FACE, 'この欄を使う')}</div>}
      <div className={`denpa-face small${faceUsed ? '' : ' denpa-unused'}`}>
        {f.face.map((field) => {
          const v = t.u8(row, field.at);
          const icon = field.colors ? (
            <Swatch rgb={(field.colors === 'skin' ? DENPA_SKIN_COLORS : DENPA_HAIR_COLORS)[v - 1] ?? null} />
          ) : isDenpaFacePart(field.part) ? (
            lot && v === 0 && !field.zeroBased ? (
              <span className="photo item-badge item-kind-0">—</span>
            ) : (
              <FacePartImage
                session={session}
                part={field.part}
                value={faceValue(field, v)}
                skin={base.appearance.skinColor}
                hair={base.appearance.hairColor}
              />
            )
          ) : (
            variantPhoto(`face/${field.at}/${v}`, () => faceLook(field, v))
          );
          return (
            <div key={field.at}>
              <div className="muted">{field.label}</div>
              {pickButton(
                icon,
                faceText(field),
                () => setPicking({ kind: 'face', field }),
                ed(field.at, 1),
                hx(field.at),
              )}
            </div>
          );
        })}
      </div>

      <h4 className="with-info">
        装備
        <InfoTip text={lot ? EQUIP_HELP_LOT : EQUIP_HELP_CUSTOM} />
      </h4>
      <div className="loot denpa-equip">
        {f.equip.map((e) => {
          const id = u32(t.row(row), e.at);
          const r = id ? items.find(id) : -1;
          const entry = r > 0 ? lanaiItemEntry(session, id) : null;
          return (
            <div key={e.at} className={`loot-row${e.chance === undefined ? ' no-chance' : ''}`}>
              <span className="muted">{e.label}</span>
              <span className="loot-item">
                <button
                  type="button"
                  className={`loot-item${changed(e.at, 4) ? ' edited' : ''}`}
                  title={`${hx(e.at)}: クリックで${e.label}の装備を選ぶ`}
                  onClick={() => setPicking({ kind: 'equip', field: e })}
                >
                  {entry ? entry.icon : <span className="photo item-badge item-kind-0">{id ? '?' : '—'}</span>}
                  {entry ? entry.name : id ? `(${hex8(id)})` : 'なし'}
                </button>
                {r > 0 && (
                  <a href={lanaiItemHref(r)} title="アイテムのページ">
                    #
                  </a>
                )}
              </span>
              {e.chance !== undefined && (
                <>
                  {num(e.chance, 1, 0, 100)}
                  <span className="loot-pct">{id ? `${t.u8(row, e.chance)}%` : ''}</span>
                </>
              )}
              <button
                type="button"
                className="danger"
                title="外す"
                disabled={!id}
                onClick={() => edit(() => t.setU32(row, e.at, 0))}
              >
                ×
              </button>
            </div>
          );
        })}
      </div>

      {lot && (
        <>
          <h4 className="with-info">
            抽選
            <InfoTip text={DRAW_HELP} />
          </h4>
          <table className="small">
            <tbody>
              <tr>
                <td className="muted">重み</td>
                <td>{num(CATCH_WEIGHT, 1)}</td>
                <td className="muted">表の識別</td>
                <td>{num(CATCH_TABLE_MARK, 1)}</td>
                <td className="muted">移動速度</td>
                <td>{num(CATCH_SPEED, 1)}</td>
              </tr>
            </tbody>
          </table>
        </>
      )}
      {picker}
    </section>
  );
}
