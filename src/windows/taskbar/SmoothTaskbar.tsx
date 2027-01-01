import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { SceneId, ShellAppItem } from "../../ipc/events";
import { closeNativeWindow, focusNativeWindow, isTauriRuntime, type NativeWindowInfo } from "../../ipc/commands";
import { SCENE_PALETTES } from "../../store/shellStore";
import { WIN12_SPRING_SNAPPY } from "../../design-system/motion";
import {
  BatteryIcon,
  BluetoothIcon,
  SearchIcon,
  StartIcon,
  TaskViewIcon,
  VolumeIcon,
  WifiIcon,
  Win11AppIcon,
} from "../../design-system/icons/Win12Icons";
import type { MediaTrackState } from "../smartbar/SmartBarFlyout";
import type { NetSample } from "./NetworkGraphFlyout";

interface SmoothTaskbarProps {
  // Customization
  taskbarHeight: number;
  dockIconSize: number;
  dockMagnify: boolean;
  startIconColor?: string;
  batteryPercent?: number;
  // Bar 1: System tray pill + in-place morphing Control Center slot
  wifiEnabled: boolean;
  volume: number;
  onVolumeChange: (val: number) => void;
  quickSettingsOpen: boolean;
  onToggleQuickSettings: () => void;
  quickSettingsSlot?: React.ReactNode;
  btToast: { deviceId: string; deviceName: string } | null;
  onDisconnectBtToast: (id: string) => void;
  // Bar 2: Smart bar pill + in-place morphing Smart Bar slot
  username?: string;
  media: MediaTrackState;
  focusSecondsLeft: number | null;
  smartBarAlert?: string | null;
  smartBarOpen: boolean;
  externalSmartDropOver?: boolean;
  onToggleSmartBar: () => void;
  onToggleMediaPlay?: () => void;
  onMediaPrev?: () => void;
  onMediaNext?: () => void;
  onDropFilesToSmartBar?: (files: FileList) => void;
  smartBarSlot?: React.ReactNode;
  // Bar 3: Center dock + virtual desktops
  apps: ShellAppItem[];
  runningWindows: NativeWindowInfo[];
  onWindowPreviewChange?: (open: boolean) => void;
  activeAppId: string;
  startOpen: boolean;
  desktopsOpen: boolean;
  activeDesktopIndex: number;
  desktopCount: number;
  onToggleStart: () => void;
  onToggleDesktops: () => void;
  onOpenSearch: () => void;
  onSelectApp: (id: string) => void;
  onTogglePinApp: (id: string) => void;
  onCloseApp: (id: string) => void;
  // Bar 4: Wallpaper quick pill + in-place morphing Wallpaper Picker slot
  scene: SceneId;
  customWallpaper: string | null;
  customWallpaperIsVideo?: boolean;
  wallpaperPickerOpen: boolean;
  onToggleWallpaperPicker: () => void;
  onDropWallpaperFile?: (file: File) => void;
  wallpaperSlot?: React.ReactNode;
  // Bar 5: Live Network Speed pill + in-place morphing Network Graph slot
  netSpeed: NetSample;
  networkGraphOpen: boolean;
  onToggleNetworkGraph: () => void;
  networkGraphSlot?: React.ReactNode;
  // Right-click taskbar context menu
  onTaskbarContextMenu: (x: number, y: number) => void;
}

function formatShortTimer(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function SmoothTaskbar({
  taskbarHeight,
  dockIconSize,
  dockMagnify,
  startIconColor = "default",
  batteryPercent = 86,
  wifiEnabled,
  volume,
  onVolumeChange,
  quickSettingsOpen,
  onToggleQuickSettings,
  quickSettingsSlot,
  btToast,
  onDisconnectBtToast,
  username = "Azhaan",
  media,
  focusSecondsLeft,
  smartBarAlert,
  smartBarOpen,
  externalSmartDropOver = false,
  onToggleSmartBar,
  onToggleMediaPlay,
  onMediaPrev,
  onMediaNext,
  onDropFilesToSmartBar,
  smartBarSlot,
  apps,
  runningWindows,
  onWindowPreviewChange,
  activeAppId,
  startOpen,
  desktopsOpen,
  activeDesktopIndex,
  desktopCount,
  onToggleStart,
  onToggleDesktops,
  onOpenSearch,
  onSelectApp,
  onTogglePinApp,
  onCloseApp,
  scene,
  customWallpaper,
  customWallpaperIsVideo = false,
  wallpaperPickerOpen,
  onToggleWallpaperPicker,
  onDropWallpaperFile,
  wallpaperSlot,
  netSpeed,
  networkGraphOpen,
  onToggleNetworkGraph,
  networkGraphSlot,
  onTaskbarContextMenu,
}: SmoothTaskbarProps) {
  const [now, setNow] = useState(() => new Date());
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [hoveredAppIdx, setHoveredAppIdx] = useState<number | null>(null);
  const [previewAppId, setPreviewAppId] = useState<string | null>(null);
  const dragFocusTimerRef = useRef<number | null>(null);
  const previewHideTimerRef = useRef<number | null>(null);

  const openPreview = (id: string | null) => {
    if (previewHideTimerRef.current) {
      window.clearTimeout(previewHideTimerRef.current);
      previewHideTimerRef.current = null;
    }
    setPreviewAppId(id);
    onWindowPreviewChange?.(id !== null);
  };

  const scheduleHidePreview = () => {
    if (previewHideTimerRef.current) window.clearTimeout(previewHideTimerRef.current);
    previewHideTimerRef.current = window.setTimeout(() => {
      setPreviewAppId(null);
      onWindowPreviewChange?.(false);
    }, 180);
  };

  const matchWindowsForApp = (appId: string, appName: string): NativeWindowInfo[] => {
    const low = appId.toLowerCase();
    if (low.startsWith("dyn-")) {
      const procKey = low.slice(4);
      return runningWindows.filter(
        (w) => (w.processName || w.title).toLowerCase().replace(/\.exe$/i, "") === procKey
      );
    }
    return runningWindows.filter((w) => {
      const p = (w.processName || "").toLowerCase();
      const t = w.title.toLowerCase();
      if (low === "explorer") return p === "explorer.exe";
      if (low === "edge") return p === "msedge.exe" || t.includes("microsoft edge");
      if (low === "chrome") return p === "chrome.exe" || t.includes("google chrome");
      if (low === "vscode") return p === "code.exe" || t.includes("visual studio code");
      if (low === "terminal")
        return p === "windowsterminal.exe" || p === "cmd.exe" || p === "powershell.exe" || p === "pwsh.exe";
      if (low === "spotify") return p === "spotify.exe" || t.includes("spotify");
      if (low === "photos") return p === "photos.exe" || p === "microsoft.photos.exe";
      if (low === "store") return p === "winstore.app.exe" || t.includes("microsoft store");
      if (low === "settings") return p === "systemsettings.exe" || t === "settings";
      if (low === "calendar") return p === "olk.exe" || t.includes("calendar");
      return p.includes(low) || t.includes(appName.toLowerCase());
    });
  };

  // Automatically include currently running Windows apps that aren't pinned yet!
  const unpinnedRunningApps: ShellAppItem[] = (() => {
    if (!isTauriRuntime() || runningWindows.length === 0) return [];
    const matchedHwnds = new Set<number>();
    apps.forEach((a) => {
      matchWindowsForApp(a.id, a.name).forEach((w) => matchedHwnds.add(w.hwnd));
    });
    const groups = new Map<string, NativeWindowInfo[]>();
    for (const w of runningWindows) {
      if (matchedHwnds.has(w.hwnd)) continue;
      const key = (w.processName || w.title).toLowerCase().replace(/\.exe$/i, "");
      if (!key || key === "applicationframehost" || key === "textinputhost") continue;
      const arr = groups.get(key) ?? [];
      arr.push(w);
      groups.set(key, arr);
    }
    const palette = [
      "linear-gradient(135deg,#6366F1,#8B5CF6)",
      "linear-gradient(135deg,#0EA5E9,#2563EB)",
      "linear-gradient(135deg,#10B981,#059669)",
      "linear-gradient(135deg,#F59E0B,#EA580C)",
      "linear-gradient(135deg,#EC4899,#BE185D)",
    ];
    let idx = 0;
    const result: ShellAppItem[] = [];
    groups.forEach((_wins, key) => {
      const pretty = key.charAt(0).toUpperCase() + key.slice(1);
      result.push({
        id: `dyn-${key}`,
        name: pretty,
        glyph: pretty.slice(0, 2).toUpperCase(),
        bg: palette[idx++ % palette.length],
        pinned: false,
        running: true,
      });
    });
    return result;
  })();

  const allDockApps: ShellAppItem[] = [...apps, ...unpinnedRunningApps];
  const [appCtxId, setAppCtxId] = useState<string | null>(null);
  const [smartDropOver, setSmartDropOver] = useState(false);
  const [smartMediaHover, setSmartMediaHover] = useState(false);
  const isSmartDropActive = smartDropOver || externalSmartDropOver;
  const [wpDropOver, setWpDropOver] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const dayStr = now.toLocaleDateString([], { weekday: "short", day: "numeric" });
  const timeStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });

  const pillSurface: React.CSSProperties = {
    background: "var(--pill-bg, rgba(14, 14, 18, 0.90))",
    backdropFilter: "var(--pill-backdrop, blur(32px) saturate(180%))",
    WebkitBackdropFilter: "var(--pill-backdrop, blur(32px) saturate(180%))",
    border: "var(--pill-border, 1px solid rgba(255,255,255,0.11))",
    boxShadow: "var(--pill-shadow, 0 16px 40px rgba(0,0,0,0.52))",
    color: "var(--pill-text, #FFFFFF)",
    borderRadius: "9999px",
  };
  const pillBase =
    "rounded-full flex items-center select-none transition-[background,box-shadow,border-color,color] duration-200";

  const btnBoxSize = Math.max(32, dockIconSize + 12);
  const scenePal = SCENE_PALETTES[scene] ?? SCENE_PALETTES["neon-plum"];

  return (
    <nav
      aria-label="Smooth Win12 Floating Taskbar"
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault();
        setAppCtxId(null);
        onTaskbarContextMenu(e.clientX, e.clientY);
      }}
      className="fixed bottom-3.5 inset-x-3 z-40 flex items-end justify-center gap-2.5 pointer-events-none"
    >
      {/* 1. Bar 1: Left System Tray Slot — Morphs In-Place into Control Center */}
      <motion.div layout transition={WIN12_SPRING_SNAPPY} className="pointer-events-auto flex items-end">
        <AnimatePresence mode="wait" initial={false}>
          {quickSettingsOpen && quickSettingsSlot ? (
            <div key="qs-expanded">{quickSettingsSlot}</div>
          ) : (
            <motion.div
              key="qs-pill"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.14 }}
              style={{ ...pillSurface, height: taskbarHeight }}
              onWheel={(e) => {
                e.preventDefault();
                const delta = e.deltaY < 0 ? 5 : -5;
                onVolumeChange(Math.min(100, Math.max(0, volume + delta)));
              }}
              onClick={onToggleQuickSettings}
              className={`${pillBase} px-3.5 gap-2.5 cursor-pointer hover:brightness-105`}
            >
              {btToast ? (
                <div className="flex items-center gap-2 whitespace-nowrap">
                  <span
                    style={{ background: "var(--smooth-accent-soft)", color: "var(--smooth-accent)" }}
                    className="w-6 h-6 rounded-full flex items-center justify-center"
                  >
                    <BluetoothIcon size={13} />
                  </span>
                  <span className="text-[11.5px] font-medium">{btToast.deviceName}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDisconnectBtToast(btToast.deviceId);
                    }}
                    style={{ background: "var(--pill-tile-hover)", color: "var(--pill-text)" }}
                    className="px-2 py-0.5 rounded-full text-[10.5px] cursor-pointer"
                  >
                    Disconnect
                  </button>
                </div>
              ) : (
                <>
                  <WifiIcon size={16} off={!wifiEnabled} />
                  <VolumeIcon size={16} level={volume} />
                  <div className="flex items-center gap-1 text-[11.5px] opacity-90">
                    <BatteryIcon size={16} percent={batteryPercent} />
                    <span>{batteryPercent}%</span>
                  </div>
                  <span style={{ color: "var(--pill-muted)" }} className="text-[11.5px] hidden sm:inline">{dayStr}</span>
                  <span className="text-[12.5px] font-semibold tracking-tight">{timeStr}</span>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* 2. Bar 2: Smart Bar Slot — Reactive to notifications, drops, focus timer & media */}
      <motion.div layout transition={WIN12_SPRING_SNAPPY} className="pointer-events-auto flex items-end">
        <AnimatePresence mode="wait" initial={false}>
          {smartBarOpen && smartBarSlot ? (
            <div key="sb-expanded">{smartBarSlot}</div>
          ) : (
            <motion.div
              key="sb-pill"
              role="button"
              tabIndex={0}
              data-smartbar-drop="true"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: isSmartDropActive ? 1.06 : 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.14 }}
              onClick={onToggleSmartBar}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onToggleSmartBar();
                }
              }}
              onMouseEnter={() => setSmartMediaHover(true)}
              onMouseLeave={() => setSmartMediaHover(false)}
              onDragOver={(e) => {
                e.preventDefault();
                setSmartDropOver(true);
              }}
              onDragLeave={() => setSmartDropOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setSmartDropOver(false);
                if (e.dataTransfer.files?.length) {
                  onDropFilesToSmartBar?.(e.dataTransfer.files);
                }
              }}
              style={{
                ...pillSurface,
                height: taskbarHeight,
                border: isSmartDropActive
                  ? "1.5px solid var(--smooth-accent)"
                  : pillSurface.border,
              }}
              className={`${pillBase} ${
                !isSmartDropActive && !smartBarAlert && focusSecondsLeft === null && !media.active
                  ? "px-4 gap-2"
                  : "pl-2.5 pr-3.5 gap-2.5"
              } cursor-pointer hover:brightness-105 max-w-[310px]`}
            >
              {isSmartDropActive ? (
                <>
                  <span
                    style={{ background: "var(--smooth-accent)" }}
                    className="w-2 h-2 rounded-full animate-ping shrink-0"
                  />
                  <span className="text-[12px] font-semibold truncate">Drop to Stash</span>
                </>
              ) : smartBarAlert ? (
                <>
                  <span
                    style={{ background: "var(--smooth-accent)" }}
                    className="w-2 h-2 rounded-full animate-pulse shrink-0"
                  />
                  <span className="text-[12px] font-medium truncate max-w-[260px]">
                    {smartBarAlert}
                  </span>
                </>
              ) : focusSecondsLeft !== null ? (
                <>
                  <span
                    style={{ background: "var(--smooth-accent)" }}
                    className="w-2 h-2 rounded-full animate-pulse shrink-0"
                  />
                  <span className="text-[12px] font-semibold tabular-nums">
                    Focus · {formatShortTimer(focusSecondsLeft)}
                  </span>
                </>
              ) : media.active ? (
                <>
                  {media.thumbnailUrl ? (
                    <img
                      src={media.thumbnailUrl}
                      alt=""
                      className="w-7 h-7 rounded-full object-cover shrink-0 shadow-sm"
                    />
                  ) : (
                    <div
                      style={{ background: media.artBg }}
                      className="w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-white text-[11px] font-bold"
                    >
                      ♫
                    </div>
                  )}
                  <div className="min-w-0 text-left leading-tight">
                    <div className="text-[11.5px] font-semibold truncate max-w-[128px]">
                      {media.title}
                    </div>
                    <div style={{ color: "var(--pill-muted)" }} className="text-[10px] truncate max-w-[128px]">
                      {media.artist}
                    </div>
                  </div>
                  {smartMediaHover ? (
                    <div
                      className="flex items-center gap-0.5 ml-0.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onMediaPrev?.();
                        }}
                        title="Previous"
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
                      >
                        ⏮
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleMediaPlay?.();
                        }}
                        title={media.playing ? "Pause" : "Play"}
                        style={{
                          background: "var(--smooth-accent)",
                          color: "var(--smooth-accent-ink)",
                        }}
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[9.5px] font-bold cursor-pointer"
                      >
                        {media.playing ? "❚❚" : "▶"}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onMediaNext?.();
                        }}
                        title="Next"
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
                      >
                        ⏭
                      </button>
                    </div>
                  ) : media.playing ? (
                    <div className="flex items-end gap-[2.5px] h-3.5 ml-0.5 shrink-0">
                      {[0, 1, 2, 3].map((bar) => (
                        <motion.span
                          key={bar}
                          animate={{ height: ["26%", "100%", "38%", "86%", "26%"] }}
                          transition={{
                            duration: 0.68 + bar * 0.14,
                            repeat: Infinity,
                            ease: "easeInOut",
                          }}
                          style={{ background: "var(--smooth-accent)" }}
                          className="w-[2.5px] rounded-full"
                        />
                      ))}
                    </div>
                  ) : (
                    <span
                      style={{ color: "var(--smooth-accent)" }}
                      className="text-[11px] ml-0.5 shrink-0"
                      title="Paused"
                    >
                      ▶
                    </span>
                  )}
                </>
              ) : (
                <>
                  <span
                    style={{ background: "var(--smooth-accent)" }}
                    className="w-2 h-2 rounded-full shrink-0"
                  />
                  <span className="text-[12.5px] font-medium truncate">
                    {now.getHours() < 12
                      ? "Good morning"
                      : now.getHours() < 17
                      ? "Good afternoon"
                      : "Good evening"}
                    , {username}
                  </span>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* 3. Bar 3: Center App Dock + Virtual Desktops Pill */}
      <motion.div layout transition={WIN12_SPRING_SNAPPY}
        style={{ ...pillSurface, height: taskbarHeight }}
        className={`${pillBase} pointer-events-auto px-2 gap-1 relative`}
        onMouseLeave={() => {
          setAppCtxId(null);
          setHoveredAppIdx(null);
        }}
      >
        <DockIconBtn
          id="start"
          label="Start"
          active={startOpen}
          hoveredId={hoveredId}
          boxSize={btnBoxSize}
          onHover={setHoveredId}
          onClick={onToggleStart}
        >
          <StartIcon size={Math.max(18, dockIconSize - 2)} color={startIconColor} />
        </DockIconBtn>

        <DockIconBtn
          id="desktops"
          label={`Desktop ${activeDesktopIndex + 1} of ${desktopCount} (+ New)`}
          active={desktopsOpen}
          hoveredId={hoveredId}
          boxSize={btnBoxSize}
          onHover={setHoveredId}
          onClick={onToggleDesktops}
        >
          <div className="relative flex items-center justify-center">
            <TaskViewIcon size={Math.max(16, dockIconSize - 4)} />
            <span
              style={{ background: "var(--smooth-accent)", color: "var(--smooth-accent-ink)" }}
              className="absolute -top-1.5 -right-2 min-w-[14px] h-[14px] px-1 rounded-full text-[9px] font-bold flex items-center justify-center"
            >
              {activeDesktopIndex + 1}
            </span>
          </div>
        </DockIconBtn>

        <DockIconBtn
          id="search"
          label="Search"
          active={false}
          hoveredId={hoveredId}
          boxSize={btnBoxSize}
          onHover={setHoveredId}
          onClick={onOpenSearch}
        >
          <SearchIcon size={Math.max(16, dockIconSize - 5)} />
        </DockIconBtn>

        <div className="h-5 w-[1px] mx-1" style={{ background: "var(--pill-divider, rgba(255,255,255,0.12))" }} />

        {allDockApps.map((app, idx) => {
          const matchedWins = matchWindowsForApp(app.id, app.name);
          const isReallyRunning = isTauriRuntime() ? matchedWins.length > 0 : Boolean(app.running);
          const isFocused = activeAppId === app.id && isReallyRunning;
          let magScale = 1;
          let magY = 0;
          if (dockMagnify && hoveredAppIdx !== null) {
            const dist = Math.abs(idx - hoveredAppIdx);
            if (dist === 0) {
              magScale = 1.34;
              magY = -8;
            } else if (dist === 1) {
              magScale = 1.16;
              magY = -4;
            } else if (dist === 2) {
              magScale = 1.05;
              magY = -1.5;
            }
          }

          return (
            <div
              key={app.id}
              className="relative"
              onMouseEnter={() => {
                setHoveredId(app.id);
                setHoveredAppIdx(idx);
                if (matchedWins.length > 0) openPreview(app.id);
              }}
              onMouseLeave={() => {
                setHoveredId((prev) => (prev === app.id ? null : prev));
                if (previewAppId === app.id) scheduleHidePreview();
              }}
              onDragEnter={(e) => {
                e.preventDefault();
                if (matchedWins.length > 1) {
                  openPreview(app.id);
                } else if (matchedWins.length === 1) {
                  if (dragFocusTimerRef.current) window.clearTimeout(dragFocusTimerRef.current);
                  dragFocusTimerRef.current = window.setTimeout(() => {
                    void focusNativeWindow(matchedWins[0].hwnd);
                  }, 320);
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
              }}
              onDragLeave={() => {
                if (dragFocusTimerRef.current) {
                  window.clearTimeout(dragFocusTimerRef.current);
                  dragFocusTimerRef.current = null;
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                openPreview(null);
                setAppCtxId(app.id);
              }}
            >
              <motion.button
                type="button"
                animate={{ scale: magScale, y: magY }}
                whileTap={{ scale: 0.92 }}
                transition={{ type: "spring", stiffness: 460, damping: 24 }}
                onClick={() => {
                  if (isTauriRuntime() && matchedWins.length === 1) {
                    void focusNativeWindow(matchedWins[0].hwnd);
                    openPreview(null);
                  } else if (isTauriRuntime() && matchedWins.length > 1) {
                    openPreview(previewAppId === app.id ? null : app.id);
                  } else {
                    onSelectApp(app.id);
                  }
                }}
                className="relative rounded-[10px] flex items-center justify-center cursor-pointer hover:bg-[var(--pill-tile-hover)] transition-colors origin-bottom"
                style={{
                  width: btnBoxSize,
                  height: btnBoxSize,
                  background: isFocused ? "var(--pill-tile-hover, rgba(255,255,255,0.12))" : "transparent",
                }}
              >
                <Win11AppIcon app={app} size={dockIconSize} />
                {isReallyRunning && (
                  <span
                    className="absolute bottom-[2px] rounded-full"
                    style={{
                      width: matchedWins.length > 1 ? 14 : isFocused ? 12 : 5,
                      height: 3,
                      background: isFocused || matchedWins.length > 1 ? "var(--smooth-accent)" : "var(--pill-muted, rgba(255,255,255,0.62))",
                    }}
                  />
                )}
              </motion.button>

              {/* Multi-Window Hover & Drag-Over Preview Tray */}
              <AnimatePresence>
                {previewAppId === app.id && matchedWins.length > 0 && appCtxId !== app.id ? (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.95 }}
                    transition={{ duration: 0.14 }}
                    onMouseEnter={() => openPreview(app.id)}
                    onMouseLeave={scheduleHidePreview}
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      background: "var(--pill-tray-bg)",
                      border: "var(--pill-border)",
                      color: "var(--pill-text)",
                      boxShadow: "var(--pill-tray-shadow)",
                      backdropFilter: "var(--pill-backdrop)",
                    }}
                    className="absolute bottom-[54px] left-1/2 -translate-x-1/2 w-[238px] p-2 rounded-[16px] flex flex-col gap-1 z-50"
                  >
                    <div className="flex items-center justify-between px-1.5 pb-1 text-[10.5px] font-semibold" style={{ color: "var(--pill-muted)" }}>
                      <span>{app.name} ({matchedWins.length})</span>
                      <button
                        type="button"
                        onClick={() => {
                          openPreview(null);
                          onSelectApp(app.id);
                        }}
                        className="hover:underline cursor-pointer"
                        style={{ color: "var(--smooth-accent)" }}
                      >
                        + New
                      </button>
                    </div>
                    <div className="flex flex-col gap-1 max-h-[210px] overflow-y-auto">
                      {matchedWins.map((win) => (
                        <div
                          key={win.hwnd}
                          onDragEnter={(e) => {
                            e.preventDefault();
                            if (dragFocusTimerRef.current) window.clearTimeout(dragFocusTimerRef.current);
                            dragFocusTimerRef.current = window.setTimeout(() => {
                              void focusNativeWindow(win.hwnd);
                              openPreview(null);
                            }, 280);
                          }}
                          onDragOver={(e) => e.preventDefault()}
                          style={{ background: "var(--pill-tile-bg)" }}
                          className="px-2.5 py-2 rounded-[11px] flex items-center justify-between gap-2 hover:bg-[var(--pill-tile-hover)] transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              void focusNativeWindow(win.hwnd);
                              openPreview(null);
                            }}
                            className="flex-1 text-left text-[11.5px] font-medium truncate cursor-pointer"
                            title={win.title}
                          >
                            {win.title}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void closeNativeWindow(win.hwnd);
                            }}
                            title={`Close ${win.title}`}
                            className="w-5 h-5 rounded-full hover:bg-rose-500/25 hover:text-rose-400 flex items-center justify-center text-[12px] cursor-pointer shrink-0"
                            style={{ color: "var(--pill-muted)" }}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                ) : hoveredId === app.id && appCtxId !== app.id ? (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.94 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.95 }}
                    transition={{ duration: 0.13 }}
                    style={{ background: "var(--pill-tooltip-bg)", color: "var(--pill-tooltip-text)", border: "var(--pill-border)" }}
                    className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-[9px] text-[11px] font-medium whitespace-nowrap shadow-xl"
                  >
                    {app.name}
                  </motion.div>
                ) : null}
              </AnimatePresence>

              <AnimatePresence>
                {appCtxId === app.id && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.95 }}
                    transition={WIN12_SPRING_SNAPPY}
                    style={{ background: "var(--pill-tray-bg)", color: "var(--pill-text)", border: "var(--pill-border)", backdropFilter: "var(--pill-backdrop)" }}
                    className="absolute bottom-[54px] left-1/2 -translate-x-1/2 w-[144px] p-1.5 rounded-[12px] shadow-2xl flex flex-col gap-0.5 z-50"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectApp(app.id);
                        setAppCtxId(null);
                      }}
                      className="text-left px-2.5 py-1.5 rounded-[8px] text-[12px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
                    >
                      Open / Focus
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onTogglePinApp(app.id);
                        setAppCtxId(null);
                      }}
                      className="text-left px-2.5 py-1.5 rounded-[8px] text-[12px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
                    >
                      {app.pinned ? "Unpin" : "Pin to Dock"}
                    </button>
                    {app.running && (
                      <button
                        type="button"
                        onClick={() => {
                          onCloseApp(app.id);
                          setAppCtxId(null);
                        }}
                        className="text-left px-2.5 py-1.5 rounded-[8px] text-[12px] text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                      >
                        Close Window
                      </button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </motion.div>

      {/* 4. Bar 4: Quick Wallpaper Picker Slot (supports dropping Image/MP4/WebM directly!) */}
      <motion.div layout transition={WIN12_SPRING_SNAPPY} className="pointer-events-auto flex items-end">
        <AnimatePresence mode="wait" initial={false}>
          {wallpaperPickerOpen && wallpaperSlot ? (
            <div key="wp-expanded">{wallpaperSlot}</div>
          ) : (
            <motion.button
              key="wp-pill"
              type="button"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: wpDropOver ? 1.08 : 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.14 }}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={onToggleWallpaperPicker}
              onDragOver={(e) => {
                e.preventDefault();
                setWpDropOver(true);
              }}
              onDragLeave={() => setWpDropOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setWpDropOver(false);
                const f = e.dataTransfer.files?.[0];
                if (f) onDropWallpaperFile?.(f);
              }}
              title="Quick Wallpaper Switcher (or drop image/video here)"
              style={{
                ...pillSurface,
                height: taskbarHeight,
                border: wpDropOver ? "1.5px solid var(--smooth-accent)" : pillSurface.border,
              }}
              className={`${pillBase} p-1.5 cursor-pointer`}
            >
              <div
                style={{
                  background: customWallpaper && !customWallpaperIsVideo
                    ? customWallpaper.startsWith("data:") || customWallpaper.startsWith("http") || customWallpaper.startsWith("blob:")
                      ? `url(${customWallpaper}) center/cover no-repeat`
                      : customWallpaper
                    : scenePal.backdropCss,
                  height: Math.max(28, taskbarHeight - 14),
                }}
                className="w-[54px] rounded-full overflow-hidden border border-white/15 flex items-center justify-center relative"
              >
                {customWallpaper && customWallpaperIsVideo ? (
                  <video
                    src={customWallpaper}
                    muted
                    loop
                    autoPlay
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : !customWallpaper ? (
                  <img
                    src={scenePal.thumbImg}
                    alt=""
                    style={{
                      filter: scenePal.ribbonFilter === "none" ? undefined : scenePal.ribbonFilter,
                    }}
                    className="w-full h-full object-contain scale-125"
                  />
                ) : null}
              </div>
            </motion.button>
          )}
        </AnimatePresence>
      </motion.div>

      {/* 5. Bar 5: Far-Right Live Network Speed Pill — Click to open Live Graph Flyout! */}
      <motion.div layout transition={WIN12_SPRING_SNAPPY} className="pointer-events-auto hidden lg:flex items-end">
        <AnimatePresence mode="wait" initial={false}>
          {networkGraphOpen && networkGraphSlot ? (
            <div key="net-expanded">{networkGraphSlot}</div>
          ) : (
            <motion.button
              key="net-pill"
              type="button"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.14 }}
              onClick={onToggleNetworkGraph}
              style={{ ...pillSurface, height: taskbarHeight }}
              title="Click for Live Network Tracking Graph"
              className={`${pillBase} px-3.5 gap-3 text-[11px] font-mono cursor-pointer hover:brightness-105`}
            >
              <span className="flex items-center gap-1">
                <span className="text-sky-400">↓</span>
                <span>{netSpeed.down} KB/s</span>
              </span>
              <span className="flex items-center gap-1">
                <span style={{ color: "var(--smooth-accent)" }}>↑</span>
                <span>{netSpeed.up} KB/s</span>
              </span>
            </motion.button>
          )}
        </AnimatePresence>
      </motion.div>
    </nav>
  );
}

function DockIconBtn({
  id,
  label,
  active,
  hoveredId,
  boxSize,
  onHover,
  onClick,
  children,
}: {
  id: string;
  label: string;
  active: boolean;
  hoveredId: string | null;
  boxSize: number;
  onHover: (id: string | null) => void;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="relative">
      <motion.button
        type="button"
        whileHover={{ y: -2, scale: 1.08 }}
        whileTap={{ scale: 0.93 }}
        transition={WIN12_SPRING_SNAPPY}
        onMouseEnter={() => onHover(id)}
        onMouseLeave={() => onHover(hoveredId === id ? null : hoveredId)}
        onClick={onClick}
        style={{
          width: boxSize,
          height: boxSize,
          background: active ? "var(--smooth-accent-soft)" : "transparent",
        }}
        className="rounded-[10px] flex items-center justify-center cursor-pointer hover:bg-[var(--pill-tile-hover)] transition-colors"
      >
        {children}
      </motion.button>
      <AnimatePresence>
        {hoveredId === id && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.95 }}
            transition={{ duration: 0.13 }}
            style={{ background: "var(--pill-tooltip-bg)", color: "var(--pill-tooltip-text)", border: "var(--pill-border)" }}
            className="pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-[9px] text-[11px] font-medium whitespace-nowrap shadow-xl"
          >
            {label}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
