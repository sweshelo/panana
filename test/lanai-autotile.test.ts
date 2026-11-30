// RPG FREE! (lanai) automatic map tiles: the brush is offered on outdoor / dungeon maps whose tileset has every part,
// strokes write facings in lanai's 1 / 2 / 4 / 8 coding, and (with the ROM) the shared part shapes match how the
// game's own maps place their tiles.
import { beforeAll, describe, expect, test } from 'bun:test';
import { turnMask } from '../src/editor/autotile';
import { Controller } from '../src/editor/controller';
import { LANAI_AUTO, LANAI_INDOOR_AUTO } from '../src/game/autotile';
import { buildTiles, LANAI_ROT_CODEC, parseTiles, type MapDoc } from '../src/game/sections';
import { lanaiContents } from '../src/lanai/contents';
import { LanaiEditState } from '../src/lanai/mapedit';
import { LANAI_MAP_FORMAT, lanaiMaps, type LanaiMapInfo, type LanaiMaps } from '../src/lanai/maps';
import { LanaiSession } from '../src/lanai/session';
import { openImages } from '../src/rom/dump';
import { hasLanai, LANAI_BASE, LANAI_UPDATE } from './env';

const TILE = LANAI_MAP_FORMAT.tile;

function fakeState(palette: Map<number, number[]>): LanaiEditState {
  const maps = {
    on: () => () => {},
    palette: () => palette,
    commit: () => {},
    tileSource: () => ({ mapData: 0, tileset: 0 }),
    session: { edited: () => {} },
    contentTable: () => undefined,
    eventRows: () => null,
    treasureRows: () => null,
  } as unknown as LanaiMaps;
  return new LanaiEditState(maps);
}
const doc = (): MapDoc =>
  ({
    hash: 1,
    name: 'D01001B01',
    dungeon: 0,
    floor: 1,
    tiles: [],
    recs: {},
    sec6Header: new Uint8Array(8),
    cells6: [],
  }) as unknown as MapDoc;
const info = (world = false): LanaiMapInfo => ({
  index: 0,
  hash: 1,
  name: world ? 'W01' : 'D01001B01',
  sections: [],
  slots: [],
  mapDataId: 0,
  dungeon: 0,
  encounterLevel: 0,
  floor: 1,
  world,
  added: false,
});
const full = (profile = LANAI_AUTO): Map<number, number[]> => new Map(profile.parts.map((p) => [p.kind, [0, 1]]));

describe('RPG FREE! automatic brush', () => {
  test('offered on dungeon maps only, and only when the tileset has every part', () => {
    const st = fakeState(full());
    st.info = info();
    st.current = doc();
    expect(st.autoProfile).toBe(LANAI_AUTO);
    // an indoor tile makes the map indoor: the outdoor tileset has no indoor parts
    st.current.tiles.push({ kind: 16, x: 0, y: 0, rot: 0, rotHi: 0, letter: 0x7a, pad: 0 });
    expect(st.mapTopology).toBe(LANAI_INDOOR_AUTO);
    expect(st.autoProfile).toBeUndefined();
    st.current = doc();
    st.info = info(true);
    expect(st.autoProfile).toBeUndefined();
    const partial = full();
    partial.delete(10);
    const other = fakeState(partial);
    other.info = info();
    other.current = doc();
    expect(other.mapTopology).toBe(LANAI_AUTO);
    expect(other.autoProfile).toBeUndefined();
  });

  test('indoor: on maps with indoor tiles, and on a map whose tileset has only the indoor parts', () => {
    const st = fakeState(full(LANAI_INDOOR_AUTO));
    st.info = info();
    st.current = doc();
    // a map just made indoor (its own indoor MapData) before its first indoor tile
    expect(st.autoProfile).toBe(LANAI_INDOOR_AUTO);
    st.current.tiles.push({ kind: 27, x: 0, y: 0, rot: 0, rotHi: 0, letter: 0x7a, pad: 0 });
    expect(st.autoProfile).toBe(LANAI_INDOOR_AUTO);
    st.info = info(true);
    expect(st.autoProfile).toBeUndefined();
  });

  test('indoor: a filled stroke makes a room of the corner 15, the wall 16 and the floor 27', () => {
    const st = fakeState(full(LANAI_INDOOR_AUTO));
    st.info = info();
    st.current = doc();
    st.autoRandomVariants = false;
    st.brush = { auto: true, kind: 27, rot: 0, letter: 0x7a };
    st.setTool('paint');
    const ctl = new Controller(st);
    ctl.down(1, 1, { button: 0, shiftKey: false });
    for (const [x, y] of [
      [2, 1],
      [3, 1],
      [3, 2],
      [2, 2],
      [1, 2],
      [1, 3],
      [2, 3],
      [3, 3],
    ] as const)
      ctl.move(x, y);
    ctl.up();
    const at = (x: number, y: number) => st.current!.tiles.find((t) => t.x === x && t.y === y)!;
    expect(st.current.tiles).toHaveLength(9);
    expect(at(2, 2).kind).toBe(27);
    // corners open E|S at rot 0 (the north-west corner), walls E|S|W at rot 0 (the north wall)
    for (const [x, y] of [
      [1, 1],
      [3, 1],
      [3, 3],
      [1, 3],
    ] as const)
      expect(at(x, y).kind).toBe(15);
    expect(at(1, 1).rot).toBe(0);
    expect(at(3, 3).rot).toBe(2);
    for (const [x, y] of [
      [2, 1],
      [3, 2],
      [2, 3],
      [1, 2],
    ] as const)
      expect(at(x, y).kind).toBe(16);
    expect(at(2, 1).rot).toBe(0);
    expect(at(2, 3).rot).toBe(2);
  });

  test('indoor: an exit door on the wall stays when the room grows along it', () => {
    const st = fakeState(full(LANAI_INDOOR_AUTO));
    st.info = info();
    st.current = doc();
    st.autoRandomVariants = false;
    const t = (kind: number, x: number, y: number, rot: number) => ({
      kind,
      x,
      y,
      rot,
      rotHi: 0,
      letter: 0x7a,
      pad: 0,
    });
    // a 3 × 3 room with the door in the middle of its south wall (narrow side facing south)
    st.current.tiles.push(
      t(15, 1, 1, 0),
      t(16, 2, 1, 0),
      t(15, 3, 1, 1),
      t(16, 1, 2, 3),
      t(27, 2, 2, 0),
      t(16, 3, 2, 1),
      t(15, 1, 3, 3),
      t(18, 2, 3, 2),
      t(15, 3, 3, 2),
    );
    st.brush = { auto: true, kind: 27, rot: 0, letter: 0x7a };
    st.setTool('paint');
    const ctl = new Controller(st);
    // widen the room to the east by two columns
    ctl.down(3, 1, { button: 0, shiftKey: false });
    for (const [x, y] of [
      [4, 1],
      [5, 1],
      [5, 2],
      [4, 2],
      [3, 2],
      [3, 3],
      [4, 3],
      [5, 3],
    ] as const)
      ctl.move(x, y);
    ctl.up();
    const at = (x: number, y: number) => st.current!.tiles.find((c) => c.x === x && c.y === y)!;
    expect(at(2, 3).kind).toBe(18);
    expect(at(3, 2).kind).toBe(27);
    expect(at(3, 3).kind).toBe(16);
    expect(at(5, 3).kind).toBe(15);
  });

  test('a filled stroke makes a room whose facings are written as 1 / 2 / 4 / 8', () => {
    const st = fakeState(full());
    st.info = info();
    st.current = doc();
    st.autoRandomVariants = false;
    st.brush = { auto: true, kind: 5, rot: 0, letter: 0x7a };
    st.setTool('paint');
    const ctl = new Controller(st);
    ctl.down(1, 1, { button: 0, shiftKey: false });
    for (const [x, y] of [
      [2, 1],
      [3, 1],
      [3, 2],
      [2, 2],
      [1, 2],
      [1, 3],
      [2, 3],
      [3, 3],
    ] as const)
      ctl.move(x, y);
    ctl.up();
    const tiles = st.current.tiles;
    expect(tiles).toHaveLength(9);
    const at = (x: number, y: number) => tiles.find((t) => t.x === x && t.y === y)!;
    expect(at(2, 2).kind).toBe(5);
    // edges face the centre: north edge rot 0 (byte 4), east 1 (2), south 2 (1), west 3 (8): map.md §3.2
    for (const [x, y, byte] of [
      [2, 1, 4],
      [3, 2, 2],
      [2, 3, 1],
      [1, 2, 8],
    ] as const) {
      expect(at(x, y).kind).toBe(7);
      expect(LANAI_ROT_CODEC.encode(at(x, y).rot)).toBe(byte);
    }
    const bytes = buildTiles(tiles, TILE);
    expect(parseTiles(bytes, TILE)).toEqual(parseTiles(buildTiles(parseTiles(bytes, TILE), TILE), TILE));
    for (let i = 0; i < tiles.length; i++) expect([1, 2, 4, 8]).toContain(bytes[i * 20 + TILE.rot]!);
  });
});

describe.skipIf(!hasLanai)('RPG FREE! ROM: part shapes', () => {
  let s: LanaiSession;
  beforeAll(async () => {
    const dump = await openImages(
      [Bun.file(LANAI_BASE), Bun.file(LANAI_UPDATE)],
      (f) => (f as unknown as { name: string }).name,
    );
    s = await LanaiSession.open(dump, { fresh: true });
  }, 300000);

  test("placed parts fit the profile's open edges and inward corners better than any other turn", async () => {
    const dirs = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ] as const;
    const diagonals = [
      [1, -1],
      [1, 1],
      [-1, 1],
      [-1, -1],
    ] as const;
    // per kind and per extra turn r (0 = the profile's own facing): tiles whose neighbours fill the open edges, and
    // (8 / 13) tiles without room tiles on the inward diagonals. The game's maps also have floors next to empty cells
    // and corners beside other rooms, so the profile must fit most tiles and fit better than any other turn.
    const seen = new Map<number, { n: number; edges: number[]; corners: number[] }>();
    let offered = 0,
      dungeons = 0;
    for (const c of lanaiContents(s)) {
      const m = await lanaiMaps(s, c).catch(() => null);
      if (!m) continue;
      for (const info of m.maps) {
        const doc = m.doc(info);
        if (info.world || doc.tiles.some((t) => t.kind >= 15 && t.kind <= 27)) continue;
        dungeons++;
        const st = new LanaiEditState(m);
        st.open(info);
        if (st.autoProfile) offered++;
        const grid = new Set(doc.tiles.filter((t) => t.kind !== 33).map((t) => `${t.x},${t.y}`));
        const room = new Set(
          doc.tiles.filter((t) => LANAI_AUTO.parts.find((p) => p.kind === t.kind)?.wide).map((t) => `${t.x},${t.y}`),
        );
        for (const t of doc.tiles) {
          const part = LANAI_AUTO.parts.find((p) => p.kind === t.kind);
          if (!part) continue;
          let occ = 0,
            diag = 0;
          dirs.forEach(([dx, dy], i) => {
            if (grid.has(`${t.x + dx},${t.y + dy}`)) occ |= 1 << i;
          });
          diagonals.forEach(([dx, dy], i) => {
            if (room.has(`${t.x + dx},${t.y + dy}`)) diag |= 1 << i;
          });
          const e = seen.get(t.kind) ?? { n: 0, edges: [0, 0, 0, 0], corners: [0, 0, 0, 0] };
          e.n++;
          for (let r = 0; r < 4; r++) {
            const open = turnMask(part.wide | part.narrow, (t.rot + r) % 4),
              corners = turnMask(part.corners ?? 0, (t.rot + r) % 4);
            if ((occ & open) === open) e.edges[r]!++;
            if ((diag & corners) === 0) e.corners[r]!++;
          }
          seen.set(t.kind, e);
        }
      }
    }
    console.log(
      `dungeon maps ${dungeons}, brush offered on ${offered}; fits by kind (n, edges per extra turn, corners per extra turn): ${JSON.stringify([...seen])}`,
    );
    expect(dungeons).toBe(507);
    // most dungeon tilesets have every part (the brush is offered on them)
    expect(offered).toBeGreaterThan(dungeons / 2);
    for (const p of LANAI_AUTO.parts) {
      const e = seen.get(p.kind)!;
      expect(e.n).toBeGreaterThan(0);
      expect(e.edges[0]! / e.n).toBeGreaterThan(0.85);
      expect(e.edges[0]!).toBe(Math.max(...e.edges));
      if (p.corners) {
        expect(e.corners[0]! / e.n).toBeGreaterThan(0.5);
        expect(e.corners[0]!).toBe(Math.max(...e.corners));
      }
    }
  }, 300000);
  test('indoor maps: the brush is offered, and placed parts fit the wide edges under their own turn', async () => {
    const dirs = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ] as const;
    const seen = new Map<number, number[]>();
    let indoor = 0,
      offered = 0;
    for (const c of lanaiContents(s)) {
      const m = await lanaiMaps(s, c).catch(() => null);
      if (!m) continue;
      for (const info of m.maps) {
        const doc = m.doc(info);
        if (info.world || !doc.tiles.some((t) => t.kind >= 15 && t.kind <= 27)) continue;
        indoor++;
        const st = new LanaiEditState(m);
        st.open(info);
        if (st.autoProfile === LANAI_INDOOR_AUTO) offered++;
        const grid = new Set(doc.tiles.map((t) => `${t.x},${t.y}`));
        for (const t of doc.tiles) {
          const part = LANAI_INDOOR_AUTO.parts.find((p) => p.kind === t.kind);
          if (!part) continue;
          let occ = 0;
          dirs.forEach(([dx, dy], i) => {
            if (grid.has(`${t.x + dx},${t.y + dy}`)) occ |= 1 << i;
          });
          // fits: tiles, then per extra turn r, tiles whose neighbours are exactly the wide edges
          const e = seen.get(t.kind) ?? [0, 0, 0, 0, 0];
          e[0]!++;
          for (let r = 0; r < 4; r++) if (occ === turnMask(part.wide, (t.rot + r) % 4)) e[r + 1]!++;
          seen.set(t.kind, e);
        }
      }
    }
    console.log(`indoor maps ${indoor}, brush offered on ${offered}; fits by kind: ${JSON.stringify([...seen])}`);
    expect(indoor).toBe(46);
    expect(offered).toBe(indoor);
    for (const p of LANAI_INDOOR_AUTO.parts) {
      const [n, ...fits] = seen.get(p.kind)!;
      expect(n).toBeGreaterThan(0);
      expect(fits[0]).toBe(n);
      if (p.wide !== 15) expect(fits.slice(1).every((f) => f === 0)).toBe(true);
    }
  }, 300000);
});
