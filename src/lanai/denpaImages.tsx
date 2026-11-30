// 2D pictures of a Denpa person's face parts and antennas, cut from the textures the field draws them with, for the
// editor's pickers (lighter than a photo of the whole model):
// - The face (96EB0000 hum_N_face_tex): `parts` (512², 32 px cells) holds the brows, eyes, noses, mouths (two cells
//   wide), cheeks and glasses; `face_01` the hair (64 px) and the face's outlines (64 × 128, white: the skin colour
//   tints them; the left half, drawn mirrored). A value's cell is the part's first cell moved as FUN_001EA958 moves the material (oahu/denpaModels.ts
//   denpaFaceUv); the first cells are the face model's UVs (hum_N_face_01, roms/tmp-denpa/face.ts, 2026-11-30).
// - The antennas' icons (2135000A 75F22000, 8 × 8 cells of 64 px): SkillData +0x11 & 0x3F, one-based, numbered down
//   each column from the top left (ちょっとかいふく 34 is the heart, みんなふっかつ 35 the wing). Skills whose model has its
//   own look have no icon (0).
import { type ReactNode } from 'react';
import { findEntry, unpackEntry } from '../archive/gsarc';
import { parseBch, unwrapBch } from '../bch/bch';
import type { CgfxTexture } from '../cgfx/cgfx';
import { denpaFaceUv, type DenpaAppearance } from '../oahu/denpaModels';
import { useAsync } from '../ui/useAsync';
import { DENPA_HAIR_COLORS, DENPA_SKIN_COLORS } from './denpaSources';
import type { LanaiSession } from './session';

async function textures(session: LanaiSession, archive: string, hash: number): Promise<Map<string, CgfxTexture>> {
  const arc = await session.archive(archive);
  const entry = findEntry(arc, hash);
  if (!entry) throw new Error(`${archive} にテクスチャがありません`);
  return new Map(parseBch(unwrapBch(unpackEntry(arc, entry).body)).textures.map((t) => [t.name, t]));
}

const loaded = new WeakMap<LanaiSession, Map<string, Promise<Map<string, CgfxTexture>>>>();
function once(session: LanaiSession, archive: string, hash: number): Promise<Map<string, CgfxTexture>> {
  let m = loaded.get(session);
  if (!m) loaded.set(session, (m = new Map()));
  const key = `${archive}/${hash}`;
  let p = m.get(key);
  if (!p) {
    p = textures(session, archive, hash);
    m.set(key, p);
  }
  return p;
}

const faceTextures = (session: LanaiSession) => once(session, '96EB0000', 0xb8b2e800);
const antennaTextures = (session: LanaiSession) => once(session, '2135000A', 0x75f22000);

/** The face parts with a picture, by the look's field. */
export type DenpaFacePart = 'face' | 'hair' | 'brow' | 'eye' | 'nose' | 'mouth' | 'cheek';

/** Each part's material, texture and first cell (left, top in UV with V up; width, height). */
const CELLS: Record<DenpaFacePart, { material: string; texture: string; u: number; v: number; w: number; h: number }> =
  {
    face: { material: 'Skin', texture: 'face_01', u: 0.875, v: 1, w: 1 / 8, h: 1 / 4 },
    hair: { material: 'Hair', texture: 'face_01', u: 0, v: 0.5, w: 1 / 8, h: 1 / 8 },
    brow: { material: 'Brow', texture: 'parts', u: 0.5, v: 0.5, w: 1 / 16, h: 1 / 16 },
    eye: { material: 'Eye', texture: 'parts', u: 0, v: 1, w: 1 / 16, h: 1 / 16 },
    nose: { material: 'Nose', texture: 'parts', u: 0.4375, v: 1, w: 1 / 16, h: 1 / 16 },
    mouth: { material: 'Mouth', texture: 'parts', u: 0.1875, v: 1, w: 2 / 16, h: 1 / 16 },
    cheek: { material: 'Cheek', texture: 'parts', u: 0.5625, v: 1, w: 1 / 16, h: 1 / 16 },
  };

export const isDenpaFacePart = (part: keyof DenpaAppearance): part is DenpaFacePart => part in CELLS;

const wrap = (x: number): number => ((x % 1) + 1) % 1;

/**
 * Draw `w` × `h` pixels of `t` from (`x`, `y`) (rows top first) on a canvas of `size` px: over `background`, the
 * texture's colour multiplied by `tint`. Returns a PNG data URL.
 */
function cell(
  t: CgfxTexture,
  x: number,
  y: number,
  w: number,
  h: number,
  size: number,
  tint: readonly number[] | null,
  background: readonly number[] | null,
  mirror = false,
): string {
  // a mirrored cell is the left half of the picture, the right half its mirror image
  const fw = mirror ? 2 * w : w;
  const scale = Math.min(size / fw, size / h);
  const cw = Math.max(1, Math.round(fw * scale)),
    ch = Math.max(1, Math.round(h * scale));
  const half = Math.round(w * scale);
  const out = new Uint8ClampedArray(cw * ch * 4);
  for (let j = 0; j < ch; j++)
    for (let i = 0; i < cw; i++) {
      const ii = mirror && i >= half ? 2 * half - 1 - i : i;
      const sx = (x + Math.min(w - 1, Math.floor(ii / scale))) % t.width,
        sy = (((y + Math.floor(j / scale)) % t.height) + t.height) % t.height;
      const s = (sy * t.width + sx) * 4,
        d = (j * cw + i) * 4;
      const a = t.rgba[s + 3]! / 255;
      for (let k = 0; k < 3; k++) {
        const c = t.rgba[s + k]! * (tint ? tint[k]! / 255 : 1);
        out[d + k] = background ? c * a + background[k]! * (1 - a) : c;
      }
      out[d + 3] = background ? 255 : t.rgba[s + 3]!;
    }
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  canvas.getContext('2d')!.putImageData(new ImageData(out, cw, ch), 0, 0);
  return canvas.toDataURL('image/png');
}

const urls = new WeakMap<LanaiSession, Map<string, string>>();
function cached(session: LanaiSession, key: string, make: () => string): string {
  let m = urls.get(session);
  if (!m) urls.set(session, (m = new Map()));
  let url = m.get(key);
  if (url === undefined) m.set(key, (url = make()));
  return url;
}

const GREY = [90, 94, 104];

/**
 * The picture of face part `part` with value `value` (zero-based, as the look has it), on the skin colour
 * `skin` (zero-based; the face's outline itself is tinted with it) and with the hair colour `hair`.
 */
export async function lanaiFacePartImage(
  session: LanaiSession,
  part: DenpaFacePart,
  value: number,
  skin: number,
  hair: number,
): Promise<string | null> {
  const c = CELLS[part];
  const t = (await faceTextures(session)).get(c.texture);
  if (!t) return null;
  let off: [number, number];
  try {
    off = denpaFaceUv(c.material, value);
  } catch {
    return null; // past the atlas
  }
  const skinRgb = DENPA_SKIN_COLORS[skin] ?? DENPA_SKIN_COLORS[0]!;
  const hairRgb = DENPA_HAIR_COLORS[hair] ?? DENPA_HAIR_COLORS[0]!;
  // the parts the hair colour tints (FUN_001EA390 …; oahu/denpaModels.ts faceMaterials)
  const hairTinted =
    part === 'hair' || (part === 'mouth' && value >= 25 && value <= 27) || (part === 'brow' && value === 15);
  const x = Math.round(wrap(c.u + off[0]) * t.width),
    y = Math.round((1 - (c.v + off[1])) * t.height);
  return cached(session, `face/${part}/${value}/${skin}/${hair}`, () =>
    cell(
      t,
      x,
      y,
      Math.round(c.w * t.width),
      Math.round(c.h * t.height),
      64,
      part === 'face' ? skinRgb : hairTinted ? hairRgb : null,
      part === 'face' ? GREY : skinRgb,
      part === 'face',
    ),
  );
}

/** The icon of SkillData row `skill` (null without one: the antennas with their own look, the empty rows). */
export async function lanaiAntennaIcon(session: LanaiSession, skill: number): Promise<string | null> {
  const sk = session.need('SkillData');
  if (skill <= 0 || skill >= sk.rows) return null;
  const icon = sk.u8(skill, 0x11) & 0x3f;
  if (!icon) return null;
  const t = (await antennaTextures(session)).values().next().value;
  if (!t) return null;
  const n = icon - 1,
    size = t.width / 8;
  return cached(session, `antenna/${icon}`, () =>
    cell(t, Math.floor(n / 8) * size, (n % 8) * size, size, size, 64, null, null),
  );
}

/** A picture from a promise, in the box of the pickers' photos (`fallback` until it is there or without one). */
export function AsyncImage({
  load,
  deps,
  fallback,
  large = false,
  title,
}: {
  load: () => Promise<string | null>;
  deps: unknown[];
  fallback: string;
  large?: boolean;
  title?: string;
}): ReactNode {
  const url = useAsync(load, deps);
  const ok = typeof url === 'string';
  return (
    <span
      className={`photo${large ? ' photo-lg' : ''}${ok ? ' denpa-image' : ' item-badge item-kind-0'}`}
      title={title}
    >
      {ok ? <img src={url} alt="" /> : fallback}
    </span>
  );
}

/** The picture of a face part (see lanaiFacePartImage). */
export function FacePartImage({
  session,
  part,
  value,
  skin,
  hair,
  large,
}: {
  session: LanaiSession;
  part: DenpaFacePart;
  value: number;
  skin: number;
  hair: number;
  large?: boolean;
}): ReactNode {
  return (
    <AsyncImage
      load={() => lanaiFacePartImage(session, part, value, skin, hair)}
      deps={[session, part, value, skin, hair]}
      fallback="?"
      large={large}
    />
  );
}

/** The skills an AntennaGroup row grows (SkillData rows, +0x04 + 4k; the empty and repeated ones left out). */
export function antennaGroupSkills(session: LanaiSession, group: number): number[] {
  const ag = session.need('AntennaGroup'),
    sk = session.need('SkillData');
  if (group <= 0 || group >= ag.rows) return [];
  const out: number[] = [];
  for (let k = 1; k <= 6; k++) {
    const row = sk.find(ag.u32(group, 4 * k));
    if (row > 1 && !out.includes(row)) out.push(row);
  }
  return out;
}

/** The icon of an antenna skill, or the first letter of its name without one. */
export function AntennaIcon({
  session,
  skill,
  large,
}: {
  session: LanaiSession;
  skill: number;
  large?: boolean;
}): ReactNode {
  const name = skill > 0 ? session.plain(session.need('SkillData'), skill, 'name') : '';
  return (
    <AsyncImage
      load={() => lanaiAntennaIcon(session, skill)}
      deps={[session, skill]}
      fallback={name.slice(0, 1) || '—'}
      large={large}
      title={name}
    />
  );
}

/** The icon of the skill an AntennaGroup row grows last (its look at the top level). */
export function AntennaGroupIcon({
  session,
  group,
  large,
}: {
  session: LanaiSession;
  group: number;
  large?: boolean;
}): ReactNode {
  const skills = antennaGroupSkills(session, group);
  return <AntennaIcon session={session} skill={skills[skills.length - 1] ?? 0} large={large} />;
}
