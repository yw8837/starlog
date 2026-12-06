// Checks content/kb/decision.ko.json (지금의 한 장 answers) and writes the slim runtime copy the
// /now page bundles: apps/web/lib/decision.generated.json (lean, answers, why per card side). The source
// keeps each side's tip and the checker still checks it, but no page reads it (634857e), so it is not shipped.
// usage: node scripts/check-decision-db.mjs            check, then write the runtime copy when clean
//        node scripts/check-decision-db.mjs --partial  check only the cards written so far (drafting)
//        node scripts/check-decision-db.mjs --strict   variety warnings fail too
//        node scripts/check-decision-db.mjs --locale en  check content/kb/decision.en.json and write
//                                                         apps/web/lib/decision.en.generated.json (plan 2026-12-02 Stage 3.4)
// Lengths count every character, spaces included.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dbFile = join(root, "content/kb/decision.ko.json");
const kbDir = join(root, "content/kb/cards");
const outFile = join(root, "apps/web/lib/decision.generated.json");
/** Public yes/no votes per card side (docs/research, facts only). Leans that go against it need a leanNote. */
const consensusFile = join(root, "docs/research/tarot-yes-no-consensus.json");

const partial = process.argv.includes("--partial");
const strict = process.argv.includes("--strict");

const SCHEMA = "starlog-decision/1";
const LEANS = ["go", "wait", "rethink"];
const SIDES = ["upright", "reversed"];
const ANSWERS_PER_SIDE = 3;
const MAX = { answer: 20, why: 70, tip: 40, leanNote: 160 };
/** Share of all answers one ending may take before it is reported (owner: about 8%). */
const ENDING_SHARE = 0.08;

// ---- --locale en: the English drafts of the same 156 sides (plan 2026-12-02 Stage 3.4) ----
// No Hangul, the Korean side's lean, three answers, a why (the 1909 picture) and a whyStarlog (the Starlog deck's picture,
// which the English pages show in its English lettering since 2026-12-07), the English limits and the English copy bans
// (apps/web/lib/i18n/enCopy.test.ts). Without --locale the Korean run below is unchanged.

const localeAt = process.argv.indexOf("--locale");
const locale = localeAt === -1 ? "ko" : process.argv[localeAt + 1];
if (locale !== "ko" && locale !== "en") {
  console.error(`check-decision-db: unknown --locale ${locale} (ko or en)`);
  process.exit(1);
}
if (locale === "en") process.exit(checkEnglish());

function checkEnglish() {
  const enFile = join(root, "content/kb/decision.en.json");
  const enOut = join(root, "apps/web/lib/decision.en.generated.json");
  // The Korean limits x 2.5 (these drafts run 2.3-2.4x the Korean length at the median), and a word per 5 characters.
  // whyStarlog keeps why's limits, as the Korean one does.
  const whyLimit = { chars: MAX.why * 2.5, words: (MAX.why * 2.5) / 5 };
  const LIMIT = { answer: { chars: MAX.answer * 2.5, words: (MAX.answer * 2.5) / 5 }, why: whyLimit, whyStarlog: whyLimit };
  // "balance" and "points" go too, though natural tarot English: Moonlight and Stardust are the paid currencies
  // (docs/superpowers/specs/2026-10-02-starlog-p6-languages-design.md 6.7), so the Moon's light is the moon's glow here.
  const BANS = [
    [/[가-힣ᄀ-ᇿ㄰-㆏]/, "Hangul"],
    [/stardust|moonlight|\bpoints\b|\bcredits\b|\bbalance\b/i, "currency word"],
    [/\bbeta\b/i, "beta"],
    [/\bguarantee[ds]?\b|\bwill definitely\b/i, "outcome promise"],
    [/\b(?:Claude|Anthropic|Opus|Sonnet|Haiku|GPT|ChatGPT|OpenAI|Gemini|LLM)\b|\blanguage model\b/i, "vendor or model name"],
  ];
  /** Destiny and fate only where the card Wheel of Fortune is named. */
  const FATE = /\b(?:destiny|destined|fate|fated)\b/i;
  /**
   * The Korean HUMAN_WORDS in English, for whyStarlog: the Starlog deck draws a cat, a rabbit and other animals, so no
   * he or she, no person, people, human, woman, man, child, sailor or monk, no figure (to figure out is fine), and no king,
   * queen or knight as the figure: a card's name ("Queen of Cups") and a role before cat or rabbit ("the knight cat") are fine.
   */
  const PERSON = /\b(?:he|she|him|his|her|hers|himself|herself|wom[ae]n|(?<!Hanged )m[ae]n|boys?|girls?|lad(?:y|ies)|child(?:ren)?|kids?|persons?|people|humans?)\b|\bfigures?\b(?! out\b)|\b(?:(?:king|queen|knight|prince|sailor|monk)s?|princess(?:es)?)\b(?! of\b)(?! (?:cat|rabbit)s?\b)/i;
  /**
   * The animals a whyStarlog may name, each only where the card's Starlog facts have it (content/kb/cards/<id>.json
   * imagery.decks.starlog.facts, as the facts write it: 말 the horse, not the 두 개 of a count): "facts". The cat, the rabbit
   * and their paws may also stand on the card's Korean whyStarlog ("picture": Temperance's facts never say 고양이, Two of
   * Cups' never 앞발), and the cat and the rabbit go both ways ("both"): where the side's Korean whyStarlog names one, the
   * English names it too.
   */
  const ANIMALS = [
    [/\b(?:cats?|kittens?)\b/i, /고양이/, "a cat", "both"],
    [/\b(?:rabbits?|bunn(?:y|ies))\b/i, /토끼/, "a rabbit", "both"],
    [/\bpaws?\b/i, /앞발|뒷발/, "a paw", "picture"],
    [/\blions?\b/i, /사자/, "a lion", "facts"],
    [/\b(?:dogs?|pupp(?:y|ies)|hounds?)\b/i, /강아지/, "a dog", "facts"],
    [/\b(?:horses?|pon(?:y|ies)|steeds?|stallions?|mares?)\b/i, /(?<![가-힣])말(?=[이은을의에도과와]|\s|발굽|$)|백마|흑마|조랑말/, "a horse", "facts"],
    [/\bdragons?\b/i, /(?<![가-힣])용(?=[이은을의과]|\s|$)/, "a dragon", "facts"],
    [/\b(?:birds?|doves?|pigeons?|eagles?|falcons?|hawks?|owls?|ravens?|crows?|swans?)\b/i, /(?<![가-힣])새(?=[가는를의들와]|\s|$)|비둘기|독수리|(?<![가-힣])매(?=[가는를의]|\s|$)|부엉이|올빼미|까마귀|백조/, "a bird", "facts"],
    [/\bfish(?:es)?\b/i, /물고기/, "a fish", "facts"],
    [/\b(?:snakes?|serpents?)\b/i, /뱀/, "a snake", "facts"],
    [/\b(?:bulls?|ox(?:en)?)\b/i, /황소|(?<![가-힣])소 ?머리/, "a bull", "facts"],
    [/\bsalamanders?\b/i, /도롱뇽/, "a salamander", "facts"],
    [/\bwol(?:f|ves)\b/i, /늑대/, "a wolf", "facts"],
    [/\b(?:crabs?|crayfish|lobsters?)\b/i, /가재|(?<![가-힣])게(?=[가는를의]|\s|$)/, "a crab", "facts"],
    [/\b(?:rams?|goats?|sheep|lambs?)\b/i, /숫양|염소|어린 양/, "a ram or a goat", "facts"],
    [/\bbutterfl(?:y|ies)\b/i, /나비/, "a butterfly", "facts"],
    [/\bsnails?\b/i, /달팽이/, "a snail", "facts"],
  ];
  /**
   * The English side of the Korean rule "a whyStarlog names something from the card's Starlog facts" (starlogStems
   * below). The facts are Korean only, so each pair is a picture word in English and the Korean the facts write it in; a
   * whyStarlog has to use the English of a pair (or an animal above) whose Korean is in its card's facts. The Korean is
   * fenced where it hides in other words (잔디 is no 잔, 특별 no 별, 담겨 no 담, 끌고 no 끌, 돌아 no 돌).
   */
  const PICTURE = [
    [/\b(?:cups?|goblets?|chalices?)\b/i, /컵|성배|(?<![가-힣])잔(?=[을이에과]|\s|$)/],
    [/\b(?:wands?|staffs?)\b/i, /지팡이/],
    [/\b(?:swords?|blades?)\b/i, /칼/],
    [/\bpentacles?\b/i, /펜타클/],
    [/\bstar(?:s|ry)?\b/i, /(?<![특작구개차])별/],
    [/\bsun(?:s|light)?\b/i, /태양|(?<![가-힣])해(?=[가는를의와도]|\s|$)|햇/],
    [/\b(?:moons?|crescent)\b/i, /(?<![가-힣])달(?=[이은을의과빛]|\s|$)|초승달|보름달|반달/],
    [/\btowers?\b/i, /탑/],
    [/\blightning\b/i, /번개/],
    [/\b(?:flames?|fires?|torch(?:es)?)\b/i, /불길|불꽃|횃불|(?<![가-힣])불(?=[이을길꽃]|\s)/],
    [/\b(?:water|pool|pond|stream|river|sea|lake|waves?|shore)\b/i, /물줄기|물결|물웅덩이|물가|연못|개울|바다|호수|강물|(?<![가-힣])강(?=[이을]|\s)|(?<![가-힣])물(?=[을이에은과]|\s|$)/],
    [/\b(?:jugs?|jars?)\b/i, /항아리/],
    [/\b(?:wings?|winged)\b/i, /날개/],
    [/\b(?:banners?|flags?)\b/i, /깃발|깃대/],
    [/\broses?\b/i, /장미/],
    [/\b(?:lil(?:y|ies)|iris(?:es)?|flowers?|blossoms?)\b/i, /백합|붓꽃|꽃/],
    [/\bsunflowers?\b/i, /해바라기/],
    [/\b(?:trees?|woods?|forest|cypress(?:es)?)\b/i, /나무|숲|측백/],
    [/\bgrape(?:s|vines?)?\b/i, /포도/],
    [/\bvines?\b/i, /덩굴/],
    [/\b(?:mountains?|peaks?|hills?)\b/i, /(?<![가-힣])산(?=[이을의줄꼭]|\s|$)|봉우리|언덕/],
    [/\bcliff\b/i, /절벽|벼랑/],
    [/\b(?:stones?|rocks?|boulders?)\b/i, /바위|(?<![가-힣])돌(?![아려린리])/],
    [/\b(?:pillars?|columns?)\b/i, /기둥/],
    [/\b(?:thrones?|chairs?)\b/i, /왕좌|옥좌|의자/],
    [/\bcrowns?\b/i, /왕관|금관/],
    [/\bhats?\b/i, /모자/],
    [/\b(?:cloaks?|capes?)\b/i, /망토/],
    [/\barmou?r\b/i, /갑옷/],
    [/\bshields?\b/i, /방패/],
    [/\bscales?\b/i, /저울/],
    [/\bkeys?\b/i, /열쇠/],
    [/\bchains?\b/i, /사슬/],
    [/\bcollars?\b/i, /목걸이|목줄/],
    [/\b(?:lanterns?|lamps?)\b/i, /등불|등잔|랜턴/],
    [/\bchariots?\b/i, /전차/],
    [/\bwheels?\b/i, /바퀴/],
    [/\bblindfold(?:ed)?\b/i, /눈가리개|눈을 가린|가린 채/],
    [/\b(?:cloth|bandages?|ropes?|cords?|bound|binds?)\b/i, /(?<![가-힣])천(?=[으이을]|\s)|붕대|끈|밧줄/],
    [/\b(?:boats?|oars?)\b/i, /(?<![가-힣])배(?=[를에가]|\s위)|나룻배|돛단배|노를/],
    [/\b(?:castle|manor|houses?|village|town|roof)\b/i, /성벽|성채|(?<![가-힣])성(?=[이을과]|\s|$)|저택|집|마을|지붕/],
    [/\b(?:walls?|fence|railing)\b/i, /성벽|돌벽|돌담|담장|울타리|난간|(?<![가-힣])담(?=[이을]|\s)|(?<![가-힣])벽/],
    [/\b(?:arch(?:es|ed)?|gate(?:way)?)\b/i, /아치/],
    [/\bwindows?\b/i, /창문|(?<![가-힣])창(?=[에이으]|\s)/],
    [/\bskulls?\b/i, /해골/],
    [/\b(?:wreaths?|garlands?|laurels?)\b/i, /화환|월계/],
    [/\bribbons?\b/i, /리본/],
    [/\bscepters?\b/i, /(?<![가-힣])홀(?=[을이과]|\s)/],
    [/\bglobe\b/i, /지구본/],
    [/\b(?:orbs?|discs?|disks?|spheres?)\b/i, /구슬|구체|원반/],
    [/\b(?:books?|scrolls?)\b/i, /책|두루마리/],
    [/\bclouds?\b/i, /구름/],
    [/\brainbow\b/i, /무지개/],
    [/\b(?:tents?|canopy)\b/i, /천막|텐트/],
    [/\b(?:leaf|leaves|leafy|sprout\w*|budding)\b/i, /잎|새싹|싹/],
    [/\b(?:garden|field|meadow|grass)\b/i, /정원|들판|밭|잔디|풀밭/],
    [/\bscythe\b/i, /(?<![가-힣])낫/],
    [/\btrumpets?\b/i, /나팔|트럼펫/],
    [/\bcoffins?\b/i, /(?<![가-힣])관(?=[에이을들]|\s|$)/],
    [/\b(?:path|road)\b/i, /(?<![가-힣])길|오솔길|갈림길|돌길/],
    [/\bhalo\b/i, /빛무리|후광/],
    [/\bhammers?\b/i, /망치/],
    [/\bchisels?\b/i, /(?<![가-힣])끌(?=[로을과]|\s)/],
    [/\bplans?\b/i, /설계도/],
    [/\bscaffold\b/i, /비계/],
    [/\b(?:rugs?|carpet)\b/i, /깔개|양탄자|카펫/],
    [/\bpomegranates?\b/i, /석류/],
    [/\b(?:curtains?|veil|tapestry)\b/i, /휘장|장막|커튼/],
    [/\bcandles?\b/i, /촛불|양초/],
    [/\b(?:bed|quilt|blanket)\b/i, /침대|이불/],
    [/\b(?:tears?|drops?)\b/i, /눈물|물방울/],
    [/\bheart\b/i, /하트|심장/],
    [/\brays?\b/i, /빛살/],
    [/\bislands?\b/i, /(?<![가-힣])섬(?=[이과을들]|\s)/],
    [/\bsails?\b/i, /돛/],
    [/\bstairs?\b/i, /계단/],
    [/\bbridge\b/i, /다리(?=[가를]|\s|$)|돌다리/],
    [/\bnets?\b/i, /그물/],
    [/\bcave\b/i, /동굴/],
    [/\bbaskets?\b/i, /바구니/],
    [/\b(?:bench|table)\b/i, /작업대|탁자|식탁/],
    [/\bsnow(?:y)?\b/i, /눈 덮인|눈밭|눈 쌓인/],
    [/\bcross\b/i, /십자가/],
    [/\bangel\b/i, /천사/],
    [/\bfur\b/i, /털빛/],
  ];

  const ids = JSON.parse(readFileSync(join(kbDir, "_index.json"), "utf8")).ids;
  const ko = JSON.parse(readFileSync(dbFile, "utf8")).cards ?? {};
  const en = JSON.parse(readFileSync(enFile, "utf8"));
  const problems = [];
  const fail = (where, message) => problems.push(`${where}: ${message}`);

  function checkLine(where, field, text) {
    if (typeof text !== "string" || text.trim() !== text || text.length === 0) return fail(where, `${field} must be a trimmed, non-empty string`);
    if (/\n/.test(text)) fail(where, `${field} has a line break`);
    const words = text.split(/\s+/).length;
    if (text.length > LIMIT[field].chars) fail(where, `${field} is ${text.length} chars (max ${LIMIT[field].chars}): ${text}`);
    if (words > LIMIT[field].words) fail(where, `${field} is ${words} words (max ${LIMIT[field].words}): ${text}`);
    for (const [pattern, label] of BANS) if (pattern.test(text)) fail(where, `${field} has a banned word (${label}): ${text}`);
    if (FATE.test(text) && !text.includes("Wheel of Fortune")) fail(where, `${field} names destiny or fate: ${text}`);
  }

  /**
   * A whyStarlog beyond checkLine: one sentence, not the 1909 why, no person, something from the Starlog facts, and only
   * the animals the Starlog picture has.
   */
  const seenStarlog = new Map();
  function checkStarlog(where, id, side, text, why) {
    if (!text.endsWith(".") || /[.!?]\s/.test(text)) fail(where, `whyStarlog must be one sentence ending in ".": ${text}`);
    if (text === why) fail(where, `whyStarlog repeats the 1909 why: ${text}`);
    if (PERSON.test(text)) fail(where, `whyStarlog names a person; the Starlog card draws animals: ${text}`);
    const card = JSON.parse(readFileSync(join(kbDir, `${id}.json`), "utf8"));
    const koStarlog = ko[id]?.[side]?.whyStarlog ?? "";
    const facts = (card.imagery.decks?.starlog?.facts ?? []).map((fact) => fact.ko).join(" ");
    const picture = [facts, ...SIDES.map((each) => ko[id]?.[each]?.whyStarlog ?? "")].join(" ");
    if (![...ANIMALS, ...PICTURE].some(([english, korean]) => korean.test(facts) && english.test(text))) fail(where, `whyStarlog names nothing from the card's Starlog facts: ${text}`);
    for (const [english, korean, label, rule] of ANIMALS) {
      if (english.test(text) && !korean.test(rule === "facts" ? facts : picture)) fail(where, `whyStarlog names ${label}, which the Starlog card does not draw: ${text}`);
      if (rule === "both" && korean.test(koStarlog) && !english.test(text)) fail(where, `the Korean whyStarlog names ${label} and the English does not: ${text}`);
    }
    if (seenStarlog.has(text)) fail(where, `whyStarlog repeats ${seenStarlog.get(text)}`);
    else seenStarlog.set(text, where);
  }

  if (en.schema !== SCHEMA) fail("schema", `expected ${SCHEMA}, got ${en.schema}`);
  const cards = en.cards ?? {};
  for (const id of Object.keys(cards)) if (!ids.includes(id)) fail(id, "not in the card catalog (content/kb/cards/_index.json)");
  let mismatched = 0;
  for (const id of ids) {
    for (const side of SIDES) {
      const where = `${id}/${side}`;
      const entry = cards[id]?.[side];
      if (!entry) {
        fail(where, "missing");
        continue;
      }
      const keys = Object.keys(entry).sort().join(",");
      if (keys !== "answers,lean,why,whyStarlog") fail(where, `unexpected fields: ${keys} (answers, lean, why and whyStarlog)`);
      if (entry.lean !== ko[id]?.[side]?.lean) {
        mismatched++;
        fail(where, `lean ${entry.lean} differs from the Korean side's ${ko[id]?.[side]?.lean}`);
      }
      if (!Array.isArray(entry.answers) || entry.answers.length !== ANSWERS_PER_SIDE) fail(where, `needs exactly ${ANSWERS_PER_SIDE} answers`);
      else for (const answer of entry.answers) checkLine(where, "answer", answer);
      checkLine(where, "why", entry.why);
      checkLine(where, "whyStarlog", entry.whyStarlog);
      if (typeof entry.whyStarlog === "string") checkStarlog(where, id, side, entry.whyStarlog, entry.why);
    }
  }

  console.log(`check-decision-db --locale en: ${Object.keys(cards).length} cards, lean differs from the Korean on ${mismatched} sides`);
  console.log(`  limits: answer ${LIMIT.answer.chars} chars / ${LIMIT.answer.words} words, why and whyStarlog ${LIMIT.why.chars} chars / ${LIMIT.why.words} words`);
  for (const p of problems) console.error(`  ERROR ${p}`);
  if (problems.length) {
    console.error(`check-decision-db --locale en: ${problems.length} errors`);
    return 1;
  }
  const runtime = Object.fromEntries(
    ids.map((id) => [id, Object.fromEntries(SIDES.map((side) => {
      const { lean, answers, why, whyStarlog } = cards[id][side];
      return [side, { lean, answers, why, whyStarlog }];
    }))]),
  );
  const json = JSON.stringify(runtime);
  writeFileSync(enOut, `${json}\n`);
  const raw = Buffer.byteLength(json);
  console.log(`  wrote ${enOut.slice(root.length + 1)} (${(raw / 1024).toFixed(1)} KB raw, ${(gzipSync(json).length / 1024).toFixed(1)} KB gzip)`);
  console.log("check-decision-db --locale en: ok");
  return 0;
}

const index = JSON.parse(readFileSync(join(kbDir, "_index.json"), "utf8"));
const db = JSON.parse(readFileSync(dbFile, "utf8"));
const kb = new Map(index.ids.map((id) => [id, JSON.parse(readFileSync(join(kbDir, `${id}.json`), "utf8"))]));

const errors = [];
const warnings = [];
const err = (where, message) => errors.push(`${where}: ${message}`);
const warn = (where, message) => warnings.push(`${where}: ${message}`);

// ---- banned phrases (the spirit of apps/web/lib/ai/validate.ts and style.ts) ----

const BANNED = [
  [/확률|퍼센트|100\s*%|백\s*퍼센트|점수/, "수치·확률 표현"],
  [/반드시|무조건|틀림없|절대로|확실히/, "단정 부사"],
  [/(될|올|생길|이뤄질|성공할|잘될) 거(예요|야)|이뤄져요|성공해요|합격|재회/, "결과 약속"],
  [/운명(?!의\s*(수레)?바퀴)|우주가|에너지가\s*흐르|모든 일에는 이유가|때가 되면/, "운명론 상투구"],
  [/(병|질병|질환|암)(에|이|을|를)?\s?(걸리|걸릴|진단|발병)|죽(게 되|을 거|는다|을 수도|음이)|사망|수명|임신|출산|완치|치료|사고(가 나|가 날|를 당)/, "건강·죽음·임신 언급"],
  [/(지금|당장)\s?(결제|구매)/, "결제 압박"],
  [/투자|매수|대출|주식|코인|로또|복권|대박|수익/, "돈 권유"],
  [/(그 사람|상대방?|그분|걔|그녀|그는|그가)[^.?!]{0,20}(마음|속마음|감정|진심|좋아해|사랑해|그리워해|원해|후회해|기다려)/, "다른 사람의 마음 단정"],
  [/\d{1,2}\s?월\s?\d{1,2}\s?일|[월화수목금토일]요일/, "날짜·요일 지정"],
  [/당신/, "'당신' 호칭"],
  // AI tells from style-rules.md
  [/(^|[.!?]\s*)(결론적으로|요약하면|정리하자면|종합하면|이를 통해|따라서|그러므로)/, "D1 결산어"],
  [/시사하는 바|주목할 만|의미가 (크|적지 않)|매우 중요|간과할 수 없/, "D2 의의 과장"],
  [/혁신적|획기적|압도적|폭발적|파격적|전례 없/, "D4 과장어"],
  [/(할|될|볼) 때(예요|입니다)|시점(이에요|입니다)/, "D6 완결 공식"],
  [/에서 [가-힣]+(으)?로 나아가|을 넘어 [가-힣]+(으)?로/, "D7 변환 공식"],
  [/[—–]|\*\*|^\s*[-*•]\s|^\s*\d+[.)]\s|\p{Extended_Pictographic}|["'“”‘’]/u, "C 서식·따옴표"],
  [/에 대(해|하여)|를 통(해|하여)|에 있어서|에 있어\s|와 관련(해|하여|된)|을 가지고 있|되어(져|지)/, "A 번역투"],
  [/(일|할) 수도 있을 (것 같|듯)|로 보여질 수|것 같아요/, "G 겹완곡"],
  [/(^|[.!?]\s*)(또한|게다가|더불어|즉|나아가|아울러)[\s,]/, "H 문두 접속어"],
  [/것이에요|필요가 있어요|새로운 장이 열/, "상투 종결"],
  [/(카드|그림|별)(이|가) (말해|속삭|알려|전해)/, "카드를 주어로 세움"],
];

/** Words too generic to count as an image detail. */
const STOP = new Set(["있다", "있고", "있는", "있으며", "보인다", "보이고", "한다", "하고", "모양", "왼쪽", "오른쪽", "위쪽", "아래쪽", "앞쪽", "뒤쪽", "가운데", "배경", "하늘", "사람", "모두", "하나", "그리고", "쪽으로", "위에", "아래", "뒤로", "앞에", "옆에", "옅은", "작은", "커다란", "멀리", "곳곳", "저마다", "서로", "그려져", "새겨져", "놓여", "달려"]);
const PARTICLE = /(으로|에서|에게|까지|부터|처럼|하고|이다|한다|된다|있다|이|가|은|는|을|를|에|의|로|와|과|도|만|엔|고|며|다)$/;

function imageStems(card, facts = card.imagery.facts) {
  const out = new Set();
  for (const fact of facts) {
    for (const word of fact.ko.split(/[^가-힣A-Za-z0-9]+/)) {
      const stem = word.replace(PARTICLE, "");
      if (stem.length >= 2 && !STOP.has(stem) && !STOP.has(word)) out.add(stem);
    }
  }
  return [...out];
}

/**
 * The service speaks 해요체, oracle lines too: a line ends in …요 or …죠, or is a noun or adverb
 * fragment ("완벽보다 완성", "망설임은 짧게"). A bare verb ending (…야, …해, …지, …둬, …마, …어) is 반말.
 */
const BANMAL_END = /(야|해|지|둬|돼|자|어|아|여|봐|마|와|워|려|꿔|쳐|라|니|냐|다)$/;
/** Last words that only look like verb endings: …까지 and a few nouns. */
const NOT_BANMAL = /(까지|^의지|^바다)$/;
function isBanmal(answer) {
  const line = answer.replace(/[.!]+$/, "").trim();
  if (/[요?]$|죠$/.test(line)) return false;
  const words = line.split(/\s+/);
  const last = words.at(-1) ?? "";
  const before = words.at(-2) ?? "";
  if (last === "가") return true; // "못 가"
  // 해 alone is the sun ("떠오르는 해") unless a verb leads into it ("봐야 해", "안 해").
  if (last === "해") return /[야게어아도]$/.test(before) || ["안", "못", "다"].includes(before);
  return BANMAL_END.test(line) && !NOT_BANMAL.test(last);
}

/** Same line with spacing, punctuation and a closing 요 ignored. */
const normalize = (text) => text.replace(/[\s.,!?·…~]/g, "").replace(/요$/, "");
const lastWord = (text) => text.replace(/[.!?]+$/, "").trim().split(/\s+/).at(-1) ?? "";

/** Ending patterns the owner named, checked in order; anything else is keyed by its last word. */
const FAMILIES = [
  ["~도/면 돼요·괜찮아요·좋아요", /(도|면) (돼요|돼|괜찮아요|괜찮아|좋아요|좋아)$/],
  ["~봐요", /봐(요)?$/],
  ["기다려요", /기다려(요)?$/],
  ["놓아요·놔요", /(놓아|놔)(요)?$/],
  ["물어요", /물어(요)?$/],
  ["~이에요·예요", /(이에요|예요)$/],
  ["있어요·없어요", /(있|없)어요$/],
  ["~부터·먼저", /(부터|먼저)$/],
];
function family(answer) {
  const line = answer.replace(/[.!?]+$/, "").trim();
  for (const [name, pattern] of FAMILIES) if (pattern.test(line)) return name;
  if (isBanmal(line)) return `반말 ~${line.at(-1)}`;
  return `끝말 ${lastWord(line)}`;
}

// ---- structure ----

if (db.schema !== SCHEMA) err("schema", `expected ${SCHEMA}, got ${db.schema}`);
const cards = db.cards ?? {};
for (const id of Object.keys(cards)) if (!kb.has(id)) err(id, "not in the card catalog (content/kb/cards/_index.json)");
const expected = partial ? index.ids.filter((id) => id in cards) : index.ids;
for (const id of index.ids) if (!partial && !(id in cards)) err(id, "missing");

const seen = { answer: new Map(), why: new Map(), tip: new Map(), whyStarlog: new Map() };
const allAnswers = [];
const leanCount = Object.fromEntries(LEANS.map((lean) => [lean, 0]));
let entries = 0;

/** A figure word the Starlog deck never draws (its actors are a cat, a rabbit and other animals). */
const HUMAN_WORDS = /여인|여자|남자|소년|소녀|왕비|노인|청년|여성|남성/;

function checkText(where, field, text, card, misdescriptions = card.imagery.commonMisdescriptions) {
  const max = MAX[field === "whyStarlog" ? "why" : field];
  if (typeof text !== "string" || text.trim() !== text || text.length === 0) return err(where, `${field} must be a trimmed, non-empty string`);
  if (text.length > max) err(where, `${field} is ${text.length} chars (max ${max}): ${text}`);
  if (/\n/.test(text)) err(where, `${field} has a line break`);
  for (const [pattern, label] of BANNED) if (pattern.test(text)) err(where, `${field} has a banned phrase (${label}): ${text}`);
  if (field !== "answer") {
    for (const m of misdescriptions) {
      if (new RegExp(m.regex).test(text)) err(where, `${field} repeats a known misdescription (${m.wrong}): ${text}`);
    }
  }
}

for (const id of expected) {
  const card = kb.get(id);
  const stems = imageStems(card);
  // The Starlog deck's picture (owner 2026-10-13): whyStarlog points at it instead of the 1909 scan.
  const starlog = card.imagery.decks?.starlog;
  const starlogStems = starlog ? imageStems(card, starlog.facts) : [];
  for (const side of SIDES) {
    const where = `${id}/${side}`;
    const entry = cards[id]?.[side];
    if (!entry) {
      err(where, "missing");
      continue;
    }
    entries++;
    const keys = Object.keys(entry).filter((key) => key !== "leanNote" && key !== "whyStarlog").sort().join(",");
    if (keys !== "answers,lean,tip,why") err(where, `unexpected fields: ${Object.keys(entry).sort().join(",")}`);
    if (!LEANS.includes(entry.lean)) err(where, `lean must be one of ${LEANS.join("/")}, got ${entry.lean}`);
    else leanCount[entry.lean]++;
    if (entry.leanNote !== undefined) checkText(where, "leanNote", entry.leanNote, card);

    if (!Array.isArray(entry.answers) || entry.answers.length !== ANSWERS_PER_SIDE) {
      err(where, `needs exactly ${ANSWERS_PER_SIDE} answers`);
    } else {
      for (const answer of entry.answers) {
        checkText(where, "answer", answer, card);
        if (/[.!]$/.test(answer)) err(where, `answer ends with punctuation: ${answer}`);
        if (isBanmal(answer)) err(where, `answer ends in 반말; use 해요체 or a noun ending: ${answer}`);
        const key = normalize(answer);
        if (seen.answer.has(key)) err(where, `answer "${answer}" repeats ${seen.answer.get(key)}`);
        else seen.answer.set(key, `${where} "${answer}"`);
        allAnswers.push({ where, answer });
      }
      const families = entry.answers.map(family);
      if (new Set(families).size < families.length) warn(where, `answers share an ending (${families.join(" / ")}); vary the angle`);
    }

    for (const field of ["why", "tip"]) {
      const text = entry[field];
      checkText(where, field, text, card);
      if (typeof text !== "string") continue;
      if (!/요\.$/.test(text)) err(where, `${field} must be one 해요체 sentence ending in "요.": ${text}`);
      if (/[.!?]\s/.test(text)) err(where, `${field} must be a single sentence: ${text}`);
      const key = normalize(text);
      if (seen[field].has(key)) err(where, `${field} repeats ${seen[field].get(key)}`);
      else seen[field].set(key, where);
    }
    if (typeof entry.why === "string" && !stems.some((stem) => entry.why.includes(stem))) {
      err(where, `why names nothing from the card's imagery facts: ${entry.why}`);
    }
    if (entry.whyStarlog === undefined) {
      if (starlog) warn(where, "no whyStarlog: the Starlog deck shows the 1909 why");
    } else {
      const text = entry.whyStarlog;
      checkText(where, "whyStarlog", text, card, starlog?.commonMisdescriptions ?? []);
      if (typeof text === "string") {
        if (!/요\.$/.test(text)) err(where, `whyStarlog must be one 해요체 sentence ending in "요.": ${text}`);
        if (/[.!?]\s/.test(text)) err(where, `whyStarlog must be a single sentence: ${text}`);
        if (HUMAN_WORDS.test(text)) err(where, `whyStarlog names a person; the Starlog card draws animals: ${text}`);
        if (!starlogStems.some((stem) => text.includes(stem))) err(where, `whyStarlog names nothing from the card's Starlog facts: ${text}`);
        const key = normalize(text);
        if (seen.whyStarlog.has(key)) err(where, `whyStarlog repeats ${seen.whyStarlog.get(key)}`);
        else seen.whyStarlog.set(key, where);
      }
    }
  }
}

// ---- lean vs the public yes/no consensus ----
// go opposes no/lean-no and rethink opposes yes/lean-yes; a strong vote (share >= 0.9) that our lean
// does not follow (yes -> go, maybe -> wait, no -> rethink) needs a reason too. Either way the entry
// must say why in its leanNote.

const LEAN_OF = { yes: "go", maybe: "wait", no: "rethink" };
const STRONG_SHARE = 0.9;
let leanChecked = 0;
if (existsSync(consensusFile)) {
  const consensus = JSON.parse(readFileSync(consensusFile, "utf8"));
  for (const id of expected) {
    for (const side of SIDES) {
      const entry = cards[id]?.[side];
      const vote = consensus[id]?.[side];
      if (!entry || !vote) continue;
      leanChecked++;
      const label = String(vote.consensus).replace(/^lean-/, "");
      const opposes = (entry.lean === "go" && label === "no") || (entry.lean === "rethink" && label === "yes");
      const ignoresStrong = vote.consensus in LEAN_OF && vote.share >= STRONG_SHARE && entry.lean !== LEAN_OF[vote.consensus];
      if ((opposes || ignoresStrong) && !entry.leanNote) {
        err(`${id}/${side}`, `lean ${entry.lean} goes against the consensus ${vote.consensus} (${vote.share}); follow it or add a leanNote saying why`);
      }
    }
  }
} else {
  warn("consensus", `${consensusFile.slice(root.length + 1)} not found; lean check skipped`);
}

// ---- variety (soft) ----

const total = allAnswers.length;
function overused(label, keyOf) {
  const counts = new Map();
  for (const { answer } of allAnswers) {
    const key = keyOf(answer);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const limit = Math.max(3, Math.floor(total * ENDING_SHARE));
  const top = [...counts].sort((a, b) => b[1] - a[1]);
  for (const [key, n] of top) if (n > limit) warn("variety", `${label} "${key}" ends ${n}/${total} answers (limit ${limit})`);
  return top.slice(0, 8).map(([key, n]) => `${key} ${n}`).join(", ");
}
const topEndings = overused("ending", family);
const topWords = overused("last word", lastWord);
const banmal = allAnswers.filter(({ answer }) => family(answer).startsWith("반말")).length;

const field = (name) => Object.values(cards).flatMap((card) => SIDES.map((side) => card[side]?.[name] ?? ""));
const frame = field("why").filter((why) => why.includes("그림이라")).length;
if (frame > entries * 0.3) warn("variety", `"그림이라" frames ${frame}/${entries} why lines; vary the sentence shape`);
const writing = field("tip").filter((tip) => /적어|적고|써 보|써 두|써서|메모/.test(tip)).length;
if (writing > entries * 0.15) warn("variety", `${writing}/${entries} tips are writing tasks; vary the actions`);

// ---- report ----

console.log(`check-decision-db: ${entries} entries (${Object.keys(cards).length} cards), ${total} answers`);
console.log(`  lean: ${LEANS.map((lean) => `${lean} ${leanCount[lean]}`).join(", ")} (${leanChecked} checked against the yes/no consensus)`);
console.log(`  top endings: ${topEndings}`);
console.log(`  반말 lines: ${banmal}/${total}`);
console.log(`  top last words: ${topWords}`);
for (const w of warnings) console.log(`  warn ${w}`);
for (const e of errors) console.error(`  ERROR ${e}`);

if (errors.length || (strict && warnings.length)) {
  console.error(`check-decision-db: ${errors.length} errors, ${warnings.length} warnings`);
  process.exit(1);
}

if (!partial) {
  const runtime = Object.fromEntries(
    index.ids.map((id) => [
      id,
      Object.fromEntries(SIDES.map((side) => {
        const { lean, answers, why, whyStarlog } = cards[id][side];
        return [side, { lean, answers, why, ...(whyStarlog ? { whyStarlog } : {}) }];
      })),
    ]),
  );
  const json = JSON.stringify(runtime);
  writeFileSync(outFile, `${json}\n`);
  const raw = Buffer.byteLength(json);
  console.log(`  wrote ${outFile.slice(root.length + 1)} (${(raw / 1024).toFixed(1)} KB raw, ${(gzipSync(json).length / 1024).toFixed(1)} KB gzip)`);
}
console.log(`check-decision-db: ok (${warnings.length} warnings)`);
