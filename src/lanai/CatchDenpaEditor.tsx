// The editor of a イベントキャッチ candidate (LotRareDenpa row; catchDenpa.ts, naauao lanai/events.md §2): its name and
// UGC, its look drawn as the field draws a Denpa person, the candidates the game picks from (pattern, colours, heads,
// level), the equipment of each slot with its chance, and the draw's weight. Edits go to 1AC10000 (session.modFiles).
import { useEffect, useState, type ReactNode } from 'react';
import { NumberInput, TextBox } from '../ui/book';
import { InfoTip } from '../ui/InfoTip';
import { ModelView } from '../ui/ModelView';
import { hex8, u32 } from '../util/bytes';
import {
  CATCH_ANTENNA,
  CATCH_EQUIP,
  CATCH_FACE,
  CATCH_GROWTH,
  CATCH_HEADS,
  CATCH_LEVEL_MAX,
  CATCH_LEVEL_MIN,
  CATCH_MAIN_COLORS,
  CATCH_NAME,
  CATCH_PATTERN,
  CATCH_PERSONALITY,
  CATCH_SPEED,
  CATCH_SUB_COLORS,
  CATCH_TABLE_MARK,
  CATCH_UGC,
  CATCH_VOICE,
  CATCH_WEIGHT,
  catchPick,
  lanaiAntennaGroupLabel,
  lanaiCatchDenpaModel,
  PICK_FACE,
  PICK_HEADS,
  PICK_MAIN,
  PICK_PATTERN,
  PICK_SUB,
  setCatchPick,
  type CatchPick,
} from './catchDenpa';
import { lanaiItemHref } from './hrefs';
import { useLanaiRevision } from './MonsterEditor';
import { lanaiItemEntry, LanaiItemPicker } from './pickers';
import type { LanaiSession } from './session';
import type { LanaiTable } from './table';

const PICK_HELP =
  'ゲームは電波人間を作るとき、候補の中から 1 つを無作為に選びます (模様は「抽選」のときだけ)。候補の数が 0 のときは、ゲームが作った値のままです。プレビューは 1 番目の候補と最低のレベルで描きます。';
const FACE_HELP =
  '+0x5A bit 11 が立っているときだけ使います。体・顔・肌の色・髪の色・眉・目・鼻・口・ほおは 1 始まりで、0 はゲームが作った値のまま。髪は 0 始まりです。';
const EQUIP_HELP =
  '欄ごとの ItemData の行 ID と、身に付けて現れる確率 (乱数 % 100 < 値)。付いた装備が「装備の上限」を超えると、無作為に外します (FUN_002E97AC、0x2EA018〜)。枠 6・7 は ROM では使われていません。';
const DRAW_HELP =
  '重みは抽選の重み (まだ捕まえていない候補の重みの和に対する比が確率)。表の識別は Limited_N の全行が 82 + N。移動速度は % (100 で 1 倍)。';

/** The editor of candidate `row` of the pool `file` (`t`, a LotRareDenpa table). */
export function CatchDenpaEditor({
  session,
  file,
  t,
  row,
}: {
  session: LanaiSession;
  file: string;
  t: LanaiTable;
  row: number;
}): ReactNode {
  useLanaiRevision(session);
  const [picking, setPicking] = useState<number | null>(null);
  // the viewer is a WebGL canvas: made in the browser only (not when the page is rendered to a string)
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const edit = (f: () => void): void => {
    f();
    session.edited();
  };
  const orig = t.originalRow(row);
  const changed = (o: number, size: 1 | 2 | 4): boolean => {
    if (!orig) return false;
    const cur = t.row(row);
    for (let i = 0; i < size; i++) if (cur[o + i] !== orig[o + i]) return true;
    return false;
  };
  const num = (o: number, size: 1 | 2, min = 0, max = size === 1 ? 255 : 65535): ReactNode => (
    <NumberInput
      value={size === 1 ? t.u8(row, o) : t.u16(row, o)}
      min={min}
      max={max}
      className={`num-input${changed(o, size) ? ' edited' : ''}`}
      title={`+0x${o.toString(16).toUpperCase()}`}
      onCommit={(v) => edit(() => (size === 1 ? t.setU8(row, o, v) : t.setU16(row, o, v)))}
    />
  );
  const pick = (p: CatchPick, max: number): ReactNode => (
    <NumberInput
      value={catchPick(t, row, p)}
      min={0}
      max={max}
      className={`num-input${changed(0x5a, 2) ? ' edited' : ''}`}
      title="候補の数 (+0x5A)"
      onCommit={(v) => edit(() => setCatchPick(t, row, p, v))}
    />
  );
  /** A select of the rows of `table` for the row ID at `o` (`labels` names a row). */
  const rowSelect = (o: number, table: string, labels: (r: number) => string): ReactNode => {
    const target = session.need(table);
    const current = target.find(u32(t.row(row), o));
    return (
      <select
        className={changed(o, 4) ? 'edited' : undefined}
        value={current}
        title={`+0x${o.toString(16).toUpperCase()}: ${hex8(u32(t.row(row), o))}`}
        onChange={(e) => edit(() => t.setU32(row, o, target.rowId(Number(e.target.value))))}
      >
        {current < 0 && <option value={-1}>{`(${hex8(u32(t.row(row), o))})`}</option>}
        {Array.from({ length: target.rows }, (_, r) => (
          <option key={r} value={r}>
            {labels(r)}
          </option>
        ))}
      </select>
    );
  };
  const colors = session.need('ColorData');
  const colorName = (r: number): string => `${r}: ${session.plain(colors, r, 'name') || '—'}`;
  const ag = session.need('AntennaGroup');
  const text = (o: number, multi = false): ReactNode => (
    <TextBox
      value={session.field(t, row, o)?.text ?? ''}
      multi={multi}
      edited={t.stringChanged(row, o)}
      onCommit={(v) => edit(() => session.setText(t, row, o, v))}
    />
  );
  const items = session.need('ItemData');
  const name = session.plain(t, row, 'name');
  return (
    <section>
      <h3>{`${name} (${file} 行 ${row}、${hex8(t.rowId(row))})`}</h3>
      <div>{mounted && <ModelView model={lanaiCatchDenpaModel(session, file, t, row)} name={name} />}</div>
      <table className="small">
        <tbody>
          <tr>
            <td className="muted">名前</td>
            <td>{text(CATCH_NAME)}</td>
          </tr>
          <tr>
            <td className="muted">声</td>
            <td>{text(CATCH_VOICE)}</td>
          </tr>
          <tr>
            <td className="muted">UGC</td>
            <td>{text(CATCH_UGC, true)}</td>
          </tr>
        </tbody>
      </table>

      <h4 className="with-info">
        見た目の候補
        <InfoTip text={PICK_HELP} />
      </h4>
      <table className="small">
        <tbody>
          <tr>
            <td className="muted">模様</td>
            <td>
              {rowSelect(CATCH_PATTERN, 'BodyPattern', (r) => (r ? `模様 ${r}` : 'なし'))}{' '}
              <label>
                <input
                  type="checkbox"
                  checked={catchPick(t, row, PICK_PATTERN) === 1}
                  onChange={(e) => edit(() => setCatchPick(t, row, PICK_PATTERN, e.target.checked ? 1 : 0))}
                />
                抽選する
              </label>
            </td>
          </tr>
          <tr>
            <td className="muted">色</td>
            <td>
              {'候補の数 '}
              {pick(PICK_MAIN, 3)}{' '}
              {CATCH_MAIN_COLORS.map((o) => (
                <span key={o}>{rowSelect(o, 'ColorData', colorName)} </span>
              ))}
            </td>
          </tr>
          <tr>
            <td className="muted">2 つ目の色</td>
            <td>
              {'候補の数 '}
              {pick(PICK_SUB, 3)}{' '}
              {CATCH_SUB_COLORS.map((o) => (
                <span key={o}>{rowSelect(o, 'ColorData', colorName)} </span>
              ))}
            </td>
          </tr>
          <tr>
            <td className="muted">頭 (HeadData の行)</td>
            <td>
              {'候補の数 '}
              {pick(PICK_HEADS, 5)}{' '}
              {CATCH_HEADS.map((o) => (
                <span key={o}>{num(o, 1, 0, session.need('HeadData').rows - 1)} </span>
              ))}
            </td>
          </tr>
          <tr>
            <td className="muted">アンテナ</td>
            <td>
              <select
                className={changed(CATCH_ANTENNA, 2) ? 'edited' : undefined}
                value={t.u16(row, CATCH_ANTENNA)}
                onChange={(e) => edit(() => t.setU16(row, CATCH_ANTENNA, Number(e.target.value)))}
              >
                {Array.from({ length: ag.rows }, (_, r) => (
                  <option key={r} value={r}>
                    {`${r}: ${lanaiAntennaGroupLabel(session, r)}`}
                  </option>
                ))}
              </select>
            </td>
          </tr>
          <tr>
            <td className="muted">レベル</td>
            <td>
              {num(CATCH_LEVEL_MIN, 2, 1, 999)}
              {' 〜 '}
              {num(CATCH_LEVEL_MAX, 2, 1, 999)}
            </td>
          </tr>
          <tr>
            <td className="muted">性格</td>
            <td>
              {num(CATCH_PERSONALITY, 1)}
              <span className="muted">{' 0〜6、255 は見た目から'}</span>
            </td>
          </tr>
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
                onCommit={(v) => edit(() => t.setU8(row, CATCH_GROWTH, (t.u8(row, CATCH_GROWTH) & 0x0f) | (v << 4)))}
              />
            </td>
          </tr>
        </tbody>
      </table>

      <h4 className="with-info">
        顔と体
        <InfoTip text={FACE_HELP} />
      </h4>
      <label className="small">
        <input
          type="checkbox"
          checked={catchPick(t, row, PICK_FACE) === 1}
          onChange={(e) => edit(() => setCatchPick(t, row, PICK_FACE, e.target.checked ? 1 : 0))}
        />
        この欄を使う
      </label>
      <table className="small">
        <tbody>
          <tr>
            {CATCH_FACE.map((f) => (
              <td key={f.at}>
                <div className="muted">{f.label}</div>
                {num(f.at, 1, 0, f.table ? session.need(f.table).rows : 255)}
              </td>
            ))}
          </tr>
        </tbody>
      </table>

      <h4 className="with-info">
        装備
        <InfoTip text={EQUIP_HELP} />
      </h4>
      <table className="small">
        <thead>
          <tr>
            <th>欄</th>
            <th>アイテム</th>
            <th>確率 (%)</th>
          </tr>
        </thead>
        <tbody>
          {CATCH_EQUIP.map((e) => {
            const id = u32(t.row(row), e.at);
            const r = id ? items.find(id) : -1;
            const entry = r > 0 ? lanaiItemEntry(session, id) : null;
            return (
              <tr key={e.at}>
                <td className="muted">{e.label}</td>
                <td className={changed(e.at, 4) ? 'edited' : undefined}>
                  {entry ? (
                    <a href={lanaiItemHref(r)}>
                      {entry.icon}
                      {entry.name}
                    </a>
                  ) : (
                    <span className="muted">{id ? `(${hex8(id)})` : 'なし'}</span>
                  )}{' '}
                  <button type="button" onClick={() => setPicking(e.at)}>
                    選ぶ
                  </button>{' '}
                  {id !== 0 && (
                    <button type="button" onClick={() => edit(() => t.setU32(row, e.at, 0))}>
                      外す
                    </button>
                  )}
                </td>
                <td>{num(e.chance, 1, 0, 100)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {picking !== null && (
        <LanaiItemPicker
          session={session}
          current={items.find(u32(t.row(row), picking))}
          title={`装備を選ぶ (${CATCH_EQUIP.find((e) => e.at === picking)?.label ?? ''})`}
          onPick={(r) => {
            const at = picking;
            setPicking(null);
            edit(() => t.setU32(row, at, items.rowId(r)));
          }}
          onClose={() => setPicking(null)}
        />
      )}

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
    </section>
  );
}
