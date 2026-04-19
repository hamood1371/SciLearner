import { useEffect } from "react";
import { animate } from "animejs";
import { playClick } from "@/lib/sounds";

function findInteractiveAncestor(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  let el: Element | null = target;
  let depth = 0;
  while (el && depth < 8) {
    if (el instanceof HTMLElement) {
      const tag = el.tagName.toLowerCase();
      if (
        tag === "button" || tag === "a" || tag === "select" ||
        tag === "input" || tag === "textarea"
      ) return el;
      if (el.getAttribute("contenteditable") === "true") return el;
      const role = el.getAttribute("role");
      if (
        role === "button" || role === "tab" || role === "option" ||
        role === "menuitem" || role === "checkbox" || role === "radio" ||
        role === "switch" || role === "combobox" || role === "listbox"
      ) return el;
      const classes = el.className || "";
      if (typeof classes === "string" && classes.includes("cursor-pointer")) return el;
      if (el.hasAttribute("data-interactive")) return el;
      const tabindex = el.getAttribute("tabindex");
      if (tabindex !== null && tabindex !== "-1") return el;
      if (tag === "label" && el.hasAttribute("for")) return el;
    }
    el = el.parentElement;
    depth++;
  }
  return null;
}

/**
 * Returns true if the element should be skipped by the global interaction
 * animator. This covers:
 *  - Radix floating portals (popper, select viewport, dropdowns …)
 *  - Radix Dialog content — animating e.g. a SelectTrigger inside a Dialog
 *    interferes with Radix's floating-UI portal-positioning code, causing
 *    an uncaught non-Error exception. Buttons inside dialogs are safe because
 *    they carry data-no-global-anim and manage their own animation.
 *  - Any element with role="combobox" (Radix SelectTrigger) — animating the
 *    trigger's scale while the popper is opening corrupts anchor measurement.
 */
function isInsideRadixPortal(el: HTMLElement): boolean {
  return !!(
    el.closest("[data-radix-popper-content-wrapper]") ||
    el.closest("[data-radix-select-viewport]") ||
    el.closest("[data-radix-dropdown-menu-content]") ||
    el.closest("[data-radix-context-menu-content]") ||
    el.closest("[data-radix-menubar-content]") ||
    el.closest("[data-radix-tooltip-content]") ||
    el.closest("[data-radix-popover-content]") ||
    el.closest("[data-radix-dialog-content]") ||
    el.getAttribute("role") === "combobox" ||
    el.closest('[role="combobox"]')
  );
}

function addRipple(el: HTMLElement, clientX: number, clientY: number) {
  const style = window.getComputedStyle(el);
  const pos = style.position;
  if (pos === "static") el.style.position = "relative";
  const overflow = style.overflow;
  const hasOverflow = overflow === "hidden" || overflow === "clip";

  const ripple = document.createElement("span");
  const rect = el.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height) * 2.0;
  Object.assign(ripple.style, {
    position: "absolute",
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: "50%",
    left: `${clientX - rect.left - size / 2}px`,
    top: `${clientY - rect.top - size / 2}px`,
    background: "rgba(255,255,255,0.30)",
    pointerEvents: "none",
    zIndex: "9999",
    overflow: "hidden",
  });
  el.appendChild(ripple);

  if (!hasOverflow) {
    ripple.style.clipPath = `inset(0 round ${style.borderRadius || "0px"})`;
  }

  try {
    const anim = animate(ripple, { scale: [0, 1.4], opacity: [0.5, 0], duration: 500, ease: "outQuart" });
    if (anim && typeof (anim as any).finished?.catch === "function") {
      (anim as any).finished.catch(() => {});
    }
  } catch {}
  setTimeout(() => {
    ripple.remove();
    if (pos === "static") el.style.position = "";
  }, 550);
}

export function GlobalInteractionsProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const handler = (e: PointerEvent) => {
      const el = findInteractiveAncestor(e.target);
      if (!el) return;

      const isDisabled = el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true";
      if (isDisabled) return;

      // Always play click sound
      playClick();

      // Skip animation for Button component (manages its own) and Radix portals (breaks positioning)
      if (el.hasAttribute("data-no-global-anim")) return;
      if (isInsideRadixPortal(el)) return;

      // Guard: skip if already mid-animation
      if (el.dataset.animating) return;
      el.dataset.animating = "1";

      const tag = el.tagName.toLowerCase();
      const isTextLike =
        tag === "input" || tag === "textarea" || el.getAttribute("contenteditable") === "true";

      if (isTextLike) {
        // Subtle pulse for text inputs
        try {
          const anim = animate(el, {
            scale: [1, 0.99, 1.01, 1],
            duration: 200,
            ease: "outQuart",
            onComplete: () => { delete el.dataset.animating; },
          });
          if (anim && typeof (anim as any).finished?.catch === "function") {
            (anim as any).finished.catch(() => { delete el.dataset.animating; });
          }
        } catch { delete el.dataset.animating; }
      } else {
        addRipple(el, e.clientX, e.clientY);
        try {
          const anim = animate(el, {
            scale: [1, 0.96, 1.04, 1],
            duration: 320,
            ease: "outQuart",
            onComplete: () => { delete el.dataset.animating; },
          });
          if (anim && typeof (anim as any).finished?.catch === "function") {
            (anim as any).finished.catch(() => { delete el.dataset.animating; });
          }
        } catch { delete el.dataset.animating; }
      }
    };

    document.addEventListener("pointerdown", handler, { capture: true, passive: true });
    return () => document.removeEventListener("pointerdown", handler, { capture: true });
  }, []);

  return <>{children}</>;
}
