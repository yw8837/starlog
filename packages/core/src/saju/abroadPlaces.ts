import type { CoreLocale } from "../i18n";
import type { WesternZone } from "./west";

/** Asia/Kuching is Sabah's zone too: tz gives Sabah and Sarawak the same history. */
export const ABROAD_ZONES = ["Asia/Tokyo", "Asia/Taipei", "Asia/Hong_Kong", "Asia/Singapore", "Asia/Kuala_Lumpur", "Asia/Kuching"] as const;

export interface AbroadPlace {
  id: string;
  /** US, GB, CA, AU: WESTERN_PLACES (saju/west.ts, English code paths only) */
  country: "JP" | "TW" | "HK" | "SG" | "MY" | "US" | "GB" | "CA" | "AU";
  timeZone: (typeof ABROAD_ZONES)[number] | WesternZone;
  /** degrees east, city centre */
  longitude: number;
  names: Record<CoreLocale, string>;
}

const p = <Z extends AbroadPlace["timeZone"]>(id: string, country: AbroadPlace["country"], timeZone: Z, longitude: number, ko: string, en: string, ja: string, zh: string): AbroadPlace & { timeZone: Z } =>
  ({ id, country, timeZone, longitude, names: { ko, en, ja, "zh-hant": zh } });

/** Birthplaces abroad in P6 Phase A (spec §8); solar dates only. Asian zones only: the western ones are WESTERN_PLACES. */
export const ABROAD_PLACES: readonly (AbroadPlace & { timeZone: (typeof ABROAD_ZONES)[number] })[] = Object.freeze([
  p("jp-tokyo", "JP", "Asia/Tokyo", 139.692, "도쿄", "Tokyo", "東京", "東京"),
  p("jp-osaka", "JP", "Asia/Tokyo", 135.502, "오사카", "Osaka", "大阪", "大阪"),
  p("jp-nagoya", "JP", "Asia/Tokyo", 136.907, "나고야", "Nagoya", "名古屋", "名古屋"),
  p("jp-sapporo", "JP", "Asia/Tokyo", 141.354, "삿포로", "Sapporo", "札幌", "札幌"),
  p("jp-sendai", "JP", "Asia/Tokyo", 140.872, "센다이", "Sendai", "仙台", "仙台"),
  p("jp-hiroshima", "JP", "Asia/Tokyo", 132.455, "히로시마", "Hiroshima", "広島", "廣島"),
  p("jp-fukuoka", "JP", "Asia/Tokyo", 130.402, "후쿠오카", "Fukuoka", "福岡", "福岡"),
  p("jp-naha", "JP", "Asia/Tokyo", 127.681, "나하", "Naha", "那覇", "那霸"),
  p("tw-taipei", "TW", "Asia/Taipei", 121.565, "타이베이", "Taipei", "台北", "臺北"),
  p("tw-taichung", "TW", "Asia/Taipei", 120.674, "타이중", "Taichung", "台中", "臺中"),
  p("tw-tainan", "TW", "Asia/Taipei", 120.227, "타이난", "Tainan", "台南", "臺南"),
  p("tw-kaohsiung", "TW", "Asia/Taipei", 120.302, "가오슝", "Kaohsiung", "高雄", "高雄"),
  p("hk-hong-kong", "HK", "Asia/Hong_Kong", 114.169, "홍콩", "Hong Kong", "香港", "香港"),
  // Singapore and Malaysia (plan 2026-12-02 4.2). Longitudes from OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0),
  // read with Nominatim on 2026-12-05; the object is named on each line. Names in ja and zh-hant are drafts.
  p("sg-singapore", "SG", "Asia/Singapore", 103.852, "싱가포르", "Singapore", "シンガポール", "新加坡"), // relation/17140517
  p("my-kuala-lumpur", "MY", "Asia/Kuala_Lumpur", 101.694, "쿠알라룸푸르", "Kuala Lumpur", "クアラルンプール", "吉隆坡"), // relation/2939672
  p("my-george-town", "MY", "Asia/Kuala_Lumpur", 100.329, "조지타운", "George Town", "ジョージタウン", "喬治市"), // relation/11203697
  p("my-johor-bahru", "MY", "Asia/Kuala_Lumpur", 103.765, "조호르바루", "Johor Bahru", "ジョホールバル", "新山"), // node/254237831
  p("my-ipoh", "MY", "Asia/Kuala_Lumpur", 101.09, "이포", "Ipoh", "イポー", "怡保"), // relation/18225051
  p("my-kota-kinabalu", "MY", "Asia/Kuching", 116.073, "코타키나발루", "Kota Kinabalu", "コタキナバル", "亞庇"), // node/303545829
  p("my-kuching", "MY", "Asia/Kuching", 110.345, "쿠칭", "Kuching", "クチン", "古晉"), // node/4834272899
]);
