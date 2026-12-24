"use client";

import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import s from "./landing.module.css";

function subscribe(onChange: () => void) {
  window.addEventListener("scroll", onChange, { passive: true });
  window.addEventListener("resize", onChange);
  return () => {
    window.removeEventListener("scroll", onChange);
    window.removeEventListener("resize", onChange);
  };
}

/**
 * The sample's start, pinned to the bottom of the screen (실행안 D5) once the first screen is scrolled past, until the
 * sample's own last box (`until`, an element id) comes into view: the two buttons are never on screen together, and the
 * footer after that box is never covered. The server's HTML holds nothing.
 */
export function SamplePin({ href, label, until }: { href: string; label: string; until: string }) {
  const shown = useSyncExternalStore(
    subscribe,
    () => window.scrollY > window.innerHeight && (document.getElementById(until)?.getBoundingClientRect().top ?? 0) >= window.innerHeight,
    () => false,
  );
  return shown ? (
    <aside className={s.pin} aria-label={label}>
      <div className={s.pinInner}>
        <Button href={href} block trailing="→">
          {label}
        </Button>
      </div>
    </aside>
  ) : null;
}
