// RPG FREE!'s seasonal events (#/events/<table>.<first row>, #/events/shop.<ShopIsland row>): when each イベントキャッチ
// and イベントショップ opens (the bundles of the checkin tables), who can be caught (lotRareDenpa_Limited_<season>) and
// what the shops sell (ShopIsland → content 0's Shop / ShopItem). Read only for now (events.ts, naauao lanai/events.md).
// (CheckinDeliVersion picks the pool by its hash for the same dates; the season number is shown, not used to pick.)
import { useRef, type ReactNode } from 'react';
import { Count, useActiveRow, useScrollTop } from '../ui/book';
import { InfoTip } from '../ui/InfoTip';
import { useAsync } from '../ui/useAsync';
import { hex8, u32 } from '../util/bytes';
import { conditionLabel, rewardLabel, rowKindLabel, type RewardRow } from './codes';
import { lanaiCodeHref } from './CodePage';
import {
  EVENT_CATCH,
  EVENT_FEATURES,
  EVENT_SHOP_TABLE,
  lanaiCatchPools,
  lanaiEventSchedule,
  lanaiEventShops,
  openedFeature,
  SEASON_INDEX,
  SEASON_KEY,
  type LanaiCatchPool,
  type LanaiEventBundle,
  type LanaiEventShop,
} from './events';
import { lanaiItemHref, lanaiShopHref } from './hrefs';
import type { LanaiSession } from './session';
import { isRowId } from './table';
import { lanaiShopConditionText, SHOP_PRICE } from './shops';

export const lanaiEventHref = (b: Pick<LanaiEventBundle, 'table' | 'rows'>): string =>
  `#/events/${b.table}.${b.rows[0]!.row}`;
export const lanaiEventShopHref = (row: number): string => `#/events/shop.${row}`;

const hx = (n: number): string => `0x${n.toString(16).toUpperCase()}`;
const featureName = (f: number): string => EVENT_FEATURES[f] ?? `機能 ${hx(f)}`;

const OPEN_HELP =
  '報酬の種類 0x13 / 0x1E / 0x21 / 0x25 の行が、値の番号の機能 (0x88 イベントキャッチ、0x86 イベントショップ、0xA1 福袋ショップ) を期間つきで開きます。開始時刻と長さをセーブのキー 0x17 / 0x18 [番号] に書き、メニューと店が残り時間を見ます (FUN_003166C4、FUN_002FD124)。';
const SEASON_HELP = `報酬 0x09 で FlagData キー ${hx(SEASON_KEY)} [${hx(SEASON_INDEX)}] に季節の番号を書きます。キャッチの候補表を選ぶのはこの番号ではなく、同じ期間の CheckinDeliVersion の行です。`;
const DRAW_HELP =
  'まだキャッチしていない電波人間 (セーブのキー 0xA6 [行] が 0) から、重み (+0x5F) で 1 人ずつ選びます (FUN_001EAD40)。ROM の重みはすべて 1 なので、残りが k 人なら 1/k。候補表が替わると取得の記録は消えます。';

export interface LanaiEventData {
  bundles: LanaiEventBundle[];
  pools: LanaiCatchPool[];
  shops: LanaiEventShop[];
}

export async function loadLanaiEvents(session: LanaiSession): Promise<LanaiEventData> {
  const [bundles, pools, shops] = await Promise.all([
    lanaiEventSchedule(session),
    lanaiCatchPools(session),
    lanaiEventShops(session),
  ]);
  return { bundles, pools, shops };
}

export function LanaiEventPage({ session, arg }: { session: LanaiSession; arg: string | undefined }): ReactNode {
  const data = useAsync(() => loadLanaiEvents(session), [session]);
  if (data === undefined) return <p className="muted">イベントの表を読み込み中…</p>;
  if (data instanceof Error) return <div className="error">{data.message}</div>;
  return <LanaiEventView session={session} data={data} arg={arg} />;
}

/** The page with the tables read. */
export function LanaiEventView({
  session,
  data,
  arg,
}: {
  session: LanaiSession;
  data: LanaiEventData;
  arg: string | undefined;
}): ReactNode {
  const list = useRef<HTMLDivElement>(null);
  const detail = useRef<HTMLDivElement>(null);
  const key = arg ?? '';
  useActiveRow(list, key);
  useScrollTop(detail, key);
  const shopMatch = /^shop\.(\d+)$/.exec(key);
  const shop = shopMatch ? data.shops.find((s) => s.row === Number(shopMatch[1])) : undefined;
  const bundle = shop
    ? undefined
    : (data.bundles.find((b) => lanaiEventHref(b) === `#/events/${key}`) ?? data.bundles[0]);
  return (
    <div className="book">
      <div className="book-side">
        <div className="book-list" ref={list}>
          <Count shown={data.bundles.length} total={data.bundles.length} unit="件" />
          <table className="book-table">
            <thead>
              <tr>
                <th>季節</th>
                <th>イベント</th>
                <th>開くもの</th>
              </tr>
            </thead>
            <tbody>
              {data.bundles.map((b) => (
                <tr
                  key={lanaiEventHref(b)}
                  className={b === bundle ? 'active' : ''}
                  onClick={() => (location.hash = lanaiEventHref(b))}
                >
                  <td className="num muted">{b.season ?? ''}</td>
                  <td className="msg-cell" title={b.title}>
                    {b.title || `${b.table} 行 ${b.rows[0]!.row}〜`}
                  </td>
                  <td className="msg-cell muted">{b.opens.map(featureName).join('・')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h4>{`ショップ (${EVENT_SHOP_TABLE})`}</h4>
          <table className="book-table">
            <tbody>
              {data.shops.map((s) => (
                <tr
                  key={s.row}
                  className={s === shop ? 'active' : ''}
                  onClick={() => (location.hash = lanaiEventShopHref(s.row))}
                >
                  <td className="num muted">{s.row}</td>
                  <td className="msg-cell">{featureName(s.feature)}</td>
                  <td className="num muted">{`${s.stock.length} 品`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="book-detail event-page" ref={detail}>
        <h2>イベントキャッチ・イベントショップ</h2>
        <p className="muted small">
          季節のイベントの開催条件 (チェックインの表)、キャッチできる電波人間、イベントショップの品物 (読むだけ)。
          開催の判定のしくみは一部が推定です。
        </p>
        {shop ? (
          <ShopDetail session={session} shop={shop} />
        ) : bundle ? (
          <BundleDetail session={session} data={data} b={bundle} />
        ) : (
          <p className="muted">イベントの行がありません。</p>
        )}
      </div>
    </div>
  );
}

function BundleDetail({
  session,
  data,
  b,
}: {
  session: LanaiSession;
  data: LanaiEventData;
  b: LanaiEventBundle;
}): ReactNode {
  const pool = b.pool ? data.pools.find((p) => p.entry === b.pool!.entry) : undefined;
  const shops = data.shops.filter((s) => b.opens.includes(s.feature));
  return (
    <>
      <section>
        <h3>{b.title || 'イベント'}</h3>
        <table className="small">
          <tbody>
            <tr>
              <td className="muted">開催条件</td>
              <td>
                {b.conditions.length ? b.conditions.map((c, i) => <div key={i}>{conditionLabel(c)}</div>) : '条件なし'}
              </td>
            </tr>
            <tr>
              <td className="muted with-info">
                開くもの
                <InfoTip text={OPEN_HELP} />
              </td>
              <td>{b.opens.map(featureName).join('・') || 'なし'}</td>
            </tr>
            {b.season !== undefined && (
              <tr>
                <td className="muted with-info">
                  季節の番号
                  <InfoTip text={SEASON_HELP} />
                </td>
                <td>{b.season}</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
      <section>
        <h3>{`${b.table} の行`}</h3>
        <table className="small">
          <thead>
            <tr>
              <th>行</th>
              <th>種類</th>
              <th>報酬</th>
            </tr>
          </thead>
          <tbody>
            {b.rows.map((r) => (
              <RowLine key={r.row} session={session} table={b.table} r={r} />
            ))}
          </tbody>
        </table>
        {b.rows
          .filter((r) => r.message.trim())
          .map((r) => (
            <div key={r.row} className="small notice" style={{ whiteSpace: 'pre-wrap', marginTop: '0.5em' }}>
              <span className="muted">{`行 ${r.row}: `}</span>
              {r.message}
            </div>
          ))}
      </section>
      {pool && b.pool && <PoolSection pool={pool} pick={b.pool.row} />}
      {b.opens.includes(EVENT_CATCH) && !pool && (
        <p className="muted small">
          {b.pool
            ? `CheckinDeliVersion が選ぶ候補表 ${hex8(b.pool.entry)} が 1AC10000 にありません。`
            : '同じ期間でキャッチの候補表を選ぶ CheckinDeliVersion の行がありません。'}
        </p>
      )}
      {shops.map((s) => (
        <section key={s.row}>
          <h3>
            <a href={lanaiEventShopHref(s.row)}>{`${featureName(s.feature)} (${EVENT_SHOP_TABLE} 行 ${s.row})`}</a>
          </h3>
          <p className="muted small">{`${s.stock.length} 品。品物は「${featureName(s.feature)}」のページで一覧できます。`}</p>
        </section>
      ))}
    </>
  );
}

function RowLine({ session, table, r }: { session: LanaiSession; table: string; r: RewardRow }): ReactNode {
  const f = openedFeature(r);
  const label =
    f !== undefined
      ? `${featureName(f)} を期間つきで開く (報酬 ${hx(r.reward)}: 数 ${r.count}, 引数 ${r.args.join(', ')} が期間の指定)`
      : rewardLabel(session, r);
  return (
    <tr>
      <td className="num">
        <a href={lanaiCodeHref(table, r.row)}>{r.row}</a>
      </td>
      <td className="muted">{rowKindLabel(r.kind)}</td>
      <td>{label}</td>
    </tr>
  );
}

function PoolSection({ pool, pick }: { pool: LanaiCatchPool; pick: RewardRow }): ReactNode {
  const total = pool.denpa.reduce((n, d) => n + d.weight, 0);
  return (
    <section>
      <h3 className="with-info">
        {`キャッチの候補 (${pool.file})`}
        <InfoTip text={DRAW_HELP} />
      </h3>
      <p className="muted small">
        {`1AC10000 のエントリ ${hex8(pool.entry)} (LotRareDenpa、${pool.denpa.length} 行 × 0x${pool.table.rowSize.toString(16)})。`}
        <a href={lanaiCodeHref('CheckinDeliVersion', pick.row)}>{`CheckinDeliVersion 行 ${pick.row}`}</a>
        {' が選びます。'}
      </p>
      <table className="small">
        <thead>
          <tr>
            <th>行</th>
            <th>行 ID</th>
            <th>名前</th>
            <th>声</th>
            <th>重み</th>
            <th>最初の 1 人</th>
          </tr>
        </thead>
        <tbody>
          {pool.denpa.map((d) => (
            <tr key={d.row}>
              <td className="num muted">{d.row}</td>
              <td className="mono muted">{hex8(d.id)}</td>
              <td>{d.name}</td>
              <td className="muted">{d.voice}</td>
              <td className="num">{d.weight}</td>
              <td className="num muted">{total ? `${((d.weight / total) * 100).toFixed(1)}%` : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function ShopDetail({ session, shop }: { session: LanaiSession; shop: LanaiEventShop }): ReactNode {
  const items = session.need('ItemData');
  return (
    <section>
      <h3>{`${featureName(shop.feature)} (${EVENT_SHOP_TABLE} 行 ${shop.row})`}</h3>
      <div className="small muted" style={{ whiteSpace: 'pre-wrap' }}>
        {shop.text}
      </div>
      <table className="small">
        <tbody>
          <tr>
            <td className="muted">開店の条件</td>
            <td>{conditionLabel(shop.open) ?? '常に開く'}</td>
          </tr>
          <tr>
            <td className="muted">閉店の条件</td>
            <td>{conditionLabel(shop.close) ?? 'なし'}</td>
          </tr>
        </tbody>
      </table>
      <p className="small">
        {shop.shopRow >= 0 ? (
          <>
            {`島 (コンテンツ 0) の Shop 行 ${shop.shopRow} (${hex8(shop.shopId)})。`}
            <a href={lanaiShopHref(0, shop.shopRow)}>ショップのページで編集</a>
          </>
        ) : (
          `Shop の行 ${hex8(shop.shopId)} が島のコンテンツにありません。`
        )}
      </p>
      <Count shown={shop.stock.length} total={shop.stock.length} unit="品" />
      <table className="small">
        <thead>
          <tr>
            <th>#</th>
            <th>品物</th>
            <th>値段</th>
            <th>陳列の条件</th>
          </tr>
        </thead>
        <tbody>
          {shop.stock.map((r, i) => {
            const row = isRowId(r.item) ? items.find(r.item) : -1;
            const name =
              row >= 0 ? (session.insert('ItemData', r.item, 'name') ?? hex8(r.item)) : `種別 ${hx(r.item)} (ランダム)`;
            return (
              <tr key={i}>
                <td className="num muted">{i}</td>
                <td>{row >= 0 ? <a href={lanaiItemHref(row)}>{name}</a> : name}</td>
                <td className="num">{u32(r.bytes, SHOP_PRICE)}</td>
                <td className="muted">{lanaiShopConditionText(r.bytes)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
