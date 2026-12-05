// RPG FREE!'s Denpa people (#/denpa/<archive>.<file>.<row>): every table of them (denpaSources.ts) — the people of
// the maps (DenpaCustom), the catch candidates, the イベントキャッチ pools, the delivered ones and the Colosseum's —
// picked by its file and row at the top of the list, each row with its photo, and the editor (DenpaEditor.tsx).
import { useRef, useState, type ReactNode } from 'react';
import { Count, useActiveRow, useScrollTop } from '../ui/book';
import { Photo } from '../ui/Photo';
import { useAsync } from '../ui/useAsync';
import { hex8 } from '../util/bytes';
import { DenpaEditor } from './DenpaEditor';
import {
  lanaiDenpaRowName,
  lanaiDenpaSourceModel,
  lanaiDenpaSources,
  parseDenpaArg,
  type LanaiDenpaSource,
} from './denpaSources';
import { lanaiDenpaHref, lanaiEventPoolHref } from './hrefs';
import { useLanaiRevision } from './MonsterEditor';
import type { LanaiSession } from './session';

export function LanaiDenpaPage({ session, arg }: { session: LanaiSession; arg: string | undefined }): ReactNode {
  const sources = useAsync(() => lanaiDenpaSources(session), [session]);
  if (sources === undefined) return <p className="muted">電波人間の表を読み込み中…</p>;
  if (sources instanceof Error) return <div className="error">{sources.message}</div>;
  if (!sources.length) return <p className="muted">電波人間の表がありません。</p>;
  return <LanaiDenpaView session={session} sources={sources} arg={arg} />;
}

const LIMITED = /^lotRareDenpa_Limited_(\d+)\.bin$/;

export function LanaiDenpaView({
  session,
  sources,
  arg,
}: {
  session: LanaiSession;
  sources: LanaiDenpaSource[];
  arg: string | undefined;
}): ReactNode {
  useLanaiRevision(session);
  const list = useRef<HTMLDivElement>(null);
  const detail = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const parsed = parseDenpaArg(arg ?? '');
  const src = sources.find((s) => s.key === parsed.key) ?? sources[0]!;
  const t = src.table;
  const row = Math.min(Math.max(0, parsed.row), t.rows - 1);
  useActiveRow(list, `${src.key}.${row}`);
  useScrollTop(detail, `${src.key}.${row}`);
  const groups = [...new Set(sources.map((s) => s.group))];
  const q = query.trim();
  const rows = Array.from({ length: t.rows }, (_, r) => r).filter(
    (r) => !q || String(r) === q || lanaiDenpaRowName(session, src, r).includes(q),
  );
  const season = LIMITED.exec(src.file)?.[1];
  return (
    <div className="book">
      <div className="book-side">
        <div className="book-top denpa-target">
          <label className="field">
            <span>ファイル</span>
            <select value={src.key} onChange={(e) => (location.hash = lanaiDenpaHref(e.target.value))}>
              {groups.map((g) => (
                <optgroup key={g} label={g}>
                  {sources
                    .filter((s) => s.group === g)
                    .map((s) => (
                      <option key={s.key} value={s.key}>
                        {`${s.archive} / ${s.file} (${s.table.rows} 人)`}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="field">
            <span>行</span>
            <input
              type="number"
              min={0}
              max={t.rows - 1}
              value={row}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isInteger(v) && v >= 0 && v < t.rows) location.hash = lanaiDenpaHref(src.key, v);
              }}
            />
          </label>
          <input
            type="search"
            className="picker-search"
            placeholder="名前か行で絞り込み"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="book-list" ref={list}>
          <Count shown={rows.length} total={t.rows} unit="人" />
          <table className="book-table">
            <tbody>
              {rows.map((r) => {
                const name = lanaiDenpaRowName(session, src, r);
                return (
                  <tr
                    key={r}
                    className={`${r === row ? 'active' : ''}${t.rowChanged(r) ? ' edited' : ''}`}
                    onClick={() => (location.hash = lanaiDenpaHref(src.key, r))}
                  >
                    <td className="num muted">{r}</td>
                    <td className="photo-cell">
                      <Photo model={lanaiDenpaSourceModel(session, src, r)} title={name} />
                    </td>
                    <td className="msg-cell">{name || <span className="muted">(名前なし)</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <div className="book-detail" ref={detail}>
        <h2>電波人間</h2>
        <p className="muted small">
          {`${src.group}: ${src.label}。${src.archive} の ${src.file} (${src.table.name}、${t.rows} 行 × 0x${t.rowSize.toString(16)}、行 ID ${hex8(t.rowId(0))}〜)。`}
          {season && (
            <>
              <a href={lanaiEventPoolHref(Number(season), row)}>イベントのページ</a>
              {' で、この候補表が開かれる期間を見られます。'}
            </>
          )}
          {src.layout === 'lot' &&
            ' この表の行は、ゲームが電波人間を作るときの候補です (色・頭などは候補から選ばれます)。'}
        </p>
        <DenpaEditor session={session} src={src} row={row} />
      </div>
    </div>
  );
}
