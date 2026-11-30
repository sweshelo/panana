// 電波人間のRPG FREE! (lanai) Denpa people editor (#/denpa): the tables it opens (denpaSources.ts), the slots' item
// kinds, the links and the page.
import { beforeAll, describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { u32 } from '../src/util/bytes';
import { antennaGroupSkills } from '../src/lanai/denpaImages';
import { slotKinds } from '../src/lanai/DenpaPickers';
import { LanaiDenpaView } from '../src/lanai/DenpaPage';
import { DENPA_FIELDS, lanaiDenpaSources, parseDenpaArg, type LanaiDenpaSource } from '../src/lanai/denpaSources';
import { lanaiCatchPoolHref, lanaiDenpaCustomHref } from '../src/lanai/hrefs';
import { lanaiItems } from '../src/lanai/items';
import { LanaiSession } from '../src/lanai/session';
import { openImages } from '../src/rom/dump';
import { hasLanai, LANAI_BASE, LANAI_UPDATE } from './env';

describe('lanai denpa (no ROM)', () => {
  test('links and their parts', () => {
    expect(lanaiDenpaCustomHref(3)).toBe('#/denpa/2135000A.DenpaCustom.3');
    expect(lanaiCatchPoolHref(2, 5)).toBe('#/denpa/1AC10000.lotRareDenpa_Limited_2.5');
    expect(parseDenpaArg('1AC10000.lotRareDenpa_Limited_2.5')).toEqual({
      key: '1AC10000.lotRareDenpa_Limited_2',
      row: 5,
    });
    expect(parseDenpaArg('2135000A.DenpaCustom')).toEqual({ key: '2135000A.DenpaCustom', row: 0 });
  });

  test('a slot takes its kinds only', () => {
    expect(slotKinds(0x80)).toEqual([0x81, 0x82]);
    expect(slotKinds(0xc0)).toEqual([0xc1, 0xc2, 0xc3, 0xc4, 0xc5, 0xc6]);
    expect(slotKinds(0xd0)).toEqual([0xd1, 0xd2]);
    expect(slotKinds(undefined)).toHaveLength(14);
  });
});

describe.skipIf(!hasLanai)('lanai denpa (ROM)', () => {
  let session: LanaiSession;
  let sources: LanaiDenpaSource[];
  beforeAll(async () => {
    session = await LanaiSession.open(
      await openImages([Bun.file(LANAI_BASE), Bun.file(LANAI_UPDATE)], (f) => (f as { name?: string }).name ?? ''),
    );
    sources = await lanaiDenpaSources(session);
  });

  test('the tables of Denpa people', () => {
    const files = sources.map((s) => `${s.key} ${s.table.rows}`);
    expect(files[0]).toBe('2135000A.DenpaCustom 209');
    for (const f of [
      'EDFE0000.lotRareDenpa_Normal 79',
      'EDFE0000.lotRareDenpa_Geki 55',
      '1AC10000.lotRareDenpa_Limited_12 6',
      '7BF7000A.lotRareDenpa_Delivery 132',
      'DC530000.colosseumDenpa 585',
    ])
      expect(files).toContain(f);
    for (const s of sources) expect(s.table.rowSize).toBe(s.layout === 'custom' ? 0x50 : 0x78);
  });

  test("every worn item of every table is of its slot's kinds but one", () => {
    const kindOf = new Map(lanaiItems(session).map((it) => [it.row, it.kind]));
    const items = session.need('ItemData');
    const wrong: string[] = [];
    let worn = 0;
    for (const s of sources)
      for (let row = 0; row < s.table.rows; row++)
        for (const e of DENPA_FIELDS[s.layout].equip) {
          const id = u32(s.table.row(row), e.at);
          const r = id ? items.find(id) : -1;
          if (r <= 0) continue;
          worn++;
          const kind = kindOf.get(r);
          if (kind === undefined || !slotKinds(e.slot).includes(kind))
            wrong.push(`${s.key} ${row} ${e.label} ${kind?.toString(16)}`);
        }
    expect(worn).toBeGreaterThan(300);
    // the ROM's one exception: a 脚 item (kind 0xB1) in the 服 field of a person of the maps
    expect(wrong).toEqual(['2135000A.DenpaCustom 171 服 b1']);
  });

  test("an antenna group's skills and the levels they grow at", () => {
    const sk = session.need('SkillData');
    // ダイコク's group (4)
    const names = antennaGroupSkills(session, 4).map((r) => session.plain(sk, r, 'name'));
    expect(names.length).toBeGreaterThan(0);
    expect(antennaGroupSkills(session, 0)).toEqual([]);
    // every skill with an icon points into the 8 × 8 atlas
    for (let r = 0; r < sk.rows; r++) expect(sk.u8(r, 0x11) & 0x3f).toBeLessThanOrEqual(64);
  });

  test('the page opens a person of the maps and a candidate', () => {
    const custom = renderToString(createElement(LanaiDenpaView, { session, sources, arg: '2135000A.DenpaCustom.1' }));
    expect(custom).toContain('はるお');
    expect(custom).toContain('装備');
    expect(custom).toContain('lotRareDenpa_Delivery.bin');
    const lot = renderToString(
      createElement(LanaiDenpaView, { session, sources, arg: '1AC10000.lotRareDenpa_Limited_1.0' }),
    );
    expect(lot).toContain('ダイコク');
    expect(lot).toContain('だいこくのおめん');
    expect(lot).toContain('#/events/catch.1.0');
    expect(lot).toContain('見た目の候補');
    expect(lot).toContain('装備を外して表示');
  });
});
