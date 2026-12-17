"use client";
import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { TAB_ORDER } from "./bottom-nav";

const LOCK_PX = 12;          // ab hier entscheidet sich: waagerecht oder senkrecht
const TRIGGER_PX = 72;       // so weit wischen, dann wird navigiert
const FLICK_SPEED = 0.55;    // px/ms – schneller Wisch reicht auch kürzer
const FLICK_MIN_PX = 36;
const EDGE_PX = 22;          // Browser-eigene Zurück-Geste am Rand nicht doppeln

/** Darf an dieser Stelle gewischt werden? Nicht in Eingaben, Dialogen oder Elementen, die selbst waagerecht scrollen. */
function swipeAllowed(target: EventTarget | null) {
  if (document.querySelector("[role=dialog]")) return false;
  let el = target instanceof Element ? target : null;
  while (el && el !== document.body) {
    if (el.matches("input, textarea, select, [contenteditable=true], [data-no-swipe], [role=slider]")) return false;
    if (el.scrollWidth > el.clientWidth + 2) {
      const ox = getComputedStyle(el).overflowX;
      if (ox === "auto" || ox === "scroll") return false;
    }
    el = el.parentElement;
  }
  return true;
}

/**
 * Wischgesten wie in einer nativen App:
 * - Hauptseiten der unteren Leiste: links/rechts wischen wechselt zum Nachbar-Tab
 * - Unterseiten: nach rechts wischen geht zurück
 * Die Seite folgt dem Finger leicht, ein Pfeil zeigt, was passiert.
 */
export function SwipeNav() {
  const router = useRouter();
  const path = usePathname();
  const pathRef = useRef(path);
  const hint = useRef<HTMLDivElement>(null);
  const hintLeft = useRef<SVGSVGElement>(null);
  const hintRight = useRef<SVGSVGElement>(null);
  useEffect(() => { pathRef.current = path; }, [path]);

  // Vorab laden, damit der Wechsel per Geste genauso sofort ist wie per Tipp
  useEffect(() => { TAB_ORDER.forEach((t) => router.prefetch(t)); }, [router]);

  useEffect(() => {
    // iOS ignoriert „user-scalable=no“ – Pinch-Zoom hier unterbinden
    const noPinch = (e: Event) => e.preventDefault();
    document.addEventListener("gesturestart", noPinch);

    const standalone = window.matchMedia("(display-mode: standalone)").matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("reduce-motion");

    let x0 = 0, y0 = 0, t0 = 0, dx = 0;
    let state: "idle" | "pending" | "track" | "off" = "idle";
    const main = () => document.getElementById("inhalt");

    const target = (dir: 1 | -1): string | "back" | null => {
      const p = pathRef.current;
      const i = TAB_ORDER.indexOf(p);
      if (i >= 0) return TAB_ORDER[i + dir] ?? null; // dir 1 = nach links gewischt = nächster Tab
      return dir === -1 ? "back" : null;
    };

    const paint = (offset: number, dir: 1 | -1 | 0) => {
      const m = main();
      if (m && !reduce) m.style.transform = offset ? `translate3d(${offset}px,0,0)` : "";
      const h = hint.current;
      if (!h) return;
      const progress = Math.min(1, Math.abs(dx) / TRIGGER_PX);
      h.style.opacity = dir ? String(progress) : "0";
      h.style.justifyContent = dir === -1 ? "flex-start" : "flex-end";
      h.dataset.ready = progress >= 1 ? "1" : "0";
      if (hintLeft.current) hintLeft.current.style.display = dir === -1 ? "block" : "none";
      if (hintRight.current) hintRight.current.style.display = dir === 1 ? "block" : "none";
    };

    const reset = (animate: boolean) => {
      const m = main();
      if (m) {
        m.style.transition = animate && !reduce ? "transform 220ms cubic-bezier(.2,.8,.2,1)" : "";
        m.style.transform = "";
        if (animate) setTimeout(() => { if (m) m.style.transition = ""; }, 240);
      }
      dx = 0;
      paint(0, 0);
    };

    const start = (e: TouchEvent) => {
      if (e.touches.length !== 1) { state = "off"; return; }
      const t = e.touches[0];
      // Im Browser (nicht als installierte App) gehört der Rand der eingebauten Zurück-Geste
      if (!standalone && (t.clientX < EDGE_PX || t.clientX > window.innerWidth - EDGE_PX)) { state = "off"; return; }
      if (!swipeAllowed(e.target)) { state = "off"; return; }
      x0 = t.clientX; y0 = t.clientY; t0 = performance.now(); dx = 0;
      state = "pending";
    };

    const move = (e: TouchEvent) => {
      if (state === "off" || state === "idle") return;
      const t = e.touches[0];
      const ddx = t.clientX - x0, ddy = t.clientY - y0;
      if (state === "pending") {
        if (Math.abs(ddx) < LOCK_PX && Math.abs(ddy) < LOCK_PX) return;
        // Nur klar waagerechte Bewegungen; senkrechtes Scrollen bleibt unberührt
        if (Math.abs(ddx) < Math.abs(ddy) * 1.6) { state = "off"; return; }
        state = "track";
      }
      dx = ddx;
      const dir: 1 | -1 = dx < 0 ? 1 : -1;
      if (!target(dir)) { paint(dx * 0.12, 0); return; } // kein Ziel: nur leichter Gummiband-Effekt
      paint(Math.max(-140, Math.min(140, dx * 0.4)), dir);
    };

    const end = () => {
      if (state !== "track") { state = "idle"; return; }
      state = "idle";
      const speed = Math.abs(dx) / Math.max(1, performance.now() - t0);
      const dir: 1 | -1 = dx < 0 ? 1 : -1;
      const go = Math.abs(dx) >= TRIGGER_PX || (speed >= FLICK_SPEED && Math.abs(dx) >= FLICK_MIN_PX);
      const dest = go ? target(dir) : null;
      reset(true);
      if (!dest) return;
      if (navigator.vibrate) navigator.vibrate(8);
      if (dest === "back") {
        if (window.history.length > 1) router.back();
        else router.push(pathRef.current.split("/").slice(0, -1).join("/") || "/uebersicht");
      } else router.push(dest);
    };

    document.addEventListener("touchstart", start, { passive: true });
    document.addEventListener("touchmove", move, { passive: true });
    document.addEventListener("touchend", end, { passive: true });
    const cancel = () => { state = "idle"; reset(true); };
    document.addEventListener("touchcancel", cancel, { passive: true });
    return () => {
      document.removeEventListener("gesturestart", noPinch);
      document.removeEventListener("touchstart", start);
      document.removeEventListener("touchmove", move);
      document.removeEventListener("touchend", end);
      document.removeEventListener("touchcancel", cancel);
    };
  }, [router]);

  return (
    <div ref={hint} aria-hidden className="pointer-events-none fixed inset-x-0 top-1/2 z-50 flex -translate-y-1/2 px-3 opacity-0 transition-opacity duration-100 lg:hidden">
      <span className="glass-pop grid size-11 place-items-center rounded-full text-primary shadow-pop">
        <ChevronLeft ref={hintLeft} className="size-5" style={{ display: "none" }} />
        <ChevronRight ref={hintRight} className="size-5" style={{ display: "none" }} />
      </span>
    </div>
  );
}
