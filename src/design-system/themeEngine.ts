import { invoke } from "@tauri-apps/api/core";
import type { SceneId } from "../ipc/events";

export type ShellThemeMode = "light" | "dark";

export interface WallpaperAccent {
  accent: string;
  accentBright: string;
  accentSoft: string;
  accentText: string;
}

/**
 * Wallpaper-matched accent palette so Start icon, battery fill, active toggles,
 * volume/brightness sliders, Focus 45, and Settings accents harmonize automatically.
 */
export const SCENE_ACCENTS: Record<string, WallpaperAccent> = {
  "neon-plum": {
    accent: "#9B87F5",
    accentBright: "#B09EFF",
    accentSoft: "rgba(155, 135, 245, 0.24)",
    accentText: "#FFFFFF",
  },
  "iridescent-pearl": {
    accent: "#7C8CF8",
    accentBright: "#94A2FF",
    accentSoft: "rgba(124, 140, 248, 0.22)",
    accentText: "#FFFFFF",
  },
  "warm-ceramic": {
    accent: "#D66D50",
    accentBright: "#E67E61",
    accentSoft: "rgba(214, 109, 80, 0.22)",
    accentText: "#FFFFFF",
  },
  "cobalt-wave": {
    accent: "#5C73F2",
    accentBright: "#7589FF",
    accentSoft: "rgba(92, 115, 242, 0.24)",
    accentText: "#FFFFFF",
  },
  "teal-porcelain": {
    accent: "#4E9A94",
    accentBright: "#60AFA8",
    accentSoft: "rgba(78, 154, 148, 0.22)",
    accentText: "#FFFFFF",
  },
  "amethyst-ceramic": {
    accent: "#A855C7",
    accentBright: "#BC6CDA",
    accentSoft: "rgba(168, 85, 199, 0.22)",
    accentText: "#FFFFFF",
  },
  "citrus-ceramic": {
    accent: "#D93878",
    accentBright: "#EC4C8C",
    accentSoft: "rgba(217, 56, 120, 0.22)",
    accentText: "#FFFFFF",
  },
  "crimson-ceramic": {
    accent: "#D93829",
    accentBright: "#EB4D3E",
    accentSoft: "rgba(217, 56, 41, 0.22)",
    accentText: "#FFFFFF",
  },
  "royal-violet": {
    accent: "#A855F7",
    accentBright: "#C084FC",
    accentSoft: "rgba(168, 85, 247, 0.24)",
    accentText: "#FFFFFF",
  },
  "neon-acid": {
    accent: "#E83E8C",
    accentBright: "#F556A0",
    accentSoft: "rgba(232, 62, 140, 0.24)",
    accentText: "#FFFFFF",
  },
  "cosmic-lime": {
    accent: "#8B5CF6",
    accentBright: "#A78BFA",
    accentSoft: "rgba(139, 92, 246, 0.24)",
    accentText: "#FFFFFF",
  },
  "periwinkle-bloom": {
    accent: "#7C7CF5",
    accentBright: "#9696FF",
    accentSoft: "rgba(124, 124, 245, 0.24)",
    accentText: "#FFFFFF",
  },
};

export function applyShellTheme(
  mode: ShellThemeMode,
  sceneId: SceneId | string,
  windowLabel?: string
): void {
  const root = document.documentElement;
  root.setAttribute("data-theme", mode);
  root.setAttribute("data-scene", sceneId);

  const palette = SCENE_ACCENTS[sceneId] ?? SCENE_ACCENTS["neon-plum"];
  root.style.setProperty("--win12-accent", palette.accent);
  root.style.setProperty("--win12-accent-bright", palette.accentBright);
  root.style.setProperty("--win12-accent-soft", palette.accentSoft);
  root.style.setProperty("--win12-accent-text", palette.accentText);

  if (windowLabel && windowLabel !== "wallpaper") {
    const backdropMode = mode === "dark" ? "acrylic-dark" : "acrylic-light";
    invoke("apply_window_backdrop", {
      windowLabel,
      mode: backdropMode,
      rounded: windowLabel !== "taskbar",
    }).catch(() => {
      // Non-Tauri browser preview fallback
    });
  }
}
