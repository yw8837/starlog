"use client";

import NextLink from "next/link";
import type { ComponentPropsWithRef } from "react";
import { hrefIn } from "@/lib/i18n/scope";
import { useLocale } from "./LocaleProvider";

/**
 * next/link with the page's locale prefix (spec §4.2), through the English scope (lib/i18n/scope.ts hrefIn: a page
 * outside it throws in dev and tests). Task 21's codemod points every `import Link from "next/link"` here; Korean hrefs
 * come out unchanged.
 */
export default function LocaleLink({ href, ...rest }: ComponentPropsWithRef<typeof NextLink>) {
  const locale = useLocale();
  const localized =
    typeof href === "string"
      ? hrefIn(locale, href)
      : href.pathname
        ? { ...href, pathname: hrefIn(locale, href.pathname) }
        : href;
  return <NextLink href={localized} {...rest} />;
}
