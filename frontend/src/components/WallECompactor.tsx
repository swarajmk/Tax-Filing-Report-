"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import gsap from "gsap";
import { RotateCcw, Sparkles, Trash2 } from "lucide-react";
import { prefersReducedMotion } from "@/lib/motion";
import {
  playCrushSound,
  playEveSwoopSound,
  playHalChirpSound,
  playHandClinkSound,
  playRestoreChime,
  playWallEVoice,
} from "@/lib/robotAudio";

export interface StagedTrashCube {
  itemId: number;
  label: string;
  amountText: string;
  originRect?: { left: number; top: number; width: number; height: number } | null;
}

export interface WallECompactorHandle {
  collectAndCrushRow: (payload: StagedTrashCube) => Promise<void>;
}

interface WallECompactorProps {
  pendingCubes: StagedTrashCube[];
  onRestore: (itemIds: number[]) => void;
  onConfirmDelete: (itemIds: number[]) => Promise<void>;
}

/** Movie-accurate dense brown compacted scrap-trash cube with 3D bevel & metallic debris texture. */
function BrownTrashCube({ variant = 0, className = "" }: { variant?: number; className?: string }) {
  const tintShift = variant % 3;
  const frontTop = tintShift === 0 ? "#8B6242" : tintShift === 1 ? "#7D5639" : "#966B47";
  const frontBot = tintShift === 0 ? "#3E2617" : tintShift === 1 ? "#352014" : "#472C1A";

  return (
    <div className={`walle-cube-item ${className}`.trim()} aria-hidden="true">
      <svg viewBox="0 0 40 40" className="walle-cube-svg">
        <defs>
          <linearGradient id={`cubeFront-${variant}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={frontTop} />
            <stop offset="55%" stopColor="#5C3C26" />
            <stop offset="100%" stopColor={frontBot} />
          </linearGradient>
          <linearGradient id={`cubeTop-${variant}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#BA8F68" />
            <stop offset="100%" stopColor="#7C5638" />
          </linearGradient>
        </defs>

        {/* Top 3D beveled edge */}
        <polygon points="4,6 10,2 38,2 34,6" fill={`url(#cubeTop-${variant})`} stroke="#2B190E" strokeWidth="1" />
        {/* Right 3D shadowed face */}
        <polygon points="34,6 38,2 38,34 34,38" fill="#321E12" stroke="#24140B" strokeWidth="1" />
        {/* Main Front Compacted Scrap Face */}
        <rect x="4" y="6" width="30" height="32" rx="1.5" fill={`url(#cubeFront-${variant})`} stroke="#24140B" strokeWidth="1.2" />

        {/* Dense crushed cardboard, rust plates & metallic tin glints */}
        <rect x="6" y="8" width="11" height="6" rx="1" fill="#A67B55" opacity="0.72" />
        <rect x="19" y="9" width="13" height="5" rx="1" fill="#3B2315" opacity="0.82" />
        <rect x="7" y="16" width="8" height="7" rx="1" fill="#462A19" opacity="0.8" />
        <rect x="16" y="15" width="10" height="6" rx="1" fill="#C49A74" opacity="0.58" />
        <rect x="27" y="16" width="5" height="9" rx="1" fill="#9E6235" opacity="0.78" />
        <rect x="6" y="25" width="13" height="5" rx="1" fill="#8C5328" opacity="0.76" />
        <rect x="20" y="23" width="11" height="6" rx="1" fill="#2E1B10" opacity="0.84" />
        <rect x="7" y="31" width="9" height="5" rx="1" fill="#B58A63" opacity="0.55" />
        <rect x="18" y="31" width="13" height="5" rx="1" fill="#633D24" opacity="0.88" />

        {/* Crushed metallic scrap highlights & dark press seams */}
        <path d="M 6 14 L 33 15 M 5 23 L 33 22 M 6 30 L 32 31" stroke="#211209" strokeWidth="1.1" opacity="0.75" />
        <path d="M 15 7 L 14 36 M 25 8 L 26 36" stroke="#26150B" strokeWidth="0.95" opacity="0.6" />
        <rect x="10" y="18" width="4" height="2" rx="0.5" fill="#D9CFC5" opacity="0.75" />
        <rect x="23" y="11" width="5" height="1.8" rx="0.5" fill="#CFC4B8" opacity="0.65" />
        <rect x="21" y="27" width="4" height="2" rx="0.5" fill="#E3B374" opacity="0.7" />
      </svg>
    </div>
  );
}

/**
 * Cute textured miniature WALL-E (bottom-left) + Hal the cockroach + EVE swoop-in deleter:
 * - Idle: super-responsive expressive puppy-dog binocular eyes & head tracking cursor + soft blinks.
 * - Click: says "Wall-E!", waves right hand cleanly from shoulder/wrist, then his hand falls off
 *   onto the ground and snaps back on! When holding NO deleted file, Hal the cockroach pops out,
 *   scurries randomly around the screen, and exits off-screen.
 * - Delete: WALL-E drives from bottom-left to the target row, crushes it into a cube, brings it
 *   back to bottom-left, and keeps it beside him.
 * - Hover WALL-E or cube while holding trash: asks "Do you really want to delete it?"
 *   - "No, put it back": restores the row to the table.
 *   - "Yes, delete it": EVE swoops in, picks up the cube, and flies away.
 */
export const WallECompactor = forwardRef<WallECompactorHandle, WallECompactorProps>(
  function WallECompactor({ pendingCubes, onRestore, onConfirmDelete }, ref) {
    const dockRef = useRef<HTMLDivElement | null>(null);
    const moverRef = useRef<HTMLDivElement | null>(null);
    const headRef = useRef<SVGGElement | null>(null);
    const leftPupilRef = useRef<SVGGElement | null>(null);
    const rightPupilRef = useRef<SVGGElement | null>(null);
    const leftBlinkRef = useRef<SVGRectElement | null>(null);
    const rightBlinkRef = useRef<SVGRectElement | null>(null);
    const rightArmUpperRef = useRef<SVGGElement | null>(null);
    const rightHandRef = useRef<SVGGElement | null>(null);
    const leftArmRef = useRef<SVGGElement | null>(null);
    const bodyRef = useRef<SVGGElement | null>(null);
    const hatchRef = useRef<SVGGElement | null>(null);
    const treadsRef = useRef<SVGGElement | null>(null);
    const sparksRef = useRef<SVGGElement | null>(null);
    const carriedCubeRef = useRef<HTMLDivElement | null>(null);
    const grabbedStripRef = useRef<HTMLDivElement | null>(null);
    const eveRef = useRef<HTMLDivElement | null>(null);
    const eveBeamRef = useRef<HTMLDivElement | null>(null);
    const eveCarriedCubeRef = useRef<HTMLDivElement | null>(null);
    const stackWrapRef = useRef<HTMLDivElement | null>(null);
    const halRef = useRef<HTMLDivElement | null>(null);
    const busyRef = useRef(false);
    const halRunningRef = useRef(false);

    const [grabbedRow, setGrabbedRow] = useState<StagedTrashCube | null>(null);
    const [carryingCube, setCarryingCube] = useState(false);
    const [showWaveSpeech, setShowWaveSpeech] = useState(false);
    const [hoverConfirmOpen, setHoverConfirmOpen] = useState(false);
    const [eveActive, setEveActive] = useState(false);
    const [eveCarryingCube, setEveCarryingCube] = useState(false);
    const [halActive, setHalActive] = useState(false);
    const [confirming, setConfirming] = useState(false);

    const hoverCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Responsive eye & head tracking via GSAP quickTo (single clock)
    useEffect(() => {
      if (prefersReducedMotion()) return;
      if (!headRef.current || !leftPupilRef.current || !rightPupilRef.current) return;

      const headRot = gsap.quickTo(headRef.current, "rotation", { duration: 0.18, ease: "power2.out" });
      const headX = gsap.quickTo(headRef.current, "x", { duration: 0.18, ease: "power2.out" });
      const headY = gsap.quickTo(headRef.current, "y", { duration: 0.18, ease: "power2.out" });
      const lpX = gsap.quickTo(leftPupilRef.current, "x", { duration: 0.11, ease: "power2.out" });
      const lpY = gsap.quickTo(leftPupilRef.current, "y", { duration: 0.11, ease: "power2.out" });
      const rpX = gsap.quickTo(rightPupilRef.current, "x", { duration: 0.11, ease: "power2.out" });
      const rpY = gsap.quickTo(rightPupilRef.current, "y", { duration: 0.11, ease: "power2.out" });

      const onPointerMove = (e: PointerEvent) => {
        if (busyRef.current || !moverRef.current) return;
        const rect = moverRef.current.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.28;
        const dx = e.clientX - cx;
        const dy = e.clientY - cy;
        const dist = Math.hypot(dx, dy) || 1;
        // Tighter sensitivity radius (260px) so eyes respond eagerly to small pointer moves
        const clamped = Math.min(dist, 260) / 260;
        const nx = (dx / dist) * clamped;
        const ny = (dy / dist) * clamped;

        lpX(nx * 5.6);
        lpY(ny * 4.2);
        rpX(nx * 5.6);
        rpY(ny * 4.2);
        headX(nx * 3.2);
        headY(ny * 2.4);
        headRot(nx * 13);
      };

      window.addEventListener("pointermove", onPointerMove, { passive: true });
      return () => window.removeEventListener("pointermove", onPointerMove);
    }, []);

    // Cute periodic blinking eyelids
    useEffect(() => {
      if (prefersReducedMotion()) return;
      const blink = () => {
        if (!leftBlinkRef.current || !rightBlinkRef.current) return;
        gsap
          .timeline()
          .to([leftBlinkRef.current, rightBlinkRef.current], {
            scaleY: 1,
            duration: 0.08,
            ease: "power2.in",
          })
          .to([leftBlinkRef.current, rightBlinkRef.current], {
            scaleY: 0,
            duration: 0.11,
            ease: "power2.out",
          });
      };

      const interval = setInterval(() => {
        if (!busyRef.current) blink();
      }, 4200);
      return () => clearInterval(interval);
    }, []);

    function openHoverPrompt() {
      if (hoverCloseTimerRef.current) {
        clearTimeout(hoverCloseTimerRef.current);
        hoverCloseTimerRef.current = null;
      }
      if (pendingCubes.length > 0 && !busyRef.current && !eveActive) {
        setHoverConfirmOpen(true);
      }
    }

    function scheduleCloseHoverPrompt() {
      if (hoverCloseTimerRef.current) clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = setTimeout(() => {
        setHoverConfirmOpen(false);
      }, 220);
    }

    function spawnHalCockroach() {
      if (halRunningRef.current || prefersReducedMotion() || !moverRef.current) return;
      halRunningRef.current = true;
      setHalActive(true);
      playHalChirpSound();

      const homeRect = moverRef.current.getBoundingClientRect();
      const startX = homeRect.left + homeRect.width * 0.56;
      const startY = homeRect.top + homeRect.height * 0.54;

      requestAnimationFrame(() => {
        const hal = halRef.current;
        if (!hal) {
          halRunningRef.current = false;
          setHalActive(false);
          return;
        }

        const vw = window.innerWidth;
        const vh = window.innerHeight;

        // Build 3-4 playful random interior waypoints + a random off-screen exit edge
        const waypoints: Array<{ x: number; y: number; pause?: number }> = [];
        const numInterior = 3 + Math.floor(Math.random() * 2);
        for (let i = 0; i < numInterior; i++) {
          waypoints.push({
            x: Math.round(90 + Math.random() * Math.max(200, vw - 180)),
            y: Math.round(110 + Math.random() * Math.max(180, vh - 220)),
            pause: i === 1 ? 0.28 : 0.06,
          });
        }

        // Random exit edge (0=right, 1=top, 2=left, 3=bottom)
        const edge = Math.floor(Math.random() * 4);
        let exitX = vw + 70;
        let exitY = vh * 0.5;
        if (edge === 0) {
          exitX = vw + 70;
          exitY = 80 + Math.random() * (vh - 160);
        } else if (edge === 1) {
          exitX = 80 + Math.random() * (vw - 160);
          exitY = -70;
        } else if (edge === 2) {
          exitX = -70;
          exitY = 80 + Math.random() * (vh - 160);
        } else {
          exitX = 80 + Math.random() * (vw - 160);
          exitY = vh + 70;
        }
        waypoints.push({ x: exitX, y: exitY });

        gsap.set(hal, {
          x: startX,
          y: startY,
          scale: 0.25,
          opacity: 0,
          rotation: -35,
        });

        const tl = gsap.timeline({
          onComplete: () => {
            halRunningRef.current = false;
            setHalActive(false);
          },
        });

        // Pop out of WALL-E's chest panel!
        tl.to(hal, {
          x: startX + 32,
          y: startY - 26,
          scale: 1,
          opacity: 1,
          duration: 0.26,
          ease: "back.out(2)",
        });

        let curX = startX + 32;
        let curY = startY - 26;

        for (const wp of waypoints) {
          const dx = wp.x - curX;
          const dy = wp.y - curY;
          const dist = Math.hypot(dx, dy);
          const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
          const dur = Math.max(0.32, Math.min(0.85, dist / 520));

          tl.to(hal, { rotation: angleDeg, duration: 0.1, ease: "power1.out" }).to(hal, {
            x: wp.x,
            y: wp.y,
            duration: dur,
            ease: "sine.inOut",
          });

          if (wp.pause && wp.pause > 0.1) {
            // Brief cute antennae wiggle pause mid-screen
            tl.to(hal, { rotation: angleDeg + 14, duration: 0.08 })
              .to(hal, { rotation: angleDeg - 14, duration: 0.08 })
              .to(hal, { rotation: angleDeg, duration: 0.08 });
          }

          curX = wp.x;
          curY = wp.y;
        }
      });
    }

    function handleWaveClick() {
      if (busyRef.current) return;
      playWallEVoice();

      // Spawn Hal the cockroach ONLY when there is no deleted file/cube with WALL-E
      if (pendingCubes.length === 0) {
        spawnHalCockroach();
      }

      if (prefersReducedMotion()) {
        setShowWaveSpeech(true);
        setTimeout(() => setShowWaveSpeech(false), 950);
        return;
      }

      if (!rightArmUpperRef.current || !rightHandRef.current || !headRef.current) return;
      busyRef.current = true;
      setShowWaveSpeech(true);

      const arm = rightArmUpperRef.current;
      const hand = rightHandRef.current;
      const head = headRef.current;

      const tl = gsap.timeline({
        onComplete: () => {
          busyRef.current = false;
          setTimeout(() => setShowWaveSpeech(false), 200);
        },
      });

      // 1. Lift right arm cleanly from exact SVG shoulder socket & wave hand warmly 3 times!
      tl.to(head, { rotation: -10, y: -3, duration: 0.18, ease: "power2.out" }, 0)
        .to(arm, { rotation: -56, svgOrigin: "102 74", duration: 0.22, ease: "back.out(1.6)" }, 0)
        .to(hand, { rotation: -26, svgOrigin: "120 74", duration: 0.13, ease: "sine.inOut" })
        .to(hand, { rotation: 24, svgOrigin: "120 74", duration: 0.14, ease: "sine.inOut" })
        .to(hand, { rotation: -26, svgOrigin: "120 74", duration: 0.14, ease: "sine.inOut" })
        .to(hand, { rotation: 24, svgOrigin: "120 74", duration: 0.14, ease: "sine.inOut" })
        .to(hand, { rotation: -16, svgOrigin: "120 74", duration: 0.12, ease: "sine.inOut" })

        // 2. Uh-oh! Right after waving, the clamp hand pops loose and falls off onto the ground!
        .to(arm, { rotation: -12, svgOrigin: "102 74", duration: 0.16, ease: "power2.in" })
        .call(() => playHandClinkSound())
        .to(
          hand,
          {
            x: 10,
            y: 44,
            rotation: 122,
            duration: 0.44,
            ease: "bounce.out",
          },
          "-=0.05",
        )
        // WALL-E looks down in adorable surprise at his fallen hand
        .to(head, { rotation: 16, y: 4, duration: 0.22, ease: "power2.out" }, "-=0.25")
        .to(
          [leftPupilRef.current, rightPupilRef.current],
          { x: 4, y: 4, duration: 0.18 },
          "-=0.22",
        )

        // 3. Brief comic beat, then hand pops back on & arm settles smoothly
        .to(
          hand,
          {
            x: 0,
            y: 0,
            rotation: 0,
            duration: 0.34,
            delay: 0.48,
            ease: "back.out(1.9)",
          },
        )
        .to(arm, { rotation: 0, svgOrigin: "102 74", duration: 0.24, ease: "power2.out" }, "-=0.22")
        .to(head, { rotation: 0, y: 0, duration: 0.26, ease: "power2.out" }, "-=0.2")
        .to(
          [leftPupilRef.current, rightPupilRef.current],
          { x: 0, y: 0, duration: 0.2 },
          "-=0.2",
        );
    }

    useImperativeHandle(ref, () => ({
      collectAndCrushRow(payload: StagedTrashCube): Promise<void> {
        if (prefersReducedMotion()) {
          return Promise.resolve();
        }
        return new Promise<void>((resolve) => {
          busyRef.current = true;
          setHoverConfirmOpen(false);
          setGrabbedRow(payload);
          setCarryingCube(false);

          requestAnimationFrame(() => {
            const mover = moverRef.current;
            const strip = grabbedStripRef.current;
            const body = bodyRef.current;
            const hatch = hatchRef.current;
            const leftArm = leftArmRef.current;
            const rightArm = rightArmUpperRef.current;
            const head = headRef.current;
            const treads = treadsRef.current;
            const sparks = sparksRef.current;

            if (!mover || !body || !hatch || !leftArm || !rightArm || !head) {
              setGrabbedRow(null);
              busyRef.current = false;
              resolve();
              return;
            }

            const homeRect = mover.getBoundingClientRect();
            const rawTargetX = payload.originRect
              ? Math.min(
                  window.innerWidth - 150,
                  Math.max(40, payload.originRect.left + Math.min(payload.originRect.width * 0.45, 280)),
                )
              : window.innerWidth * 0.45;
            const rawTargetY = payload.originRect
              ? Math.min(window.innerHeight - 130, Math.max(90, payload.originRect.top))
              : window.innerHeight * 0.45;

            const deltaX = rawTargetX - (homeRect.left + homeRect.width * 0.5);
            const deltaY = rawTargetY - (homeRect.top + homeRect.height * 0.5);

            if (strip) {
              gsap.set(strip, {
                x: rawTargetX - 95,
                y: rawTargetY - 22,
                scale: 1,
                opacity: 1,
              });
            }

            const tl = gsap.timeline({
              onComplete: () => {
                setGrabbedRow(null);
                setCarryingCube(false);
                busyRef.current = false;
                resolve();
              },
            });

            // 1. WALL-E drives from bottom-left straight toward the target row
            tl.to(head, { rotation: 8, y: -3, duration: 0.2 }, 0).to(
              mover,
              { x: deltaX, y: deltaY, duration: 0.62, ease: "power2.inOut" },
              0.02,
            );

            if (treads) {
              tl.to(treads, { y: -2, duration: 0.08, repeat: 7, yoyo: true, ease: "sine.inOut" }, 0.02);
            }

            // 2. Arrives at the row: opens compactor hatch, scoops row strip inside
            tl.to(hatch, { scaleY: 0.14, opacity: 0.25, duration: 0.16, ease: "power2.out" }, 0.62)
              .to(leftArm, { rotation: 36, svgOrigin: "38 74", duration: 0.18, ease: "power2.out" }, 0.62)
              .to(rightArm, { rotation: -36, svgOrigin: "102 74", duration: 0.18, ease: "power2.out" }, 0.62);

            if (strip) {
              tl.to(
                strip,
                {
                  x: rawTargetX - 42,
                  y: rawTargetY + 4,
                  scaleX: 0.26,
                  scaleY: 0.44,
                  opacity: 0,
                  duration: 0.28,
                  ease: "power3.in",
                },
                0.68,
              );
            }

            // 3. Crushes row hydraulically into a cube right there
            tl.call(() => playCrushSound(), [], 0.94)
              .to(hatch, { scaleY: 1, opacity: 1, duration: 0.12 }, 0.92)
              .to(leftArm, { rotation: -16, svgOrigin: "38 74", duration: 0.14 }, 0.92)
              .to(rightArm, { rotation: 16, svgOrigin: "102 74", duration: 0.14 }, 0.92)
              .to(head, { y: 4, rotation: 0, duration: 0.12 }, 0.94);

            if (sparks) {
              tl.fromTo(
                sparks,
                { opacity: 0, scale: 0.6 },
                { opacity: 1, scale: 1.2, duration: 0.11, repeat: 2, yoyo: true },
                0.98,
              ).set(sparks, { opacity: 0 }, 1.4);
            }

            tl.to(body, { scaleY: 0.78, scaleX: 1.15, y: 6, duration: 0.11, ease: "power3.in" }, 0.96)
              .to(body, { scaleY: 1.05, scaleX: 0.95, y: -1, duration: 0.1 }, 1.07)
              .to(body, { scaleY: 0.76, scaleX: 1.17, y: 7, duration: 0.11, ease: "power3.in" }, 1.17)
              .to(body, { scaleY: 1, scaleX: 1, y: 0, duration: 0.14, ease: "back.out(2)" }, 1.28);

            // 4. Carries the compacted cube back to his bottom-left dock
            tl.call(() => setCarryingCube(true), [], 1.38)
              .to(leftArm, { rotation: 18, svgOrigin: "38 74", duration: 0.16 }, 1.38)
              .to(rightArm, { rotation: -18, svgOrigin: "102 74", duration: 0.16 }, 1.38)
              .to(head, { rotation: -8, y: -2, duration: 0.18 }, 1.4)
              .to(mover, { x: 0, y: 0, duration: 0.66, ease: "power2.inOut" }, 1.44);

            if (treads) {
              tl.to(treads, { y: -2, duration: 0.08, repeat: 7, yoyo: true, ease: "sine.inOut" }, 1.44);
            }

            tl.to(leftArm, { rotation: 0, svgOrigin: "38 74", duration: 0.2 }, 2.1)
              .to(rightArm, { rotation: 0, svgOrigin: "102 74", duration: 0.2 }, 2.1)
              .to(head, { rotation: 0, y: 0, duration: 0.2 }, 2.1);
          });
        });
      },
    }));

    function handleRestoreCubes(itemIds: number[]) {
      if (confirming || busyRef.current) return;
      playRestoreChime();
      setHoverConfirmOpen(false);
      onRestore(itemIds);
    }

    async function handleConfirmDeleteWithEve(itemIds: number[]) {
      if (confirming || busyRef.current) return;
      setConfirming(true);
      busyRef.current = true;
      setHoverConfirmOpen(false);

      if (prefersReducedMotion()) {
        try {
          await onConfirmDelete(itemIds);
        } finally {
          setConfirming(false);
          busyRef.current = false;
        }
        return;
      }

      setEveActive(true);
      setEveCarryingCube(false);
      playEveSwoopSound();

      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          const eve = eveRef.current;
          const beam = eveBeamRef.current;
          const dock = dockRef.current;
          const head = headRef.current;

          if (!eve || !dock) {
            resolve();
            return;
          }

          const dockRect = dock.getBoundingClientRect();
          const hoverX = dockRect.left + 88;
          const hoverY = dockRect.top - 92;

          gsap.set(eve, {
            x: window.innerWidth + 140,
            y: -140,
            rotation: -24,
            scale: 0.72,
            opacity: 0,
          });

          const tl = gsap.timeline({
            onComplete: () => {
              setEveActive(false);
              setEveCarryingCube(false);
              resolve();
            },
          });

          tl.to(
            eve,
            {
              x: hoverX,
              y: hoverY,
              rotation: -6,
              scale: 1,
              opacity: 1,
              duration: 0.72,
              ease: "power3.out",
            },
            0,
          );

          if (head) {
            tl.to(head, { rotation: -16, y: -5, duration: 0.32, ease: "power2.out" }, 0.2);
          }

          if (beam) {
            tl.fromTo(
              beam,
              { opacity: 0, scaleY: 0.1 },
              { opacity: 0.9, scaleY: 1, duration: 0.24, ease: "power2.out" },
              0.68,
            ).to(beam, { opacity: 0, scaleY: 0.15, duration: 0.2 }, 1.18);
          }

          if (stackWrapRef.current) {
            tl.to(
              stackWrapRef.current,
              { y: -32, scale: 0.4, opacity: 0, duration: 0.34, ease: "power2.in" },
              0.78,
            );
          }

          tl.call(() => setEveCarryingCube(true), [], 1.08);

          tl.to(eve, { rotation: 18, y: hoverY - 14, duration: 0.2, ease: "sine.inOut" }, 1.24).to(
            eve,
            {
              x: window.innerWidth + 180,
              y: -210,
              rotation: 28,
              scale: 0.58,
              opacity: 0,
              duration: 0.68,
              ease: "power3.in",
            },
            1.44,
          );

          if (head) {
            tl.to(head, { rotation: 0, y: 0, duration: 0.35, ease: "power2.out" }, 1.65);
          }
        });
      });

      try {
        await onConfirmDelete(itemIds);
      } finally {
        if (stackWrapRef.current) {
          gsap.set(stackWrapRef.current, { clearProps: "all" });
        }
        setConfirming(false);
        busyRef.current = false;
      }
    }

    const latestCube = pendingCubes[pendingCubes.length - 1] || null;
    const allPendingIds = pendingCubes.map((c) => c.itemId);

    return (
      <>
        {/* Grabbed row strip */}
        {grabbedRow && (
          <div ref={grabbedStripRef} className="walle-flying-row" aria-hidden="true">
            <span className="mono">#{grabbedRow.itemId}</span>
            <span className="walle-flying-desc">{grabbedRow.label}</span>
            <span className="mono">{grabbedRow.amountText}</span>
          </div>
        )}

        {/* Hal the Cockroach (scurries randomly & exits screen when WALL-E is clicked with no deleted cube) */}
        {halActive && (
          <div ref={halRef} className="hal-cockroach" aria-hidden="true">
            <svg viewBox="0 0 46 32" width="38" height="26" className="hal-svg">
              {/* Wiggling antennae facing right (+X) */}
              <path
                className="hal-antenna-top"
                d="M 33 13 Q 40 5 45 4"
                fill="none"
                stroke="#B87A4B"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
              <path
                className="hal-antenna-bot"
                d="M 33 19 Q 40 27 45 28"
                fill="none"
                stroke="#B87A4B"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
              {/* 6 scurrying tiny legs */}
              <g className="hal-legs" stroke="#6E3B1D" strokeWidth="1.5" strokeLinecap="round">
                <line x1="16" y1="10" x2="12" y2="3" />
                <line x1="22" y1="9" x2="21" y2="2" />
                <line x1="28" y1="11" x2="31" y2="5" />
                <line x1="16" y1="22" x2="12" y2="29" />
                <line x1="22" y1="23" x2="21" y2="30" />
                <line x1="28" y1="21" x2="31" y2="27" />
              </g>
              {/* Glossy chestnut body */}
              <ellipse cx="18" cy="16" rx="12" ry="7.2" fill="#8C4820" stroke="#361808" strokeWidth="1.4" />
              <ellipse cx="16" cy="14" rx="7" ry="3.2" fill="#B56534" opacity="0.6" />
              {/* Cute little head & shiny eyes */}
              <circle cx="31" cy="16" r="4.5" fill="#703616" stroke="#361808" strokeWidth="1.3" />
              <circle cx="33" cy="14.2" r="1.3" fill="#FFF7EB" />
              <circle cx="33.4" cy="14.2" r="0.6" fill="#140A06" />
              <circle cx="33" cy="17.8" r="1.3" fill="#FFF7EB" />
              <circle cx="33.4" cy="17.8" r="0.6" fill="#140A06" />
            </svg>
          </div>
        )}

        {/* EVE Swooping Actor */}
        {eveActive && (
          <div ref={eveRef} className="eve-actor" aria-hidden="true">
            <div className="eve-aura" />
            <img src="/characters/eve.webp" alt="" className="eve-img" />
            <div ref={eveBeamRef} className="eve-beam" />
            {eveCarryingCube && (
              <div ref={eveCarriedCubeRef} className="eve-carried-cube-wrap">
                <BrownTrashCube variant={1} className="is-eve-carried" />
              </div>
            )}
          </div>
        )}

        {/* Bottom-Left Dock */}
        <div
          ref={dockRef}
          className="walle-dock-left"
          onMouseEnter={openHoverPrompt}
          onMouseLeave={scheduleCloseHoverPrompt}
        >
          {hoverConfirmOpen && pendingCubes.length > 0 && !eveActive && (
            <div
              className="walle-confirm-bubble"
              role="dialog"
              aria-label="Confirm permanent deletion"
              onMouseEnter={openHoverPrompt}
              onMouseLeave={scheduleCloseHoverPrompt}
            >
              <div className="walle-confirm-head">
                <Sparkles size={15} color="#B887FF" aria-hidden="true" />
                <strong>Do you really want to delete it?</strong>
              </div>

              <div className="walle-confirm-meta">
                {pendingCubes.length === 1 && latestCube ? (
                  <>
                    <span className="id-badge">#{latestCube.itemId}</span>
                    <span className="walle-confirm-desc">{latestCube.label}</span>
                    <span className="mono">{latestCube.amountText}</span>
                  </>
                ) : (
                  <span className="mono" style={{ color: "var(--muted)" }}>
                    {pendingCubes.length} compacted cubes waiting ({pendingCubes.map((c) => `#${c.itemId}`).join(", ")})
                  </span>
                )}
              </div>

              <div className="walle-confirm-actions">
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  disabled={confirming}
                  onClick={() => handleRestoreCubes(allPendingIds)}
                >
                  <span>
                    <RotateCcw size={14} aria-hidden="true" />
                    No, put it back
                  </span>
                </button>
                <button
                  type="button"
                  className="btn-danger btn-sm"
                  disabled={confirming}
                  onClick={() => handleConfirmDeleteWithEve(allPendingIds)}
                >
                  <span>
                    <Trash2 size={14} aria-hidden="true" />
                    Yes, delete it
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Moving Cute WALL-E Wrapper */}
          <div ref={moverRef} className="walle-mover">
            {showWaveSpeech && (
              <div className="walle-speech-puff" aria-live="polite">
                Wall-E!
              </div>
            )}

            {carryingCube && (
              <div ref={carriedCubeRef} className="walle-carried-wrap" aria-hidden="true">
                <BrownTrashCube variant={0} className="is-carried" />
              </div>
            )}

            <button
              type="button"
              className="walle-button"
              onClick={handleWaveClick}
              aria-label="Cute miniature WALL-E companion. Click to make WALL-E wave and say Wall-E."
            >
              <svg viewBox="0 0 144 138" className="walle-svg" role="img" aria-hidden="true">
                <defs>
                  {/* Warmer honey-gold Pixar steel body */}
                  <linearGradient id="walleBodyGold" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#FFD265" />
                    <stop offset="50%" stopColor="#E69E32" />
                    <stop offset="90%" stopColor="#AE631B" />
                    <stop offset="100%" stopColor="#854512" />
                  </linearGradient>

                  <radialGradient id="walleRustPatch" cx="32%" cy="74%" r="54%">
                    <stop offset="0%" stopColor="#823912" stopOpacity="0.62" />
                    <stop offset="65%" stopColor="#9E4A1A" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#9E4A1A" stopOpacity="0" />
                  </radialGradient>

                  {/* Soft bright brushed aluminum binoculars */}
                  <linearGradient id="walleBrushedMetal" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#F2EFEA" />
                    <stop offset="48%" stopColor="#CBC3BA" />
                    <stop offset="88%" stopColor="#8D847E" />
                    <stop offset="100%" stopColor="#635B57" />
                  </linearGradient>

                  {/* Big expressive glossy puppy-dog ruby-violet lens */}
                  <radialGradient id="walleLensGlass" cx="40%" cy="35%" r="60%">
                    <stop offset="0%" stopColor="#9D5CFF" stopOpacity="0.95" />
                    <stop offset="38%" stopColor="#581C6B" stopOpacity="0.96" />
                    <stop offset="74%" stopColor="#1D0B28" />
                    <stop offset="100%" stopColor="#090511" />
                  </radialGradient>

                  <linearGradient id="walleNeckMetal" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#7A4C2B" />
                    <stop offset="45%" stopColor="#D6A372" />
                    <stop offset="80%" stopColor="#996137" />
                    <stop offset="100%" stopColor="#5E361A" />
                  </linearGradient>

                  <linearGradient id="walleTreadDark" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#4F4557" />
                    <stop offset="52%" stopColor="#2A2433" />
                    <stop offset="100%" stopColor="#171320" />
                  </linearGradient>

                  <clipPath id="leftLensClip">
                    <circle cx="47" cy="28" r="12.2" />
                  </clipPath>
                  <clipPath id="rightLensClip">
                    <circle cx="97" cy="28" r="12.2" />
                  </clipPath>

                  <filter id="walleGrit" x="-5%" y="-5%" width="110%" height="110%">
                    <feTurbulence type="fractalNoise" baseFrequency="0.62" numOctaves="2" result="noise" />
                    <feColorMatrix
                      type="matrix"
                      values="0.16 0 0 0 0.22  0 0.12 0 0 0.14  0 0 0.08 0 0.08  0 0 0 0.12 0"
                      in="noise"
                      result="grime"
                    />
                    <feComposite in="grime" in2="SourceGraphic" operator="atop" />
                  </filter>
                </defs>

                {/* Ground shadow */}
                <ellipse cx="72" cy="130" rx="44" ry="6" fill="rgba(0, 0, 0, 0.56)" />
                <ellipse cx="72" cy="130" rx="34" ry="4" fill="rgba(155, 92, 255, 0.28)" />

                {/* Crush energy sparks */}
                <g
                  ref={sparksRef}
                  opacity="0"
                  style={{ transformOrigin: "72px 82px" }}
                  stroke="#FFD265"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                >
                  <line x1="22" y1="66" x2="10" y2="58" />
                  <line x1="122" y1="66" x2="134" y2="58" />
                  <line x1="20" y1="88" x2="8" y2="92" stroke="#E056FD" />
                  <line x1="124" y1="88" x2="136" y2="92" stroke="#E056FD" />
                  <line x1="72" y1="52" x2="72" y2="40" />
                </g>

                {/* Cute Expressive Oversized Binocular Head */}
                <g ref={headRef} style={{ transformOrigin: "72px 58px" }}>
                  {/* Exposed neck cables */}
                  <path d="M 60 44 Q 53 51 62 58" fill="none" stroke="#6E645D" strokeWidth="2.2" />
                  <path d="M 84 44 Q 91 51 82 58" fill="none" stroke="#6E645D" strokeWidth="2.2" />

                  {/* Cute stubby rusted neck */}
                  <rect x="65" y="40" width="14" height="22" rx="4" fill="url(#walleNeckMetal)" stroke="#241913" strokeWidth="1.6" />
                  <rect x="63" y="47" width="18" height="5.5" rx="2" fill="#693F21" stroke="#241913" strokeWidth="1.2" />
                  <circle cx="72" cy="49.7" r="2" fill="#E3BE94" />

                  {/* Left Binocular Housing — big, rounded, puppy-angled! */}
                  <path
                    d="M 22 31 C 20 17 34 8 56 12 C 64 13.5 67 21 66 31 C 65 43 51 49 34 46 C 25 44.5 23 38 22 31 Z"
                    fill="url(#walleBrushedMetal)"
                    stroke="#241E1C"
                    strokeWidth="2.2"
                  />
                  {/* Soft warm cheek blush dot */}
                  <ellipse cx="32" cy="39" rx="4.2" ry="2.2" fill="#FF8DA1" opacity="0.34" />
                  <circle cx="29" cy="21" r="1.4" fill="#4D4540" />
                  <circle cx="60" cy="17" r="1.4" fill="#4D4540" />

                  {/* Right Binocular Housing */}
                  <path
                    d="M 122 31 C 124 17 110 8 88 12 C 80 13.5 77 21 78 31 C 79 43 93 49 110 46 C 119 44.5 121 38 122 31 Z"
                    fill="url(#walleBrushedMetal)"
                    stroke="#241E1C"
                    strokeWidth="2.2"
                  />
                  <ellipse cx="112" cy="39" rx="4.2" ry="2.2" fill="#FF8DA1" opacity="0.34" />
                  <circle cx="115" cy="21" r="1.4" fill="#4D4540" />
                  <circle cx="84" cy="17" r="1.4" fill="#4D4540" />

                  {/* Center Bridge */}
                  <rect x="66" y="18" width="12" height="14" rx="3.5" fill="#7D6758" stroke="#241E1C" strokeWidth="1.5" />
                  <circle cx="72" cy="25" r="3" fill="#453730" />

                  {/* Left Big Sparkling Eye Lens */}
                  <circle cx="47" cy="28" r="13.2" fill="#181320" stroke="#574F4B" strokeWidth="2.2" />
                  <circle cx="47" cy="28" r="11.2" fill="url(#walleLensGlass)" stroke="#8A4FD9" strokeWidth="1" />
                  <g clipPath="url(#leftLensClip)">
                    <g ref={leftPupilRef}>
                      <circle cx="47" cy="28" r="6.6" fill="#230E36" stroke="#D199FF" strokeWidth="1.3" />
                      <circle cx="47" cy="28" r="3.4" fill="#09040F" />
                      {/* Big anime/Pixar double starlight catchlights */}
                      <circle cx="43.4" cy="24.2" r="2.7" fill="#FFFFFF" opacity="0.96" />
                      <circle cx="50.4" cy="31.2" r="1.35" fill="#F0B8FF" opacity="0.9" />
                    </g>
                    <rect
                      ref={leftBlinkRef}
                      x="33"
                      y="14"
                      width="28"
                      height="28"
                      fill="#C5BDB4"
                      style={{ transformOrigin: "47px 14px", transform: "scaleY(0)" }}
                    />
                  </g>

                  {/* Right Big Sparkling Eye Lens */}
                  <circle cx="97" cy="28" r="13.2" fill="#181320" stroke="#574F4B" strokeWidth="2.2" />
                  <circle cx="97" cy="28" r="11.2" fill="url(#walleLensGlass)" stroke="#8A4FD9" strokeWidth="1" />
                  <g clipPath="url(#rightLensClip)">
                    <g ref={rightPupilRef}>
                      <circle cx="97" cy="28" r="6.6" fill="#230E36" stroke="#D199FF" strokeWidth="1.3" />
                      <circle cx="97" cy="28" r="3.4" fill="#09040F" />
                      <circle cx="93.4" cy="24.2" r="2.7" fill="#FFFFFF" opacity="0.96" />
                      <circle cx="100.4" cy="31.2" r="1.35" fill="#F0B8FF" opacity="0.9" />
                    </g>
                    <rect
                      ref={rightBlinkRef}
                      x="83"
                      y="14"
                      width="28"
                      height="28"
                      fill="#C5BDB4"
                      style={{ transformOrigin: "97px 14px", transform: "scaleY(0)" }}
                    />
                  </g>
                </g>

                {/* Chubby Cute Weathered Compactor Body */}
                <g ref={bodyRef} style={{ transformOrigin: "72px 88px" }}>
                  {/* Left Mechanical Arm */}
                  <g ref={leftArmRef}>
                    <rect x="16" y="70" width="24" height="8.5" rx="3.5" fill="url(#walleBrushedMetal)" stroke="#231914" strokeWidth="1.6" />
                    <line x1="22" y1="70" x2="19" y2="78.5" stroke="#362C29" strokeWidth="1.8" />
                    <line x1="29" y1="70" x2="26" y2="78.5" stroke="#362C29" strokeWidth="1.8" />
                    <path d="M 17 67 L 7 63 L 9.5 74 L 7 83 L 17 79 Z" fill="url(#walleBrushedMetal)" stroke="#231914" strokeWidth="1.6" />
                    <line x1="9.5" y1="74" x2="17" y2="74" stroke="#38302D" strokeWidth="1.3" />
                  </g>

                  {/* Right Mechanical Arm (Upper Strut + Separate Detachable Clamp Hand!) */}
                  <g ref={rightArmUpperRef}>
                    {/* Shoulder socket joint */}
                    <circle cx="102" cy="74" r="4.2" fill="#635B57" stroke="#231914" strokeWidth="1.4" />
                    {/* Upper arm strut */}
                    <rect x="102" y="70" width="18" height="8.5" rx="3.5" fill="url(#walleBrushedMetal)" stroke="#231914" strokeWidth="1.6" />
                    <line x1="109" y1="70" x2="112" y2="78.5" stroke="#362C29" strokeWidth="1.8" />
                    <line x1="115" y1="70" x2="118" y2="78.5" stroke="#362C29" strokeWidth="1.8" />

                    {/* Detachable Right Clamp Hand — waves first, then falls off! */}
                    <g ref={rightHandRef}>
                      <circle cx="120" cy="74" r="3" fill="#473E3A" stroke="#231914" strokeWidth="1.2" />
                      <path
                        d="M 121 67 L 134 62 L 131 74 L 134 84 L 121 80 Z"
                        fill="url(#walleBrushedMetal)"
                        stroke="#231914"
                        strokeWidth="1.6"
                      />
                      <line x1="121" y1="74" x2="131" y2="74" stroke="#38302D" strokeWidth="1.4" />
                    </g>
                  </g>

                  {/* Upper Shoulder Caps */}
                  <rect x="37" y="59" width="16" height="7" rx="2.5" fill="url(#walleBrushedMetal)" stroke="#231914" strokeWidth="1.5" />
                  <rect x="91" y="59" width="16" height="7" rx="2.5" fill="url(#walleBrushedMetal)" stroke="#231914" strokeWidth="1.5" />

                  {/* Main Honey-Gold Cube Torso */}
                  <rect
                    x="38"
                    y="63"
                    width="68"
                    height="48"
                    rx="7"
                    fill="url(#walleBodyGold)"
                    stroke="#241913"
                    strokeWidth="2.2"
                    filter="url(#walleGrit)"
                  />
                  <rect x="39" y="64" width="66" height="46" rx="6" fill="url(#walleRustPatch)" />

                  {/* Chest Solar Control Strip */}
                  <rect x="48" y="65.5" width="48" height="11.5" rx="2.5" fill="#2A242D" stroke="#18131A" strokeWidth="1.2" />
                  <line x1="52" y1="69.5" x2="67" y2="69.5" stroke="#625866" strokeWidth="1.4" />
                  <line x1="52" y1="73" x2="67" y2="73" stroke="#625866" strokeWidth="1.4" />
                  <circle cx="76" cy="71.2" r="3" fill="#FFD265" />
                  <rect x="82" y="68.5" width="10" height="2" rx="1" fill="#FFD265" />
                  <rect x="82" y="72" width="8" height="2" rx="1" fill="#2ED573" />

                  {/* Dark Compactor Cavity */}
                  <rect x="43" y="80" width="58" height="27" rx="4" fill="#100C1A" />

                  {/* Front Compactor Door with Iconic WALL·E Badge */}
                  <g ref={hatchRef} style={{ transformOrigin: "72px 107px" }}>
                    <rect
                      x="43"
                      y="80"
                      width="58"
                      height="27"
                      rx="4"
                      fill="url(#walleBodyGold)"
                      stroke="#472B16"
                      strokeWidth="1.4"
                    />
                    <rect x="43" y="80" width="58" height="27" rx="4" fill="url(#walleRustPatch)" />
                    <line x1="72" y1="80" x2="72" y2="93" stroke="#754116" strokeWidth="1" opacity="0.55" />
                    <text
                      x="50"
                      y="102"
                      fontSize="9"
                      fontWeight="800"
                      letterSpacing="1.2"
                      fill="#1D171A"
                      fontFamily="var(--font-display), sans-serif"
                    >
                      WALL·
                    </text>
                    <circle cx="89.5" cy="98.8" r="6.3" fill="#D92B38" stroke="#7A131C" strokeWidth="1" />
                    <text
                      x="89.5"
                      y="102"
                      textAnchor="middle"
                      fontSize="8.8"
                      fontWeight="800"
                      fill="#FFFFFF"
                      fontFamily="var(--font-display), sans-serif"
                    >
                      E
                    </text>
                  </g>
                </g>

                {/* Cute Chunky Caterpillar Treads */}
                <g ref={treadsRef}>
                  <path
                    d="M 30 105 L 49 105 L 52 125 L 26 125 Z"
                    fill="url(#walleTreadDark)"
                    stroke="#120E18"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                  <line x1="29" y1="110" x2="49" y2="110" stroke="#766B82" strokeWidth="2" />
                  <line x1="28" y1="116" x2="50" y2="116" stroke="#766B82" strokeWidth="2" />
                  <line x1="27" y1="121" x2="51" y2="121" stroke="#766B82" strokeWidth="2" />

                  <path
                    d="M 95 105 L 114 105 L 118 125 L 92 125 Z"
                    fill="url(#walleTreadDark)"
                    stroke="#120E18"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                  <line x1="95" y1="110" x2="115" y2="110" stroke="#766B82" strokeWidth="2" />
                  <line x1="94" y1="116" x2="116" y2="116" stroke="#766B82" strokeWidth="2" />
                  <line x1="93" y1="121" x2="117" y2="121" stroke="#766B82" strokeWidth="2" />
                </g>
              </svg>
            </button>
          </div>

          {/* Vertical Unlimited Brown Trash Cube Stack right beside WALL-E */}
          {pendingCubes.length > 0 && (
            <div
              ref={stackWrapRef}
              className="walle-cube-stack"
              onMouseEnter={openHoverPrompt}
              title="Hover to confirm delete or restore"
            >
              {pendingCubes.map((cube, idx) => (
                <div
                  key={cube.itemId}
                  className="walle-cube-layer"
                  style={{
                    transform: `rotate(${idx % 2 === 0 ? -1.5 : 1.5}deg)`,
                  }}
                >
                  <BrownTrashCube variant={idx} />
                </div>
              ))}
              {pendingCubes.length > 1 && (
                <span className="walle-cube-badge mono">{pendingCubes.length}</span>
              )}
            </div>
          )}
        </div>
      </>
    );
  },
);
