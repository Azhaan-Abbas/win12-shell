import { useEffect, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import { isTauriRuntime } from "../../ipc/commands";
import type { SceneId, NormalizedWidgetBounds } from "../../ipc/events";
import { SCENE_PALETTES, type RibbonFamily } from "../../store/shellStore";

export type QualityPreset = "ultra" | "balanced" | "eco";
export type RibbonBehavior = "interactive" | "stay-sideways" | "stay-centered";

interface SceneCanvasProps {
  scene: SceneId;
  /** True ONLY when widgets are present AND the user is actively focusing/hovering them */
  widgetsRevealed: boolean;
  widgets: NormalizedWidgetBounds[];
  paused: boolean;
  qualityPreset?: QualityPreset;
  ribbonBehavior?: RibbonBehavior;
  /** Layer split: "backdrop" sits behind widgets (z-0); "ribbons" overlays unfocused widgets! */
  layer?: "backdrop" | "ribbons" | "full";
  onFpsUpdate?: (fps: number) => void;
}

interface SpringState {
  val: number;
  vel: number;
}

/** 2nd-order damped spring integrator matching Avdan's Windows 12 organic ribbon glide */
function stepSpring(s: SpringState, target: number, stiffness: number, damping: number, dt: number): number {
  const force = (target - s.val) * stiffness;
  s.vel += (force - s.vel * damping) * dt;
  s.val += s.vel * dt;
  return s.val;
}

interface WarmCeramicRibbonLayer {
  id: string;
  src: string;
  side: -1 | 1;
  widthVh: number;
  cleanX: number; // vw
  cleanY: number; // vh
  partX: number;  // vw
  partY: number;  // vh
  depth: number;
  breathAmp: number;
  breathSpeed: number;
  breathPhase: number;
}

const WARM_CERAMIC_LAYERS: WarmCeramicRibbonLayer[] = [
  {
    id: "wc-left-fan",
    src: "/scenes/wc-left-fan.webp",
    side: -1,
    widthVh: 54,
    cleanX: -33.5,
    cleanY: -31.5,
    partX: -55.5,
    partY: -33.5,
    depth: 0.72,
    breathAmp: 0.75,
    breathSpeed: 0.52,
    breathPhase: 0.4,
  },
  {
    id: "wc-left-bottom",
    src: "/scenes/wc-left-bottom.webp",
    side: -1,
    widthVh: 50,
    cleanX: -20.5,
    cleanY: 41.0,
    partX: -49.5,
    partY: 44.0,
    depth: 1.24,
    breathAmp: 0.85,
    breathSpeed: 0.62,
    breathPhase: 2.1,
  },
  {
    id: "wc-left-arch",
    src: "/scenes/wc-left-arch.webp",
    side: -1,
    widthVh: 96,
    cleanX: -37.5,
    cleanY: 4.0,
    partX: -59.5,
    partY: 5.5,
    depth: 1.0,
    breathAmp: 0.9,
    breathSpeed: 0.58,
    breathPhase: 1.0,
  },
  {
    id: "wc-right-mid",
    src: "/scenes/wc-right-mid.webp",
    side: 1,
    widthVh: 94,
    cleanX: 30.5,
    cleanY: -4.0,
    partX: 57.5,
    partY: -3.0,
    depth: 0.76,
    breathAmp: 0.8,
    breathSpeed: 0.54,
    breathPhase: 1.7,
  },
  {
    id: "wc-right-top",
    src: "/scenes/wc-right-top.webp",
    side: 1,
    widthVh: 106,
    cleanX: 32.5,
    cleanY: -24.0,
    partX: 59.5,
    partY: -29.0,
    depth: 1.0,
    breathAmp: 0.85,
    breathSpeed: 0.48,
    breathPhase: 0.2,
  },
  {
    id: "wc-right-bottom",
    src: "/scenes/wc-right-bottom.webp",
    side: 1,
    widthVh: 78,
    cleanX: 38.5,
    cleanY: 33.5,
    partX: 59.5,
    partY: 37.0,
    depth: 1.32,
    breathAmp: 0.95,
    breathSpeed: 0.66,
    breathPhase: 2.8,
  },
];

/**
 * Computes Avdan-style spatial ribbon adaptation from live widget positions:
 * - Centered widgets -> symmetrical wide parting (framing widgets on left & right)
 * - Left-only widgets -> whole ribbon sculpture glides RIGHT to open the left half
 * - Right-only widgets -> whole ribbon sculpture glides LEFT to open the right half
 * - Outer-edges widgets with open center -> ribbons gather back into the center between widgets!
 */
function computeAdaptivePose(
  behavior: RibbonBehavior,
  widgetsRevealed: boolean,
  widgets: NormalizedWidgetBounds[]
) {
  if (behavior === "stay-centered") {
    return { partL: 0, partR: 0, shiftX: 0, shiftY: 0, squeeze: 0 };
  }
  if (behavior === "stay-sideways") {
    return { partL: 1, partR: 1, shiftX: 0, shiftY: 0, squeeze: 0 };
  }
  if (!widgetsRevealed) {
    return { partL: 0, partR: 0, shiftX: 0, shiftY: 0, squeeze: 0 };
  }
  if (widgets.length === 0) {
    return { partL: 1, partR: 1, shiftX: 0, shiftY: 0, squeeze: 0 };
  }

  let leftScore = 0;
  let centerScore = 0;
  let rightScore = 0;
  let sumX = 0;
  let sumY = 0;

  for (const w of widgets) {
    const halfW = Math.max(0.08, w.width * 0.5);
    const minX = w.x - halfW;
    const maxX = w.x + halfW;
    sumX += w.x;
    sumY += w.y;

    if (minX < -0.26) leftScore += 1;
    if (maxX > -0.32 && minX < 0.32) centerScore += 1;
    if (maxX > 0.26) rightScore += 1;
  }

  const avgX = sumX / widgets.length;
  const avgY = sumY / widgets.length;

  // Case 1: Widgets ONLY on the left -> glide sculpture to the RIGHT (like 00:46 & 01:00)
  if (leftScore > 0 && rightScore === 0 && avgX < -0.24) {
    return {
      partL: 0.32,
      partR: 0.28,
      shiftX: 0.85,
      shiftY: -avgY * 0.18,
      squeeze: 0.15,
    };
  }

  // Case 2: Widgets ONLY on the right -> glide sculpture to the LEFT (like 00:50)
  if (rightScore > 0 && leftScore === 0 && avgX > 0.24) {
    return {
      partL: 0.28,
      partR: 0.32,
      shiftX: -0.85,
      shiftY: -avgY * 0.18,
      squeeze: 0.15,
    };
  }

  // Case 3: Widgets on BOTH outer edges, CENTER is open -> ribbons nestle in the open center! (like 00:56 & 01:14)
  if (leftScore > 0 && rightScore > 0 && centerScore === 0) {
    return {
      partL: 0.04,
      partR: 0.04,
      shiftX: -avgX * 0.18,
      shiftY: -avgY * 0.12,
      squeeze: 1.0,
    };
  }

  // Case 4: Centered or full-spread widgets -> dramatic symmetrical wide parting (like 00:08, 00:14, 00:38, 00:44)
  return {
    partL: 1.0,
    partR: 1.0,
    shiftX: -avgX * 0.14,
    shiftY: -avgY * 0.16,
    squeeze: 0,
  };
}

export function SceneBackdrop({ scene }: { scene: SceneId }) {
  const pal = SCENE_PALETTES[scene] ?? SCENE_PALETTES["neon-plum"];
  return (
    <div className="fixed inset-0 w-full h-full overflow-hidden select-none pointer-events-none z-0">
      <div
        style={{
          background: pal.backdropCss,
          transition: "background 650ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
        className="absolute inset-0 w-full h-full"
      />
    </div>
  );
}

export function SceneCanvas({
  scene,
  widgetsRevealed,
  widgets,
  paused,
  qualityPreset = "ultra",
  ribbonBehavior = "interactive",
  layer = "full",
  onFpsUpdate,
}: SceneCanvasProps) {
  const leftLayerRef = useRef<HTMLDivElement | null>(null);
  const rightLayerRef = useRef<HTMLDivElement | null>(null);
  const cpLeftRef = useRef<HTMLDivElement | null>(null);
  const cpRightRef = useRef<HTMLDivElement | null>(null);
  const diagLeftRef = useRef<HTMLDivElement | null>(null);
  const diagRightRef = useRef<HTMLDivElement | null>(null);
  const bloomLayerRef = useRef<HTMLDivElement | null>(null);
  const glowLayerRef = useRef<HTMLDivElement | null>(null);
  const wcLayerRefs = useRef<(HTMLDivElement | null)[]>([]);

  const propsRef = useRef({
    scene,
    widgetsRevealed,
    widgets,
    paused,
    qualityPreset,
    ribbonBehavior,
    onFpsUpdate,
  });
  propsRef.current = {
    scene,
    widgetsRevealed,
    widgets,
    paused,
    qualityPreset,
    ribbonBehavior,
    onFpsUpdate,
  };

  useEffect(() => {
    if (layer === "backdrop") return;

    const targetMouse = { x: 0.2, y: 0.1 };
    const smoothMouse = { x: 0.2, y: 0.1 };
    const prevMouse = { x: 0.2, y: 0.1 };
    const pointerVel = { x: 0, y: 0 };

    // 2nd-order springs for Avdan-grade organic inertia & settle
    const spPartL: SpringState = { val: 0, vel: 0 };
    const spPartR: SpringState = { val: 0, vel: 0 };
    const spShiftX: SpringState = { val: 0, vel: 0 };
    const spShiftY: SpringState = { val: 0, vel: 0 };
    const spSqueeze: SpringState = { val: 0, vel: 0 };

    const handlePointerMove = (e: PointerEvent) => {
      targetMouse.x = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      targetMouse.y = -((e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1);
    };

    const handlePointerLeave = () => {
      targetMouse.x = 0.0;
      targetMouse.y = 0.0;
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.addEventListener("mouseleave", handlePointerLeave);

    let unlistenCursor: (() => void) | null = null;
    if (isTauriRuntime()) {
      void listen<{ x: number; y: number }>("win12://global-cursor", (ev) => {
        targetMouse.x = ev.payload.x;
        targetMouse.y = ev.payload.y;
      }).then((fn) => {
        unlistenCursor = fn;
      });
    }

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let fpsFrames = 0;
    let fpsLastSample = performance.now();
    let ecoAccum = 0;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);

      const dt = Math.min((now - lastTime) / 1000, 0.045);
      lastTime = now;

      if (propsRef.current.paused || document.hidden) {
        if (now - fpsLastSample > 500) {
          propsRef.current.onFpsUpdate?.(0);
          fpsLastSample = now;
          fpsFrames = 0;
        }
        return;
      }

      if (propsRef.current.qualityPreset === "eco") {
        ecoAccum += dt;
        if (ecoAccum < 1 / 30) return;
        ecoAccum = 0;
      }

      elapsed += dt;

      const behavior = propsRef.current.ribbonBehavior;
      const isInteractive = behavior === "interactive";

      const mouseDamp = 1 - Math.exp(-7.2 * dt);
      const effTargetX = isInteractive ? targetMouse.x : 0;
      const effTargetY = isInteractive ? targetMouse.y : 0;
      smoothMouse.x += (effTargetX - smoothMouse.x) * mouseDamp;
      smoothMouse.y += (effTargetY - smoothMouse.y) * mouseDamp;

      const vx = isInteractive ? (smoothMouse.x - prevMouse.x) / Math.max(dt, 0.008) : 0;
      const vy = isInteractive ? (smoothMouse.y - prevMouse.y) / Math.max(dt, 0.008) : 0;
      prevMouse.x = smoothMouse.x;
      prevMouse.y = smoothMouse.y;

      pointerVel.x +=
        (Math.max(-1, Math.min(1, vx * 0.08)) - pointerVel.x) * (1 - Math.exp(-6 * dt));
      pointerVel.y +=
        (Math.max(-1, Math.min(1, vy * 0.08)) - pointerVel.y) * (1 - Math.exp(-6 * dt));

      // Compute Avdan widget-aware target pose & integrate silky 2nd-order springs
      const pose = computeAdaptivePose(
        behavior,
        propsRef.current.widgetsRevealed,
        propsRef.current.widgets
      );

      // Slightly snappy-yet-silky spring (stiffness 26, damping 8.8 gives subtle cinematic overshoot!)
      const partL = stepSpring(spPartL, pose.partL, 26, 8.8, dt);
      const partR = stepSpring(spPartR, pose.partR, 24, 8.5, dt);
      const shiftX = stepSpring(spShiftX, pose.shiftX, 24, 8.6, dt);
      const shiftY = stepSpring(spShiftY, pose.shiftY, 22, 8.4, dt);
      const squeeze = stepSpring(spSqueeze, pose.squeeze, 24, 8.8, dt);

      const pal = SCENE_PALETTES[propsRef.current.scene] ?? SCENE_PALETTES["neon-plum"];
      const family: RibbonFamily = pal.family;

      if (family === "dual") {
        const isOrig =
          propsRef.current.scene === "neon-plum" ||
          propsRef.current.scene === "iridescent-pearl";

        const leftCleanX = isOrig ? -12.5 : -11.5;
        const rightCleanX = isOrig ? 9.2 : 11.5;
        const leftPartX = -56.0;
        const rightPartX = 56.0;
        const cleanY = isOrig ? 7.5 : 4.5;

        const breathLeftY = Math.sin(elapsed * 0.65) * 0.95;
        const breathRightY = Math.cos(elapsed * 0.58 + 0.9) * 1.05;
        const breathRotL = Math.sin(elapsed * 0.42) * 1.0;
        const breathRotR = Math.cos(elapsed * 0.48 + 0.6) * 1.1;

        const baseLeftX = leftCleanX + (leftPartX - leftCleanX) * partL + shiftX * 30.0;
        const baseRightX = rightCleanX + (rightPartX - rightCleanX) * partR + shiftX * 30.0;

        const leftX = baseLeftX + smoothMouse.x * 2.0 + pointerVel.x * 1.6;
        const leftY = cleanY + breathLeftY - smoothMouse.y * 1.4 + shiftY * 8.0;
        const leftScale = (1 + partL * 0.08) * (1 - squeeze * 0.14);
        const leftRotY = smoothMouse.x * 7.5 - partL * 12.5 + shiftX * 8.0;
        const leftRotX = smoothMouse.y * 5.5;
        const leftRotZ = breathRotL - partL * 5.0 + shiftX * 3.5;

        const rightX = baseRightX + smoothMouse.x * 3.0 + pointerVel.x * 2.3;
        const rightY = cleanY + breathRightY - smoothMouse.y * 2.0 + shiftY * 8.0;
        const rightScale = (1.02 + partR * 0.08) * (1 - squeeze * 0.14);
        const rightRotY = smoothMouse.x * 9.5 + partR * 12.5 + shiftX * 8.0;
        const rightRotX = smoothMouse.y * 6.5;
        const rightRotZ = breathRotR + partR * 5.0 + shiftX * 3.5;

        if (leftLayerRef.current) {
          leftLayerRef.current.style.transform = `translate3d(${leftX.toFixed(3)}vw, ${leftY.toFixed(3)}vh, 0) perspective(1400px) rotateX(${leftRotX.toFixed(2)}deg) rotateY(${leftRotY.toFixed(2)}deg) rotateZ(${leftRotZ.toFixed(2)}deg) scale(${leftScale.toFixed(4)})`;
        }
        if (rightLayerRef.current) {
          rightLayerRef.current.style.transform = `translate3d(${rightX.toFixed(3)}vw, ${rightY.toFixed(3)}vh, 0) perspective(1400px) rotateX(${rightRotX.toFixed(2)}deg) rotateY(${rightRotY.toFixed(2)}deg) rotateZ(${rightRotZ.toFixed(2)}deg) scale(${rightScale.toFixed(4)})`;
        }
      }

      if (family === "diagonal") {
        // Avdan's Cobalt Wave & Teal Porcelain: sweeping upper-left + lower-right diagonal ribbon waves!
        const breathL = Math.sin(elapsed * 0.54) * 0.9;
        const breathR = Math.cos(elapsed * 0.50 + 0.7) * 0.95;
        const rotZL = Math.sin(elapsed * 0.36) * 0.65;
        const rotZR = Math.cos(elapsed * 0.40 + 0.4) * 0.7;

        // Closed: waves overlap generously toward center; Parted: sweep diagonally out toward corners framing widgets!
        const lx = 10.5 - partL * 24.0 + shiftX * 26.0 + smoothMouse.x * 1.9 + pointerVel.x * 1.3;
        const ly = 11.0 - partL * 22.0 + shiftY * 6.0 + breathL - smoothMouse.y * 1.3;
        const lRotY = smoothMouse.x * 6.2 - partL * 9.0 + shiftX * 6.0;
        const lRotX = smoothMouse.y * 4.5 + partL * 3.5;
        const lRotZ = rotZL - partL * 5.5 + shiftX * 3.0;
        const lScale = (1.16 + partL * 0.06) * (1 - squeeze * 0.08);

        const rx = -10.5 + partR * 24.0 + shiftX * 26.0 + smoothMouse.x * 2.4 + pointerVel.x * 1.6;
        const ry = -10.5 + partR * 22.0 + shiftY * 6.0 + breathR - smoothMouse.y * 1.6;
        const rRotY = smoothMouse.x * 7.0 + partR * 9.0 + shiftX * 6.0;
        const rRotX = smoothMouse.y * 4.8 - partR * 3.5;
        const rRotZ = rotZR + partR * 5.5 + shiftX * 3.0;
        const rScale = (1.16 + partR * 0.06) * (1 - squeeze * 0.08);

        if (diagLeftRef.current) {
          diagLeftRef.current.style.transform = `translate3d(${lx.toFixed(3)}vw, ${ly.toFixed(3)}vh, 0) perspective(1400px) rotateX(${lRotX.toFixed(2)}deg) rotateY(${lRotY.toFixed(2)}deg) rotateZ(${lRotZ.toFixed(2)}deg) scale(${lScale.toFixed(4)})`;
        }
        if (diagRightRef.current) {
          diagRightRef.current.style.transform = `translate3d(${rx.toFixed(3)}vw, ${ry.toFixed(3)}vh, 0) perspective(1400px) rotateX(${rRotX.toFixed(2)}deg) rotateY(${rRotY.toFixed(2)}deg) rotateZ(${rRotZ.toFixed(2)}deg) scale(${rScale.toFixed(4)})`;
        }
      }

      if (family === "ceramic-pair") {
        // Naturally separated left & right ceramic ribbon clusters (ZERO cut across any ribbon!)
        const breathL = Math.sin(elapsed * 0.56) * 0.85;
        const breathR = Math.cos(elapsed * 0.52 + 0.8) * 0.95;
        const rotZL = Math.sin(elapsed * 0.38) * 0.7;
        const rotZR = Math.cos(elapsed * 0.42 + 0.5) * 0.75;

        const lx = 4.0 + (-27.0 - 4.0) * partL + shiftX * 22.0 + smoothMouse.x * 1.6 + pointerVel.x * 1.1;
        const ly = breathL - smoothMouse.y * 1.1 + shiftY * 5.0;
        const lRotY = smoothMouse.x * 4.8 - partL * 8.0 + shiftX * 5.0;
        const lRotX = smoothMouse.y * 3.6;
        const lScale = (1.04 - partL * 0.03) * (1 - squeeze * 0.06);

        const rx = -4.0 + (27.0 - (-4.0)) * partR + shiftX * 22.0 + smoothMouse.x * 1.8 + pointerVel.x * 1.2;
        const ry = breathR - smoothMouse.y * 1.2 + shiftY * 5.0;
        const rRotY = smoothMouse.x * 5.2 + partR * 8.0 + shiftX * 5.0;
        const rRotX = smoothMouse.y * 3.8;
        const rScale = (1.04 - partR * 0.03) * (1 - squeeze * 0.06);

        if (cpLeftRef.current) {
          cpLeftRef.current.style.transform = `translate3d(${lx.toFixed(3)}vw, ${ly.toFixed(3)}vh, 0) perspective(1400px) rotateX(${lRotX.toFixed(2)}deg) rotateY(${lRotY.toFixed(2)}deg) rotateZ(${(rotZL - partL * 2.8).toFixed(2)}deg) scale(${lScale.toFixed(4)})`;
        }
        if (cpRightRef.current) {
          cpRightRef.current.style.transform = `translate3d(${rx.toFixed(3)}vw, ${ry.toFixed(3)}vh, 0) perspective(1400px) rotateX(${rRotX.toFixed(2)}deg) rotateY(${rRotY.toFixed(2)}deg) rotateZ(${(rotZR + partR * 2.8).toFixed(2)}deg) scale(${rScale.toFixed(4)})`;
        }
      }

      if (family === "bloom") {
        const avgPart = (partL + partR) * 0.5;
        const breathY = Math.sin(elapsed * 0.55) * 0.9;
        const breathZ = Math.cos(elapsed * 0.40) * 0.85;
        const bx = (42.0 * avgPart + shiftX * 28.0) + smoothMouse.x * 2.4 + pointerVel.x * 1.6;
        const by = 2.5 * avgPart + breathY - smoothMouse.y * 1.8 - pointerVel.y * 1.0 + shiftY * 6.0;
        const bRotY = smoothMouse.x * 8.0 + avgPart * 12.0 + shiftX * 6.0;
        const bRotX = smoothMouse.y * 5.8;
        const bRotZ = breathZ + avgPart * 4.0;
        const bScale = (1.04 + avgPart * 0.06) * (1 - squeeze * 0.10);

        if (bloomLayerRef.current) {
          bloomLayerRef.current.style.transform = `translate3d(${bx.toFixed(3)}vw, ${by.toFixed(3)}vh, 0) perspective(1400px) rotateX(${bRotX.toFixed(2)}deg) rotateY(${bRotY.toFixed(2)}deg) rotateZ(${bRotZ.toFixed(2)}deg) scale(${bScale.toFixed(4)})`;
        }
      }

      for (let i = 0; i < WARM_CERAMIC_LAYERS.length; i++) {
        const el = wcLayerRefs.current[i];
        if (!el) continue;
        const cfg = WARM_CERAMIC_LAYERS[i];
        const sidePart = cfg.side < 0 ? partL : partR;

        // Depth-staggered parting & Avdan directional shift (like 00:42-00:54!)
        const baseX = cfg.cleanX + (cfg.partX - cfg.cleanX) * sidePart + shiftX * 20.0 * cfg.depth;
        const baseY = cfg.cleanY + (cfg.partY - cfg.cleanY) * sidePart + shiftY * 6.0 * cfg.depth;

        const parallaxX = smoothMouse.x * (1.8 * cfg.depth) + pointerVel.x * (1.2 * cfg.depth);
        const parallaxY = -smoothMouse.y * (1.5 * cfg.depth) - pointerVel.y * (0.9 * cfg.depth);
        const breathY = Math.sin(elapsed * cfg.breathSpeed + cfg.breathPhase) * cfg.breathAmp;
        const breathZ = Math.cos(elapsed * cfg.breathSpeed * 0.75 + cfg.breathPhase) * 0.85;

        const x = baseX + parallaxX;
        const y = baseY + breathY + parallaxY;
        const rotY = smoothMouse.x * (5.5 * cfg.depth) + cfg.side * (sidePart * 7.8) + shiftX * 5.0;
        const rotX = smoothMouse.y * (4.5 * cfg.depth);
        const rotZ = breathZ + cfg.side * (sidePart * 3.4);
        const scale = (1.02 + sidePart * 0.05) * (1 - squeeze * 0.06);

        el.style.transform = `translate3d(${x.toFixed(3)}vw, ${y.toFixed(3)}vh, 0) perspective(1400px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) rotateZ(${rotZ.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
      }

      if (glowLayerRef.current) {
        const gx = smoothMouse.x * 26 + shiftX * 14;
        const gy = -smoothMouse.y * 20 + shiftY * 10;
        glowLayerRef.current.style.transform = `translate3d(${gx.toFixed(2)}vw, ${gy.toFixed(2)}vh, 0)`;
      }

      fpsFrames++;
      if (now - fpsLastSample >= 500) {
        const fps = Math.round((fpsFrames * 1000) / (now - fpsLastSample));
        propsRef.current.onFpsUpdate?.(fps);
        fpsFrames = 0;
        fpsLastSample = now;
      }
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("mouseleave", handlePointerLeave);
      unlistenCursor?.();
    };
  }, [layer]);

  const pal = SCENE_PALETTES[scene] ?? SCENE_PALETTES["neon-plum"];
  const isDual = pal.family === "dual";
  const isDiagonal = pal.family === "diagonal";
  const isCeramic = pal.family === "ceramic";
  const isCeramicPair = pal.family === "ceramic-pair";
  const isBloom = pal.family === "bloom";
  const isOrig = scene === "neon-plum" || scene === "iridescent-pearl";
  const leftSize = isOrig ? "min(106vh, 72vw)" : "min(104vh, 70vw)";
  const rightSize = isOrig ? "min(115vh, 78vw)" : "min(108vh, 74vw)";

  if (layer === "backdrop") {
    return <SceneBackdrop scene={scene} />;
  }

  return (
    <div className="fixed inset-0 w-full h-full overflow-hidden select-none pointer-events-none">
      {layer === "full" && (
        <div
          style={{
            background: pal.backdropCss,
            transition: "background 650ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
          className="absolute inset-0 w-full h-full"
        />
      )}

      <div
        ref={glowLayerRef}
        style={{
          background: pal.glowCss,
          willChange: "transform",
        }}
        className="absolute left-1/2 top-1/2 -ml-[38vw] -mt-[38vw] w-[76vw] h-[76vw] rounded-full mix-blend-screen opacity-75"
      />

      <div
        style={{
          opacity: isDual ? 1 : 0,
          transition: "opacity 500ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
        className="absolute inset-0"
      >
        <div
          ref={leftLayerRef}
          style={{
            willChange: "transform",
            filter: pal.shadowCss ?? "drop-shadow(0 30px 60px rgba(0, 0, 0, 0.7))",
          }}
          className="absolute inset-0 flex items-center justify-center"
        >
          <div style={{ width: leftSize, height: leftSize }} className="flex items-center justify-center">
            <img
              src={pal.leftImg ?? "/scenes/neon-plum-left.webp"}
              alt=""
              draggable={false}
              className="w-full h-full object-contain"
            />
          </div>
        </div>

        <div
          ref={rightLayerRef}
          style={{
            willChange: "transform",
            filter: pal.shadowCss ?? "drop-shadow(0 30px 60px rgba(0, 0, 0, 0.7))",
          }}
          className="absolute inset-0 flex items-center justify-center"
        >
          <div style={{ width: rightSize, height: rightSize }} className="flex items-center justify-center">
            <img
              src={pal.rightImg ?? "/scenes/neon-plum-right.webp"}
              alt=""
              draggable={false}
              className="w-full h-full object-contain"
            />
          </div>
        </div>
      </div>

      {/* Diagonal family: Avdan's Cobalt Wave & Teal Porcelain sweeping diagonal waves */}
      {isDiagonal && (
        <div
          style={{
            filter: pal.shadowCss ?? "drop-shadow(0 24px 48px rgba(0, 0, 0, 0.25))",
          }}
          className="absolute inset-0"
        >
          <div
            ref={diagLeftRef}
            style={{ willChange: "transform" }}
            className="absolute inset-0 flex items-start justify-start"
          >
            <img
              src={pal.leftImg}
              alt=""
              draggable={false}
              className="w-full h-full object-cover select-none pointer-events-none"
            />
          </div>
          <div
            ref={diagRightRef}
            style={{ willChange: "transform" }}
            className="absolute inset-0 flex items-end justify-end"
          >
            <img
              src={pal.rightImg}
              alt=""
              draggable={false}
              className="w-full h-full object-cover select-none pointer-events-none"
            />
          </div>
        </div>
      )}

      <div
        style={{
          opacity: isCeramic ? 1 : 0,
          filter: "drop-shadow(0 20px 38px rgba(84, 52, 38, 0.18))",
          transition: "opacity 500ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
        className="absolute inset-0"
      >
        {WARM_CERAMIC_LAYERS.map((wc, idx) => (
          <div
            key={wc.id}
            ref={(el) => {
              wcLayerRefs.current[idx] = el;
            }}
            style={{ willChange: "transform" }}
            className="absolute inset-0 flex items-center justify-center"
          >
            <img
              src={wc.src}
              alt=""
              draggable={false}
              style={{ width: `${wc.widthVh}vh`, height: "auto" }}
              className="select-none pointer-events-none"
            />
          </div>
        ))}
      </div>

      {/* Ceramic-Pair family: naturally separated Left + Right ribbon clusters (zero cut!) */}
      {isCeramicPair && (
        <div
          style={{
            filter: pal.shadowCss ?? "drop-shadow(0 22px 42px rgba(0, 0, 0, 0.22))",
          }}
          className="absolute inset-0"
        >
          <div
            ref={cpLeftRef}
            style={{ willChange: "transform", left: "-14vw", width: "68vw", top: "-4vh", height: "108vh" }}
            className="absolute flex items-center justify-start"
          >
            <img
              src={pal.leftImg}
              alt=""
              draggable={false}
              className="w-full h-full object-cover object-right select-none pointer-events-none"
            />
          </div>
          <div
            ref={cpRightRef}
            style={{ willChange: "transform", right: "-14vw", width: "68vw", top: "-4vh", height: "108vh" }}
            className="absolute flex items-center justify-end"
          >
            <img
              src={pal.rightImg}
              alt=""
              draggable={false}
              className="w-full h-full object-cover object-left select-none pointer-events-none"
            />
          </div>
        </div>
      )}

      {/* Bloom family: single uncut 3D sculpture gliding smoothly sideways (zero cut seam!) */}
      {isBloom && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div
            ref={bloomLayerRef}
            style={{
              willChange: "transform",
              filter: pal.shadowCss ?? "drop-shadow(0 30px 60px rgba(0, 0, 0, 0.78))",
            }}
            className="w-[100vw] h-[100vh] flex items-center justify-center"
          >
            <img
              src={pal.bloomImg}
              alt=""
              draggable={false}
              className="w-full h-full object-contain select-none pointer-events-none"
            />
          </div>
        </div>
      )}
    </div>
  );
}
