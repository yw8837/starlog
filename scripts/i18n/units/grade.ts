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
 *   notice), its string and template literals one per line, `${…}` shown as {…}. Read from the source: the templates are
 *   code until 5.4 splits facts from wording.
 * - `grade:how.<anchor>`: /saju/grade/how as rendered today, its header and each section (the back link, button, notice
 *   repeated from GRADE_NOTICE and helplines below them are UI, not this page's copy).
 *
 * English: no reading yet. The templates go to messages/en/grade.json (5.4) and the page to content/i18n/en/gradeHow.json
 * (5.5), whose keys and shape those tasks define; until then these units read as missing.
 */

const source = new URL("../../../apps/web/lib/sajuGrade.ts", import.meta.url);
const HANGUL = /[가-힣]/;
/** The particle choices handed to particle() ("이/가"): Korean grammar, not copy. */
const PARTICLE = /^[가-힣]{1,2}\/[가-힣]{1,2}$/;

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
      if (text !== undefined && HANGUL.test(text) && !PARTICLE.test(text)) texts.push(text);
      ts.forEachChild(node, visit);
    };
    visit(statement);
    return texts.length ? [{ id: `grade:${name}`, kind: "grade", ko: texts.join("\n"), phase: "B", screen: "/saju/grade" }] : [];
  });
}

let units: Unit[] | undefined;

export function gradeUnits(): Unit[] {
  units ??= [
    ...templateUnits(),
    ...pageBlocks(SajuGradeHowPage, "main")
      .filter((block) => block.tag === "header" || block.tag === "section")
      .map((block): Unit => ({ id: `grade:how.${block.anchor}`, kind: "grade", ko: block.text, phase: "B", screen: "/saju/grade/how" })),
  ];
  return units;
}
