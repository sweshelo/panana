// The pages of a 電波人間のRPG FREE! (lanai) dump: the stages (contents), the maps, the talks, the strings of the tables, the
// monsters, the items, the actions, the shops, the BGM and sound effects, the codes and the check-in tables, and the RomFS viewer. The Update is added like RPG3's.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { LanaiActionPage } from '../lanai/ActionPage';
import { LanaiModelPage } from '../lanai/ModelPage';
import { LanaiCodePage } from '../lanai/CodePage';
import { LanaiExportDialog } from '../lanai/ExportDialog';
import { contentTitle, lanaiContents } from '../lanai/contents';
import { LanaiGroupPage } from '../lanai/GroupPage';
import { LanaiItemPage } from '../lanai/ItemPage';
import { LanaiMapPage } from '../lanai/MapPage';
import { LanaiMessagePage } from '../lanai/MessagePage';
import { LanaiMonsterPage } from '../lanai/MonsterPage';
import { useLanaiRevision } from '../lanai/MonsterEditor';
import { LanaiSession } from '../lanai/session';
import { LanaiShopPage } from '../lanai/ShopPage';
import { LanaiSoundPage } from '../lanai/SoundPage';
import { LanaiStagePage } from '../lanai/StagePage';
import { LanaiTalkPage } from '../lanai/TalkPage';
import { LanaiWorldPage } from '../lanai/WorldPage';
import { openUpdate, overlayDump, withUpdate, type BaseMod } from '../rom/dump';
import { lanaiRomfsProfile } from '../romfs/lanai';
import type { RomfsProfile } from '../romfs/profile';
import { RomfsPage } from '../romfs/RomfsPage';
import { BaseModButton } from './BaseModButton';
import { PageShell } from './PageShell';
import { LanaiDistributionPage } from '../lanai/DistributionPage';
import { LanaiEventPage } from '../lanai/EventPage';
import { LanaiDenpaPage } from '../lanai/DenpaPage';
import { useLocalStatus } from '../lanai/localServer';

export const LANAI_PAGES = [
  ['stages', 'ステージ'],
  ['maps', 'マップ'],
  ['world', 'ワールド'],
  ['talks', 'セリフ'],
  ['messages', 'メッセージ'],
  ['monsters', 'モンスター'],
  ['denpa', '電波人間'],
  ['models', 'モデル・アニメ'],
  ['groups', '群れ'],
  ['items', 'アイテム'],
  ['actions', 'アクション'],
  ['shops', 'ショップ'],
  ['events', 'イベント'],
  ['sounds', 'BGM・効果音'],
  ['codes', 'コード・配信'],
  ['romfs', 'RomFS'],
  ['distribution', '配信'],
] as const;
type LanaiPage = (typeof LANAI_PAGES)[number][0];
const TITLES: Record<LanaiPage, string> = {
  stages: 'ステージ',
  maps: 'マップ',
  world: 'ワールドマップ',
  talks: 'セリフ',
  messages: 'メッセージ',
  monsters: 'モンスター',
  denpa: '電波人間',
  models: 'モデルとアニメーション',
  groups: '群れ',
  items: 'アイテム',
  actions: 'アクション',
  shops: 'ショップ',
  events: 'イベントキャッチ・イベントショップ',
  sounds: 'BGM・効果音',
  codes: 'コード入力・チェックイン',
  romfs: 'RomFS',
  distribution: 'カスタムステージの配信',
};
/** The pages on the web: the distribution is the executable's (localServer.ts). */
const LANAI_WEB_PAGES = LANAI_PAGES.filter(([id]) => id !== 'distribution');

/** Asks for the Update's CIA and opens the dump again with it. */
function pickUpdate(session: LanaiSession, done: (s: LanaiSession) => void): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.cia,.cxi,.app';
  input.addEventListener('change', async () => {
    const f = input.files?.[0];
    if (!f) return;
    try {
      session.saveNow(); // the edits are put back on the dump with the Update
      done(await LanaiSession.open(withUpdate(session.raw, await openUpdate(f, f.name)), { baseMod: session.baseMod }));
    } catch (err) {
      alert(`Update を読めませんでした: ${(err as Error).message}`);
    }
  });
  input.click();
}

export function LanaiShell({
  session,
  onSession,
  onBaseMod,
}: {
  session: LanaiSession;
  /** The session reopened with the Update. */
  onSession: (s: LanaiSession) => void;
  /** Reopens the dump on another base MOD (null: none), keeping the edits. */
  onBaseMod: (mod: BaseMod | null) => Promise<void>;
}): ReactNode {
  const { dump } = session;
  const revision = useLanaiRevision(session);
  useEffect(() => {
    // the models page was #/animations: old links open it
    const renamed = (): void => {
      if (location.hash.startsWith('#/animations')) location.replace(location.hash.replace('#/animations', '#/models'));
    };
    renamed();
    window.addEventListener('hashchange', renamed);
    return () => window.removeEventListener('hashchange', renamed);
  }, []);
  const viewerDump = useMemo(
    () =>
      session.createdFiles.size ? overlayDump(dump, { label: '編集中', romfs: session.modFiles(), ips: null }) : dump,
    [session, revision],
  );
  const [exporting, setExporting] = useState(false);
  // the RomFS viewer names the archives of the contents by their stages
  const profile = useMemo((): RomfsProfile => {
    const files = { ...lanaiRomfsProfile.files };
    for (const c of lanaiContents(session)) files[c.archive] ??= `コンテンツ ${c.index}: ${contentTitle(c)}`;
    return { ...lanaiRomfsProfile, files };
  }, [session, revision]);
  const u = dump.update;
  const [local] = useLocalStatus();
  return (
    <PageShell
      pages={local ? LANAI_PAGES : LANAI_WEB_PAGES}
      titles={TITLES}
      fallback="maps"
      brand="電波人間のRPG FREE! エディタ"
      titleSuffix=" (RPG FREE!)"
      romLabel={dump.label}
      actions={(closeMenu) => (
        <>
          {u ? (
            <span
              className="muted small"
              title={`patchList.bin: ${u.patched.length} 個`}
            >{`Update v${u.titleVersion ?? '?'}`}</span>
          ) : (
            <button
              title="ゲームが実際に読むのは Update のアーカイブです (資料のアドレスや行も Update が基準)"
              onClick={() => pickUpdate(session, onSession)}
            >
              Update を追加…
            </button>
          )}
          <button
            className="primary"
            title="変更した表・マップを LayeredFS 用の MOD として書き出します"
            onClick={() => {
              closeMenu();
              setExporting(true);
            }}
          >
            書き出し…
          </button>
          <BaseModButton title={dump.title} mod={session.baseMod} onChange={onBaseMod} />
        </>
      )}
      render={(id, { arg: a, hash }) =>
        id === 'stages' ? (
          <LanaiStagePage session={session} arg={a} script={hash === `#/stages/${a}/script`} />
        ) : id === 'maps' ? (
          <LanaiMapPage session={session} arg={a} />
        ) : id === 'world' ? (
          <LanaiWorldPage session={session} arg={a} />
        ) : id === 'talks' ? (
          <LanaiTalkPage session={session} arg={a} />
        ) : id === 'messages' ? (
          <LanaiMessagePage session={session} arg={a} />
        ) : id === 'monsters' ? (
          <LanaiMonsterPage session={session} arg={a} />
        ) : id === 'denpa' ? (
          <LanaiDenpaPage session={session} arg={a} />
        ) : id === 'models' ? (
          <LanaiModelPage session={session} arg={a} />
        ) : id === 'groups' ? (
          <LanaiGroupPage session={session} arg={a} />
        ) : id === 'items' ? (
          <LanaiItemPage session={session} arg={a} />
        ) : id === 'actions' ? (
          <LanaiActionPage session={session} arg={a} />
        ) : id === 'shops' ? (
          <LanaiShopPage session={session} arg={a} />
        ) : id === 'events' ? (
          <LanaiEventPage session={session} arg={a} />
        ) : id === 'sounds' ? (
          <LanaiSoundPage session={session} arg={a} />
        ) : id === 'codes' ? (
          <LanaiCodePage session={session} arg={a} />
        ) : id === 'distribution' ? (
          <LanaiDistributionPage />
        ) : (
          <RomfsPage dump={viewerDump} profile={profile} arg={a} />
        )
      }
    >
      {exporting && <LanaiExportDialog session={session} onClose={() => setExporting(false)} />}
    </PageShell>
  );
}
