import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { WIN12_SPRING_FLUID } from "../../design-system/motion";
import { SCENE_LIST, SCENE_PALETTES } from "../../store/shellStore";
import type { SceneId } from "../../ipc/events";
import type { QualityPreset, RibbonBehavior } from "../wallpaper/SceneCanvas";
import {
  createRestorePoint,
  emergencyRestoreShell,
  getDeviceInfo,
  isTauriRuntime,
  openSystemRestoreUi,
  openWindowsSettingsPage,
  type DeviceInfo,
} from "../../ipc/commands";

export type ClockPosition = "top-center" | "center" | "top-left" | "top-right" | "custom";
export type ClockFontId = "display" | "modern" | "serif" | "mono" | "rounded";
export type TaskbarStyle = "dark" | "light" | "liquid-glass";
export type WidgetThemeMode = "auto" | "dark" | "light";

export interface ShellPreferences {
  taskbarStyle: TaskbarStyle;
  customAccent: string | null;
  startIconColor: string; // "default" or hex
  ribbonBehavior: RibbonBehavior;
  widgetTheme: WidgetThemeMode;
  startShowRecent: boolean;
  startGridCols: 4 | 5 | 6;
  startShowAllApps: boolean;
  glassBlurPx: number;
  taskbarHeight: number;
  dockIconSize: number;
  dockMagnify: boolean;
  clock24h: boolean;
  showDesktopClock: boolean;
  clockPosition: ClockPosition;
  clockX: number;
  clockY: number;
  clockFont: ClockFontId;
  clockWeight: 300 | 400 | 600 | 700 | 800;
  clockSize: number;
  clockColor: string; // "auto" or hex/rgb
  qualityPreset: QualityPreset;
}

export const DEFAULT_SHELL_PREFS: ShellPreferences = {
  taskbarStyle: "light",
  customAccent: null,
  startIconColor: "default",
  ribbonBehavior: "interactive",
  widgetTheme: "auto",
  startShowRecent: true,
  startGridCols: 5,
  startShowAllApps: true,
  glassBlurPx: 28,
  taskbarHeight: 48,
  dockIconSize: 24,
  dockMagnify: true,
  clock24h: true,
  showDesktopClock: true,
  clockPosition: "center",
  clockX: 50,
  clockY: 10,
  clockFont: "display",
  clockWeight: 700,
  clockSize: 86,
  clockColor: "auto",
  qualityPreset: "ultra",
};

interface SettingsWindowProps {
  scene: SceneId;
  onSceneChange: (scene: SceneId) => void;
  prefs: ShellPreferences;
  onPrefsChange: (patch: Partial<ShellPreferences>) => void;
  fps: number;
  gpuAutoReason: string;
  wallpaperAttached: boolean;
  taskbarHidden: boolean;
  onOpenNativePanel: () => void;
  onResetAll: () => void;
  onClose: () => void;
}

const ACCENT_SWATCHES = [
  { name: "Smooth Lavender", hex: "#A78BFA" },
  { name: "Smooth Silver", hex: "#D4D4DC" },
  { name: "Neon Magenta", hex: "#E91E8C" },
  { name: "Electric Blue", hex: "#38BDF8" },
  { name: "Mint Emerald", hex: "#34D399" },
  { name: "Warm Terracotta", hex: "#E07A5F" },
  { name: "Solar Amber", hex: "#FBBF24" },
  { name: "Rose Pink", hex: "#FB7185" },
];

const START_ICON_SWATCHES = [
  { name: "Windows Blue", value: "default", swatch: "linear-gradient(135deg,#60CDFF,#0067C0)" },
  { name: "Pure White", value: "#FFFFFF", swatch: "#FFFFFF" },
  { name: "Obsidian Ink", value: "#111827", swatch: "#111827" },
  { name: "Neon Lavender", value: "#A78BFA", swatch: "#A78BFA" },
  { name: "Crimson Rose", value: "#F43F5E", swatch: "#F43F5E" },
  { name: "Emerald Mint", value: "#10B981", swatch: "#10B981" },
  { name: "Solar Gold", value: "#F59E0B", swatch: "#F59E0B" },
];

const CLOCK_FONTS: { id: ClockFontId; label: string; sample: string; family: string }[] = [
  { id: "display", label: "Segoe Variable", sample: "12:23", family: "'Segoe UI Variable Display', 'Segoe UI', system-ui, sans-serif" },
  { id: "modern", label: "Geometric Sans", sample: "12:23", family: "'Inter', 'Helvetica Neue', Arial, sans-serif" },
  { id: "serif", label: "Editorial Serif", sample: "12:23", family: "'Georgia', 'Times New Roman', serif" },
  { id: "mono", label: "Tech Mono", sample: "12:23", family: "'Cascadia Code', 'Consolas', monospace" },
  { id: "rounded", label: "Soft Rounded", sample: "12:23", family: "'Trebuchet MS', 'Segoe UI', sans-serif" },
];

export function resolveClockFontFamily(id: ClockFontId): string {
  return CLOCK_FONTS.find((f) => f.id === id)?.family ?? CLOCK_FONTS[0].family;
}

function parseColorToHex(input: string): string | null {
  const s = input.trim();
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(s)) {
    if (s.length === 4) {
      return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toUpperCase();
    }
    return s.toUpperCase();
  }
  const rgb = s.match(/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i);
  if (rgb) {
    const r = Math.min(255, parseInt(rgb[1], 10));
    const g = Math.min(255, parseInt(rgb[2], 10));
    const b = Math.min(255, parseInt(rgb[3], 10));
    return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
  }
  return null;
}

export function SettingsWindow({
  scene,
  onSceneChange,
  prefs,
  onPrefsChange,
  fps,
  gpuAutoReason,
  wallpaperAttached,
  taskbarHidden,
  onOpenNativePanel,
  onResetAll,
  onClose,
}: SettingsWindowProps) {
  const [tab, setTab] = useState<
    "system" | "personalization" | "taskbar" | "startWidgets" | "clock" | "performance" | "shell" | "about"
  >("system");
  const [deviceInfo, setDeviceInfo] = useState<DeviceInfo | null>(null);

  useEffect(() => {
    void getDeviceInfo().then(setDeviceInfo);
  }, []);
  const [colorDraft, setColorDraft] = useState(prefs.customAccent ?? "#A78BFA");
  const [clockColorDraft, setClockColorDraft] = useState(
    prefs.clockColor === "auto" ? "#FFFFFF" : prefs.clockColor
  );

  const applyCustomAccentText = () => {
    const parsed = parseColorToHex(colorDraft);
    if (parsed) {
      onPrefsChange({ customAccent: parsed });
      setColorDraft(parsed);
    }
  };

  const applyCustomClockColorText = () => {
    const parsed = parseColorToHex(clockColorDraft);
    if (parsed) {
      onPrefsChange({ clockColor: parsed });
      setClockColorDraft(parsed);
    }
  };

  return (
    <motion.div
      drag
      dragMomentum={false}
      dragElastic={0.04}
      initial={{ opacity: 0, scale: 0.94, y: 20 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.94, y: 16 }}
      transition={WIN12_SPRING_FLUID}
      onClick={(e) => e.stopPropagation()}
      style={{
        borderRadius: "24px",
        width: "min(880px, 94vw)",
        height: "min(620px, 82vh)",
        top: "8%",
        left: "calc(50% - min(440px, 47vw))",
        background: "var(--pill-tray-bg, rgba(248, 248, 252, 0.88))",
        border: "var(--pill-border, 1px solid rgba(255, 255, 255, 0.62))",
        backdropFilter: "var(--pill-backdrop, blur(32px) saturate(185%))",
        WebkitBackdropFilter: "var(--pill-backdrop, blur(32px) saturate(185%))",
        boxShadow: "var(--pill-tray-shadow, 0 24px 56px rgba(15, 23, 42, 0.22))",
        color: "var(--pill-text, #18181B)",
      }}
      className="fixed z-40 flex flex-col overflow-hidden select-none"
    >
      {/* Titlebar */}
      <div
        className="h-[46px] px-4 flex items-center justify-between shrink-0 cursor-grab active:cursor-grabbing"
        style={{ borderBottom: "1px solid var(--pill-divider)" }}
      >
        <div className="flex items-center gap-2 text-[13.5px] font-semibold">
          <span>⚙</span>
          <span>Win12 Shell Settings</span>
        </div>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onClose}
          className="w-8 h-7 rounded-[8px] flex items-center justify-center hover:bg-rose-500 hover:text-white cursor-pointer text-[12px]"
        >
          ✕
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 flex min-h-0" onPointerDown={(e) => e.stopPropagation()}>
        {/* Left Category Rail */}
        <aside
          className="w-[200px] p-3 flex flex-col gap-1 shrink-0"
          style={{
            background: "var(--pill-tile-bg)",
            borderRight: "1px solid var(--pill-divider)",
          }}
        >
          {[
            { id: "system" as const, icon: "💻", label: "System & Windows" },
            { id: "personalization" as const, icon: "🎨", label: "3D Scenes & Ribbons" },
            { id: "taskbar" as const, icon: "🧭", label: "Taskbar & Colors" },
            { id: "startWidgets" as const, icon: "🧩", label: "Start & Widgets" },
            { id: "clock" as const, icon: "🕒", label: "Desktop Clock" },
            { id: "performance" as const, icon: "⚡", label: "Performance" },
            { id: "shell" as const, icon: "🪟", label: "Native Shell" },
            { id: "about" as const, icon: "🛡", label: "Safe Recovery" },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className="px-3 py-2 rounded-[10px] flex items-center gap-2.5 text-[12.5px] font-medium cursor-pointer text-left hover:bg-[var(--pill-tile-hover)]"
              style={{
                background: tab === item.id ? "var(--smooth-accent-soft)" : "transparent",
              }}
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </aside>

        {/* Settings Canvas */}
        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-5">
          {tab === "system" && (
            <div className="flex flex-col gap-5">
              {/* Real Windows 11 Device Header Card */}
              <div
                style={{ background: "var(--pill-tile-bg)", border: "1px solid var(--pill-divider)" }}
                className="p-4 rounded-[18px] flex items-center justify-between gap-4 flex-wrap"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    style={{
                      background: "linear-gradient(135deg, var(--smooth-accent), #6366F1)",
                      color: "#FFFFFF",
                    }}
                    className="w-12 h-12 rounded-[14px] flex items-center justify-center text-[20px] font-bold shadow-sm shrink-0"
                  >
                    {(deviceInfo?.username ?? "AZ").slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[15px] font-semibold truncate">
                      {deviceInfo?.computerName ?? "WIN12-PC"}
                    </div>
                    <div style={{ color: "var(--pill-muted)" }} className="text-[11.5px] truncate">
                      {deviceInfo?.osVersion ?? "Windows 11"} · {deviceInfo?.ramGb ?? 16} GB RAM
                    </div>
                    <div style={{ color: "var(--pill-muted)" }} className="text-[11px] truncate">
                      {deviceInfo?.cpuName ?? "x64 Processor"} · User: {deviceInfo?.username ?? "User"}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {(["light", "dark", "liquid-glass"] as const).map((m) => {
                    const active = prefs.taskbarStyle === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => onPrefsChange({ taskbarStyle: m })}
                        style={
                          active
                            ? { background: "var(--smooth-accent)", color: "var(--smooth-accent-ink)" }
                            : { background: "var(--pill-tile-hover)", color: "var(--pill-text)" }
                        }
                        className="px-3 py-1.5 rounded-full text-[11.5px] font-semibold cursor-pointer transition-all"
                      >
                        {m === "light" ? "Light" : m === "dark" ? "Dark" : "Glass"}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Native Windows 11 Settings Deep-Link Grid */}
              <div>
                <h3 className="text-[14px] font-semibold mb-1">Windows 11 Native Settings</h3>
                <p className="text-[11.5px] mb-3" style={{ color: "var(--pill-muted)" }}>
                  Every Windows 11 system page opens natively via ms-settings: with full OS compatibility.
                </p>
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    { icon: "🖥", title: "Display", desc: "Resolution, scaling, HDR", page: "display" },
                    { icon: "🔊", title: "Sound", desc: "Outputs, inputs, mixer", page: "sound" },
                    { icon: "📶", title: "Network & Internet", desc: "Wi-Fi, VPN, proxy", page: "wifi" },
                    { icon: "ᛒ", title: "Bluetooth & Devices", desc: "Pair audio, mouse, ink", page: "bluetooth" },
                    { icon: "🔋", title: "Power & Battery", desc: "Sleep, power modes", page: "power" },
                    { icon: "🎨", title: "Personalization", desc: "Themes, lock screen", page: "personalization" },
                    { icon: "📦", title: "Apps & Features", desc: "Installed apps, defaults", page: "apps" },
                    { icon: "👤", title: "Accounts", desc: "Windows Hello, sign-in", page: "accounts" },
                    { icon: "🕒", title: "Time & Language", desc: "Date, region, keyboard", page: "time" },
                    { icon: "🎮", title: "Gaming", desc: "Game Mode, captures", page: "gaming" },
                    { icon: "♿", title: "Accessibility", desc: "Contrast, narrator, zoom", page: "accessibility" },
                    { icon: "🔄", title: "Windows Update", desc: "Updates & security", page: "update" },
                  ].map((item) => (
                    <button
                      key={item.page}
                      type="button"
                      onClick={() => {
                        if (isTauriRuntime()) void openWindowsSettingsPage(item.page);
                      }}
                      style={{
                        background: "var(--pill-tile-bg)",
                        border: "1px solid var(--pill-divider)",
                      }}
                      className="p-3 rounded-[14px] text-left flex items-start gap-2.5 hover:bg-[var(--pill-tile-hover)] transition-colors cursor-pointer"
                    >
                      <span className="text-[16px] leading-none mt-0.5 shrink-0">{item.icon}</span>
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold truncate">{item.title}</div>
                        <div style={{ color: "var(--pill-muted)" }} className="text-[10.5px] truncate">
                          {item.desc}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === "personalization" && (
            <>
              {/* 3D Ribbon Motion Behavior */}
              <div>
                <h3 className="text-[14px] font-semibold mb-1">3D Ribbon Wallpaper Behavior</h3>
                <p className="text-[11.5px] mb-2.5" style={{ color: "var(--pill-muted)" }}>
                  Choose whether ribbons react to your mouse & widgets, stay parted sideways, or stay centered covering widgets.
                </p>
                <div className="grid grid-cols-3 gap-2.5">
                  {(
                    [
                      {
                        id: "interactive" as const,
                        title: "Interactive (Default)",
                        sub: "Parts sideways on widget focus & follows mouse",
                      },
                      {
                        id: "stay-sideways" as const,
                        title: "Keep Sideways",
                        sub: "Frozen parted to sides · ignores mouse",
                      },
                      {
                        id: "stay-centered" as const,
                        title: "Keep Centered",
                        sub: "Frozen centered covering widgets · ignores mouse",
                      },
                    ]
                  ).map((opt) => {
                    const active = prefs.ribbonBehavior === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onPrefsChange({ ribbonBehavior: opt.id })}
                        style={{
                          borderRadius: "var(--radius-card)",
                          background: active ? "var(--smooth-accent-soft)" : "var(--pill-tile-bg)",
                          border: active
                            ? "1.5px solid var(--smooth-accent)"
                            : "1px solid var(--pill-divider)",
                        }}
                        className="p-3 text-left cursor-pointer transition-transform hover:scale-[1.01]"
                      >
                        <div className="text-[12px] font-semibold">{opt.title}</div>
                        <div className="text-[10.5px] mt-0.5 leading-snug" style={{ color: "var(--pill-muted)" }}>
                          {opt.sub}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 9 Interactive Ribbon Scenes */}
              <div>
                <h3 className="text-[14px] font-semibold mb-1">Interactive 3D Ribbon Scenes ({SCENE_LIST.length})</h3>
                <p className="text-[11.5px] mb-3" style={{ color: "var(--pill-muted)" }}>
                  Every scene features depth-layered ribbons. You can also drop custom images or MP4/WebM live videos onto Bar 4.
                </p>
                <div className="grid grid-cols-3 gap-2.5">
                  {SCENE_LIST.map((id) => {
                    const pal = SCENE_PALETTES[id];
                    const active = scene === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onSceneChange(id)}
                        style={{
                          borderRadius: "var(--radius-card)",
                          border: active
                            ? "2px solid var(--smooth-accent)"
                            : "1px solid var(--pill-divider)",
                          background: "var(--pill-tile-bg)",
                        }}
                        className="p-2 flex flex-col gap-1.5 text-left cursor-pointer transition-transform hover:scale-[1.02]"
                      >
                        <div
                          className="h-14 w-full rounded-[9px] overflow-hidden flex items-center justify-center"
                          style={{ background: pal.backdropCss }}
                        >
                          <img
                            src={pal.thumbImg}
                            alt={pal.label}
                            style={{ filter: pal.ribbonFilter === "none" ? undefined : pal.ribbonFilter }}
                            className="w-full h-full object-contain scale-110"
                          />
                        </div>
                        <div className="text-[11.5px] font-semibold truncate">{pal.label}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {tab === "taskbar" && (
            <div className="flex flex-col gap-5">
              {/* Taskbar & Tray Surface Style */}
              <div>
                <h3 className="text-[14px] font-semibold mb-0.5">Taskbar & Tray Surface</h3>
                <p className="text-[11px] mb-2.5" style={{ color: "var(--pill-muted)" }}>
                  Switch all 5 floating taskbar pills and extending trays between Obsidian Black, Pure White, or iOS Liquid Glass
                </p>
                <div className="grid grid-cols-3 gap-2.5">
                  {(
                    [
                      {
                        id: "dark" as const,
                        title: "Obsidian Black",
                        sub: "Deep matte dark glass",
                        previewBg: "linear-gradient(135deg, #14141A, #09090D)",
                        previewBorder: "1px solid rgba(255,255,255,0.16)",
                        dotColor: "#FFFFFF",
                      },
                      {
                        id: "light" as const,
                        title: "Pure White",
                        sub: "Crisp frosted porcelain",
                        previewBg: "linear-gradient(135deg, #FFFFFF, #EDF1F7)",
                        previewBorder: "1px solid rgba(15,23,42,0.14)",
                        dotColor: "#111318",
                      },
                      {
                        id: "liquid-glass" as const,
                        title: "iOS Liquid Glass",
                        sub: "Crystal refraction & rim",
                        previewBg:
                          "linear-gradient(160deg, rgba(255,255,255,0.42) 0%, rgba(167,139,250,0.22) 52%, rgba(56,189,248,0.28) 100%)",
                        previewBorder: "1px solid rgba(255,255,255,0.65)",
                        dotColor: "#FFFFFF",
                      },
                    ]
                  ).map((opt) => {
                    const active = prefs.taskbarStyle === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onPrefsChange({ taskbarStyle: opt.id })}
                        style={{
                          borderRadius: "var(--radius-card)",
                          background: active ? "var(--smooth-accent-soft)" : "var(--pill-tile-bg)",
                          border: active
                            ? "1.5px solid var(--smooth-accent)"
                            : "1px solid var(--pill-divider)",
                        }}
                        className="p-2.5 flex flex-col gap-2 text-left cursor-pointer transition-transform hover:scale-[1.02]"
                      >
                        <div
                          style={{
                            background: opt.previewBg,
                            border: opt.previewBorder,
                            boxShadow:
                              opt.id === "liquid-glass"
                                ? "inset 0 1.5px 1px rgba(255,255,255,0.8), 0 6px 16px rgba(0,0,0,0.22)"
                                : "0 4px 12px rgba(0,0,0,0.18)",
                          }}
                          className="h-9 w-full rounded-full flex items-center justify-center gap-1.5 px-3"
                        >
                          <span className="w-2.5 h-2.5 rounded-full" style={{ background: opt.dotColor, opacity: 0.9 }} />
                          <span className="w-2.5 h-2.5 rounded-full" style={{ background: "var(--smooth-accent)" }} />
                          <span className="w-6 h-1.5 rounded-full" style={{ background: opt.dotColor, opacity: 0.45 }} />
                        </div>
                        <div>
                          <div className="text-[12px] font-semibold leading-tight">{opt.title}</div>
                          <div className="text-[10px] mt-0.5" style={{ color: "var(--pill-muted)" }}>
                            {opt.sub}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Windows Start Icon Color */}
              <div>
                <h3 className="text-[14px] font-semibold mb-0.5">Windows Start Icon Color</h3>
                <p className="text-[11px] mb-2.5" style={{ color: "var(--pill-muted)" }}>
                  Customize the 4-pane Start icon color in the Main Bar to any color you like
                </p>
                <div className="flex items-center gap-2 flex-wrap">
                  {START_ICON_SWATCHES.map((sw) => {
                    const active = prefs.startIconColor.toLowerCase() === sw.value.toLowerCase();
                    return (
                      <button
                        key={sw.value}
                        type="button"
                        onClick={() => onPrefsChange({ startIconColor: sw.value })}
                        title={sw.name}
                        style={{
                          background: sw.swatch,
                          outline: active ? "2px solid var(--smooth-accent)" : "1px solid rgba(255,255,255,0.25)",
                          outlineOffset: "2px",
                        }}
                        className="w-7 h-7 rounded-full cursor-pointer transition-transform hover:scale-110"
                      />
                    );
                  })}
                  <label className="win12-chip !py-1 !px-2.5 !text-[11.5px] cursor-pointer flex items-center gap-1.5">
                    Custom
                    <input
                      type="color"
                      value={prefs.startIconColor === "default" ? "#2899F5" : prefs.startIconColor}
                      onChange={(e) => onPrefsChange({ startIconColor: e.target.value.toUpperCase() })}
                      className="w-4 h-4 bg-transparent border-none cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              {/* Accent Color + Custom Hex / RGB Input */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h3 className="text-[14px] font-semibold">Tray & Taskbar Accent Color</h3>
                    <p className="text-[11px]" style={{ color: "var(--pill-muted)" }}>
                      Applies live to Control Center, Smart Bar, sliders, toggles, and dock highlights
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap mb-3">
                  {ACCENT_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      onClick={() => {
                        onPrefsChange({ customAccent: sw.hex });
                        setColorDraft(sw.hex);
                      }}
                      title={sw.name}
                      style={{
                        background: sw.hex,
                        outline:
                          prefs.customAccent?.toUpperCase() === sw.hex.toUpperCase()
                            ? "2px solid var(--pill-text)"
                            : "none",
                        outlineOffset: "2px",
                      }}
                      className="w-7 h-7 rounded-full cursor-pointer transition-transform hover:scale-110"
                    />
                  ))}
                  <label className="win12-chip !py-1 !px-2.5 !text-[11.5px] cursor-pointer">
                    Picker
                    <input
                      type="color"
                      value={prefs.customAccent ?? "#A78BFA"}
                      onChange={(e) => {
                        onPrefsChange({ customAccent: e.target.value.toUpperCase() });
                        setColorDraft(e.target.value.toUpperCase());
                      }}
                      className="w-4 h-4 bg-transparent border-none cursor-pointer"
                    />
                  </label>
                </div>

                {/* Manual Hex or RGB input */}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={colorDraft}
                    onChange={(e) => setColorDraft(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && applyCustomAccentText()}
                    placeholder="#A78BFA or rgb(167, 139, 250)"
                    style={{
                      background: "var(--pill-tile-bg)",
                      border: "1px solid var(--pill-divider)",
                    }}
                    className="flex-1 h-9 px-3 rounded-[10px] text-[12px] font-mono outline-none"
                  />
                  <button
                    type="button"
                    onClick={applyCustomAccentText}
                    style={{ background: "var(--smooth-accent)", color: "var(--smooth-accent-ink)" }}
                    className="h-9 px-3.5 rounded-[10px] text-[12px] font-semibold cursor-pointer hover:brightness-110"
                  >
                    Apply Color
                  </button>
                </div>
              </div>

              {/* Taskbar Height & App Icon Size */}
              <div className="flex flex-col gap-3.5 pt-2" style={{ borderTop: "1px solid var(--pill-divider)" }}>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[13px] font-semibold">Taskbar Size (Height)</div>
                    <div className="text-[11px]" style={{ color: "var(--pill-muted)" }}>
                      Adjust floating pill height across all 5 taskbar pills
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={40}
                      max={64}
                      value={prefs.taskbarHeight}
                      onChange={(e) => onPrefsChange({ taskbarHeight: Number(e.target.value) })}
                      style={{ accentColor: "var(--smooth-accent)" }}
                      className="w-32 cursor-pointer"
                    />
                    <span className="text-[11.5px] font-mono w-10 text-right">{prefs.taskbarHeight}px</span>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[13px] font-semibold">App Icon Size</div>
                    <div className="text-[11px]" style={{ color: "var(--pill-muted)" }}>
                      Scale pinned and running app icons in the center dock
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={18}
                      max={34}
                      value={prefs.dockIconSize}
                      onChange={(e) => onPrefsChange({ dockIconSize: Number(e.target.value) })}
                      style={{ accentColor: "var(--smooth-accent)" }}
                      className="w-32 cursor-pointer"
                    />
                    <span className="text-[11.5px] font-mono w-10 text-right">{prefs.dockIconSize}px</span>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[13px] font-semibold">Smooth Magnify Animation</div>
                    <div className="text-[11px]" style={{ color: "var(--pill-muted)" }}>
                      Fluid fisheye wave magnification when hovering across dock icons
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPrefsChange({ dockMagnify: !prefs.dockMagnify })}
                    style={
                      prefs.dockMagnify
                        ? { background: "var(--smooth-accent)", color: "var(--smooth-accent-ink)" }
                        : undefined
                    }
                    className="win12-chip !py-1 !px-3.5 !text-[11.5px] font-semibold"
                  >
                    {prefs.dockMagnify ? "Enabled" : "Off"}
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[13px] font-semibold">Frosted Glass Blur</div>
                    <div className="text-[11px]" style={{ color: "var(--pill-muted)" }}>
                      Backdrop blur radius across taskbar, Start, and widgets
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={14}
                      max={38}
                      value={prefs.glassBlurPx}
                      onChange={(e) => onPrefsChange({ glassBlurPx: Number(e.target.value) })}
                      style={{ accentColor: "var(--smooth-accent)" }}
                      className="w-32 cursor-pointer"
                    />
                    <span className="text-[11.5px] font-mono w-10 text-right">{prefs.glassBlurPx}px</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === "startWidgets" && (
            <div className="flex flex-col gap-5">
              {/* Widget Theme (Auto / Dark / White) */}
              <div>
                <h3 className="text-[14px] font-semibold mb-1">Desktop Widget Theme</h3>
                <p className="text-[11.5px] mb-2.5" style={{ color: "var(--pill-muted)" }}>
                  Keep widgets matched to your wallpaper, or force crisp Dark Glass or Pure White cards
                </p>
                <div className="grid grid-cols-3 gap-2.5">
                  {(
                    [
                      { id: "auto" as const, title: "Auto (Wallpaper)", sub: "Adapts to current scene" },
                      { id: "dark" as const, title: "Dark Glass", sub: "Deep obsidian frosted cards" },
                      { id: "light" as const, title: "Pure White", sub: "Bright porcelain cards" },
                    ]
                  ).map((opt) => {
                    const active = prefs.widgetTheme === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onPrefsChange({ widgetTheme: opt.id })}
                        style={{
                          borderRadius: "var(--radius-card)",
                          background: active ? "var(--smooth-accent-soft)" : "var(--pill-tile-bg)",
                          border: active
                            ? "1.5px solid var(--smooth-accent)"
                            : "1px solid var(--pill-divider)",
                        }}
                        className="p-3 text-left cursor-pointer"
                      >
                        <div className="text-[12.5px] font-semibold">{opt.title}</div>
                        <div className="text-[10.5px] mt-0.5" style={{ color: "var(--pill-muted)" }}>
                          {opt.sub}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Start Menu Customization */}
              <div className="flex flex-col gap-3.5 pt-3" style={{ borderTop: "1px solid var(--pill-divider)" }}>
                <h3 className="text-[14px] font-semibold">Start Menu Layout</h3>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[13px] font-semibold">Pinned Grid Columns</div>
                    <div className="text-[11px]" style={{ color: "var(--pill-muted)" }}>
                      Number of app icons per row in Start Menu
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {([4, 5, 6] as const).map((cols) => (
                      <button
                        key={cols}
                        type="button"
                        onClick={() => onPrefsChange({ startGridCols: cols })}
                        style={
                          prefs.startGridCols === cols
                            ? { background: "var(--smooth-accent)", color: "var(--smooth-accent-ink)" }
                            : { background: "var(--pill-tile-bg)" }
                        }
                        className="w-9 h-8 rounded-[9px] text-[12px] font-semibold cursor-pointer"
                      >
                        {cols}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[13px] font-semibold">Show Recent Activity Tab</div>
                    <div className="text-[11px]" style={{ color: "var(--pill-muted)" }}>
                      Display the Recent files & documents tab in Start
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPrefsChange({ startShowRecent: !prefs.startShowRecent })}
                    style={
                      prefs.startShowRecent
                        ? { background: "var(--smooth-accent)", color: "var(--smooth-accent-ink)" }
                        : undefined
                    }
                    className="win12-chip !py-1 !px-3.5 !text-[11.5px] font-semibold"
                  >
                    {prefs.startShowRecent ? "Visible" : "Hidden"}
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[13px] font-semibold">Show All Apps Tab</div>
                    <div className="text-[11px]" style={{ color: "var(--pill-muted)" }}>
                      Display alphabetical All Apps directory inside Start
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPrefsChange({ startShowAllApps: !prefs.startShowAllApps })}
                    style={
                      prefs.startShowAllApps
                        ? { background: "var(--smooth-accent)", color: "var(--smooth-accent-ink)" }
                        : undefined
                    }
                    className="win12-chip !py-1 !px-3.5 !text-[11.5px] font-semibold"
                  >
                    {prefs.startShowAllApps ? "Visible" : "Hidden"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === "clock" && (
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[13.5px] font-semibold">Show Desktop Clock</div>
                  <div className="text-[11px]" style={{ color: "var(--pill-muted)" }}>
                    Display live clock & date directly on your desktop
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onPrefsChange({ clock24h: !prefs.clock24h })}
                    className="win12-chip !py-1 !px-3 !text-[11.5px]"
                  >
                    {prefs.clock24h ? "24-Hour" : "12-Hour"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onPrefsChange({ showDesktopClock: !prefs.showDesktopClock })}
                    style={
                      prefs.showDesktopClock
                        ? { background: "var(--smooth-accent)", color: "var(--smooth-accent-ink)" }
                        : undefined
                    }
                    className="win12-chip !py-1 !px-3 !text-[11.5px] font-semibold"
                  >
                    {prefs.showDesktopClock ? "Visible" : "Hidden"}
                  </button>
                </div>
              </div>

              <div>
                <div className="text-[12.5px] font-semibold mb-2">Clock Position</div>
                <div className="grid grid-cols-5 gap-1.5">
                  {(
                    [
                      { id: "top-center", label: "Top Center" },
                      { id: "center", label: "Center" },
                      { id: "top-left", label: "Top Left" },
                      { id: "top-right", label: "Top Right" },
                      { id: "custom", label: "Custom X/Y" },
                    ] as const
                  ).map((pos) => (
                    <button
                      key={pos.id}
                      type="button"
                      onClick={() => onPrefsChange({ clockPosition: pos.id })}
                      style={
                        prefs.clockPosition === pos.id
                          ? { background: "var(--smooth-accent)", color: "var(--smooth-accent-ink)" }
                          : { background: "var(--pill-tile-bg)" }
                      }
                      className="py-1.5 px-2 rounded-[10px] text-[11.5px] font-medium cursor-pointer"
                    >
                      {pos.label}
                    </button>
                  ))}
                </div>

                {prefs.clockPosition === "custom" && (
                  <div className="grid grid-cols-2 gap-3 mt-3 p-3 rounded-[12px]" style={{ background: "var(--pill-tile-bg)" }}>
                    <div className="flex items-center justify-between gap-2 text-[11.5px]">
                      <span>Horizontal (X)</span>
                      <input
                        type="range"
                        min={12}
                        max={88}
                        value={prefs.clockX}
                        onChange={(e) => onPrefsChange({ clockX: Number(e.target.value) })}
                        style={{ accentColor: "var(--smooth-accent)" }}
                        className="w-28 cursor-pointer"
                      />
                      <span className="font-mono w-8 text-right">{prefs.clockX}%</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11.5px]">
                      <span>Vertical (Y)</span>
                      <input
                        type="range"
                        min={8}
                        max={75}
                        value={prefs.clockY}
                        onChange={(e) => onPrefsChange({ clockY: Number(e.target.value) })}
                        style={{ accentColor: "var(--smooth-accent)" }}
                        className="w-28 cursor-pointer"
                      />
                      <span className="font-mono w-8 text-right">{prefs.clockY}%</span>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <div className="text-[12.5px] font-semibold mb-2">Clock Font</div>
                <div className="grid grid-cols-5 gap-1.5">
                  {CLOCK_FONTS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onPrefsChange({ clockFont: f.id })}
                      style={
                        prefs.clockFont === f.id
                          ? { background: "var(--smooth-accent)", color: "var(--smooth-accent-ink)" }
                          : { background: "var(--pill-tile-bg)" }
                      }
                      className="p-2 rounded-[10px] flex flex-col items-center gap-0.5 cursor-pointer"
                    >
                      <span style={{ fontFamily: f.family }} className="text-[16px] font-semibold">
                        {f.sample}
                      </span>
                      <span className="text-[10px] opacity-80 truncate max-w-full">{f.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between text-[12px] font-semibold mb-1.5">
                    <span>Clock Size</span>
                    <span className="font-mono">{prefs.clockSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={44}
                    max={120}
                    value={prefs.clockSize}
                    onChange={(e) => onPrefsChange({ clockSize: Number(e.target.value) })}
                    style={{ accentColor: "var(--smooth-accent)" }}
                    className="w-full cursor-pointer"
                  />
                </div>
                <div>
                  <div className="text-[12px] font-semibold mb-1.5">Font Boldness</div>
                  <div className="flex items-center gap-1">
                    {([300, 400, 600, 700, 800] as const).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => onPrefsChange({ clockWeight: w })}
                        style={
                          prefs.clockWeight === w
                            ? { background: "var(--smooth-accent)", color: "var(--smooth-accent-ink)" }
                            : { background: "var(--pill-tile-bg)" }
                        }
                        className="flex-1 py-1 rounded-[8px] text-[11px] font-mono cursor-pointer"
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <div className="text-[12.5px] font-semibold mb-2">Clock Color</div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => onPrefsChange({ clockColor: "auto" })}
                    style={
                      prefs.clockColor === "auto"
                        ? { background: "var(--smooth-accent)", color: "var(--smooth-accent-ink)" }
                        : { background: "var(--pill-tile-bg)" }
                    }
                    className="px-3 py-1.5 rounded-full text-[11.5px] font-medium cursor-pointer"
                  >
                    Auto Contrast
                  </button>
                  {["#FFFFFF", "#18181B", "#A78BFA", "#F472B6", "#38BDF8", "#FDE047"].map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => {
                        onPrefsChange({ clockColor: hex });
                        setClockColorDraft(hex);
                      }}
                      style={{
                        background: hex,
                        outline:
                          prefs.clockColor.toUpperCase() === hex
                            ? "2px solid var(--smooth-accent)"
                            : "1px solid rgba(255,255,255,0.25)",
                        outlineOffset: "2px",
                      }}
                      className="w-6 h-6 rounded-full cursor-pointer"
                    />
                  ))}
                  <input
                    type="text"
                    value={clockColorDraft}
                    onChange={(e) => setClockColorDraft(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && applyCustomClockColorText()}
                    placeholder="#FFFFFF or rgb(...)"
                    style={{
                      background: "var(--pill-tile-bg)",
                      border: "1px solid var(--pill-divider)",
                    }}
                    className="w-36 h-8 px-2.5 rounded-[9px] text-[11.5px] font-mono outline-none"
                  />
                  <button
                    type="button"
                    onClick={applyCustomClockColorText}
                    className="win12-chip !py-1 !px-2.5 !text-[11px]"
                  >
                    Set
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === "performance" && (
            <div className="flex flex-col gap-4">
              <div>
                <h3 className="text-[14px] font-semibold mb-1">Live Scenes GPU Quality</h3>
                <p className="text-[11.5px] mb-3" style={{ color: "var(--pill-muted)" }}>
                  Tune compositor pacing for desktops or laptops
                </p>
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    { id: "ultra" as const, title: "Ultra (4K)", sub: "Full 60+ FPS" },
                    { id: "balanced" as const, title: "Balanced", sub: "Smooth · Low GPU" },
                    { id: "eco" as const, title: "Eco (Battery)", sub: "30 FPS cap" },
                  ].map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => onPrefsChange({ qualityPreset: q.id })}
                      style={{
                        borderRadius: "var(--radius-card)",
                        background:
                          prefs.qualityPreset === q.id
                            ? "var(--smooth-accent-soft)"
                            : "var(--pill-tile-bg)",
                        border:
                          prefs.qualityPreset === q.id
                            ? "1px solid var(--smooth-accent)"
                            : "1px solid var(--pill-divider)",
                      }}
                      className="p-3 text-left cursor-pointer"
                    >
                      <div className="text-[12.5px] font-semibold">{q.title}</div>
                      <div className="text-[10.5px] mt-0.5" style={{ color: "var(--pill-muted)" }}>
                        {q.sub}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div
                style={{ borderRadius: "var(--radius-card)", background: "var(--pill-tile-bg)" }}
                className="p-3.5 flex items-center justify-between text-[12px]"
              >
                <div>
                  <div className="font-semibold">Live Telemetry</div>
                  <div className="text-[11px]" style={{ color: "var(--pill-muted)" }}>
                    Fullscreen & Battery Guard: {gpuAutoReason}
                  </div>
                </div>
                <span className="font-mono text-[14px] font-bold" style={{ color: "var(--smooth-accent)" }}>
                  {fps} FPS
                </span>
              </div>
            </div>
          )}

          {tab === "shell" && (
            <div className="flex flex-col gap-3">
              <h3 className="text-[14px] font-semibold">Native Windows 11 Integration</h3>
              <div
                style={{ borderRadius: "var(--radius-card)", background: "var(--pill-tile-bg)" }}
                className="p-3.5 flex items-center justify-between"
              >
                <div>
                  <div className="text-[12.5px] font-semibold">WorkerW Wallpaper & Taskbar Controls</div>
                  <div className="text-[11px]" style={{ color: "var(--pill-muted)" }}>
                    Wallpaper: {wallpaperAttached ? "Attached behind icons" : "Windowed"} · Native Taskbar:{" "}
                    {taskbarHidden ? "Hidden (Protected)" : "Visible"}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenNativePanel();
                  }}
                  className="win12-chip !py-1.5 !px-3 !text-[11.5px] font-semibold"
                  style={{ background: "var(--smooth-accent)", color: "var(--smooth-accent-ink)" }}
                >
                  Open Native OS
                </button>
              </div>

              <div
                style={{ borderRadius: "var(--radius-card)", background: "var(--pill-tile-bg)" }}
                className="p-3.5 flex items-center justify-between"
              >
                <div>
                  <div className="text-[12.5px] font-semibold">Reset Local Layouts & Preferences</div>
                  <div className="text-[11px]" style={{ color: "var(--pill-muted)" }}>
                    Clears saved widget positions, custom accent, clock, and taskbar size
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onResetAll}
                  className="win12-chip !py-1.5 !px-3 !text-[11.5px] text-rose-400"
                >
                  Reset All
                </button>
              </div>
            </div>
          )}

          {tab === "about" && (
            <div className="flex flex-col gap-3.5 text-[12.5px]">
              <h3 className="text-[14px] font-semibold">Windows 11 System Restore Point & Safe Recovery</h3>
              <p style={{ color: "var(--pill-muted)" }}>
                Create a real Windows 11 System Restore Point right from Win12 Shell so you can always roll back Windows safely if anything goes wrong. Every native shell action is also guarded by a Rust panic hook and exit handler.
              </p>

              <div
                style={{
                  borderRadius: "var(--radius-card)",
                  background: "linear-gradient(135deg, rgba(16, 185, 129, 0.14), rgba(56, 189, 248, 0.08))",
                  border: "1px solid rgba(16, 185, 129, 0.32)",
                }}
                className="p-3.5 flex flex-col gap-2.5"
              >
                <div className="font-semibold text-[13px]">🛡 One-Click Windows 11 Safety Controls</div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      void createRestorePoint("Win12 Shell Safe Backup")
                        .then((m) => alert(m))
                        .catch((e) => alert(String(e)));
                    }}
                    style={{ background: "#10B981", color: "#042F2E" }}
                    className="px-3.5 py-2 rounded-[10px] text-[12px] font-bold cursor-pointer hover:brightness-110"
                  >
                    + Create Windows Restore Point
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void openSystemRestoreUi().catch((e) => alert(String(e)));
                    }}
                    className="win12-chip !py-2 !px-3 !text-[12px]"
                  >
                    Open Windows System Restore (rstrui)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void emergencyRestoreShell().then((m) => alert(m));
                    }}
                    className="px-3.5 py-2 rounded-[10px] text-[12px] font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/35 hover:bg-rose-500/30 cursor-pointer"
                  >
                    Restore Stock Windows 11 Taskbar
                  </button>
                </div>
              </div>

              <div
                style={{ borderRadius: "var(--radius-card)", background: "var(--pill-tile-bg)" }}
                className="p-3.5 font-mono text-[11.5px]"
              >
                <div># Offline emergency rescue (double-click anytime):</div>
                <div className="mt-1" style={{ color: "var(--smooth-accent)" }}>
                  EMERGENCY-RESTORE-WINDOWS-11.bat
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
