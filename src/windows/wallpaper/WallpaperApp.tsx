import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { SceneBackdrop, SceneCanvas } from "./SceneCanvas";
import { SCENE_PALETTES } from "../../store/shellStore";
import {
  ALL_START_APPS,
  INITIAL_BLUETOOTH_DEVICES,
  INITIAL_DOCK_APPS,
  INITIAL_WIFI_NETWORKS,
} from "../../store/shellData";
import type {
  BluetoothDevice,
  NormalizedWidgetBounds,
  SceneId,
  ShellAppItem,
  WifiNetwork,
} from "../../ipc/events";
import {
  broadcastShellState,
  connectRealWifi,
  getLiveNetworkSpeed,
  getAudioMute,
  getNativeVolume,
  getRadioStates,
  getRealBluetoothDevices,
  getRealWifiNetworks,
  getSystemTelemetry,
  getWindowsUsername,
  setAudioMute,
  setDesktopWorkArea,
  setWidgetHitRects,
  isTauriRuntime,
  launchNativeApp,
  listNativeWindows,
  type NativeWindowInfo,
  notifyBluetoothToggle,
  openWindowsSettingsPage,
  quitWin12Shell,
  readImagePreviewBase64,
  runPowerAction,
  seekMediaPosition,
  sendMediaKey,
  setRealBluetoothEnabled,
  setRealBrightness,
  setRealWifiEnabled,
  setSystemVolume,
  setTaskbarOverlayHeight,
  syncSceneToShell,
  syncWidgetBoundsToShell,
  toggleWindowsTheme,
} from "../../ipc/commands";
import { WIN12_SPRING_FLUID, WIN12_SPRING_SNAPPY } from "../../design-system/motion";
import { applyShellTheme, SCENE_ACCENTS } from "../../design-system/themeEngine";
import { SmoothTaskbar } from "../taskbar/SmoothTaskbar";
import { TaskbarContextMenu } from "../taskbar/TaskbarContextMenu";
import { NetworkGraphFlyout, type NetSample } from "../taskbar/NetworkGraphFlyout";
import {
  VirtualDesktopsFlyout,
  type VirtualDesktopItem,
} from "../taskbar/VirtualDesktopsFlyout";
import { QuickSettingsFlyout } from "../quick-settings/QuickSettingsFlyout";
import {
  SmartBarFlyout,
  type MediaTrackState,
  type SmartNotificationItem,
  type SmartTodoItem,
  type StashItem,
} from "../smartbar/SmartBarFlyout";
import {
  WallpaperQuickFlyout,
  type CustomWallpaperItem,
} from "./WallpaperQuickFlyout";
import { DesktopContextMenu } from "./DesktopContextMenu";
import { StartMenu } from "../start/StartMenu";
import { WidgetDrawer } from "../widgets/WidgetDrawer";
import { DesktopWidgetsLayer } from "../widgets/DesktopWidgetsLayer";
import { FileExplorerWindow } from "../explorer/FileExplorerWindow";
import { TerminalWindow } from "../terminal/TerminalWindow";
import { NativeOsPanel } from "./NativeOsPanel";
import {
  DEFAULT_SHELL_PREFS,
  resolveClockFontFamily,
  SettingsWindow,
  type ShellPreferences,
} from "../settings/SettingsWindow";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import {
  WIDGET_SIZE_MAP,
  type PlacedWidget,
  type WidgetKind,
  type WidgetSize,
} from "../widgets/widgetTypes";

function useLiveClock(hour24: boolean) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const time = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: !hour24 });
  const date = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
  return { time, date };
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return [167, 139, 250];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function computeContrastInk(hex: string): string {
  const [r, g, b] = hexToRgbTuple(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.58 ? "#141020" : "#FFFFFF";
}

export function WallpaperApp() {
  const appMode = (() => {
    if (typeof window === "undefined") return "full" as const;
    const m = new URLSearchParams(window.location.search).get("mode");
    if (m === "wallpaper" || m === "taskbar") return m;
    return "full" as const;
  })();
  const showWallpaperLayer = appMode !== "taskbar";
  const showTaskbarLayer = appMode !== "wallpaper";

  useEffect(() => {
    document.documentElement.setAttribute("data-mode", appMode);
  }, [appMode]);

  const [desktops, setDesktops] = useState<VirtualDesktopItem[]>([
    {
      id: "desk-1",
      name: "Desktop 1",
      scene: "neon-plum",
      customWallpaper: null,
      explorerOpen: false,
      settingsOpen: false,
    },
  ]);
  const [activeDesktopId, setActiveDesktopId] = useState("desk-1");
  const [customWallpaperIsVideo, setCustomWallpaperIsVideo] = useState(false);

  const activeDesktopIndex = Math.max(
    0,
    desktops.findIndex((d) => d.id === activeDesktopId)
  );
  const activeDesktop = desktops[activeDesktopIndex] ?? desktops[0];
  const scene = activeDesktop.scene;
  const customWallpaper = activeDesktop.customWallpaper;
  const explorerOpen = activeDesktop.explorerOpen;
  const settingsOpen = activeDesktop.settingsOpen;

  const updateActiveDesktop = (patch: Partial<VirtualDesktopItem>) => {
    setDesktops((prev) =>
      prev.map((d) => (d.id === activeDesktop.id ? { ...d, ...patch } : d))
    );
  };

  const setScene = (nextScene: SceneId) => {
    setCustomWallpaperIsVideo(false);
    updateActiveDesktop({ scene: nextScene, customWallpaper: null });
  };
  const setExplorerOpen = (val: boolean | ((v: boolean) => boolean)) => {
    const next = typeof val === "function" ? val(explorerOpen) : val;
    updateActiveDesktop({ explorerOpen: next });
  };
  const setSettingsOpen = (val: boolean | ((v: boolean) => boolean)) => {
    const next = typeof val === "function" ? val(settingsOpen) : val;
    updateActiveDesktop({ settingsOpen: next });
  };

  const [uploadedWallpapers, setUploadedWallpapers] = useState<CustomWallpaperItem[]>([]);
  const [paused, setPaused] = useState(false);
  const [fps, setFps] = useState(60);
  const [batteryPercent, setBatteryPercent] = useState(86);
  const [isMuted, setIsMuted] = useState(false);
  const [dragOutActive, setDragOutActive] = useState(false);
  const [nativePanelOpen, setNativePanelOpen] = useState(false);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [wallpaperAttached, setWallpaperAttached] = useState(false);
  const [taskbarHidden, setTaskbarHidden] = useState(false);
  const [gpuAutoReason, setGpuAutoReason] = useState("Active");

  // Desktop Widgets + Focus State
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [snapToGrid, setSnapToGrid] = useState(false);
  const [desktopWidgetsVisible, setDesktopWidgetsVisible] = useState(true);
  // Triple-left-click Widget Mode (starts false: ribbons centered, widgets faded underneath & non-interactable)
  const [widgetModeActive, setWidgetModeActive] = useState(false);
  const [desktopFocused, setDesktopFocused] = useState(true);
  const [remoteWidgetsRevealed, setRemoteWidgetsRevealed] = useState(false);
  const [username, setUsername] = useState("Azhaan");
  const liveMoveTsRef = useRef<number>(0);

  const [placedWidgets, setPlacedWidgets] = useState<PlacedWidget[]>(() => {
    try {
      const saved = localStorage.getItem("win12-desktop-widgets");
      return saved ? (JSON.parse(saved) as PlacedWidget[]) : [];
    } catch {
      return [];
    }
  });
  const [liveWidgetBounds, setLiveWidgetBounds] = useState<NormalizedWidgetBounds[]>([]);

  // Shell Preferences
  const [dockApps, setDockApps] = useState<ShellAppItem[]>(INITIAL_DOCK_APPS);
  const [activeAppId, setActiveAppId] = useState("");
  const [runningWindows, setRunningWindows] = useState<NativeWindowInfo[]>([]);
  const [windowPreviewOpen, setWindowPreviewOpen] = useState(false);
  const [prefs, setPrefs] = useState<ShellPreferences>(() => {
    try {
      const raw = localStorage.getItem("win12-prefs-v2");
      if (raw) return { ...DEFAULT_SHELL_PREFS, ...(JSON.parse(raw) as Partial<ShellPreferences>) };
    } catch {
      // ignore
    }
    return DEFAULT_SHELL_PREFS;
  });

  const [startOpen, setStartOpen] = useState(false);
  const [startSearchFocus, setStartSearchFocus] = useState(false);
  const [quickSettingsOpen, setQuickSettingsOpen] = useState(false);
  const [smartBarOpen, setSmartBarOpen] = useState(false);
  const [wallpaperPickerOpen, setWallpaperPickerOpen] = useState(false);
  const [networkGraphOpen, setNetworkGraphOpen] = useState(false);
  const [desktopsOpen, setDesktopsOpen] = useState(false);
  const [taskbarCtx, setTaskbarCtx] = useState<{ x: number; y: number } | null>(null);
  const [desktopCtx, setDesktopCtx] = useState<{ x: number; y: number } | null>(null);

  // Live Network Speed & History (Bar 5)
  const [netHistory, setNetHistory] = useState<NetSample[]>(() =>
    Array.from({ length: 24 }, () => ({ down: 4, up: 2 }))
  );
  const currentNet = netHistory[netHistory.length - 1] ?? { down: 0, up: 0 };

  // Smooth Quick Settings state
  const [volume, setVolume] = useState(72);
  const [brightness, setBrightness] = useState(92);
  const [nightLight, setNightLight] = useState(false);
  const [quietMode, setQuietMode] = useState(false);
  const [wifiEnabled, setWifiEnabled] = useState(true);
  const [wifiNetworks, setWifiNetworks] = useState<WifiNetwork[]>(INITIAL_WIFI_NETWORKS);
  const [bluetoothEnabled, setBluetoothEnabled] = useState(true);
  const [bluetoothDevices, setBluetoothDevices] = useState<BluetoothDevice[]>(INITIAL_BLUETOOTH_DEVICES);
  const [btToast, setBtToast] = useState<{ deviceId: string; deviceName: string } | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [smartBarAlert, setSmartBarAlert] = useState<string | null>(null);
  const [externalSmartDropOver, setExternalSmartDropOver] = useState(false);
  const smartBarOpenRef = useRef(false);

  // Smooth Smart Bar state (100% live in Windows .exe; zero hardcoded demo items!)
  const [media, setMedia] = useState<MediaTrackState>(() => ({
    active: !isTauriRuntime(),
    title: isTauriRuntime() ? "" : "Introducing Windows 12 (Concept)",
    artist: isTauriRuntime() ? "" : "Avdan",
    playing: !isTauriRuntime(),
    progressSec: isTauriRuntime() ? 0 : 54,
    durationSec: 154,
    artBg: "radial-gradient(circle at 80% 20%, #E800B2, #350036 65%, #000)",
    thumbnailUrl: null,
  }));
  const [focusSecondsLeft, setFocusSecondsLeft] = useState<number | null>(null);
  const [focusRunning, setFocusRunning] = useState(false);
  const [stash, setStash] = useState<StashItem[]>(() =>
    isTauriRuntime()
      ? []
      : [
          {
            id: "st-1",
            name: "Neon Plum Live Scene.png",
            kind: "image",
            previewUrl: "/scenes/neon-plum-right.webp",
            age: "2 min",
          },
          {
            id: "st-2",
            name: "Win12_Concept_Notes.md",
            kind: "file",
            age: "35 min",
          },
        ]
  );
  const [todos, setTodos] = useState<SmartTodoItem[]>([]);
  const [notifications, setNotifications] = useState<SmartNotificationItem[]>(() =>
    isTauriRuntime()
      ? []
      : [
          {
            id: "nt-1",
            app: "Win12 Shell",
            title: "Win12 Shell Ready",
            body: "Right-click the desktop or taskbar for Settings, Widgets & Wallpapers.",
            age: "now",
          },
        ]
  );

  const btTimerRef = useRef<number | null>(null);
  const { time, date } = useLiveClock(prefs.clock24h);
  const hasWidgets = desktopWidgetsVisible && placedWidgets.length > 0;
  const widgetsRevealed =
    prefs.ribbonBehavior === "stay-sideways"
      ? true
      : prefs.ribbonBehavior === "stay-centered"
      ? false
      : widgetModeActive || drawerOpen || remoteWidgetsRevealed;

  const closeAllFlyouts = () => {
    setStartOpen(false);
    setQuickSettingsOpen(false);
    setSmartBarOpen(false);
    setWallpaperPickerOpen(false);
    setNetworkGraphOpen(false);
    setDesktopsOpen(false);
    setDrawerOpen(false);
    setTaskbarCtx(null);
    setDesktopCtx(null);
    setExplorerOpen(false);
    setSettingsOpen(false);
    setTerminalOpen(false);
  };

  const pulseSmartBar = (msg: string, durationMs = 3600) => {
    setSmartBarAlert(msg);
    window.setTimeout(() => {
      setSmartBarAlert((c) => (c === msg ? null : c));
    }, durationMs);
  };

  useEffect(() => {
    smartBarOpenRef.current = smartBarOpen;
  }, [smartBarOpen]);

  // Native Tauri v2 OS File Drag-IN listener (Rust WindowEvent::DragDrop + Webview fallback!)
  useEffect(() => {
    if (!showTaskbarLayer || !isTauriRuntime()) return;
    let unlistenDrag: (() => void) | null = null;
    let unNativeOver: (() => void) | null = null;
    let unNativeLeave: (() => void) | null = null;
    let unNativeDrop: (() => void) | null = null;
    let lastDropSig = "";
    let lastDropTs = 0;

    const hitSmartBarCss = (cx: number, cy: number) => {
      const els = document.querySelectorAll<HTMLElement>('[data-smartbar-drop="true"]');
      for (const el of Array.from(els)) {
        const r = el.getBoundingClientRect();
        if (cx >= r.left - 44 && cx <= r.right + 44 && cy >= r.top - 48 && cy <= r.bottom + 44) {
          return true;
        }
      }
      return false;
    };

    const ingestDroppedPaths = (paths: string[]) => {
      if (!paths || paths.length === 0) return;
      const sig = paths.join("|");
      const nowTs = Date.now();
      if (sig === lastDropSig && nowTs - lastDropTs < 600) return;
      lastDropSig = sig;
      lastDropTs = nowTs;

      paths.forEach((p, idx) => {
        const name = p.split(/[\\/]/).pop() || p;
        const isImg = /\.(png|jpe?g|webp|gif|bmp)$/i.test(name);
        const id = `drop-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`;
        setStash((prev) => [
          {
            id,
            name,
            kind: isImg ? "image" : "file",
            filePaths: [p],
            age: "now",
          },
          ...prev.slice(0, 24),
        ]);
        if (isImg) {
          void readImagePreviewBase64(p).then((previewUrl) => {
            if (!previewUrl) return;
            setStash((prev) =>
              prev.map((item) => (item.id === id ? { ...item, previewUrl } : item))
            );
          });
        }
      });
      const first = paths[0].split(/[\\/]/).pop() || "file";
      pulseSmartBar(
        paths.length > 1 ? `Stashed ${first} (+${paths.length - 1} more)` : `Stashed ${first}`,
        4500
      );
    };

    // Primary: Direct Rust WindowEvent::DragDrop bridge (immune to WebView2 JS ACL issues)
    void listen<{ x: number; y: number }>("win12://native-drag-over", (ev) => {
      setExternalSmartDropOver(hitSmartBarCss(ev.payload.x, ev.payload.y) || smartBarOpenRef.current);
    }).then((fn) => {
      unNativeOver = fn;
    });

    void listen("win12://native-drag-leave", () => {
      setExternalSmartDropOver(false);
    }).then((fn) => {
      unNativeLeave = fn;
    });

    void listen<{ x: number; y: number; paths: string[] }>("win12://native-drag-drop", (ev) => {
      const isOver = hitSmartBarCss(ev.payload.x, ev.payload.y) || smartBarOpenRef.current;
      setExternalSmartDropOver(false);
      if (isOver) {
        ingestDroppedPaths(ev.payload.paths);
      }
    }).then((fn) => {
      unNativeDrop = fn;
    });

    // Secondary: Webview API fallback
    void getCurrentWebview()
      .onDragDropEvent((event) => {
        const payload = event.payload;
        const dpr = window.devicePixelRatio || 1;
        if (payload.type === "enter" || payload.type === "over") {
          const cx = payload.position ? payload.position.x / dpr : -999;
          const cy = payload.position ? payload.position.y / dpr : -999;
          setExternalSmartDropOver(hitSmartBarCss(cx, cy) || smartBarOpenRef.current);
        } else if (payload.type === "leave") {
          setExternalSmartDropOver(false);
        } else if (payload.type === "drop") {
          const cx = payload.position ? payload.position.x / dpr : -999;
          const cy = payload.position ? payload.position.y / dpr : -999;
          const isOver = hitSmartBarCss(cx, cy) || smartBarOpenRef.current;
          setExternalSmartDropOver(false);
          if (isOver && payload.paths) {
            ingestDroppedPaths(payload.paths);
          }
        }
      })
      .then((fn) => {
        unlistenDrag = fn;
      })
      .catch(() => {
        // Rust bridge above still handles it
      });

    return () => {
      unlistenDrag?.();
      unNativeOver?.();
      unNativeLeave?.();
      unNativeDrop?.();
    };
  }, [showTaskbarLayer]);

  const flashBanner = (msg: string) => {
    setStatusBanner(msg);
    if (!quietMode) pulseSmartBar(msg);
    window.setTimeout(() => {
      setStatusBanner((curr) => (curr === msg ? null : curr));
    }, 2600);
  };

  // Live network speed polling (fast async netstat delta in .EXE with in-flight guard)
  useEffect(() => {
    if (!showTaskbarLayer) return;
    let inFlight = false;
    const id = window.setInterval(() => {
      if (isTauriRuntime()) {
        if (inFlight) return;
        inFlight = true;
        void getLiveNetworkSpeed()
          .then((res) => {
            const sample: NetSample = res
              ? { down: res.down_kbps, up: res.up_kbps }
              : { down: 0, up: 0 };
            setNetHistory((prev) => [...prev.slice(-23), sample]);
          })
          .finally(() => {
            inFlight = false;
          });
      } else {
        setNetHistory((prev) => {
          const last = prev[prev.length - 1] ?? { down: 12, up: 4 };
          const next: NetSample = {
            down: Math.max(0, Math.round(last.down * 0.55 + Math.random() * 48)),
            up: Math.max(0, Math.round(last.up * 0.55 + Math.random() * 14)),
          };
          return [...prev.slice(-23), next];
        });
      }
    }, 2000);
    return () => window.clearInterval(id);
  }, [showTaskbarLayer]);

  // Live running Windows windows poller (accurate taskbar dots + multi-window hover tray)
  useEffect(() => {
    if (!showTaskbarLayer || !isTauriRuntime()) return;
    let inFlight = false;
    const poll = () => {
      if (inFlight) return;
      inFlight = true;
      void listNativeWindows()
        .then((wins) => setRunningWindows(wins))
        .finally(() => {
          inFlight = false;
        });
    };
    poll();
    const id = window.setInterval(poll, 1600);
    return () => window.clearInterval(id);
  }, [showTaskbarLayer]);

  // Smooth-powered live Windows GSMTC Media, Notification, Clipboard/Screenshot Stash, and Win-key listeners
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let unDeskFocus: (() => void) | null = null;
    let unToggleWidgetMode: (() => void) | null = null;
    void listen<boolean>("win12://desktop-focus", (ev) => {
      setDesktopFocused(Boolean(ev.payload));
    }).then((fn) => {
      unDeskFocus = fn;
    });
    void listen("win12://toggle-widget-mode", () => {
      if (appMode !== "wallpaper") {
        setWidgetModeActive((prev) => !prev);
      }
    }).then((fn) => {
      unToggleWidgetMode = fn;
    });
    return () => {
      unDeskFocus?.();
      unToggleWidgetMode?.();
    };
  }, []);

  useEffect(() => {
    if (!showTaskbarLayer || !isTauriRuntime()) return;
    void getWindowsUsername().then((u) => {
      if (u) setUsername(u);
    });

    let unMedia: (() => void) | null = null;
    let unNotif: (() => void) | null = null;
    let unStash: (() => void) | null = null;
    let unStart: (() => void) | null = null;

    void listen("win12://toggle-start", () => {
      setStartSearchFocus(false);
      setStartOpen((prev) => {
        const next = !prev;
        if (next) {
          setQuickSettingsOpen(false);
          setSmartBarOpen(false);
          setWallpaperPickerOpen(false);
          setNetworkGraphOpen(false);
          setDesktopsOpen(false);
          setTaskbarCtx(null);
          setDesktopCtx(null);
        }
        return next;
      });
    }).then((fn) => {
      unStart = fn;
    });

    void listen<{
      active: boolean;
      title: string;
      artist: string;
      app: string;
      playing: boolean;
      progressSec: number;
      durationSec: number;
      thumbnailUrl?: string | null;
    }>("win12://media-update", (ev) => {
      const p = ev.payload;
      setMedia((prev) => ({
        ...prev,
        active: p.active,
        title: p.title,
        artist: p.artist || p.app,
        app: p.app,
        playing: p.playing,
        progressSec: p.progressSec,
        durationSec: Math.max(1, p.durationSec),
        thumbnailUrl: p.thumbnailUrl ?? null,
      }));
    }).then((fn) => {
      unMedia = fn;
    });

    void listen<{
      id: string;
      app: string;
      title: string;
      body: string;
      isInitial: boolean;
    }>("win12://notification-received", (ev) => {
      const n = ev.payload;
      setNotifications((prev) => {
        if (prev.some((x) => x.id === n.id)) return prev;
        return [
          {
            id: n.id,
            app: n.app,
            title: n.title,
            body: n.body || "",
            age: n.isInitial ? "earlier" : "now",
          },
          ...prev.slice(0, 24),
        ];
      });
      if (!n.isInitial) {
        const snippet = n.body ? `${n.app}: ${n.title} — ${n.body}` : `${n.app}: ${n.title}`;
        pulseSmartBar(snippet, 5000);
      }
    }).then((fn) => {
      unNotif = fn;
    });

    void listen<{
      id: string;
      kind: "screenshot" | "file" | "text";
      name: string;
      filePaths: string[];
      text?: string | null;
      previewUrl?: string | null;
      isCut: boolean;
      timestamp: number;
    }>("win12://stash-added", (ev) => {
      const s = ev.payload;
      setStash((prev) => {
        const filtered = prev.filter((x) => x.id !== s.id);
        return [
          {
            id: s.id,
            name: s.name,
            kind: s.kind,
            filePaths: s.filePaths,
            text: s.text ?? undefined,
            previewUrl: s.previewUrl ?? undefined,
            isCut: s.isCut,
            age: "now",
          },
          ...filtered.slice(0, 24),
        ];
      });
      if (s.kind === "screenshot") {
        pulseSmartBar("Screenshot saved to Stash");
      } else if (s.kind === "file") {
        pulseSmartBar(`${s.isCut ? "Cut" : "Copied"} ${s.name}`);
      } else {
        pulseSmartBar(`Stashed: ${s.name}`);
      }
    }).then((fn) => {
      unStash = fn;
    });

    return () => {
      unMedia?.();
      unNotif?.();
      unStash?.();
      unStart?.();
    };
  }, [showTaskbarLayer]);

  useEffect(() => {
    if (!media.playing) return;
    const id = window.setInterval(() => {
      setMedia((m) => ({
        ...m,
        progressSec: m.progressSec >= m.durationSec ? 0 : m.progressSec + 1,
      }));
    }, 1000);
    return () => window.clearInterval(id);
  }, [media.playing]);

  useEffect(() => {
    if (!focusRunning || focusSecondsLeft === null) return;
    const id = window.setInterval(() => {
      setFocusSecondsLeft((prev) => {
        if (prev === null || prev <= 1) {
          setFocusRunning(false);
          flashBanner("Focus session complete!");
          return null;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [focusRunning, focusSecondsLeft]);

  useEffect(() => {
    const refreshLiveSystem = () => {
      void getNativeVolume().then((v) => {
        if (v !== null) setVolume(v);
      });
      void getAudioMute().then((m) => {
        if (m !== null) setIsMuted(m);
      });
      void getSystemTelemetry().then((t) => {
        if (t) setBatteryPercent(t.battery_percent);
      });
      if (showTaskbarLayer) {
        void getRadioStates().then((r) => {
          if (r) {
            setWifiEnabled(r.wifiEnabled);
            setBluetoothEnabled(r.bluetoothEnabled);
          }
        });
      }
    };
    refreshLiveSystem();
    const sysInterval = window.setInterval(refreshLiveSystem, 12000);
    if (!isTauriRuntime()) {
      return () => window.clearInterval(sysInterval);
    }

    if (showTaskbarLayer) {
      void getRealWifiNetworks().then((list) => {
        if (list.length > 0) setWifiNetworks(list);
      });
      void getRealBluetoothDevices().then((list) => {
        if (list.length > 0) setBluetoothDevices(list);
      });
    }

    let unlistenGpu: (() => void) | null = null;
    let unlistenSync: (() => void) | null = null;
    let unlistenWake: (() => void) | null = null;
    let unlistenDragOut: (() => void) | null = null;

    void listen<{ paused: boolean; reason: string }>("win12://gpu-throttle", (ev) => {
      setPaused(ev.payload.paused);
      setGpuAutoReason(ev.payload.reason);
    }).then((fn) => {
      unlistenGpu = fn;
    });

    // Wake-from-sleep recovery: always unpause & re-sync ribbons cleanly!
    void listen("win12://system-wake", () => {
      setPaused(false);
      setGpuAutoReason("Active");
      refreshLiveSystem();
    }).then((fn) => {
      unlistenWake = fn;
    });

    void listen<boolean>("win12://drag-out-state", (ev) => {
      setDragOutActive(Boolean(ev.payload));
    }).then((fn) => {
      unlistenDragOut = fn;
    });

    if (appMode === "wallpaper") {
      void listen<{
        scene?: SceneId;
        customWallpaper?: string | null;
        customWallpaperIsVideo?: boolean;
        prefs?: ShellPreferences;
        paused?: boolean;
        placedWidgets?: PlacedWidget[];
        desktopWidgetsVisible?: boolean;
      }>("win12://state-sync", (ev) => {
        const p = ev.payload;
        if (p.customWallpaperIsVideo !== undefined) setCustomWallpaperIsVideo(p.customWallpaperIsVideo);
        if (p.scene) updateActiveDesktop({ scene: p.scene, customWallpaper: p.customWallpaper ?? null });
        else if (p.customWallpaper !== undefined) updateActiveDesktop({ customWallpaper: p.customWallpaper });
        if (p.prefs) setPrefs(p.prefs);
        if (p.paused !== undefined) setPaused(p.paused);
        if (p.placedWidgets) setPlacedWidgets(p.placedWidgets);
        if (p.desktopWidgetsVisible !== undefined) setDesktopWidgetsVisible(p.desktopWidgetsVisible);
        if ((p as { widgetsRevealed?: boolean }).widgetsRevealed !== undefined) {
          setRemoteWidgetsRevealed(Boolean((p as { widgetsRevealed?: boolean }).widgetsRevealed));
        }
      }).then((fn) => {
        unlistenSync = fn;
      });
    }

    return () => {
      window.clearInterval(sysInterval);
      unlistenGpu?.();
      unlistenSync?.();
      unlistenWake?.();
      unlistenDragOut?.();
    };
  }, []);

  useEffect(() => {
    if (appMode !== "taskbar" || !isTauriRuntime()) return;
    void broadcastShellState({
      scene,
      customWallpaper,
      customWallpaperIsVideo,
      prefs,
      paused,
      placedWidgets,
      desktopWidgetsVisible,
      widgetsRevealed,
    });
  }, [appMode, scene, customWallpaper, customWallpaperIsVideo, prefs, paused, placedWidgets, desktopWidgetsVisible, widgetsRevealed]);

  // Reserve Windows Desktop Work Area matching current floating taskbar height (fixes maximized apps going under taskbar!)
  useEffect(() => {
    if (appMode !== "taskbar" || !isTauriRuntime()) return;
    void setDesktopWorkArea(prefs.taskbarHeight + 24);
  }, [appMode, prefs.taskbarHeight]);

  // Sync placed widget hit rectangles to Rust cursor.rs ONLY when Widget Mode is active AND Desktop is focused!
  useEffect(() => {
    if (appMode !== "taskbar" || !isTauriRuntime()) return;
    if (!desktopWidgetsVisible || !widgetsRevealed || !desktopFocused || placedWidgets.length === 0) {
      void setWidgetHitRects([]);
      return;
    }
    const rects = placedWidgets.map((w) => {
      const dim = WIDGET_SIZE_MAP[w.size];
      return { x: w.x, y: w.y, width: dim.width, height: dim.height };
    });
    void setWidgetHitRects(rects);
  }, [appMode, placedWidgets, desktopWidgetsVisible, widgetsRevealed, desktopFocused]);

  const anyOverlayOpen =
    startOpen ||
    quickSettingsOpen ||
    smartBarOpen ||
    wallpaperPickerOpen ||
    networkGraphOpen ||
    desktopsOpen ||
    settingsOpen ||
    nativePanelOpen ||
    drawerOpen ||
    explorerOpen ||
    terminalOpen ||
    taskbarCtx !== null ||
    desktopCtx !== null;

  useEffect(() => {
    if (appMode !== "taskbar" || !isTauriRuntime()) return;
    if (settingsOpen || startOpen || drawerOpen || nativePanelOpen || explorerOpen || terminalOpen) {
      void setTaskbarOverlayHeight(Math.min(780, window.screen.availHeight));
    } else if (
      quickSettingsOpen ||
      smartBarOpen ||
      wallpaperPickerOpen ||
      networkGraphOpen ||
      desktopsOpen ||
      windowPreviewOpen ||
      taskbarCtx ||
      desktopCtx
    ) {
      void setTaskbarOverlayHeight(650);
    } else {
      void setTaskbarOverlayHeight(Math.max(116, prefs.taskbarHeight + 56));
    }
  }, [
    appMode,
    anyOverlayOpen,
    settingsOpen,
    startOpen,
    drawerOpen,
    nativePanelOpen,
    explorerOpen,
    terminalOpen,
    quickSettingsOpen,
    smartBarOpen,
    wallpaperPickerOpen,
    networkGraphOpen,
    desktopsOpen,
    windowPreviewOpen,
    taskbarCtx,
    desktopCtx,
    prefs.taskbarHeight,
  ]);

  useEffect(() => {
    try {
      localStorage.setItem("win12-prefs-v2", JSON.stringify(prefs));
    } catch {
      // ignore
    }
    const root = document.documentElement;
    const styleMode = prefs.taskbarStyle ?? "light";
    const resolvedThemeMode = styleMode === "dark" ? "dark" : "light";
    applyShellTheme(resolvedThemeMode, scene);

    const sceneAccent = SCENE_ACCENTS[scene] ?? SCENE_ACCENTS["neon-plum"];
    const activeHex = prefs.customAccent || sceneAccent.accent;
    const [r, g, b] = hexToRgbTuple(activeHex);
    const ink = computeContrastInk(activeHex);
    const pal = SCENE_PALETTES[scene] ?? SCENE_PALETTES["neon-plum"];
    const darkWallpaper = pal.mode === "dark";

    root.style.setProperty("--smooth-accent", activeHex);
    root.style.setProperty("--smooth-accent-soft", `rgba(${r}, ${g}, ${b}, 0.22)`);
    root.style.setProperty("--smooth-accent-ink", ink);
    root.style.setProperty("--accent", activeHex);
    root.style.setProperty("--accent-bright", activeHex);
    root.style.setProperty("--accent-soft", `rgba(${r}, ${g}, ${b}, 0.22)`);
    root.style.setProperty("--accent-text", ink);
    root.style.setProperty("--backdrop-filter", `blur(${prefs.glassBlurPx}px) saturate(180%)`);

    root.setAttribute("data-taskbar-style", styleMode);

    if (styleMode === "light") {
      root.style.setProperty("--pill-bg", "rgba(248, 248, 252, 0.78)");
      root.style.setProperty("--pill-tray-bg", "rgba(248, 248, 252, 0.86)");
      root.style.setProperty("--pill-border", "1px solid rgba(255, 255, 255, 0.62)");
      root.style.setProperty(
        "--pill-shadow",
        "0 12px 32px rgba(15, 23, 42, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.88)"
      );
      root.style.setProperty(
        "--pill-tray-shadow",
        "0 24px 56px rgba(15, 23, 42, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.90)"
      );
      root.style.setProperty("--pill-backdrop", `blur(${Math.max(24, prefs.glassBlurPx)}px) saturate(185%)`);
      root.style.setProperty("--pill-text", "#18181B");
      root.style.setProperty("--pill-muted", "rgba(24, 24, 27, 0.60)");
      root.style.setProperty("--pill-tile-bg", "rgba(255, 255, 255, 0.62)");
      root.style.setProperty("--pill-tile-hover", "rgba(255, 255, 255, 0.88)");
      root.style.setProperty("--pill-divider", "rgba(24, 24, 27, 0.10)");
      root.style.setProperty("--pill-tooltip-bg", "rgba(255, 255, 255, 0.96)");
      root.style.setProperty("--pill-tooltip-text", "#18181B");
    } else if (styleMode === "liquid-glass") {
      root.style.setProperty(
        "--pill-bg",
        "linear-gradient(180deg, rgba(255, 255, 255, 0.30) 0%, rgba(255, 255, 255, 0.12) 48%, rgba(255, 255, 255, 0.21) 100%)"
      );
      root.style.setProperty(
        "--pill-tray-bg",
        "linear-gradient(165deg, rgba(255, 255, 255, 0.28) 0%, rgba(255, 255, 255, 0.14) 52%, rgba(255, 255, 255, 0.22) 100%)"
      );
      root.style.setProperty("--pill-border", "1px solid rgba(255, 255, 255, 0.48)");
      root.style.setProperty(
        "--pill-shadow",
        "inset 0 1.5px 1px rgba(255, 255, 255, 0.74), inset 0 -1px 1.5px rgba(255, 255, 255, 0.26), 0 18px 42px rgba(0, 0, 0, 0.26)"
      );
      root.style.setProperty(
        "--pill-tray-shadow",
        "inset 0 1.5px 1.5px rgba(255, 255, 255, 0.72), inset 0 -1px 1.5px rgba(255, 255, 255, 0.24), 0 28px 64px rgba(0, 0, 0, 0.32)"
      );
      root.style.setProperty(
        "--pill-backdrop",
        `blur(${Math.max(26, prefs.glassBlurPx)}px) saturate(230%) brightness(1.10)`
      );
      if (darkWallpaper) {
        root.style.setProperty("--pill-text", "#FFFFFF");
        root.style.setProperty("--pill-muted", "rgba(255, 255, 255, 0.76)");
        root.style.setProperty("--pill-tile-bg", "rgba(255, 255, 255, 0.14)");
        root.style.setProperty("--pill-tile-hover", "rgba(255, 255, 255, 0.24)");
        root.style.setProperty("--pill-divider", "rgba(255, 255, 255, 0.24)");
        root.style.setProperty("--pill-tooltip-bg", "rgba(16, 16, 24, 0.90)");
        root.style.setProperty("--pill-tooltip-text", "#FFFFFF");
      } else {
        root.style.setProperty("--pill-text", "#0F1218");
        root.style.setProperty("--pill-muted", "rgba(15, 18, 24, 0.66)");
        root.style.setProperty("--pill-tile-bg", "rgba(255, 255, 255, 0.36)");
        root.style.setProperty("--pill-tile-hover", "rgba(255, 255, 255, 0.54)");
        root.style.setProperty("--pill-divider", "rgba(15, 18, 24, 0.14)");
        root.style.setProperty("--pill-tooltip-bg", "rgba(255, 255, 255, 0.92)");
        root.style.setProperty("--pill-tooltip-text", "#0F1218");
      }
    } else {
      root.style.setProperty("--pill-bg", "rgba(20, 18, 28, 0.82)");
      root.style.setProperty("--pill-tray-bg", "rgba(22, 19, 32, 0.88)");
      root.style.setProperty("--pill-border", "1px solid rgba(255, 255, 255, 0.14)");
      root.style.setProperty("--pill-shadow", "0 16px 40px rgba(0, 0, 0, 0.52)");
      root.style.setProperty("--pill-tray-shadow", "0 26px 68px rgba(0, 0, 0, 0.68)");
      root.style.setProperty("--pill-backdrop", `blur(${prefs.glassBlurPx}px) saturate(180%)`);
      root.style.setProperty("--pill-text", "#FFFFFF");
      root.style.setProperty("--pill-muted", "rgba(255, 255, 255, 0.56)");
      root.style.setProperty("--pill-tile-bg", "rgba(255, 255, 255, 0.075)");
      root.style.setProperty("--pill-tile-hover", "rgba(255, 255, 255, 0.14)");
      root.style.setProperty("--pill-divider", "rgba(255, 255, 255, 0.10)");
      root.style.setProperty("--pill-tooltip-bg", "rgba(11, 11, 16, 0.96)");
      root.style.setProperty("--pill-tooltip-text", "#FFFFFF");
    }
  }, [prefs, scene]);

  useEffect(() => {
    const pal = SCENE_PALETTES[scene] ?? SCENE_PALETTES["neon-plum"];
    const tokenTheme =
      pal.mode === "dark"
        ? "neon-plum"
        : pal.family === "ceramic"
        ? "warm-ceramic"
        : "iridescent-pearl";
    document.documentElement.setAttribute("data-scene", tokenTheme);
    void syncSceneToShell(scene);
  }, [scene]);

  useEffect(() => {
    try {
      localStorage.setItem("win12-desktop-widgets", JSON.stringify(placedWidgets));
    } catch {
      // ignore
    }
  }, [placedWidgets]);

  useEffect(() => {
    void syncWidgetBoundsToShell(widgetsRevealed, widgetsRevealed ? liveWidgetBounds : []);
  }, [widgetsRevealed, liveWidgetBounds]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAllFlyouts();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleAddWidget = (kind: WidgetKind, size: WidgetSize, dropX?: number, dropY?: number) => {
    const dim = WIDGET_SIZE_MAP[size];
    const offset = (placedWidgets.length % 4) * 32;
    const defaultX = Math.round(window.innerWidth / 2 - dim.width / 2 + offset - 40);
    const defaultY = Math.round(window.innerHeight / 2 - dim.height / 2 + offset);

    const x = Math.min(
      Math.max(24, dropX !== undefined ? dropX - dim.width / 2 : defaultX),
      window.innerWidth - dim.width - 24
    );
    const y = Math.min(
      Math.max(24, dropY !== undefined ? dropY - dim.height / 2 : defaultY),
      window.innerHeight - dim.height - 90
    );

    setDesktopWidgetsVisible(true);
    setWidgetModeActive(true);
    setPlacedWidgets((prev) => [
      ...prev.slice(-5),
      {
        instanceId: `${kind}-${Date.now()}`,
        kind,
        size,
        x: Math.round(x),
        y: Math.round(y),
      },
    ]);
  };

  const handleMoveWidget = (instanceId: string, x: number, y: number) => {
    setPlacedWidgets((prev) =>
      prev.map((w) => (w.instanceId === instanceId ? { ...w, x, y } : w))
    );
  };

  const handleLiveMoveWidget = (instanceId: string, x: number, y: number) => {
    const now = performance.now();
    if (now - liveMoveTsRef.current < 24) return;
    liveMoveTsRef.current = now;
    setPlacedWidgets((prev) =>
      prev.map((w) => (w.instanceId === instanceId ? { ...w, x, y } : w))
    );
  };

  const handleResizeWidget = (instanceId: string, size: WidgetSize) => {
    setPlacedWidgets((prev) =>
      prev.map((w) => (w.instanceId === instanceId ? { ...w, size } : w))
    );
  };

  const handleRemoveWidget = (instanceId: string) => {
    setPlacedWidgets((prev) => prev.filter((w) => w.instanceId !== instanceId));
  };

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    if (val > 0 && isMuted) setIsMuted(false);
    void setSystemVolume(val);
  };

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    void setAudioMute(next);
    flashBanner(next ? "Sound muted" : "Sound unmuted");
  };

  const handleSelectWifi = (ssid: string) => {
    setWifiNetworks((prev) => prev.map((n) => ({ ...n, connected: n.ssid === ssid })));
    if (isTauriRuntime()) {
      void connectRealWifi(ssid)
        .then((msg) => flashBanner(msg))
        .catch((err) => flashBanner(String(err)));
    }
  };

  const handleToggleBluetoothDevice = (id: string) => {
    setBluetoothDevices((prev) =>
      prev.map((d) => {
        if (d.id !== id) return d;
        const nextConnected = !d.connected;
        void notifyBluetoothToggle(d.name, nextConnected);
        if (nextConnected) {
          setBtToast({ deviceId: d.id, deviceName: d.name });
          if (btTimerRef.current) window.clearTimeout(btTimerRef.current);
          btTimerRef.current = window.setTimeout(() => setBtToast(null), 5000);
        } else if (btToast?.deviceId === d.id) {
          setBtToast(null);
        }
        return { ...d, connected: nextConnected };
      })
    );
  };

  const handleSelectDockApp = (id: string) => {
    closeAllFlyouts();
    setActiveAppId(id);
    if (id === "explorer") {
      setExplorerOpen((v) => !v);
    } else if (id === "settings") {
      setSettingsOpen((v) => !v);
    } else if (id === "terminal") {
      setTerminalOpen((v) => !v);
    } else if (isTauriRuntime()) {
      void launchNativeApp(id)
        .then((msg) => msg && flashBanner(msg))
        .catch((err) => flashBanner(String(err)));
    } else {
      const appName = dockApps.find((a) => a.id === id)?.name ?? id;
      flashBanner(`Opening ${appName}`);
    }
    setDockApps((prev) => prev.map((a) => (a.id === id ? { ...a, running: true } : a)));
  };

  const handleTogglePinApp = (id: string) => {
    setDockApps((prev) =>
      prev
        .map((a) => (a.id === id ? { ...a, pinned: !a.pinned } : a))
        .filter((a) => a.pinned || a.running)
    );
  };

  const handlePinAppByName = (name: string) => {
    const existing = dockApps.find((a) => a.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      setDockApps((prev) => prev.map((a) => (a.id === existing.id ? { ...a, pinned: true } : a)));
      return;
    }
    const found = ALL_START_APPS.find((a) => a.name.toLowerCase() === name.toLowerCase());
    const newItem: ShellAppItem = found
      ? { ...found, pinned: true }
      : {
          id: name.toLowerCase().replace(/\s+/g, "-"),
          name,
          glyph: name.slice(0, 2).toUpperCase(),
          bg: "linear-gradient(135deg,#6366F1,#38BDF8)",
          pinned: true,
          running: false,
        };
    setDockApps((prev) => [...prev, newItem]);
  };

  const handleCloseApp = (id: string) => {
    setDockApps((prev) =>
      prev
        .map((a) => (a.id === id ? { ...a, running: false } : a))
        .filter((a) => a.pinned || a.running)
    );
  };

  const handleCreateDesktop = () => {
    const nextNum = desktops.length + 1;
    const cycleScenes: SceneId[] = [
      "neon-plum",
      "iridescent-pearl",
      "warm-ceramic",
      "amethyst-ceramic",
      "royal-violet",
      "periwinkle-bloom",
    ];
    const nextDesk: VirtualDesktopItem = {
      id: `desk-${Date.now()}`,
      name: `Desktop ${nextNum}`,
      scene: cycleScenes[(nextNum - 1) % cycleScenes.length],
      customWallpaper: null,
      explorerOpen: false,
      settingsOpen: false,
    };
    setDesktops((prev) => [...prev, nextDesk]);
    setActiveDesktopId(nextDesk.id);
    flashBanner(`Switched to ${nextDesk.name}`);
  };

  const handleRemoveDesktop = (id: string) => {
    if (desktops.length <= 1) return;
    const remaining = desktops.filter((d) => d.id !== id);
    setDesktops(remaining);
    if (activeDesktopId === id) {
      setActiveDesktopId(remaining[remaining.length - 1].id);
    }
  };

  const handleDropFilesToSmartBar = (files: FileList) => {
    Array.from(files).forEach((file) => {
      if (file.type.startsWith("image/")) {
        const reader = new FileReader();
        reader.onload = () => {
          setStash((prev) => [
            {
              id: `stash-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              name: file.name,
              kind: "image",
              previewUrl: typeof reader.result === "string" ? reader.result : undefined,
              age: "just now",
            },
            ...prev,
          ]);
        };
        reader.readAsDataURL(file);
      } else {
        setStash((prev) => [
          {
            id: `stash-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            name: file.name,
            kind: "file",
            age: "just now",
          },
          ...prev,
        ]);
      }
    });
    pulseSmartBar(`Stashed ${files.length} file${files.length > 1 ? "s" : ""}`);
  };

  const handleDropWallpaperFile = (file: File) => {
    const isVid = file.type.startsWith("video/") || /\.(mp4|webm)$/i.test(file.name);
    if (isVid) {
      const objUrl = URL.createObjectURL(file);
      const item: CustomWallpaperItem = {
        id: `user-vid-${Date.now()}`,
        label: file.name.replace(/\.[^.]+$/, ""),
        value: objUrl,
        isImage: false,
        isVideo: true,
      };
      setUploadedWallpapers((prev) => [item, ...prev]);
      setCustomWallpaperIsVideo(true);
      updateActiveDesktop({ customWallpaper: objUrl });
      flashBanner(`Live video wallpaper: ${item.label}`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        const item: CustomWallpaperItem = {
          id: `user-wp-${Date.now()}`,
          label: file.name.replace(/\.[^.]+$/, ""),
          value: reader.result,
          isImage: true,
          isVideo: false,
        };
        setUploadedWallpapers((prev) => [item, ...prev]);
        setCustomWallpaperIsVideo(false);
        updateActiveDesktop({ customWallpaper: reader.result });
        flashBanner(`Wallpaper set: ${item.label}`);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleTakeScreenshot = () => {
    if (isTauriRuntime()) {
      void launchNativeApp("snipping");
      pulseSmartBar("Snipping Tool opened");
      return;
    }
    const pal = SCENE_PALETTES[scene] ?? SCENE_PALETTES["neon-plum"];
    setStash((prev) => [
      {
        id: `shot-${Date.now()}`,
        name: `Screenshot ${time.replace(":", "-")}.png`,
        kind: "image",
        previewUrl: pal.thumbImg,
        age: "just now",
      },
      ...prev,
    ]);
    setNotifications((prev) => [
      {
        id: `nt-${Date.now()}`,
        title: "Screenshot Captured",
        body: "Saved to Smart Bar Stash",
        age: "now",
      },
      ...prev,
    ]);
    flashBanner("Screenshot saved to Smart Bar");
  };

  const clockStyle: React.CSSProperties = (() => {
    switch (prefs.clockPosition) {
      case "center":
        return { top: "50%", left: "50%", transform: "translate(-50%, -50%)" };
      case "top-left":
        return { top: "40px", left: "48px", alignItems: "flex-start" };
      case "top-right":
        return { top: "40px", right: "48px", alignItems: "flex-end" };
      case "custom":
        return {
          top: `${prefs.clockY}%`,
          left: `${prefs.clockX}%`,
          transform: "translate(-50%, -50%)",
        };
      case "top-center":
      default:
        return { top: "40px", left: "50%", transform: "translateX(-50%)" };
    }
  })();

  const dimmerOpacity = ((100 - brightness) / 100) * 0.55;
  const isDarkScene = (SCENE_PALETTES[scene] ?? SCENE_PALETTES["neon-plum"]).mode === "dark";

  return (
    <div
      className="relative w-full h-full overflow-hidden"
      onContextMenu={(e) => {
        if (!showWallpaperLayer) return;
        e.preventDefault();
        closeAllFlyouts();
        setDesktopCtx({ x: e.clientX, y: e.clientY });
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("application/x-win12-widget")) {
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
        }
      }}
      onDrop={(e) => {
        const raw = e.dataTransfer.getData("application/x-win12-widget");
        if (!raw) return;
        e.preventDefault();
        try {
          const parsed = JSON.parse(raw) as { kind: WidgetKind; size: WidgetSize };
          handleAddWidget(parsed.kind, parsed.size, e.clientX, e.clientY);
        } catch {
          // ignore
        }
      }}
      onClick={(e) => {
        if (appMode === "full" && e.detail === 3) {
          setWidgetModeActive((v) => !v);
          return;
        }
        closeAllFlyouts();
      }}
    >
      {/* 1a. Studio Backdrop */}
      {showWallpaperLayer && <SceneBackdrop scene={scene} />}

      {/* Custom Image OR Live Video Wallpaper */}
      {showWallpaperLayer && customWallpaper && (
        customWallpaperIsVideo ? (
          <video
            src={customWallpaper}
            autoPlay
            muted
            loop
            playsInline
            className="fixed inset-0 w-full h-full object-cover pointer-events-none z-[1]"
          />
        ) : (
          <div
            style={{
              background:
                customWallpaper.startsWith("data:") || customWallpaper.startsWith("http") || customWallpaper.startsWith("blob:")
                  ? `url(${customWallpaper}) center/cover no-repeat`
                  : customWallpaper,
            }}
            className="fixed inset-0 w-full h-full pointer-events-none z-[1] transition-all duration-500"
          />
        )
      )}

      {/* 1b. Visual Desktop Widgets Layer:
          ALWAYS lives inside the wallpaper window at z-[12] — STRICTLY UNDER the 3D ribbons (z-[18]),
          behind the taskbar, and behind every running Windows application!
          Default: faded & covered by centered ribbons. Triple-left-click desktop: ribbons part sideways & widgets fade in! */}
      {showWallpaperLayer && hasWidgets && (
        <div
          style={{
            opacity: widgetsRevealed ? 1 : 0.34,
            transform: widgetsRevealed ? "scale(1)" : "scale(0.965)",
            transition: "opacity 460ms ease, transform 460ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
          className="fixed inset-0 z-[12] pointer-events-none"
        >
          <DesktopWidgetsLayer
            widgets={placedWidgets}
            snapToGrid={snapToGrid}
            widgetTheme={prefs.widgetTheme}
            onMoveWidget={handleMoveWidget}
            onResizeWidget={handleResizeWidget}
            onRemoveWidget={handleRemoveWidget}
            onBoundsChange={setLiveWidgetBounds}
            readOnly={appMode === "wallpaper" || !widgetsRevealed}
          />
        </div>
      )}

      {/* 1b-proxy. Invisible Drag & Resize Hit-Proxy on taskbar overlay:
          ONLY active when triple-left-click Widget Mode is ON AND Desktop is focused!
          Renders zero card visuals so widgets NEVER overlay ribbons, taskbar, or any running app. */}
      {appMode === "taskbar" && hasWidgets && widgetsRevealed && desktopFocused && !anyOverlayOpen && (
        <div className="fixed inset-0 z-[15] pointer-events-none">
          <DesktopWidgetsLayer
            widgets={placedWidgets}
            snapToGrid={snapToGrid}
            widgetTheme={prefs.widgetTheme}
            onMoveWidget={handleMoveWidget}
            onLiveMoveWidget={handleLiveMoveWidget}
            onResizeWidget={handleResizeWidget}
            onRemoveWidget={handleRemoveWidget}
            onBoundsChange={setLiveWidgetBounds}
            proxyOnly={true}
          />
        </div>
      )}

      {/* 1c. Live Interactive 3D Ribbons Layer — ALWAYS above widgets (z-[18] > z-[12]) */}
      {showWallpaperLayer && !customWallpaper && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{ zIndex: 18 }}
        >
          <SceneCanvas
            scene={scene}
            widgetsRevealed={widgetsRevealed}
            widgets={liveWidgetBounds}
            paused={paused}
            qualityPreset={prefs.qualityPreset}
            ribbonBehavior={prefs.ribbonBehavior}
            layer="ribbons"
            onFpsUpdate={setFps}
          />
        </div>
      )}

      {/* Brightness & Night Light Veils */}
      {showWallpaperLayer && !isTauriRuntime() && (
        <div
          className="pointer-events-none fixed inset-0 bg-black z-50 transition-opacity duration-150"
          style={{ opacity: dimmerOpacity }}
        />
      )}
      {nightLight && !isTauriRuntime() && (
        <div
          className="pointer-events-none fixed inset-0 z-50 transition-opacity duration-300"
          style={{ background: "rgba(255, 162, 64, 0.18)", mixBlendMode: "multiply" }}
        />
      )}

      {/* Left-Edge Slide-Out Handle for Widget Picker Drawer */}
      {appMode === "full" && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            closeAllFlyouts();
            setDrawerOpen((v) => !v);
          }}
          title="Open Widgets Drawer"
          className="win12-glass fixed left-0 top-1/2 -translate-y-1/2 z-30 w-5 h-20 rounded-r-2xl flex items-center justify-center cursor-pointer hover:w-7 transition-all"
        >
          <span className="w-1 h-8 rounded-full" style={{ background: "var(--text-secondary)" }} />
        </button>
      )}

      {/* 2. Desktop Clock */}
      {showWallpaperLayer && prefs.showDesktopClock && (
        <header
          style={clockStyle}
          className="pointer-events-none fixed flex flex-col items-center text-center z-[20]"
        >
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={WIN12_SPRING_FLUID}
            className="flex flex-col items-center"
          >
            <div
              style={{
                fontFamily: resolveClockFontFamily(prefs.clockFont),
                fontSize: `${prefs.clockSize}px`,
                fontWeight: prefs.clockWeight,
                color:
                  prefs.clockColor === "auto"
                    ? isDarkScene
                      ? "#FFFFFF"
                      : "#18181B"
                    : prefs.clockColor,
                textShadow: isDarkScene
                  ? "0 8px 32px rgba(0, 0, 0, 0.38)"
                  : "0 4px 20px rgba(255, 255, 255, 0.55)",
                letterSpacing: "-0.035em",
              }}
              className="leading-none tabular-nums"
            >
              {time}
            </div>
            <div
              style={{
                fontFamily: resolveClockFontFamily(prefs.clockFont),
                color:
                  prefs.clockColor === "auto"
                    ? isDarkScene
                      ? "rgba(255, 255, 255, 0.92)"
                      : "rgba(24, 24, 27, 0.82)"
                    : prefs.clockColor,
                textShadow: isDarkScene
                  ? "0 4px 18px rgba(0, 0, 0, 0.36)"
                  : "0 2px 12px rgba(255, 255, 255, 0.45)",
              }}
              className="mt-1.5 text-[19px] font-medium tracking-tight"
            >
              {date}
            </div>
          </motion.div>
        </header>
      )}

      {/* Action Feedback Pill */}
      <AnimatePresence>
        {statusBanner && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={WIN12_SPRING_SNAPPY}
            style={{
              background: "var(--pill-tray-bg)",
              border: "var(--pill-border)",
              backdropFilter: "var(--pill-backdrop)",
              WebkitBackdropFilter: "var(--pill-backdrop)",
              boxShadow: "var(--pill-shadow)",
              color: "var(--pill-text)",
            }}
            className="fixed top-4 left-4 z-50 px-3.5 py-2 rounded-full text-[12px] font-medium"
          >
            {statusBanner}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Desktop Right-Click Context Menu */}
      <AnimatePresence>
        {desktopCtx && (
          <DesktopContextMenu
            x={desktopCtx.x}
            y={desktopCtx.y}
            onRefresh={() => flashBanner("Desktop refreshed")}
            onNewFolder={() => {
              setExplorerOpen(true);
              flashBanner("Opened File Explorer to create folder");
            }}
            onOpenDisplaySettings={() => {
              setSettingsOpen(true);
            }}
            onOpenPersonalize={() => setSettingsOpen(true)}
            onOpenGraphicsDrivers={() => {
              if (isTauriRuntime()) void openWindowsSettingsPage("graphics");
              else flashBanner("Graphics settings (Windows 11 .EXE)");
            }}
            onOpenTerminal={() => {
              setTerminalOpen(true);
            }}
            onOpenWidgetsDrawer={() => setDrawerOpen(true)}
            onOpenMoreOptions={() => setNativePanelOpen(true)}
            onClose={() => setDesktopCtx(null)}
          />
        )}
      </AnimatePresence>

      {/* 3. Widget Picker Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <WidgetDrawer
            snapToGrid={snapToGrid}
            onToggleSnap={() => setSnapToGrid((v) => !v)}
            onAddWidget={handleAddWidget}
            onClose={() => setDrawerOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* 4. Native Windows 11 OS Control Panel */}
      <AnimatePresence>
        {nativePanelOpen && (
          <NativeOsPanel
            wallpaperAttached={wallpaperAttached}
            onWallpaperAttachedChange={setWallpaperAttached}
            taskbarHidden={taskbarHidden}
            onTaskbarHiddenChange={setTaskbarHidden}
            gpuAutoReason={gpuAutoReason}
            onStatus={flashBanner}
            onClose={() => setNativePanelOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* 5. Modern Settings Hub */}
      <AnimatePresence>
        {settingsOpen && (
          <SettingsWindow
            scene={scene}
            onSceneChange={setScene}
            prefs={prefs}
            onPrefsChange={(patch) => setPrefs((p) => ({ ...p, ...patch }))}
            fps={fps}
            gpuAutoReason={gpuAutoReason}
            wallpaperAttached={wallpaperAttached}
            taskbarHidden={taskbarHidden}
            onOpenNativePanel={() => setNativePanelOpen(true)}
            onResetAll={() => {
              localStorage.clear();
              setPlacedWidgets([]);
              setPrefs(DEFAULT_SHELL_PREFS);
              flashBanner("Reset all local layouts & preferences");
            }}
            onClose={() => setSettingsOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* 6. Redesigned Windows 12 File Explorer Window */}
      <AnimatePresence>
        {showTaskbarLayer && terminalOpen && (
          <TerminalWindow
            username={username}
            isDarkTheme={prefs.taskbarStyle === "dark"}
            onFlashBanner={flashBanner}
            onClose={() => setTerminalOpen(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {explorerOpen && (
          <FileExplorerWindow
            onMinimize={() => setExplorerOpen(false)}
            onClose={() => {
              setExplorerOpen(false);
              handleCloseApp("explorer");
            }}
          />
        )}
      </AnimatePresence>

      {/* 7. Floating Dual-Column Start Menu */}
      <AnimatePresence>
        {startOpen && (
          <div onClick={(e) => e.stopPropagation()}>
            <StartMenu
              username={username}
              autoFocusSearch={startSearchFocus}
              showRecent={prefs.startShowRecent}
              gridCols={prefs.startGridCols}
              showAllApps={prefs.startShowAllApps}
              onPinToTaskbar={handlePinAppByName}
              onFlashBanner={flashBanner}
              onLaunchApp={(name) => {
                if (name === "File Explorer") setExplorerOpen(true);
                else if (name === "Settings") setSettingsOpen(true);
                else if (name === "Lock Screen" && isTauriRuntime()) {
                  void runPowerAction("lock");
                } else if (isTauriRuntime()) {
                  void launchNativeApp(name)
                    .then((msg) => flashBanner(msg ?? `Launching ${name}…`))
                    .catch((err) => flashBanner(String(err)));
                } else {
                  flashBanner(`Launching ${name}…`);
                }
              }}
              onClose={() => setStartOpen(false)}
            />
          </div>
        )}
      </AnimatePresence>

      {/* 8. Virtual Desktops Flyout */}
      <AnimatePresence>
        {desktopsOpen && (
          <VirtualDesktopsFlyout
            desktops={desktops}
            activeDesktopId={activeDesktop.id}
            onSelectDesktop={(id) => setActiveDesktopId(id)}
            onCreateDesktop={handleCreateDesktop}
            onRemoveDesktop={handleRemoveDesktop}
            onRenameDesktop={(id, name) =>
              setDesktops((prev) => prev.map((d) => (d.id === id ? { ...d, name } : d)))
            }
            onClose={() => setDesktopsOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* 9. Right-Click Taskbar Context Menu */}
      <AnimatePresence>
        {showTaskbarLayer && taskbarCtx && (
          <TaskbarContextMenu
            x={taskbarCtx.x}
            y={taskbarCtx.y}
            widgetsVisible={desktopWidgetsVisible}
            placedWidgetCount={placedWidgets.length}
            wallpaperPaused={paused}
            fps={fps}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenWallpapers={() => setWallpaperPickerOpen(true)}
            onOpenWidgetsDrawer={() => setDrawerOpen(true)}
            onToggleDesktopWidgets={() => setDesktopWidgetsVisible((v) => !v)}
            onOpenVirtualDesktops={() => setDesktopsOpen(true)}
            onOpenNativeOs={() => setNativePanelOpen(true)}
            onTogglePauseWallpaper={() => setPaused((v) => !v)}
            onExitShell={isTauriRuntime() ? () => void quitWin12Shell() : undefined}
            onClose={() => setTaskbarCtx(null)}
          />
        )}
      </AnimatePresence>

      {/* 10. Smooth 5-Pill Floating Taskbar */}
      {showTaskbarLayer && (
        <SmoothTaskbar
          taskbarHeight={prefs.taskbarHeight}
          dockIconSize={prefs.dockIconSize}
          dockMagnify={prefs.dockMagnify}
          startIconColor={prefs.startIconColor}
          batteryPercent={batteryPercent}
          wifiEnabled={wifiEnabled}
          volume={isMuted ? 0 : volume}
          onVolumeChange={handleVolumeChange}
          quickSettingsOpen={quickSettingsOpen}
          onToggleQuickSettings={() => {
            const next = !quickSettingsOpen;
            closeAllFlyouts();
            setQuickSettingsOpen(next);
            if (next && isTauriRuntime()) {
              void getRealWifiNetworks().then((list) => setWifiNetworks(list));
              void getRealBluetoothDevices().then((list) => setBluetoothDevices(list));
              void getSystemTelemetry().then((t) => {
                if (t) setBatteryPercent(t.battery_percent);
              });
              void getRadioStates().then((r) => {
                if (r) {
                  setWifiEnabled(r.wifiEnabled);
                  setBluetoothEnabled(r.bluetoothEnabled);
                }
              });
              void getAudioMute().then((m) => {
                if (m !== null) setIsMuted(m);
              });
            }
          }}
          quickSettingsSlot={
            <QuickSettingsFlyout
              batteryPercent={batteryPercent}
              isMuted={isMuted}
              onToggleMute={handleToggleMute}
              wifiEnabled={wifiEnabled}
              onToggleWifi={() => {
                const next = !wifiEnabled;
                setWifiEnabled(next);
                if (isTauriRuntime()) {
                  void setRealWifiEnabled(next).then((msg) => {
                    flashBanner(msg);
                    window.setTimeout(() => {
                      void getRadioStates().then((r) => {
                        if (r) setWifiEnabled(r.wifiEnabled);
                      });
                    }, 900);
                  });
                }
              }}
              wifiNetworks={wifiNetworks}
              onSelectWifi={handleSelectWifi}
              onRefreshWifi={() => {
                if (isTauriRuntime()) {
                  void getRealWifiNetworks().then((list) => setWifiNetworks(list));
                }
              }}
              bluetoothEnabled={bluetoothEnabled}
              onToggleBluetooth={() => {
                const next = !bluetoothEnabled;
                setBluetoothEnabled(next);
                if (isTauriRuntime()) {
                  void setRealBluetoothEnabled(next).then((msg) => {
                    flashBanner(msg);
                    window.setTimeout(() => {
                      void getRadioStates().then((r) => {
                        if (r) setBluetoothEnabled(r.bluetoothEnabled);
                      });
                    }, 900);
                  });
                }
              }}
              bluetoothDevices={bluetoothDevices}
              onToggleBluetoothDevice={handleToggleBluetoothDevice}
              onRefreshBluetooth={() => {
                if (isTauriRuntime()) {
                  void getRealBluetoothDevices().then((list) => setBluetoothDevices(list));
                }
              }}
              volume={volume}
              onVolumeChange={handleVolumeChange}
              brightness={brightness}
              onBrightnessChange={(val) => {
                setBrightness(val);
                if (isTauriRuntime()) void setRealBrightness(val);
              }}
              isDarkTheme={isDarkScene}
              onToggleThemeMode={() => {
                const nextDark = !isDarkScene;
                setScene(nextDark ? "neon-plum" : "iridescent-pearl");
                if (isTauriRuntime()) void toggleWindowsTheme(nextDark);
              }}
              nightLight={nightLight}
              onToggleNightLight={() => setNightLight((v) => !v)}
              focusActive={focusSecondsLeft !== null}
              onToggleFocus={() => {
                if (focusSecondsLeft !== null) {
                  setFocusRunning(false);
                  setFocusSecondsLeft(null);
                  flashBanner("Focus session stopped");
                } else {
                  setFocusSecondsLeft(45 * 60);
                  setFocusRunning(true);
                  flashBanner("Focus mode started (45 min)");
                }
              }}
              quietActive={quietMode}
              onToggleQuiet={() => setQuietMode((v) => !v)}
              onTakeScreenshot={handleTakeScreenshot}
              onOpenSettings={() => setSettingsOpen(true)}
              onFlashBanner={flashBanner}
              onClose={() => setQuickSettingsOpen(false)}
            />
          }
          btToast={btToast}
          onDisconnectBtToast={(id) => handleToggleBluetoothDevice(id)}
          username={username}
          media={media}
          focusSecondsLeft={focusSecondsLeft}
          smartBarAlert={smartBarAlert}
          smartBarOpen={smartBarOpen && !dragOutActive}
          externalSmartDropOver={externalSmartDropOver}
          onToggleSmartBar={() => {
            const next = !smartBarOpen;
            closeAllFlyouts();
            setSmartBarOpen(next);
          }}
          onToggleMediaPlay={() => {
            setMedia((m) => ({ ...m, playing: !m.playing }));
            if (isTauriRuntime()) void sendMediaKey("play_pause");
          }}
          onMediaPrev={() => {
            if (isTauriRuntime()) void sendMediaKey("prev");
          }}
          onMediaNext={() => {
            if (isTauriRuntime()) void sendMediaKey("next");
          }}
          onDropFilesToSmartBar={handleDropFilesToSmartBar}
          smartBarSlot={
            <SmartBarFlyout
              username={username}
              externalDropOver={externalSmartDropOver}
              onFlashBanner={flashBanner}
              media={media}
              onTogglePlay={() => {
                setMedia((m) => ({ ...m, playing: !m.playing }));
                if (isTauriRuntime()) void sendMediaKey("play_pause");
              }}
              onSeekMedia={(sec) => {
                setMedia((m) => ({ ...m, progressSec: sec }));
                if (isTauriRuntime()) void seekMediaPosition(sec);
              }}
              focusSecondsLeft={focusSecondsLeft}
              focusRunning={focusRunning}
              onStartFocus={(mins) => {
                setFocusSecondsLeft(mins * 60);
                setFocusRunning(true);
                flashBanner(`Started ${mins}-minute focus timer`);
              }}
              onToggleFocusPause={() => setFocusRunning((r) => !r)}
              onResetFocus={() => {
                setFocusRunning(false);
                setFocusSecondsLeft(null);
              }}
              stash={stash}
              onAddStashItem={(item) => {
                setStash((prev) => [item, ...prev]);
                pulseSmartBar(`Stashed ${item.name}`);
              }}
              onRemoveStashItem={(id) => setStash((prev) => prev.filter((x) => x.id !== id))}
              todos={todos}
              onToggleTodo={(id) =>
                setTodos((prev) => prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)))
              }
              onAddTodo={(text) =>
                setTodos((prev) => [...prev, { id: `td-${Date.now()}`, text, done: false }])
              }
              onRemoveTodo={(id) => setTodos((prev) => prev.filter((t) => t.id !== id))}
              notifications={notifications}
              onDismissNotification={(id) =>
                setNotifications((prev) => prev.filter((n) => n.id !== id))
              }
              onClearNotifications={() => setNotifications([])}
              onOpenSettings={() => setSettingsOpen(true)}
              onClose={() => setSmartBarOpen(false)}
            />
          }
          apps={dockApps}
          runningWindows={runningWindows}
          onWindowPreviewChange={setWindowPreviewOpen}
          activeAppId={activeAppId}
          startOpen={startOpen}
          desktopsOpen={desktopsOpen}
          activeDesktopIndex={activeDesktopIndex}
          desktopCount={desktops.length}
          onToggleStart={() => {
            const next = !startOpen;
            closeAllFlyouts();
            setStartSearchFocus(false);
            setStartOpen(next);
          }}
          onToggleDesktops={() => {
            const next = !desktopsOpen;
            closeAllFlyouts();
            setDesktopsOpen(next);
          }}
          onOpenSearch={() => {
            closeAllFlyouts();
            setStartSearchFocus(true);
            setStartOpen(true);
          }}
          onSelectApp={handleSelectDockApp}
          onTogglePinApp={handleTogglePinApp}
          onCloseApp={handleCloseApp}
          scene={scene}
          customWallpaper={customWallpaper}
          customWallpaperIsVideo={customWallpaperIsVideo}
          wallpaperPickerOpen={wallpaperPickerOpen}
          onToggleWallpaperPicker={() => {
            const next = !wallpaperPickerOpen;
            closeAllFlyouts();
            setWallpaperPickerOpen(next);
          }}
          onDropWallpaperFile={handleDropWallpaperFile}
          wallpaperSlot={
            <WallpaperQuickFlyout
              activeScene={scene}
              customWallpaper={customWallpaper}
              uploadedWallpapers={uploadedWallpapers}
              onSelectLiveScene={setScene}
              onSelectCustomWallpaper={(val, isVid) => {
                setCustomWallpaperIsVideo(Boolean(isVid));
                updateActiveDesktop({ customWallpaper: val });
              }}
              onUploadWallpaper={(item) => setUploadedWallpapers((prev) => [item, ...prev])}
              onOpenPersonalisation={() => setSettingsOpen(true)}
              onClose={() => setWallpaperPickerOpen(false)}
            />
          }
          netSpeed={currentNet}
          networkGraphOpen={networkGraphOpen}
          onToggleNetworkGraph={() => {
            const next = !networkGraphOpen;
            closeAllFlyouts();
            setNetworkGraphOpen(next);
          }}
          networkGraphSlot={
            <NetworkGraphFlyout
              history={netHistory}
              current={currentNet}
              onOpenNetworkSettings={() => {
                setSettingsOpen(true);
              }}
              onClose={() => setNetworkGraphOpen(false)}
            />
          }
          onTaskbarContextMenu={(x, y) => {
            closeAllFlyouts();
            setTaskbarCtx({ x, y });
          }}
        />
      )}
    </div>
  );
}
