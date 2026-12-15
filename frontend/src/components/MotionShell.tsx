"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import gsap from "gsap";
import Lenis from "lenis";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ensureGsapPlugins, prefersReducedMotion } from "@/lib/motion";

export function MotionShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  useEffect(() => {
    ensureGsapPlugins();
    if (prefersReducedMotion()) {
      return;
    }

    const lenis = new Lenis({
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });

    lenis.on("scroll", ScrollTrigger.update);

    const onTick = (time: number) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(onTick);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(onTick);
      lenis.destroy();
    };
  }, []);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const sheet = document.querySelector<HTMLElement>("[data-route-sheet]");
    if (!sheet) return;
    gsap.fromTo(
      sheet,
      { opacity: 0.72, y: 10 },
      { opacity: 1, y: 0, duration: 0.45, ease: "expo.out", clearProps: "transform,opacity" },
    );
  }, [pathname]);

  return (
    <div className="route-sheet" data-route-sheet>
      {children}
    </div>
  );
}
