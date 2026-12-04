import { notFound } from "next/navigation";
import { assertEnglishRouted } from "@/lib/i18n/enRouted";

/**
 * Any /en/… path no English page has (plan 2026-12-02 R8): the English 404 of ../not-found.tsx, so a feature outside
 * the English scope is unreachable by URL as well as by link. Without this page such a path would match no route and get
 * the Korean 404 of app/global-not-found.tsx. The guard first, like every page here.
 */
export default function EnOutsideScope(): never {
  assertEnglishRouted();
  notFound();
}
