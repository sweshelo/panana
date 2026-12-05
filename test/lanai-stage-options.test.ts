// The stage's options added 2026-11-27: an intro that stands at the start point (`on intro(group, stand)`), the boost's
// question before a stage (MapStageIntegration / MapStage +0x08 bit 0), taking out a map of the ROM (a stage copied
// from a ROM content has only such maps) and an added monster group anywhere in the table. The ROM parts are skipped
// without the decrypted CIAs (test/env.ts).
import { beforeAll, describe, expect, test } from 'bun:test';
import { findEntry, parseArchive, unpackEntry } from '../src/archive/gsarc';
import { lanaiContents } from '../src/lanai/contents';
import { addLanaiEmptyStage } from '../src/lanai/emptyStage';
import { parseStageScript, scriptDocFromSource, scriptDocSource } from '../src/lanai/eventScript';
import { LANAI_NO_FIELD_START, markAddedLanaiFloors } from '../src/lanai/fieldStart';
import { lanaiBattleUses, lanaiGroupRemoveProblem, removeLanaiMonsterGroup } from '../src/lanai/groupRemove';
import { addLanaiMap, mapRemoveProblem, removeLanaiMap } from '../src/lanai/mapadd';
import { LANAI_MAP_NAME_OFFSET, LANAI_MAP_ROW, LANAI_MAP_TABLE_ENTRY, lanaiMaps } from '../src/lanai/maps';
import { LanaiSession } from '../src/lanai/session';
import { lanaiValidateAll } from '../src/lanai/mapedit';
import { lanaiIndoorTilesets, makeLanaiMapIndoor } from '../src/lanai/tilesets';
import { openImages, type Dump } from '../src/rom/dump';
import { u32, w32 } from '../src/util/bytes';
import { hasLanai, LANAI_BASE, LANAI_UPDATE } from './env';

describe('an intro standing at the start point', () => {
  test('on intro(group, stand) reads, and the document writes it back', () => {
    const s = parseStageScript('on intro(1, stand) {}\non intro(2) {}');
    expect(s.events.map((e) => [e.group, e.stand ?? false])).toEqual([
      [1, true],
      [2, false],
    ]);
    const doc = scriptDocFromSource('on intro(1, stand) {}');
    expect(doc.bindings).toEqual([{ trigger: 'intro', group: 1, row: 0, stand: true, fn: '' }]);
    expect(scriptDocSource(doc).text).toContain('on intro(1, stand) {}');
    expect(() => parseStageScript('on intro(1, walk) {}')).toThrow(/stand/);
  });
});

describe('the marks of the added floors', () => {
  /** A map table of rows named by their hashes. */
  const table = (hashes: number[]): Uint8Array => {
    const t = new Uint8Array(hashes.length * LANAI_MAP_ROW);
    hashes.forEach((h, i) => {
      w32(t, i * LANAI_MAP_ROW, h);
      t[i * LANAI_MAP_ROW + LANAI_MAP_NAME_OFFSET] = 0x44; // 'D'
    });
    return t;
  };
  const marked = (t: Uint8Array): number[] =>
    Array.from({ length: t.length / LANAI_MAP_ROW }, (_, i) => u32(t, i * LANAI_MAP_ROW + 9 * 4)).map((v) =>
      v === LANAI_NO_FIELD_START ? 1 : 0,
    );
  test('the rows the template does not have are marked, also after a ROM row was taken out', () => {
    const rom = table([1, 2, 3]);
    expect(marked(markAddedLanaiFloors(table([1, 2, 3, 9]), rom))).toEqual([0, 0, 0, 1]);
    expect(marked(markAddedLanaiFloors(table([1, 3, 9]), rom))).toEqual([0, 0, 1]);
    expect(markAddedLanaiFloors(table([1, 3]), rom)).toEqual(table([1, 3]));
  });
});

describe.skipIf(!hasLanai)('RPG FREE! stage options (ROM)', () => {
  let dump: Dump;
  beforeAll(async () => {
    dump = await openImages(
      [Bun.file(LANAI_BASE), Bun.file(LANAI_UPDATE)],
      (f) => (f as unknown as { name: string }).name,
    );
  }, 300000);

  test('the boost question: 14 ROM stages without it; an empty stage has it off', async () => {
    const s = await LanaiSession.open(dump, { fresh: true });
    const stages = lanaiContents(s).flatMap((c) => c.stages);
    expect(stages.filter((x) => !x.boost).length).toBe(14);
    expect(lanaiContents(s)[99]!.stages[0]!.boost).toBe(true);
    const index = await addLanaiEmptyStage(s, 'テスト');
    const c = lanaiContents(s)[index]!;
    expect(c.stages[0]!.boost).toBe(false);
    // the tries: unlimited (not shown), where content 99 has 0 ("あと 0 回")
    expect(lanaiContents(s)[99]!.stages[0]!.tries).toBe(0);
    expect(c.stages[0]!.tries).toBe(0x65);
    expect(stages.filter((x) => x.tries === 0x65).length).toBe(114);
    expect(lanaiBattleUses(await lanaiMaps(s, c))).toEqual([]);
  }, 300000);

  test("an empty stage's map made indoor: the indoor tiles in its palette, the group's indoor MapData", async () => {
    const s = await LanaiSession.open(dump, { fresh: true });
    const index = await addLanaiEmptyStage(s, '屋内');
    const c = lanaiContents(s)[index]!;
    const maps = await lanaiMaps(s, c);
    const info = maps.map(maps.groups[1]!.firstMap)!;
    const indoorKinds = (): number[] =>
      [...maps.palette(maps.tileSource(maps.map(info.hash)!, maps.doc(info)).tileset).keys()].filter(
        (k) => k >= 15 && k <= 27,
      );
    expect(indoorKinds()).toEqual([]);
    // an indoor tile with no indoor MapData: the game would read MapData row 0
    const doc = structuredClone(maps.doc(info));
    doc.tiles[0]!.kind = 15;
    expect(lanaiValidateAll(maps, info, doc).some((i) => i.key.startsWith('indoor-nomapdata/'))).toBe(true);
    const list = await lanaiIndoorTilesets(s);
    expect(list.map((t) => t.name)).toContain('IceA');
    const row = await makeLanaiMapIndoor(
      s,
      maps,
      info,
      list.find((t) => t.name === 'IceA')!,
    );
    const now = maps.map(info.hash)!;
    expect(maps.contentTable('MapData')!.find(now.mapDataId)).toBe(row);
    expect(maps.groups[1]!.mapDataIndoor).toBe(now.mapDataId);
    expect(indoorKinds().length).toBeGreaterThan(0);
    expect(lanaiValidateAll(maps, now, doc).some((i) => i.key.startsWith('indoor-nomapdata/'))).toBe(false);
    expect(lanaiValidateAll(maps, now, maps.doc(now)).some((i) => i.key.startsWith('indoor-notiles/'))).toBe(true);
  }, 300000);

  test('a ROM map is taken out (not the first map of its group); the added maps stay added', async () => {
    const s = await LanaiSession.open(dump, { fresh: true });
    const c = lanaiContents(s)[1]!;
    const maps = await lanaiMaps(s, c);
    const first = maps.map(maps.groups[1]!.firstMap)!;
    expect(mapRemoveProblem(maps, first)).not.toBe('');
    expect(() => removeLanaiMap(maps, first)).toThrow();
    const b2 = maps.mapByName('D01001B02')!;
    const added = addLanaiMap(maps, { template: b2, floor: -3, name: 'D01001B03', copy: 'tiles' });
    const n = maps.maps.length;
    expect(mapRemoveProblem(maps, b2)).toBe('');
    removeLanaiMap(maps, b2);
    expect(maps.maps.length).toBe(n - 1);
    expect(maps.mapByName('D01001B02')).toBeUndefined();
    expect(maps.mapByName('D01001B03')!.added).toBe(true);
    expect(maps.maps.filter((m) => m.added).map((m) => m.hash)).toEqual([added.hash]);
    // exported without the row, and the added floor keeps its mark
    const arc = parseArchive(s.modFiles().get(c.archive)!);
    const t = unpackEntry(arc, findEntry(arc, LANAI_MAP_TABLE_ENTRY)!).body;
    const hashes = Array.from({ length: t.length / LANAI_MAP_ROW }, (_, i) => u32(t, i * LANAI_MAP_ROW));
    expect(hashes).not.toContain(b2.hash);
    expect(u32(t, hashes.indexOf(added.hash) * LANAI_MAP_ROW + 9 * 4)).toBe(LANAI_NO_FIELD_START);
    // saved and put back
    const again = await LanaiSession.open(dump, { fresh: true });
    await again.restore(s.saved());
    const maps2 = await lanaiMaps(again, lanaiContents(again)[1]!);
    expect(maps2.mapByName('D01001B02')).toBeUndefined();
    expect(maps2.mapByName('D01001B03')!.added).toBe(true);
  }, 300000);

  test('an added group is taken out anywhere; what named the groups after it follows them', async () => {
    const s = await LanaiSession.open(dump, { fresh: true });
    const c = lanaiContents(s)[1]!;
    const maps = await lanaiMaps(s, c);
    const t = maps.monsterGroup!;
    const rom = t.rows;
    expect(lanaiGroupRemoveProblem(maps, 1)).not.toBe('');
    const a = t.addRow(1),
      b = t.addRow(2);
    const bytesB = t.row(b).slice();
    // a map's section 6 names b (its ID), the boss battle of an EventObject row names b (its number)
    const info = maps.mapByName('D01001B02')!;
    const doc = structuredClone(maps.doc(info));
    w32(doc.sec6Header, 0, t.rowId(b));
    maps.setDoc(info, doc);
    const ev = maps.eventTable(info.dungeon)!;
    const r = ev.addRow(1);
    ev.setU32(r, 0x10, 0x8000000c);
    ev.setU32(r, 0x14, b);
    expect(lanaiGroupRemoveProblem(maps, a)).toBe('');
    removeLanaiMonsterGroup(maps, a);
    expect(t.rows).toBe(rom + 1);
    expect(t.row(a)).toEqual(bytesB);
    expect(u32(maps.doc(info).sec6Header, 0)).toBe(t.rowId(a));
    expect(ev.u32(r, 0x14)).toBe(a);
  }, 300000);
});
