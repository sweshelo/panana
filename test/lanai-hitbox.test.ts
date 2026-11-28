// The boxes of the invisible walls and exits (src/lanai/hitBox.ts), with the ROM: the back door of S01002F01 (content
// 74, the ROM's only one) and the invisible walls (section 8 kinds 100〜102) of the same map.
import { beforeAll, describe, expect, test } from 'bun:test';
import { lanaiContents } from '../src/lanai/contents';
import { lanaiHitBox } from '../src/lanai/hitBox';
import { lanaiMaps, type LanaiMaps } from '../src/lanai/maps';
import { LanaiSession } from '../src/lanai/session';
import { openImages } from '../src/rom/dump';
import { u32 } from '../src/util/bytes';
import { hasLanai, LANAI_BASE, LANAI_UPDATE } from './env';

describe.skipIf(!hasLanai)('RPG FREE! invisible walls and exits', () => {
  let s: LanaiSession;
  let maps: LanaiMaps;
  beforeAll(async () => {
    const dump = await openImages(
      [Bun.file(LANAI_BASE), Bun.file(LANAI_UPDATE)],
      (f) => (f as unknown as { name: string }).name,
    );
    s = await LanaiSession.open(dump, { fresh: true });
    maps = await lanaiMaps(s, lanaiContents(s)[74]!);
  }, 300000);

  test('the back door is MapObject 507 (80 × 140), moved 350 along its facing', () => {
    const info = maps.mapByName('S01002F01')!;
    const doc = maps.doc(info);
    const mo = s.table('MapObject'),
      events = maps.eventTable(info.dungeon);
    const back = doc.recs[3]!.find((r) => r.raw[0x15] === 19)!;
    expect(back.raw[0x14]).toBe(1);
    const hit = lanaiHitBox(3, back, mo, events)!;
    expect(hit.row).toBe(507);
    expect([hit.width, hit.depth, hit.shift]).toEqual([80, 140, 350]);
    // cell (8, 13) + 0.5 + the offset 2.7 × 100; facing 1 = +z: 0.7 cells down
    expect(hit.cx).toBeCloseTo(8.5 + 270 / 500, 5);
    expect(hit.cy).toBeCloseTo(13.5 + 350 / 500, 5);
    expect([hit.w, hit.h]).toEqual([80 / 500, 140 / 500]);
    // besides it, the invisible exit (kind 10: MapObject 506, 200 × 140, not moved); the other exits have a model
    const boxed = doc.recs[3]!.filter((r) => lanaiHitBox(3, r, mo, events));
    expect(boxed.map((r) => r.raw[0x15])).toEqual([10, 19]);
    const invisible = lanaiHitBox(3, boxed[0]!, mo, events)!;
    expect([invisible.row, invisible.width, invisible.depth, invisible.shift]).toEqual([506, 200, 140, 0]);
  });

  test('section 8 kinds 100 / 101 / 102 are boxes of MapObject 508 / 509 / 510, turned by +0x1C', () => {
    const info = maps.mapByName('S01002F01')!;
    const doc = maps.doc(info);
    const mo = s.table('MapObject');
    const walls = doc.recs[8]!.filter((r) => u32(r.raw, 0) >= 100);
    expect(walls.length).toBeGreaterThan(0);
    for (const r of walls) {
      const hit = lanaiHitBox(8, r, mo, undefined)!;
      expect(hit.row).toBe(508 + u32(r.raw, 0) - 100);
      expect(hit.width).toBe([200, 300, 400][u32(r.raw, 0) - 100]!);
      expect(hit.depth).toBe(100);
      // facing 2 / 8 swaps the width and the depth on the grid
      const side = r.raw[0x1c] === 2 || r.raw[0x1c] === 8;
      expect([hit.w, hit.h]).toEqual(side ? [hit.depth / 500, hit.width / 500] : [hit.width / 500, hit.depth / 500]);
      expect(hit.shift).toBe(0);
    }
    // ranges (kinds 0〜2) are not boxes
    const range = doc.recs[8]!.find((r) => u32(r.raw, 0) < 100);
    if (range) expect(lanaiHitBox(8, range, mo, undefined)).toBeNull();
  });
});
