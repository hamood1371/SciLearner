import { useEffect, useRef } from "react";
import { animate, stagger } from "animejs";

export function useStaggerIn(
  selector: string = "[data-stagger]",
  deps: unknown[] = [],
  options: { delay?: number; duration?: number; yOffset?: number } = {}
) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const els = container.querySelectorAll<HTMLElement>(selector);
    if (!els.length) return;

    // Reset initial state to hidden
    els.forEach(el => {
      el.style.opacity = "0";
      el.style.transform = "translateY(18px)";
    });

    const timeout = setTimeout(() => {
      try {
        const anim = animate(Array.from(els), {
          opacity: [0, 1],
          translateY: [options.yOffset ?? 18, 0],
          duration: options.duration ?? 420,
          ease: "outQuart",
          delay: stagger(options.delay ?? 70),
        });
        if (anim && typeof (anim as any).finished?.catch === "function") {
          (anim as any).finished.catch(() => {});
        }
      } catch {}
    }, 30);

    return () => clearTimeout(timeout);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return containerRef;
}
