export type SceneId =
  | "neon-plum"
  | "iridescent-pearl"
  | "warm-ceramic"
  | "cobalt-wave"
  | "teal-porcelain"
  | "amethyst-ceramic"
  | "citrus-ceramic"
  | "crimson-ceramic"
  | "royal-violet"
  | "neon-acid"
  | "cosmic-lime"
  | "periwinkle-bloom"
  | "deep-sapphire";

export type QualityPreset = "eco" | "balanced" | "ultra";

export type WidgetSize = "small" | "medium" | "large";

export type WidgetKind =
  | "weather"
  | "calendar"
  | "stocks"
  | "todo"
  | "system"
  | "media"
  | "clock";

export interface PlacedWidget {
  instanceId: string;
  kind: WidgetKind;
  size: WidgetSize;
  x: number;
  y: number;
}

export interface WidgetRect {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface NormalizedWidgetBounds {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ShellAppItem {
  id: string;
  name: string;
  glyph: string;
  bg: string;
  category?: string;
  mostUsed?: boolean;
  pinned?: boolean;
  running?: boolean;
}

export interface WifiNetwork {
  ssid: string;
  signal: 1 | 2 | 3 | 4;
  secured: boolean;
  connected: boolean;
  known?: boolean;
  location_blocked?: boolean;
}

export interface BluetoothDevice {
  id: string;
  name: string;
  kind: "audio" | "headphones" | "earbuds" | "mouse" | "keyboard" | "phone";
  battery?: number;
  connected: boolean;
  paired?: boolean;
}

export interface ExplorerEntry {
  name: string;
  path: string;
  isDir: boolean;
  sizeBytes: number;
  modified: string;
  ext: string;
}

export interface KnownFolders {
  home: string;
  desktop: string;
  documents: string;
  downloads: string;
  pictures: string;
  drives: { label: string; path: string }[];
}

export interface NativeShellStatus {
  isWindows: boolean;
  workerWAttached: boolean;
  taskbarHidden: boolean;
  globalCursorActive: boolean;
  fullscreenPaused: boolean;
  fullscreenApp: string | null;
  volumePercent: number;
  muted: boolean;
  runningAppsCount: number;
}

export const WIDGET_SIZE_MAP: Record<WidgetSize, { width: number; height: number; label: string }> = {
  small: { width: 210, height: 158, label: "S" },
  medium: { width: 320, height: 196, label: "M" },
  large: { width: 344, height: 318, label: "L" },
};
