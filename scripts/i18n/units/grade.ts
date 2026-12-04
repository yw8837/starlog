import { readFileSync } from "node:fs";
import ts from "typescript";
import SajuGradeHowPage from "@/app/(ko)/saju/grade/how/page";
import type { Unit } from "./index";
import { pageBlocks } from "./pageText";

/**
 * 사주 등급's copy (plan 2026-12-02 Stage T: "the grade 'how' page and grade templates"), Phase B (it gates `en` once the
 * grade card ships in English):
 * - `grade:<name>`: each top-level declaration of lib/sajuGrade.ts that has Korean (the nicknames, the card lines, the
 *   notices, the sentence templates of nextBrightLine, compareLine, the observations, the percentile and the boundary
 *   notice), its string and template literals one per line, `${…}` shown as {…}, fragments left out (koreanWords). Read
 *   from the source: the templates are code until 5.4 splits facts from wording.
 * - `grade:how.<anchor>`: /saju/grade/how as rendered today, its header and each section (the back link, button, notice
 *   repeated from GRADE_NOTICE and helplines below them are UI, not this page's copy), less the lines that only repeat
 *   template copy.
 *
 * English: no reading yet. The templates go to messages/en/grade.json (5.4) and the page to content/i18n/en/gradeHow.json
 * (5.5), whose keys and shape those tasks define; until then these units read as missing.
 */

const source = new URL("../../../apps/web/lib/sajuGrade.ts", import.meta.url);
const HANGUL = /[가-힣]/;
/**
 * Korean words outside {…}. A literal with one at most is a particle or particle choice ("이라", "이/가", "씩"), a counter
 * word ("다섯"), a data value ("연주", "상생", the "그해" gradeLine swaps in) or a year-name or pillar fragment
 * ("{year} {…}년의"): not a sentence a translator can render on its own, so not copy.
 */
const koreanWords = (text: string) => text.replace(/\{[^}]*\}/g, " ").split(/\s+/).filter((word) => HANGUL.test(word)).length;

function literalText(node: ts.Node, file: ts.SourceFile): string | undefined {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (!ts.isTemplateExpression(node)) return undefined;
  const spans = node.templateSpans.map((span) => {
    const expr = span.expression.getText(file);
    return `{${HANGUL.test(expr) || expr.length > 40 ? "…" : expr}}${span.literal.text}`;
  });
  return node.head.text + spans.join("");
}

function declarationName(statement: ts.Statement): string | undefined {
  if (ts.isFunctionDeclaration(statement)) return statement.name?.text;
  if (!ts.isVariableStatement(statement)) return undefined;
  const name = statement.declarationList.declarations[0]?.name;
  return name && ts.isIdentifier(name) ? name.text : undefined;
}

function templateUnits(): Unit[] {
  const file = ts.createSourceFile("sajuGrade.ts", readFileSync(source, "utf8"), ts.ScriptTarget.Latest, true);
  return file.statements.flatMap((statement): Unit[] => {
    const name = declarationName(statement);
    if (!name) return [];
    const texts: string[] = [];
    const visit = (node: ts.Node): void => {
      const text = literalText(node, file);
      if (text !== undefined && koreanWords(text) > 1) texts.push(text);
      ts.forEachChild(node, visit);
    };
    visit(statement);
    return texts.length ? [{ id: `grade:${name}`, kind: "grade", ko: texts.join("\n"), phase: "B", screen: "/saju/grade" }] : [];
  });
}

let units: Unit[] | undefined;

export function gradeUnits(): Unit[] {
  if (units) return units;
  const templates = templateUnits();
  // The how page repeats template copy (each grade's nickname and LINE): a page line made only of such texts is counted
  // once, in its template unit.
  const counted = templates.flatMap((unit) => unit.ko.split("\n")).filter((line) => !line.includes("{"));
  const own = (line: string) => HANGUL.test(counted.reduce((rest, text) => rest.split(text).join(""), line));
  units = [
    ...templates,
    ...pageBlocks(SajuGradeHowPage, "main")
      .filter((block) => block.tag === "header" || block.tag === "section")
      .map((block): Unit => ({ id: `grade:how.${block.anchor}`, kind: "grade", ko: block.text.split("\n").filter(own).join("\n"), phase: "B", screen: "/saju/grade/how" })),
  ];
  return units;
}
