// The links to RPG FREE!'s books, in one place so that the pickers and the pages can link to each other without
// importing the pages.

/** An item of the item book: its ItemData row. */
export const lanaiItemHref = (row: number): string => `#/items/${row}`;
/** An action of the action book: its ActionData row. */
export const lanaiActionHref = (row: number): string => `#/actions/${row}`;

/**
 * A map of a content on the map page (#/maps/<content>.<name>), with a record of it as the anchor (`@section.index`):
 * the page selects the record, shows it in the inspector and brings it to the middle of the views.
 */
export const lanaiMapHref = (content: number, name?: string, rec?: { section: number; index: number }): string =>
  `#/maps/${content}${name ? `.${encodeURIComponent(name)}` : ''}${name && rec ? `@${rec.section}.${rec.index}` : ''}`;

/** A content's shops on the shop page (#/shops/<content>[.<Shop row>]). */
export const lanaiShopHref = (content: number, shop?: number): string =>
  `#/shops/${content}${shop === undefined ? '' : `.${shop}`}`;

/** The numbers of the shops' shared limits (ShopItem +0x28) and the rows that use them (#/shops/shared[.<number>]). */
export const lanaiShopSharedHref = (counter?: number): string =>
  `#/shops/shared${counter === undefined ? '' : `.${counter}`}`;

/** A row of a table of Denpa people in their editor (#/denpa/<archive>.<file without .bin>.<row>; denpaSources.ts). */
export const lanaiDenpaHref = (key: string, row = 0): string => `#/denpa/${key}.${row}`;
/** A Denpa person of the maps (DenpaCustom row). */
export const lanaiDenpaCustomHref = (row: number): string => lanaiDenpaHref('2135000A.DenpaCustom', row);
/** A candidate of the イベントキャッチ pool lotRareDenpa_Limited_<season> in the editor. */
export const lanaiCatchPoolHref = (season: number, row = 0): string =>
  lanaiDenpaHref(`1AC10000.lotRareDenpa_Limited_${season}`, row);
/** A イベントキャッチ pool on the event page (when it opens; #/events/catch.<season>[.<row>]). */
export const lanaiEventPoolHref = (season: number, row?: number): string =>
  `#/events/catch.${season}${row === undefined ? '' : `.${row}`}`;

/** A row of the sound book (#/sounds/<SoundData row>). */
export const lanaiSoundHref = (row: number): string => `#/sounds/${row}`;

const CENTER_KEY = 'panana.lanai.maps.centerOnAnchor';
let centerOnAnchor: boolean | undefined;

/** The map page's display setting: a link to a record brings it to the middle of the views (on unless turned off). */
export function lanaiCenterOnAnchor(): boolean {
  if (centerOnAnchor === undefined) {
    try {
      centerOnAnchor = localStorage.getItem(CENTER_KEY) !== '0';
    } catch {
      centerOnAnchor = true;
    }
  }
  return centerOnAnchor;
}

export function setLanaiCenterOnAnchor(on: boolean): void {
  centerOnAnchor = on;
  try {
    localStorage.setItem(CENTER_KEY, on ? '1' : '0');
  } catch {
    // the setting then lasts until the page is closed
  }
}
