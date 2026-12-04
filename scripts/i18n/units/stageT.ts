// Setup file of the i18n jobs (vitest.i18n.config.ts: count, status, ledger, review): adds the Stage T kinds whose
// sources are heavy to units/index.ts, so the default suite never loads them (see addSources).
import { gradeUnits } from "./grade";
import { addSources, englishKind } from "./index";
import { legalUnits } from "./legal";

addSources({ grade: englishKind(gradeUnits), legal: englishKind(legalUnits) });
