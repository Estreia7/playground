"use client";

import { useEffect, useRef } from "react";

/* What every window that covers the page has in common.

   The page behind is held still by a count of open windows, not by each one
   remembering what it found: two that close together would otherwise put back
   each other's "hidden" and leave the page stuck. */

let locks = 0;
let before = "";

/** Holds the page still while the component is on screen. */
export function useScrollLock() {
  useEffect(() => {
    if (locks++ === 0) {
      before = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    return () => {
      if (--locks === 0) document.body.style.overflow = before;
    };
  }, []);
}

/** Open windows, the one on top last: only that one answers the keyboard. */
const open: object[] = [];

const FOCUSABLE =
  'button:not([disabled]):not([tabindex="-1"]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]';

/** A modal window: the page held still, Escape closes, Tab stays inside, and
    focus goes in when it opens and back where it was when it closes. */
export function useModal(panel: React.RefObject<HTMLElement | null>, onClose: () => void) {
  useScrollLock();
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  // Read while rendering, before an autoFocus inside the window moves focus.
  const opener = useRef(typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null));

  useEffect(() => {
    const me = {};
    const back = opener.current;
    open.push(me);
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (open.at(-1) !== me) return;
      if (e.key === "Escape") {
        // Closing this one must not let the same key reach the one below.
        e.stopImmediatePropagation();
        close.current();
        return;
      }
      if (e.key !== "Tab" || !panel.current) return;
      const all = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (all.length === 0) return;
      const at = document.activeElement;
      const [first, last] = [all[0], all[all.length - 1]];
      if (e.shiftKey && (at === first || at === panel.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && at === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      open.splice(open.indexOf(me), 1);
      back?.focus?.({ preventScroll: true });
    };
  }, [panel]);
}
