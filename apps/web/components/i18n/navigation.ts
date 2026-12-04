"use client";

import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { hrefIn } from "@/lib/i18n/scope";
import { useLocale } from "./LocaleProvider";

type Router = ReturnType<typeof useRouter>;

/** useRouter() whose push, replace and prefetch keep the page's locale, through the English scope (lib/i18n/scope.ts hrefIn). */
export function useLocaleRouter(): Router {
  const router = useRouter();
  const locale = useLocale();
  return useMemo<Router>(
    () => ({
      ...router,
      push: (href, options) => router.push(hrefIn(locale, href), options),
      replace: (href, options) => router.replace(hrefIn(locale, href), options),
      prefetch: (href, options) => router.prefetch(hrefIn(locale, href), options),
    }),
    [router, locale],
  );
}
