"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

let pluginsRegistered = false;

export function ensureGsapPlugins(): void {
  if (!pluginsRegistered && typeof window !== "undefined") {
    gsap.registerPlugin(ScrollTrigger);
    pluginsRegistered = true;
  }
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Page-scoped GSAP lifecycle hook (reverts all timelines/ScrollTriggers on unmount).
 * Runs hero intro (`[data-intro]`), scroll reveals (`[data-reveal]`), and idle seal clock (`[data-seal-ring]`).
 */
export function usePageMotion(deps: unknown[] = []): React.RefObject<HTMLDivElement | null> {
  const scopeRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    ensureGsapPlugins();
    const root = scopeRef.current;
    if (!root) return;

    const reduced = prefersReducedMotion();
    if (reduced) {
      return;
    }

    const ctx = gsap.context(() => {
      const intros = gsap.utils.toArray<HTMLElement>("[data-intro]", root);
      if (intros.length > 0) {
        gsap.fromTo(
          intros,
          { y: 18, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.72,
            stagger: 0.06,
            ease: "expo.out",
            clearProps: "transform,opacity",
          },
        );
      }

      const reveals = gsap.utils.toArray<HTMLElement>("[data-reveal]", root);
      reveals.forEach((el) => {
        gsap.fromTo(
          el,
          { y: 20, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.65,
            ease: "expo.out",
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: el,
              start: "top 90%",
              once: true,
            },
          },
        );
      });

      const sealRings = gsap.utils.toArray<HTMLElement>("[data-seal-ring]", root);
      if (sealRings.length > 0) {
        const tick = () => {
          sealRings.forEach((ring) => {
            const rect = ring.getBoundingClientRect();
            if (rect.bottom >= 0 && rect.top <= window.innerHeight) {
              const current = Number(gsap.getProperty(ring, "rotation")) || 0;
              gsap.set(ring, { rotation: (current + 0.08) % 360 });
            }
          });
        };
        gsap.ticker.add(tick);
        return () => {
          gsap.ticker.remove(tick);
        };
      }
    }, root);

    return () => {
      ctx.revert();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return scopeRef;
}
