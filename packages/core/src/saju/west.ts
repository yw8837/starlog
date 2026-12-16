import type { AbroadPlace } from "./abroadPlaces";
import { ZONE_LONGITUDE_RANGE } from "./policy";
import { registerZoneTable, type LongSummer } from "./zones";
import { ZONE_TABLES_WEST } from "./zoneTablesWest";

/**
 * Births in the United States, the United Kingdom, Canada and Australia (owner decision 2026-12-15), for the English code
 * paths only (`@starlog/core/west`; never re-exported from the package index). Importing this module pins its zones to
 * zoneTablesWest.ts (zones.ts registerZoneTable) and adds their longitude ranges to ZONE_LONGITUDE_RANGE, so computeChart
 * takes them while NEXT_PUBLIC_SAJU_ABROAD is on. The Korean pages never load it and ship none of these tables.
 */

export const WESTERN_ZONES = [
  "America/New_York", "America/Chicago", "America/Denver", "America/Phoenix", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu",
  "Europe/London",
  "America/Toronto", "America/Vancouver", "America/Edmonton", "America/Winnipeg", "America/Regina", "America/Halifax", "America/St_Johns",
  "Australia/Sydney", "Australia/Melbourne", "Australia/Brisbane", "Australia/Perth", "Australia/Adelaide", "Australia/Darwin", "Australia/Hobart",
] as const;
export type WesternZone = (typeof WESTERN_ZONES)[number];

/**
 * The extent of the states and provinces each zone covers, read off a map to about a tenth of a degree with margin, not from
 * OpenStreetMap objects. A sanity check only: the forms send ids with fixed longitudes.
 */
export const WESTERN_LONGITUDE_RANGE: Readonly<Record<WesternZone, { min: number; max: number }>> = {
  "America/New_York": { min: -88, max: -66.5 }, // Eastern Time: Eastport, Maine ~-66.98 .. its western edge ~-87.6
  "America/Chicago": { min: -106, max: -82 }, // Central Time: west Texas ~-104.5 .. its eastern edge ~-84.9
  "America/Denver": { min: -118, max: -100 }, // Mountain Time: south Idaho ~-117.2 .. ~-100.5
  "America/Phoenix": { min: -115, max: -109 }, // Arizona ~-114.8 .. -109.05
  "America/Los_Angeles": { min: -125, max: -114 }, // California, Oregon, Washington, Nevada: Cape Alava ~-124.7 .. ~-114.04
  "America/Anchorage": { min: -170, max: -129 }, // Alaska less the panhandle's own zones and the western Aleutians
  "Pacific/Honolulu": { min: -161, max: -154 }, // Hawaii: Niihau ~-160.25 .. Cape Kumukahi ~-154.81
  "Europe/London": { min: -8.7, max: 1.8 }, // UK: Northern Ireland and St Kilda ~-8.6 .. Lowestoft ~1.76
  "America/Toronto": { min: -90, max: -57 }, // Ontario's Eastern Time and Quebec: Thunder Bay ~-89.3 .. ~-57.1
  "America/Vancouver": { min: -139.1, max: -114 }, // British Columbia
  "America/Edmonton": { min: -120.1, max: -109.9 }, // Alberta (-120 .. -110)
  "America/Winnipeg": { min: -102.1, max: -88.9 }, // Manitoba and north-western Ontario
  "America/Regina": { min: -110.1, max: -101.3 }, // Saskatchewan
  "America/Halifax": { min: -66.5, max: -59.5 }, // Nova Scotia and Prince Edward Island
  "America/St_Johns": { min: -59.6, max: -52.5 }, // Newfoundland: ~-59.5 .. Cape Spear ~-52.62
  "Australia/Sydney": { min: 141, max: 153.7 }, // New South Wales (less Broken Hill's own zone) and the ACT
  "Australia/Melbourne": { min: 140.9, max: 150 }, // Victoria
  "Australia/Brisbane": { min: 137.9, max: 153.6 }, // Queensland
  "Australia/Perth": { min: 112.9, max: 129 }, // Western Australia
  "Australia/Adelaide": { min: 129, max: 141 }, // South Australia
  "Australia/Darwin": { min: 129, max: 138 }, // Northern Territory
  "Australia/Hobart": { min: 143.8, max: 148.5 }, // Tasmania: King Island ~143.8
};

const p = (id: string, country: AbroadPlace["country"], timeZone: WesternZone, longitude: number, ko: string, en: string, ja: string, zh: string): AbroadPlace =>
  ({ id, country, timeZone, longitude, names: { ko, en, ja, "zh-hant": zh } });

/**
 * Longitudes from OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0), read with Nominatim on 2026-12-15; the object is
 * named on each line. Names in ko, ja and zh-hant are drafts. A city on a zone named after another city reads that city's tz
 * history, which for the US before 1967 and Canada before the 1970s can differ from what the city itself kept (Houston on
 * Chicago's, Montreal and Ottawa on Toronto's, Calgary on Edmonton's); Canberra is tz's Australia/Sydney (Australia/Canberra
 * links to it). Solar dates only, as ABROAD_PLACES.
 */
export const WESTERN_PLACES: readonly AbroadPlace[] = Object.freeze([
  p("us-new-york", "US", "America/New_York", -74.006, "뉴욕", "New York", "ニューヨーク", "紐約"), // relation/175905
  p("us-los-angeles", "US", "America/Los_Angeles", -118.243, "로스앤젤레스", "Los Angeles", "ロサンゼルス", "洛杉磯"), // relation/207359
  p("us-chicago", "US", "America/Chicago", -87.624, "시카고", "Chicago", "シカゴ", "芝加哥"), // relation/122604
  p("us-houston", "US", "America/Chicago", -95.368, "휴스턴", "Houston", "ヒューストン", "休士頓"), // relation/2688911
  p("us-phoenix", "US", "America/Phoenix", -112.074, "피닉스", "Phoenix", "フェニックス", "鳳凰城"), // relation/111257
  p("us-seattle", "US", "America/Los_Angeles", -122.33, "시애틀", "Seattle", "シアトル", "西雅圖"), // relation/237385
  p("us-san-francisco", "US", "America/Los_Angeles", -122.408, "샌프란시스코", "San Francisco", "サンフランシスコ", "舊金山"), // relation/111968
  p("us-miami", "US", "America/New_York", -80.194, "마이애미", "Miami", "マイアミ", "邁阿密"), // relation/1216769
  p("us-denver", "US", "America/Denver", -104.985, "덴버", "Denver", "デンバー", "丹佛"), // relation/1411339
  p("us-honolulu", "US", "Pacific/Honolulu", -157.856, "호놀룰루", "Honolulu", "ホノルル", "檀香山"), // relation/119231
  p("us-anchorage", "US", "America/Anchorage", -149.895, "앵커리지", "Anchorage", "アンカレッジ", "安克拉治"), // relation/2605259
  p("gb-london", "GB", "Europe/London", -0.128, "런던", "London", "ロンドン", "倫敦"), // relation/175342 (Greater London)
  p("gb-manchester", "GB", "Europe/London", -2.232, "맨체스터", "Manchester", "マンチェスター", "曼徹斯特"), // relation/146656
  p("gb-birmingham", "GB", "Europe/London", -1.852, "버밍엄", "Birmingham", "バーミンガム", "伯明罕"), // relation/162378
  p("gb-glasgow", "GB", "Europe/London", -4.25, "글래스고", "Glasgow", "グラスゴー", "格拉斯哥"), // node/11127374
  p("gb-edinburgh", "GB", "Europe/London", -3.188, "에든버러", "Edinburgh", "エディンバラ", "愛丁堡"), // relation/1920901
  p("ca-toronto", "CA", "America/Toronto", -79.384, "토론토", "Toronto", "トロント", "多倫多"), // relation/324211
  p("ca-vancouver", "CA", "America/Vancouver", -123.114, "밴쿠버", "Vancouver", "バンクーバー", "溫哥華"), // relation/1852574
  p("ca-montreal", "CA", "America/Toronto", -73.57, "몬트리올", "Montreal", "モントリオール", "蒙特婁"), // relation/1634158
  p("ca-calgary", "CA", "America/Edmonton", -114.058, "캘거리", "Calgary", "カルガリー", "卡加利"), // relation/3227127
  p("ca-edmonton", "CA", "America/Edmonton", -113.491, "에드먼턴", "Edmonton", "エドモントン", "愛德蒙頓"), // relation/2564500
  p("ca-ottawa", "CA", "America/Toronto", -75.69, "오타와", "Ottawa", "オタワ", "渥太華"), // relation/4136816
  p("ca-winnipeg", "CA", "America/Winnipeg", -97.138, "위니펙", "Winnipeg", "ウィニペグ", "溫尼伯"), // relation/1790696
  p("ca-halifax", "CA", "America/Halifax", -63.586, "핼리팩스", "Halifax", "ハリファックス", "哈利法克斯"), // relation/9092218
  p("ca-st-johns", "CA", "America/St_Johns", -52.707, "세인트존스", "St. John's", "セントジョンズ", "聖約翰斯"), // relation/2805426
  p("ca-regina", "CA", "America/Regina", -104.616, "리자이나", "Regina", "レジャイナ", "里賈納"), // relation/4263150
  p("au-sydney", "AU", "Australia/Sydney", 151.208, "시드니", "Sydney", "シドニー", "雪梨"), // relation/5750005
  p("au-melbourne", "AU", "Australia/Melbourne", 144.963, "멜버른", "Melbourne", "メルボルン", "墨爾本"), // relation/4246124
  p("au-brisbane", "AU", "Australia/Brisbane", 153.024, "브리즈번", "Brisbane", "ブリスベン", "布里斯本"), // relation/14027280
  p("au-perth", "AU", "Australia/Perth", 115.861, "퍼스", "Perth", "パース", "伯斯"), // node/29277817
  p("au-adelaide", "AU", "Australia/Adelaide", 138.6, "애들레이드", "Adelaide", "アデレード", "阿德雷德"), // relation/11381689
  p("au-darwin", "AU", "Australia/Darwin", 130.841, "다윈", "Darwin", "ダーウィン", "達爾文"), // node/1639099539
  p("au-hobart", "AU", "Australia/Hobart", 147.328, "호바트", "Hobart", "ホバート", "荷伯特"), // relation/10632745
  p("au-canberra", "AU", "Australia/Sydney", 149.101, "캔버라", "Canberra", "キャンベラ", "坎培拉"), // node/21674637
]);

/**
 * The places above read by another city's tz history (the comment on WESTERN_PLACES), with the year before which that city's
 * clock rules may not have been the place's own: the US until its Uniform Time Act took effect in 1967, Canada until the mid
 * 1970s, when local summer-time choices settled. The English form says so for a birth before it with a known time (review
 * 2026-12-17); the engine still reads the zone's history. The UK keeps one history, and Canberra follows New South Wales.
 */
export const BORROWED_ZONE_HISTORY: Readonly<Record<string, { zoneCity: string; before: number }>> = Object.freeze({
  "us-houston": { zoneCity: "Chicago", before: 1967 },
  "us-seattle": { zoneCity: "Los Angeles", before: 1967 },
  "us-san-francisco": { zoneCity: "Los Angeles", before: 1967 },
  "us-miami": { zoneCity: "New York", before: 1967 },
  "ca-montreal": { zoneCity: "Toronto", before: 1975 },
  "ca-ottawa": { zoneCity: "Toronto", before: 1975 },
  "ca-calgary": { zoneCity: "Edmonton", before: 1975 },
});

const YEAR_SECONDS = 365 * 86_400;
const WAR_FROM = Date.UTC(1939, 8, 1) / 1000;
const WAR_TO = Date.UTC(1946, 0, 1) / 1000;

/**
 * Summer time the shape in zones.ts misses in these zones: it came in steps (Britain 1947: +1:00 from 03-16, +2:00 from 04-13,
 * +1:00 from 08-10, GMT from 11-02), and in the Second World War it ran over a year (US and Canadian war time 1942-02-09 to
 * 1945-09-30, Britain's summer time through the winters of 1940–45; tz flags both summer time). So a period above the
 * standard is summer time too when the clock comes back to that standard, every period between staying above it, within a
 * year of the period's start, or within six years for a period starting from 1939-09-01 to 1945-12-31. The Asian zones keep
 * the shape alone: their 1942–45 Tokyo time is standard time in tz, and it lasted as long as the war time.
 */
const steppedSummer: LongSummer = (periods, i, standard) => {
  const at = periods[i]![0];
  const limit = (at >= WAR_FROM && at < WAR_TO ? 6 : 1) * YEAR_SECONDS;
  for (let j = i + 1; j < periods.length; j++) if (periods[j]![1] <= standard) return periods[j]![0] - at < limit;
  return false;
};

/**
 * Britain's 1968 summer time (from 1968-02-18 02:00 GMT) ran on into British Standard Time (+1:00 as standard time, from
 * 1968-10-27 00:00 local, 1968-10-26 23:00 UTC, to 1971-10-31) with no change of offset, so the table has one period for both.
 * Europe/London is registered with a transition to the same offset at 1968-10-26 23:00 UTC, splitting it, and the period
 * before it reads as summer time, as tz has it. Offsets are unchanged; only the standard offset under them is.
 */
const LONDON_1968_SUMMER = Date.UTC(1968, 1, 18, 2) / 1000;
const LONDON_BRITISH_STANDARD_TIME = Date.UTC(1968, 9, 26, 23) / 1000;
const londonSummer: LongSummer = (periods, i, standard) => periods[i]![0] === LONDON_1968_SUMMER || steppedSummer(periods, i, standard);

for (const zone of WESTERN_ZONES) {
  const table = ZONE_TABLES_WEST.get(zone)!;
  if (zone !== "Europe/London") {
    registerZoneTable(zone, table, steppedSummer);
    continue;
  }
  const transitions = [...table.transitions];
  const before = transitions.findIndex(([at]) => at > LONDON_BRITISH_STANDARD_TIME);
  if (before === -1) throw new Error("zoneTablesWest.ts: Europe/London has no transition after 1968-10-26 23:00 UTC; regenerate it with scripts/build-zone-tables.mjs");
  transitions.splice(before, 0, [LONDON_BRITISH_STANDARD_TIME, 3600]);
  registerZoneTable(zone, { initial: table.initial, transitions }, londonSummer);
}
Object.assign(ZONE_LONGITUDE_RANGE as Record<string, { min: number; max: number }>, WESTERN_LONGITUDE_RANGE);
