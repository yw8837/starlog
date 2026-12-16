import {
  BRANCHES,
  BRANCHES_KO,
  BRANCH_ELEMENTS,
  SIX_CLASH,
  SIX_COMBINE,
  STAGE_KEYS,
  STAGE_START,
  STEMS,
  STEMS_KO,
  STEM_ELEMENTS,
  branchElement,
  branchIndexOfKo,
  computeChart,
  solarTermsOfYear,
  stemElement,
  stemIndexOfKo,
  twelveStageOf,
  type Pillar,
  type SajuElement,
} from "@starlog/core";
import type { GuideBranchKo, GuideExampleBirth, GuideSajuDiagramBlock, GuideStemKo } from "@/lib/guideMeta";
import s from "./GuideBlocks.module.css";
import { Arrow, Figure, round } from "./GuideDiagramParts";

/**
 * The saju diagrams of a guide section (GuideBlock kind "diagram", names in GuideSajuDiagramBlock): inline SVG on the cream
 * paper, named by a <title> and described by a <desc> that reads out every value, so a screen reader gets what the drawing
 * shows. Every value is the engine's (@starlog/core: the stem and branch tables, the 육합 and 충 pairs, the 절 times, a
 * computed chart); only the 띠 and the stage names, which are plain facts of the tradition, are written here. A made-up
 * birth is always labelled "가상의 예시" under the drawing.
 */

type Block<N extends GuideSajuDiagramBlock["name"]> = Extract<GuideSajuDiagramBlock, { name: N }>;

const ELEMENT_ORDER: readonly SajuElement[] = ["목", "화", "토", "금", "수"];
const ELEMENT_HANJA: Record<SajuElement, string> = { 목: "木", 화: "火", 토: "土", 금: "金", 수: "水" };
const ELEMENT_KEY: Record<SajuElement, string> = { 목: "wood", 화: "fire", 토: "earth", 금: "metal", 수: "water" };

/** Whether a Hangul syllable ends in a consonant (받침), for the particles in the descriptions. */
const hasFinal = (word: string) => {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code % 28 !== 0;
};
/** 은/는, 와/과, 을/를, 이에요/예요 after a Hangul word. */
const eun = (word: string) => `${word}${hasFinal(word) ? "은" : "는"}`;
const gwa = (word: string) => `${word}${hasFinal(word) ? "과" : "와"}`;
const eul = (word: string) => `${word}${hasFinal(word) ? "을" : "를"}`;
const iyo = (word: string) => `${word}${hasFinal(word) ? "이에요" : "예요"}`;

const mod = (n: number, m: number) => ((n % m) + m) % m;
const polar = (cx: number, cy: number, r: number, deg: number) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)] as const;

/** The twelve animals, 자 to 해 (the order the 지지 article lists them). */
export const BRANCH_ANIMALS = ["쥐", "소", "호랑이", "토끼", "용", "뱀", "말", "양", "원숭이", "닭", "개", "돼지"] as const;

/** A 시진 as the 지지 article writes it: two hours from 23시 (자) on the corrected clock, e.g. "23시~1시". */
export const branchHours = (branchIndex: number): string => `${(23 + 2 * branchIndex) % 24}시~${(1 + 2 * branchIndex) % 24}시`;

// ---- 천간: 오행 columns, 양 over 음 ----

function Stems({ id, caption }: { id: string; caption?: string }) {
  const [left, top, colW, cellH, gap] = [22, 34, 56, 64, 4];
  const polarity = ["양", "음"] as const;
  const desc = `열 천간은 ${STEMS_KO.join(", ")} 순서예요. 오행마다 양의 글자와 음의 글자가 하나씩 있어요. ${ELEMENT_ORDER.map(
    (element, c) => `${eun(element)} 양 ${STEMS_KO[c * 2]}, 음 ${STEMS_KO[c * 2 + 1]}`,
  ).join(", ")}.`;
  return (
    <Figure id={id} title="천간 열 글자의 오행과 음양" desc={desc} viewBox="0 0 320 174" caption={caption}>
      {ELEMENT_ORDER.map((element, c) => {
        const x = left + c * (colW + gap);
        return (
          <g key={element}>
            <text x={x + colW / 2} y={22} className={s.headText}>
              {element} {ELEMENT_HANJA[element]}
            </text>
            {polarity.map((name, r) => {
              const index = c * 2 + r;
              const y = top + r * (cellH + gap);
              return (
                <g key={name} data-el={ELEMENT_KEY[STEM_ELEMENTS[index]!]}>
                  <rect x={x} y={y} width={colW} height={cellH} rx={8} className={s.cell} />
                  <text x={x + colW / 2} y={y + 33} className={s.cellKo}>
                    {STEMS_KO[index]}
                  </text>
                  <text x={x + colW / 2} y={y + 52} className={s.cellHanja}>
                    {STEMS[index]}
                  </text>
                </g>
              );
            })}
          </g>
        );
      })}
      {polarity.map((name, r) => (
        <text key={name} x={11} y={top + r * (cellH + gap) + cellH / 2 + 5} className={s.headText}>
          {name}
        </text>
      ))}
    </Figure>
  );
}

// ---- 지지: twelve branches round a clock, with the 띠 and the 시진 ----

function BranchesClock({ id, highlight, caption }: { id: string; highlight?: GuideBranchKo; caption?: string }) {
  const [cx, cy, radius, node] = [160, 150, 108, 25];
  const on = highlight === undefined ? -1 : branchIndexOfKo(highlight);
  const center = on < 0 ? ["12지지", "띠와 시진"] : [`${BRANCHES_KO[on]}(${BRANCHES[on]})`, `${BRANCH_ANIMALS[on]}띠 · ${branchHours(on)}`];
  const desc = `지지 열두 글자가 시계처럼 둥글게 놓여 있어요. 자가 맨 위에서 시작해 시계 방향으로 ${BRANCHES_KO.join(", ")} 순서예요. 띠와 시간은 아래 목록에 하나씩 적혀 있어요. 시간은 시계 시각이 아니라 태어난 곳의 경도로 보정한 시각이에요.${on < 0 ? "" : ` ${BRANCHES_KO[on]}에 표시를 해 두었어요.`}`;
  return (
    <Figure
      id={id}
      title="지지 열두 글자와 띠, 시진"
      desc={desc}
      viewBox="0 0 320 300"
      caption={caption}
      legend={
        <>
          <ol className={s.clockLegend} role="list">
            {BRANCHES_KO.map((ko, i) => (
              <li key={ko} data-on={i === on ? "" : undefined}>
                {ko}({BRANCHES[i]}) {BRANCH_ANIMALS[i]} · {branchHours(i)}
              </li>
            ))}
          </ol>
          <p className={s.note}>시간은 태어난 곳의 경도로 보정한 시각이에요. 서울이면 시계 시각에서 약 32분을 빼서 봐요.</p>
        </>
      }
    >
      {BRANCHES.map((branch, i) => {
        const [x, y] = polar(cx, cy, radius, -90 + 30 * i);
        return (
          <g key={branch} data-el={ELEMENT_KEY[BRANCH_ELEMENTS[i]!]}>
            <circle cx={round(x)} cy={round(y)} r={node} className={i === on ? `${s.node} ${s.nodeOn}` : on >= 0 ? `${s.node} ${s.dim}` : s.node} />
            <text x={round(x)} y={round(y)} className={s.nodeKo}>
              {BRANCHES_KO[i]}
            </text>
            <text x={round(x)} y={round(y + 15)} className={s.nodeHanja}>
              {branch}
            </text>
          </g>
        );
      })}
      <text x={cx} y={cy - 2} className={s.centerKo}>
        {center[0]}
      </text>
      <text x={cx} y={cy + 18} className={s.centerSub}>
        {center[1]}
      </text>
    </Figure>
  );
}

// ---- 오행 wheel for a day master: which 십신 group each element is to it ----

/** The five 십신 groups by distance along the 상생 circle from the day master's own element. */
export const GROUPS = [
  { name: "비겁", words: "나와 같은 기운" },
  { name: "식상", words: "내가 낳는 기운" },
  { name: "재성", words: "내가 다루는 기운" },
  { name: "관성", words: "나를 다듬는 기운" },
  { name: "인성", words: "나를 기르는 기운" },
] as const;

/** The 십신 group (index into GROUPS) of an element for a day master of `self`: same, it feeds (식상), it checks (재성), it checks me (관성), it feeds me (인성). */
export const elementGroup = (self: SajuElement, other: SajuElement): number => mod(ELEMENT_ORDER.indexOf(other) - ELEMENT_ORDER.indexOf(self), 5);

function ElementWheel({ id, stem, caption }: { id: string; stem: GuideStemKo; caption?: string }) {
  const index = stemIndexOfKo(stem);
  const self = STEM_ELEMENTS[index]!;
  const [cx, cy, radius, node] = [160, 141, 104, 33];
  const angle = (i: number) => -90 + 72 * i;
  const gap = ((node + 8) / radius) * (180 / Math.PI);
  const arcs = ELEMENT_ORDER.map((_, i) => {
    const [x1, y1] = polar(cx, cy, radius, angle(i) + gap);
    const [x2, y2] = polar(cx, cy, radius, angle(i + 1) - gap);
    return `M${round(x1)} ${round(y1)}A${radius} ${radius} 0 0 1 ${round(x2)} ${round(y2)}`;
  });
  const groups = GROUPS.map((group, g) => ({ ...group, element: ELEMENT_ORDER[(ELEMENT_ORDER.indexOf(self) + g) % 5]! }));
  const desc = `일간 ${stem}(${STEMS[index]})${hasFinal(stem) ? "은" : "는"} ${iyo(self)}. 오행 다섯이 목, 화, 토, 금, 수 순서로 둥글게 놓이고 화살표는 살리는 방향을 따라 돌아요. 일간 기준으로 ${groups
    .map((group) => `${eun(group.element)} ${group.name}, ${group.words}`)
    .join(", ")}이에요.`;
  return (
    <Figure
      id={id}
      title={`${stem}${self} 일간 기준 오행과 십신 묶음`}
      desc={desc}
      viewBox="0 0 320 282"
      caption={caption}
      legend={
        <ul className={s.legendStack}>
          {groups.map((group) => (
            <li key={group.name} data-on={group.name === "비겁" ? "" : undefined}>
              <b>{group.element}</b> · {group.name}: {group.words}
            </li>
          ))}
        </ul>
      }
    >
      <defs>
        <Arrow id={`${id}-sheng`} className={s.arrowSheng} />
      </defs>
      {arcs.map((d) => (
        <path key={d} d={d} className={s.sheng} markerEnd={`url(#${id}-sheng)`} />
      ))}
      {ELEMENT_ORDER.map((element, i) => {
        const [x, y] = polar(cx, cy, radius, angle(i));
        const group = elementGroup(self, element);
        return (
          <g key={element} data-el={ELEMENT_KEY[element]}>
            <circle cx={round(x)} cy={round(y)} r={node} className={group === 0 ? `${s.node} ${s.nodeOn}` : s.node} />
            <text x={round(x)} y={round(y - 2)} className={s.nodeKo}>
              {element}
            </text>
            <text x={round(x)} y={round(y + 16)} className={s.tagText}>
              {GROUPS[group]!.name}
            </text>
          </g>
        );
      })}
      <text x={cx} y={cy - 2} className={s.centerKo}>
        {stem} {STEMS[index]}
      </text>
      <text x={cx} y={cy + 18} className={s.centerSub}>
        일간
      </text>
    </Figure>
  );
}

// ---- 네 기둥 of a made-up birth, from the engine ----

/** The engine's chart of a made-up birth in Seoul. Gender only sets the 대운 direction, which no diagram shows. */
export function exampleChart(birth: GuideExampleBirth) {
  return computeChart({
    calendar: "solar",
    year: birth.year,
    month: birth.month,
    day: birth.day,
    time: birth.hour === null ? null : { hour: birth.hour, minute: birth.minute ?? 0 },
    gender: "female",
    place: { name: "서울", longitude: 126.978 },
  });
}

/** "낮 12시", "오후 1시 50분", "태어난 시 모름": the clock of a made-up birth in words. */
export function birthClock(birth: GuideExampleBirth): string {
  if (birth.hour === null) return "태어난 시 모름";
  const minute = birth.minute ?? 0;
  if (birth.hour === 12 && minute === 0) return "낮 12시";
  return `${birth.hour < 12 ? "오전" : "오후"} ${birth.hour % 12 === 0 ? 12 : birth.hour % 12}시${minute ? ` ${minute}분` : ""}`;
}

/** The label under every drawing of a made-up birth. */
export const exampleNote = (birth: GuideExampleBirth): string => `가상의 예시 · ${birth.year}년 ${birth.month}월 ${birth.day}일 ${birthClock(birth)} 서울 출생`;

/** The pillars as the 사주 table shows them: 시주 on the left, 연주 on the right. */
const PILLAR_COLUMNS = [
  { key: "hour", label: "시주" },
  { key: "day", label: "일주" },
  { key: "month", label: "월주" },
  { key: "year", label: "연주" },
] as const;

function Pillars({ id, birth, mark, caption }: { id: string; birth: Block<"pillars">["birth"]; mark?: "day"; caption?: string }) {
  const chart = exampleChart(birth);
  const [left, colW, gap] = [12, 68, 8];
  const [headY, stemGodY, stemY, branchY, cellH] = [20, 46, 54, 114, 56];
  const columns = PILLAR_COLUMNS.map((column) => ({ ...column, pillar: chart.pillars[column.key] as Pillar | null }));
  const desc = `${exampleNote(birth)}. ${columns
    .map(({ label, pillar }) =>
      pillar
        ? `${label} ${pillar.ko}(${pillar.stem}${pillar.branch}), 천간 ${pillar.stemGod}, 지지 ${pillar.branchGod}`
        : `${label}는 태어난 시를 몰라 비어 있어요`,
    )
    .join(". ")}. 십신은 일간 ${eul(chart.dayMaster.ko)} 기준으로 붙인 이름이에요.${mark === "day" ? " 일주의 천간, 곧 일간에 표시를 해 두었어요." : ""}`;
  return (
    <Figure
      id={id}
      title="사주 네 기둥과 십신"
      desc={desc}
      viewBox="0 0 320 196"
      caption={caption}
      legend={
        <div className={s.note}>
          <p>{exampleNote(birth)}</p>
          <p>위 칸은 천간, 아래 칸은 지지예요. 칸 위아래의 이름은 일간을 기준으로 붙인 십신이에요.</p>
        </div>
      }
    >
      {columns.map(({ key, label, pillar }, c) => {
        const x = left + c * (colW + gap);
        const mid = x + colW / 2;
        return (
          <g key={key}>
            <text x={mid} y={headY} className={s.headText}>
              {label}
            </text>
            {pillar ? (
              <>
                <text x={mid} y={stemGodY} className={s.godText}>
                  {pillar.stemGod}
                </text>
                <g data-el={ELEMENT_KEY[stemElement(pillar.stem)]}>
                  <rect x={x} y={stemY} width={colW} height={cellH} rx={8} className={mark === "day" && key === "day" ? `${s.cell} ${s.cellOn}` : s.cell} />
                  <text x={mid} y={stemY + 30} className={s.cellKo}>
                    {pillar.ko.charAt(0)}
                  </text>
                  <text x={mid} y={stemY + 48} className={s.cellHanja}>
                    {pillar.stem}
                  </text>
                </g>
                <g data-el={ELEMENT_KEY[branchElement(pillar.branch)]}>
                  <rect x={x} y={branchY} width={colW} height={cellH} rx={8} className={s.cell} />
                  <text x={mid} y={branchY + 30} className={s.cellKo}>
                    {pillar.ko.charAt(1)}
                  </text>
                  <text x={mid} y={branchY + 48} className={s.cellHanja}>
                    {pillar.branch}
                  </text>
                </g>
                <text x={mid} y={branchY + cellH + 20} className={s.godText}>
                  {pillar.branchGod}
                </text>
              </>
            ) : (
              <>
                <rect x={x} y={stemY} width={colW} height={cellH} rx={8} className={s.slotEmpty} />
                <rect x={x} y={branchY} width={colW} height={cellH} rx={8} className={s.slotEmpty} />
                <text x={mid} y={stemY + 36} className={s.cellKo}>
                  ?
                </text>
                <text x={mid} y={branchY + 36} className={s.cellKo}>
                  ?
                </text>
              </>
            )}
          </g>
        );
      })}
    </Figure>
  );
}

// ---- 사주를 볼 때 넣는 정보가 어디에 쓰이는지 ----

/** Each birth detail and the part of the chart it sets (the 사주 정보 article's sections, in order). */
export const BIRTH_INFO_ROWS = [
  { from: "생년월일", fromSub: "양력 또는 음력", to: "연주·월주·일주", toSub: "날짜와 절기로" },
  { from: "태어난 시각", fromSub: "시와 분", to: "시주", toSub: "보정한 시각으로" },
  { from: "태어난 곳", fromSub: "도시와 경도", to: "시각 보정", toSub: "경도에 따라" },
  { from: "성별", fromSub: "대운 방향에만", to: "대운의 방향", toSub: "순행 또는 역행" },
] as const;

function BirthInfo({ id, caption }: { id: string; caption?: string }) {
  const [boxW, boxH, rowGap, top] = [140, 50, 12, 6];
  const rightX = 320 - 6 - boxW;
  const desc = `사주를 볼 때 넣는 정보와 쓰이는 곳이에요. ${BIRTH_INFO_ROWS.map((row) => `${row.from}(${row.fromSub})${hasFinal(row.from) ? "은" : "는"} ${row.to}(${row.toSub})에 쓰여요`).join(", ")}.`;
  return (
    <Figure id={id} title="출생 정보가 쓰이는 곳" desc={desc} viewBox="0 0 320 238" caption={caption}>
      <defs>
        <Arrow id={`${id}-to`} className={s.arrowSheng} />
      </defs>
      {BIRTH_INFO_ROWS.map((row, i) => {
        const y = top + i * (boxH + rowGap);
        return (
          <g key={row.from}>
            <rect x={6} y={y} width={boxW} height={boxH} rx={8} className={s.slot} />
            <text x={6 + boxW / 2} y={y + 21} className={s.headText}>
              {row.from}
            </text>
            <text x={6 + boxW / 2} y={y + 40} className={s.godText}>
              {row.fromSub}
            </text>
            <line x1={6 + boxW + 4} y1={y + boxH / 2} x2={rightX - 6} y2={y + boxH / 2} className={s.flow} markerEnd={`url(#${id}-to)`} />
            <rect x={rightX} y={y} width={boxW} height={boxH} rx={8} className={`${s.slot} ${s.slotAcross}`} />
            <text x={rightX + boxW / 2} y={y + 21} className={s.headText}>
              {row.to}
            </text>
            <text x={rightX + boxW / 2} y={y + 40} className={s.godText}>
              {row.toSub}
            </text>
          </g>
        );
      })}
    </Figure>
  );
}

// ---- 절입: the twelve 절 of a year, from the engine's 24 terms ----

const KST_MS = 9 * 3600 * 1000;

/** The twelve 절 (every other of the engine's 24 terms, from 소한) of `year`: the month each opens, its KST time and place in the year. */
export function jeolOfYear(year: number) {
  const terms = solarTermsOfYear(year);
  const yearMs = Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1);
  return Array.from({ length: 12 }, (_, k) => {
    const term = terms[2 * k]!;
    const kst = new Date(Date.parse(term.instantUTC) + KST_MS);
    const pad = (n: number) => String(n).padStart(2, "0");
    return {
      name: term.name,
      hanja: term.hanja,
      /** 소한 opens 축월, 입춘 인월 … 대설 자월. */
      branchIndex: (k + 1) % 12,
      text: `${kst.getUTCMonth() + 1}월 ${kst.getUTCDate()}일 ${pad(kst.getUTCHours())}:${pad(kst.getUTCMinutes())}`,
      fraction: (kst.getTime() - Date.UTC(year, 0, 1)) / yearMs,
      instantUTC: term.instantUTC,
    };
  });
}

function Jeolgi({ id, year, caption }: { id: string; year: number; caption?: string }) {
  const rows = jeolOfYear(year);
  const [x0, x1, axisY] = [14, 306, 46];
  const x = (fraction: number) => round(x0 + fraction * (x1 - x0));
  const desc = `${year}년의 절 열두 개를 한 해의 줄 위에 놓았어요. 절이 들면 달이 바뀌어요. ${rows
    .map((row) => `${row.name} ${row.text}, ${BRANCHES_KO[row.branchIndex]}월의 시작`)
    .join(". ")}. 시각은 한국 표준시예요.`;
  return (
    <Figure
      id={id}
      title={`${year}년 절입 시각`}
      desc={desc}
      viewBox="0 0 320 70"
      caption={caption}
      legend={
        <div className={`${s.tableWrap} ${s.jeolTable}`} role="region" aria-label={`${year}년 절입 시각 표`} tabIndex={0}>
          <table className={s.table}>
            <caption className={s.tableCaption}>{year}년 절입 시각 (한국 표준시)</caption>
            <thead>
              <tr>
                <th scope="col">달</th>
                <th scope="col">절</th>
                <th scope="col">절입 시각</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.name}>
                  <th scope="row" className={s.nowrap}>
                    {BRANCHES_KO[row.branchIndex]}월
                  </th>
                  <td>
                    {row.name}({row.hanja})
                  </td>
                  <td className={s.nowrap}>{row.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      }
    >
      <line x1={x0} y1={axisY} x2={x1} y2={axisY} className={s.axis} />
      {rows.map((row) => (
        <g key={row.name}>
          <circle cx={x(row.fraction)} cy={axisY} r={4.5} className={s.pin} />
          <text x={x(row.fraction)} y={axisY - 12} className={s.headText}>
            {BRANCHES_KO[row.branchIndex]}
          </text>
        </g>
      ))}
      <text x={x0} y={axisY + 20} className={`${s.mark} ${s.markStart}`}>
        1월 1일
      </text>
      <text x={x1} y={axisY + 20} className={`${s.mark} ${s.markEnd}`}>
        12월 31일
      </text>
    </Figure>
  );
}

// ---- 지지의 육합과 충 ----

/** The engine's pairs as [a, b] branch indexes, lower first, in branch order. */
export function branchPairs(pairs: readonly ReadonlySet<string>[]): Array<readonly [number, number]> {
  return pairs
    .map((pair) => [...pair].map((branch) => BRANCHES.indexOf(branch as (typeof BRANCHES)[number])).sort((a, b) => a - b) as [number, number])
    .sort((p, q) => p[0] - q[0]);
}

function BranchRelations({ id, show, highlight, caption }: { id: string; show: Block<"branch-relations">["show"]; highlight?: GuideBranchKo; caption?: string }) {
  const [cx, cy, radius, node] = [160, 150, 110, 20];
  const combine = show === "clash" ? [] : branchPairs(SIX_COMBINE);
  const clash = show === "combine" ? [] : branchPairs(SIX_CLASH);
  const on = highlight === undefined ? -1 : branchIndexOfKo(highlight);
  const touches = (pair: readonly [number, number]) => on < 0 || pair.includes(on);
  const partners = new Set<number>(on < 0 ? [] : [on, ...[...combine, ...clash].filter((pair) => pair.includes(on)).flatMap((pair) => [...pair])]);
  const at = (i: number) => polar(cx, cy, radius, -90 + 30 * i);
  const line = ([a, b]: readonly [number, number]) => {
    const [ax, ay] = at(a);
    const [bx, by] = at(b);
    const length = Math.hypot(bx - ax, by - ay);
    const [ux, uy] = [(bx - ax) / length, (by - ay) / length];
    const trim = node + 3;
    return { x1: round(ax + ux * trim), y1: round(ay + uy * trim), x2: round(bx - ux * trim), y2: round(by - uy * trim) };
  };
  const words = (pairs: ReadonlyArray<readonly [number, number]>) => pairs.map(([a, b]) => `${gwa(BRANCHES_KO[a]!)} ${BRANCHES_KO[b]}`).join(", ");
  const desc = `지지 열두 글자가 둥글게 놓여 있고, 짝을 선으로 이었어요. ${combine.length ? `육합은 ${words(combine)}예요. ` : ""}${
    clash.length ? `충은 ${words(clash)}로, 둥근 판에서 정반대에 놓인 글자끼리예요. ` : ""
  }${on < 0 ? "" : `${gwa(BRANCHES_KO[on]!)} 그 짝만 진하게 두었어요.`}`.trim();
  return (
    <Figure
      id={id}
      title={show === "both" ? "지지의 육합과 충" : show === "combine" ? "지지의 육합" : "지지의 충"}
      desc={desc}
      viewBox="0 0 320 300"
      caption={caption}
      legend={
        <ul className={s.legend}>
          {combine.length ? (
            <li>
              <svg className={s.swatch} viewBox="0 0 28 10" aria-hidden="true">
                <line x1="1" y1="5" x2="27" y2="5" className={s.combineLine} />
              </svg>
              육합: 서로 끌어당기는 짝
            </li>
          ) : null}
          {clash.length ? (
            <li>
              <svg className={s.swatch} viewBox="0 0 28 10" aria-hidden="true">
                <line x1="1" y1="5" x2="27" y2="5" className={s.ke} />
              </svg>
              충: 정반대에서 맞서는 짝
            </li>
          ) : null}
        </ul>
      }
    >
      {clash.map((pair) => (
        <line key={`c${pair[0]}`} {...line(pair)} className={touches(pair) ? s.ke : `${s.ke} ${s.dim}`} />
      ))}
      {combine.map((pair) => (
        <line key={`h${pair[0]}`} {...line(pair)} className={touches(pair) ? s.combineLine : `${s.combineLine} ${s.dim}`} />
      ))}
      {BRANCHES.map((branch, i) => {
        const [x, y] = at(i);
        return (
          <g key={branch} data-el={ELEMENT_KEY[BRANCH_ELEMENTS[i]!]}>
            <circle cx={round(x)} cy={round(y)} r={node} className={i === on ? `${s.node} ${s.nodeOn}` : on >= 0 && !partners.has(i) ? `${s.node} ${s.dim}` : s.node} />
            <text x={round(x)} y={round(y + 6)} className={s.nodeSmall}>
              {BRANCHES_KO[i]}
            </text>
          </g>
        );
      })}
    </Figure>
  );
}

// ---- 12운성 ----

export const STAGES = STAGE_KEYS;

/**
 * The 12운성 stage (index into STAGES) of a branch for a stem, both in hangul: the engine's `twelveStageOf`, where 장생
 * starts at STAGE_START and the branches are counted on for a yang stem and back for a yin one (the 12운성 article's rule).
 */
export function stageOf(stem: string, branch: string): number {
  return STAGE_KEYS.indexOf(twelveStageOf(STEMS[stemIndexOfKo(stem)]!, BRANCHES[branchIndexOfKo(branch)]!));
}

function TwelveStages({ id, stem, caption }: { id: string; stem: GuideStemKo; caption?: string }) {
  const index = stemIndexOfKo(stem);
  const forward = index % 2 === 0;
  const start = BRANCHES.indexOf(STAGE_START[STEMS[index]!]! as (typeof BRANCHES)[number]);
  const [cx, cy, radius, node] = [160, 150, 108, 25];
  const word = `${stem}${STEM_ELEMENTS[index]}`;
  const desc = `${word}의 12운성이에요. ${BRANCHES_KO[start]}에서 장생이 되고, ${forward ? "양의 천간이라 지지를 순서대로" : "음의 천간이라 지지를 거꾸로"} 세어요. ${BRANCHES_KO.map(
    (ko) => `${ko} ${STAGES[stageOf(stem, ko)]}`,
  ).join(", ")}. 지지는 자가 맨 위에서 시작해 시계 방향으로 놓여 있어요.`;
  return (
    <Figure id={id} title={`${word}의 12운성`} desc={desc} viewBox="0 0 320 300" caption={caption}>
      {BRANCHES.map((branch, i) => {
        const [x, y] = polar(cx, cy, radius, -90 + 30 * i);
        const stage = stageOf(stem, BRANCHES_KO[i]!);
        return (
          <g key={branch}>
            <circle cx={round(x)} cy={round(y)} r={node} className={stage === 0 ? `${s.slot} ${s.slotAcross} ${s.nodeOn}` : s.slot} />
            <text x={round(x)} y={round(y - 1)} className={s.stageName}>
              {STAGES[stage]}
            </text>
            <text x={round(x)} y={round(y + 14)} className={s.godText}>
              {BRANCHES_KO[i]}
            </text>
          </g>
        );
      })}
      <text x={cx} y={cy - 10} className={s.centerKo}>
        {word}
      </text>
      <text x={cx} y={cy + 10} className={s.centerSub}>
        {forward ? "양 · 순행" : "음 · 역행"}
      </text>
      <text x={cx} y={cy + 28} className={s.centerSub}>
        {BRANCHES_KO[start]}에서 장생
      </text>
    </Figure>
  );
}

// ---- 오행 balance of a made-up birth ----

function ElementBalance({ id, birth, caption }: { id: string; birth: Block<"element-balance">["birth"]; caption?: string }) {
  const chart = exampleChart(birth);
  const total = ELEMENT_ORDER.reduce((sum, element) => sum + chart.elements[element], 0);
  const [labelW, unit, rowH] = [58, 25, 34];
  const desc = `${exampleNote(birth)}. 겉에 보이는 글자 ${total}개로 센 오행이에요. ${ELEMENT_ORDER.map((element) => `${element} ${chart.elements[element]}개`).join(", ")}.`;
  return (
    <Figure
      id={id}
      title="예시 명식의 오행 개수"
      desc={desc}
      viewBox={`0 0 320 ${ELEMENT_ORDER.length * rowH + 8}`}
      caption={caption}
      legend={
        <div className={s.note}>
          <p>{exampleNote(birth)}</p>
          <p>겉에 보이는 글자 {total}개로 센 개수예요. 지장간은 세지 않았어요.</p>
        </div>
      }
    >
      {ELEMENT_ORDER.map((element, i) => {
        const y = 4 + i * rowH;
        const count = chart.elements[element];
        return (
          <g key={element} data-el={ELEMENT_KEY[element]}>
            <text x={labelW - 8} y={y + rowH / 2 + 1} className={s.chartLabel} textAnchor="end" dominantBaseline="middle">
              {element}({ELEMENT_HANJA[element]})
            </text>
            <rect x={labelW} y={y + 6} width={8 * unit} height={rowH - 12} rx={4} className={s.chartTrack} />
            {count > 0 ? <rect x={labelW} y={y + 6} width={count * unit} height={rowH - 12} rx={4} className={s.barEl} /> : null}
            <text x={labelW + 8 * unit + 10} y={y + rowH / 2 + 1} className={s.chartValue} dominantBaseline="middle">
              {count}개
            </text>
          </g>
        );
      })}
    </Figure>
  );
}

// ---- 대운: the engine's first four 대운 of a made-up birth, each from the age it begins ----

function Luck({ id, birth, caption }: { id: string; birth: Block<"luck">["birth"]; caption?: string }) {
  const chart = exampleChart(birth);
  const bands = chart.luck.pillars.slice(0, 4);
  const [start, band, axis] = [60, 63, 86];
  const gender = chart.input.gender === "female" ? "여성" : "남성";
  const month = chart.pillars.month;
  const way = chart.luck.forward ? "순행" : "역행";
  const startAge = chart.luck.startAge ?? 0;
  // 라 after a number read ending in 이·사·오·구, 이라 after one ending in a final consonant (영·일·삼·육·칠·팔·십).
  const ira = [2, 4, 5, 9].includes(startAge % 10) ? "라" : "이라";
  const desc = `${exampleNote(birth)}, ${gender}의 대운이에요. 월주 ${month.ko}(${month.stem}${month.branch})에서 ${way}하고, 대운수는 ${startAge}${ira} ${bands
    .map((pillar) => `${pillar.startAge}세 ${pillar.ko}(${pillar.ganzhi})`)
    .join(", ")} 순서로 10년마다 바뀌어요. 대운 한 칸 안에서는 세운이 해마다 바뀌어요.`;
  return (
    <Figure
      id={id}
      title="예시 명식의 대운 네 칸"
      desc={desc}
      viewBox="0 0 320 122"
      caption={caption}
      legend={
        <div className={s.note}>
          <p>
            {exampleNote(birth)} · {gender}
          </p>
          <p>
            대운은 월주 {month.ko}에서 {way}해요. 칸 하나는 대운 10년, 눈금 하나는 세운 1년이에요. 방향은 태어난 해와 성별로 정해져요.
          </p>
        </div>
      }
    >
      <defs>
        <Arrow id={`${id}-on`} className={s.arrowSheng} />
      </defs>
      <line x1={14} y1={axis} x2={start} y2={axis} className={s.before} />
      <line x1={start} y1={axis} x2={314} y2={axis} className={s.flow} markerEnd={`url(#${id}-on)`} />
      <circle cx={14} cy={axis} r={4} className={s.birth} />
      {bands.map((pillar, i) => (
        <g key={pillar.ganzhi} data-band="">
          <rect x={start + band * i} y={axis - 50} width={band} height={50} className={i === 0 ? `${s.band} ${s.bandFirst}` : s.band} />
          <text x={start + band * i + band / 2} y={axis - 28} className={s.bandName}>
            {pillar.ko}
          </text>
          <text x={start + band * i + band / 2} y={axis - 10} className={s.nodeHanja}>
            {pillar.ganzhi}
          </text>
          {Array.from({ length: 10 }, (_, year) => {
            const x = round(start + band * i + (year + 0.5) * (band / 10));
            return <line key={year} data-tick="" x1={x} y1={axis} x2={x} y2={axis + 7} className={s.tick} />;
          })}
          <text x={start + band * i} y={axis + 26} className={s.mark}>
            {pillar.startAge}세
          </text>
        </g>
      ))}
      <text x={14} y={axis + 26} className={`${s.mark} ${s.markStart}`}>
        0세
      </text>
    </Figure>
  );
}

export function GuideSajuDiagram({ block, id }: { block: GuideSajuDiagramBlock; id: string }) {
  switch (block.name) {
    case "stems":
      return <Stems id={id} caption={block.caption} />;
    case "branches-clock":
      return <BranchesClock id={id} highlight={block.highlight} caption={block.caption} />;
    case "element-wheel":
      return <ElementWheel id={id} stem={block.stem} caption={block.caption} />;
    case "pillars":
      return <Pillars id={id} birth={block.birth} mark={block.mark} caption={block.caption} />;
    case "birth-info":
      return <BirthInfo id={id} caption={block.caption} />;
    case "jeolgi":
      return <Jeolgi id={id} year={block.year} caption={block.caption} />;
    case "branch-relations":
      return <BranchRelations id={id} show={block.show} highlight={block.highlight} caption={block.caption} />;
    case "twelve-stages":
      return <TwelveStages id={id} stem={block.stem} caption={block.caption} />;
    case "element-balance":
      return <ElementBalance id={id} birth={block.birth} caption={block.caption} />;
    case "luck":
      return <Luck id={id} birth={block.birth} caption={block.caption} />;
  }
}
