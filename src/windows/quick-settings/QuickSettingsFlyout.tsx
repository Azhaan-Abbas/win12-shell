import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { BluetoothDevice, WifiNetwork } from "../../ipc/events";
import { WIN12_SPRING_FLUID, WIN12_SPRING_SNAPPY } from "../../design-system/motion";
import {
  closeNativeWindow,
  focusNativeWindow,
  getSystemTelemetry,
  isTauriRuntime,
  listNativeWindows,
  connectRealWifiWithPassword,
  disconnectRealWifi,
  forgetRealWifi,
  openWindowsSettingsPage,
  setWindowsNightLight,
  runPowerAction,
  setWindowsPowerMode,
  listAudioOutputs,
  listAudioSessions,
  setAudioSessionMute,
  setAudioSessionVolume,
  setDefaultAudioOutput,
  connectRealBluetoothDevice,
  type AudioAppSession,
  type AudioOutputDevice,
  type NativeWindowInfo,
} from "../../ipc/commands";
import {
  BatteryIcon,
  BluetoothIcon,
  BrightnessIcon,
  ChevronRightIcon,
  VolumeIcon,
  WifiIcon,
} from "../../design-system/icons/Win12Icons";

interface QuickSettingsFlyoutProps {
  wifiEnabled: boolean;
  onToggleWifi: () => void;
  wifiNetworks: WifiNetwork[];
  onSelectWifi: (ssid: string) => void;
  onRefreshWifi?: () => void;
  bluetoothEnabled: boolean;
  onToggleBluetooth: () => void;
  bluetoothDevices: BluetoothDevice[];
  onToggleBluetoothDevice: (id: string) => void;
  onRefreshBluetooth?: () => void;
  volume: number;
  isMuted?: boolean;
  onToggleMute?: () => void;
  onVolumeChange: (val: number) => void;
  batteryPercent?: number;
  brightness: number;
  onBrightnessChange: (val: number) => void;
  isDarkTheme: boolean;
  onToggleThemeMode: () => void;
  nightLight: boolean;
  onToggleNightLight: () => void;
  focusActive?: boolean;
  onToggleFocus?: () => void;
  quietActive?: boolean;
  onToggleQuiet?: () => void;
  onTakeScreenshot: () => void;
  onOpenSettings: () => void;
  onFlashBanner: (msg: string) => void;
  onClose: () => void;
}

type SubPage = null | "wifi" | "bluetooth" | "sound" | "power";

const POWER_MODES = [
  { name: "Best power efficiency", short: "Efficiency", desc: "Extends battery life and lowers GPU wattage" },
  { name: "Balanced", short: "Balanced", desc: "Balances smooth 60 FPS animations and energy" },
  { name: "Best performance", short: "Performance", desc: "Maximum frame rate and instant responsiveness" },
] as const;



export function QuickSettingsFlyout({
  wifiEnabled,
  onToggleWifi,
  wifiNetworks,
  onSelectWifi,
  onRefreshWifi,
  bluetoothEnabled,
  onToggleBluetooth,
  bluetoothDevices,
  onToggleBluetoothDevice,
  onRefreshBluetooth,
  volume,
  isMuted = false,
  onToggleMute,
  onVolumeChange,
  batteryPercent: externalBatteryPercent,
  brightness,
  onBrightnessChange,
  isDarkTheme,
  onToggleThemeMode,
  nightLight,
  onToggleNightLight,
  focusActive = false,
  onToggleFocus,
  quietActive = false,
  onToggleQuiet,
  onTakeScreenshot,
  onOpenSettings,
  onFlashBanner,
  onClose,
}: QuickSettingsFlyoutProps) {
  const [subPage, setSubPage] = useState<SubPage>(null);
  const [powerIdx, setPowerIdx] = useState(1);
  const [audioOutputs, setAudioOutputs] = useState<AudioOutputDevice[]>([]);
  const [audioSessions, setAudioSessions] = useState<AudioAppSession[]>([]);
  const [isCharging, setIsCharging] = useState(true);
  const [isScanning, setIsScanning] = useState(false);
  const [localQuiet, setLocalQuiet] = useState(quietActive);
  const [localFocus, setLocalFocus] = useState(focusActive);
  const [cast, setCast] = useState(false);
  const [accessibility, setAccessibility] = useState(false);
  const [powerMenuOpen, setPowerMenuOpen] = useState(false);
  const [expandedWifiSsid, setExpandedWifiSsid] = useState<string | null>(null);
  const [wifiPassword, setWifiPassword] = useState("");
  const [localBatteryPct, setLocalBatteryPct] = useState(externalBatteryPercent ?? 86);
  const batteryPct = externalBatteryPercent ?? localBatteryPct;
  const [runningApps, setRunningApps] = useState<NativeWindowInfo[]>([]);

  const isQuiet = onToggleQuiet ? quietActive : localQuiet;
  const isFocus = onToggleFocus ? focusActive : localFocus;

  useEffect(() => {
    let active = true;
    const refresh = () => {
      void getSystemTelemetry().then((t) => {
        if (active && t) {
          setLocalBatteryPct(t.battery_percent);
          setIsCharging(t.is_charging);
        }
      });
      void listAudioOutputs().then((outs) => {
        if (active) setAudioOutputs(outs);
      });
      void listAudioSessions().then((sess) => {
        if (active) setAudioSessions(sess);
      });
      if (isTauriRuntime()) {
        void listNativeWindows().then((wins) => {
          if (active) setRunningApps(wins.slice(0, 6));
        });
      } else if (active) {
        setRunningApps([
          { hwnd: 101, title: "File Explorer" },
          { hwnd: 102, title: "Visual Studio Code" },
          { hwnd: 103, title: "Windows Security" },
          { hwnd: 104, title: "Spotify" },
        ]);
      }
    };
    refresh();
    const id = window.setInterval(refresh, 3500);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, []);

  const connectedWifi = wifiNetworks.find((n) => n.connected)?.ssid ?? "Not connected";
  const connectedBt = bluetoothDevices.find((d) => d.connected)?.name;

  const handleColourPicker = () => {
    const win = window as unknown as {
      EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> };
    };
    if (win.EyeDropper) {
      void new win.EyeDropper()
        .open()
        .then((res) => {
          void navigator.clipboard?.writeText(res.sRGBHex);
          onFlashBanner(`Picked & copied ${res.sRGBHex}`);
        })
        .catch(() => {});
    } else {
      const cur =
        getComputedStyle(document.documentElement).getPropertyValue("--smooth-accent").trim() ||
        "#A78BFA";
      void navigator.clipboard?.writeText(cur);
      onFlashBanner(`Copied accent color ${cur}`);
    }
  };

  const handlePowerAction = (action: "lock" | "sleep" | "restart" | "shutdown") => {
    setPowerMenuOpen(false);
    if (isTauriRuntime()) {
      void runPowerAction(action)
        .then((msg) => msg && onFlashBanner(msg))
        .catch((e) => onFlashBanner(String(e)));
    } else {
      onFlashBanner(`Power action: ${action} (native Windows 11 in .EXE)`);
    }
  };

  return (
    <motion.aside
      initial={{ opacity: 0, y: 14, scaleY: 0.84, scaleX: 0.94 }}
      animate={{ opacity: 1, y: 0, scaleY: 1, scaleX: 1 }}
      exit={{ opacity: 0, y: 10, scaleY: 0.86, scaleX: 0.95 }}
      transition={WIN12_SPRING_FLUID}
      onClick={(e) => {
        e.stopPropagation();
        if (powerMenuOpen) setPowerMenuOpen(false);
      }}
      style={{
        borderRadius: "24px",
        background: "var(--pill-tray-bg, rgba(14, 14, 18, 0.95))",
        border: "var(--pill-border, 1px solid rgba(255, 255, 255, 0.09))",
        backdropFilter: "var(--pill-backdrop, blur(36px) saturate(185%))",
        WebkitBackdropFilter: "var(--pill-backdrop, blur(36px) saturate(185%))",
        boxShadow: "var(--pill-tray-shadow, 0 26px 68px rgba(0, 0, 0, 0.68))",
        color: "var(--pill-text, #FFFFFF)",
        transformOrigin: "bottom center",
      }}
      className="w-[356px] min-h-[456px] p-3.5 flex flex-col justify-between select-none overflow-visible relative"
    >
      <AnimatePresence mode="wait" initial={false}>
        {subPage === null ? (
          <motion.div
            key="main-page"
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -16 }}
            transition={WIN12_SPRING_SNAPPY}
            className="flex flex-col gap-3 flex-1 justify-between"
          >
            {/* 1. Top 2x2 Clean Smooth Cards */}
            <div className="grid grid-cols-2 gap-2.5">
              <SmoothMainCard
                title="Wi-Fi"
                tooltip={wifiEnabled ? `Wi-Fi · ${connectedWifi}` : "Wi-Fi · Off"}
                active={wifiEnabled}
                onToggle={onToggleWifi}
                onOpenSub={() => setSubPage("wifi")}
                icon={<WifiIcon size={16} off={!wifiEnabled} />}
              />
              <SmoothMainCard
                title="Bluetooth"
                tooltip={bluetoothEnabled ? `Bluetooth · ${connectedBt ?? "On"}` : "Bluetooth · Off"}
                active={bluetoothEnabled}
                onToggle={onToggleBluetooth}
                onOpenSub={() => setSubPage("bluetooth")}
                icon={<BluetoothIcon size={15} />}
              />
              <SmoothMainCard
                title="Sound"
                tooltip={isMuted ? "Sound · Muted" : `Sound · ${audioOutputs.find((a) => a.isDefault)?.name ?? audioOutputs[0]?.name ?? 'System Audio'}`}
                active={!isMuted && volume > 0}
                onToggle={() => {
                  if (onToggleMute) {
                    onToggleMute();
                  } else {
                    onVolumeChange(volume > 0 ? 0 : 72);
                  }
                }}
                onOpenSub={() => setSubPage("sound")}
                icon={<VolumeIcon size={16} level={isMuted ? 0 : volume} />}
              />
              <SmoothMainCard
                title="Power"
                tooltip={`Power · ${POWER_MODES[powerIdx].short}`}
                active={true}
                onToggle={() => {
                  const next = (powerIdx + 1) % POWER_MODES.length;
                  setPowerIdx(next);
                  const m = next === 0 ? "efficiency" : next === 1 ? "balanced" : "performance";
                  if (isTauriRuntime()) void setWindowsPowerMode(m).then(onFlashBanner);
                  else onFlashBanner(`Power plan: ${POWER_MODES[next].short}`);
                }}
                onOpenSub={() => setSubPage("power")}
                icon={<LeafSvg />}
              />
            </div>

            {/* 2. Smooth Fat Pill Sliders (Brightness & Volume) */}
            <div className="flex flex-col gap-2">
              <SmoothPillSlider
                value={brightness}
                min={15}
                max={100}
                onChange={onBrightnessChange}
                ariaLabel="Brightness"
                icon={<BrightnessIcon size={16} />}
              />
              <div className="flex items-center gap-2">
                <div className="flex-1">
                  <SmoothPillSlider
                    value={volume}
                    min={0}
                    max={100}
                    onChange={onVolumeChange}
                    ariaLabel="Volume"
                    icon={<VolumeIcon size={16} level={volume} />}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setSubPage("sound")}
                  style={{ color: "var(--pill-muted)" }}
                  className="w-8 h-9 rounded-full flex items-center justify-center hover:bg-[var(--pill-tile-hover)] cursor-pointer"
                  title="Audio output"
                >
                  <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
                    <path d="M4 6L8 10L12 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </div>
            </div>

            {/* 3. Clean 4x2 Icon-Only Quick Action Tiles */}
            <div className="grid grid-cols-4 gap-2">
              <QuickTile
                tooltip={isQuiet ? "Quiet (DND On)" : "Quiet (DND)"}
                active={isQuiet}
                onClick={() => {
                  if (onToggleQuiet) onToggleQuiet();
                  else setLocalQuiet((v) => !v);
                  onFlashBanner(isQuiet ? "Do Not Disturb off" : "Do Not Disturb enabled");
                }}
                icon={<BellSvg />}
              />
              <QuickTile
                tooltip={isFocus ? "Stop Focus" : "Focus (45m)"}
                active={isFocus}
                onClick={() => {
                  if (onToggleFocus) onToggleFocus();
                  else setLocalFocus((v) => !v);
                }}
                icon={<TargetSvg />}
              />
              <QuickTile
                tooltip={isDarkTheme ? "Dark mode" : "Light mode"}
                active={isDarkTheme}
                onClick={onToggleThemeMode}
                icon={<ThemeSvg dark={isDarkTheme} />}
              />
              <QuickTile tooltip="Screenshot" active={false} onClick={onTakeScreenshot} icon={<ScreenshotSvg />} />
              <QuickTile tooltip="Colour picker" active={false} onClick={handleColourPicker} icon={<PipetteSvg />} />
              <QuickTile
                tooltip="Night light"
                active={nightLight}
                onClick={() => { const nextNl = !nightLight; onToggleNightLight(); if (isTauriRuntime()) void setWindowsNightLight(nextNl).then(onFlashBanner); }}
                icon={<NightLightSvg />}
              />
              <QuickTile
                tooltip="Cast"
                active={cast}
                onClick={() => {
                  setCast((v) => !v);
                  if (isTauriRuntime()) void openWindowsSettingsPage("cast");
                  onFlashBanner(cast ? "Stopped casting" : "Scanning for wireless displays…");
                }}
                icon={<CastSvg />}
              />
              <QuickTile
                tooltip="Accessibility"
                active={accessibility}
                onClick={() => {
                  setAccessibility((v) => !v);
                  if (isTauriRuntime()) void openWindowsSettingsPage("accessibility");
                  onFlashBanner("Opened Accessibility controls");
                }}
                icon={<AccessSvg />}
              />
            </div>

            {/* 3b. Advanced Windows Settings quick row (Night Light / Focus / Quiet / Display) */}
            <div className="flex items-center gap-1 flex-wrap pt-0.5">
              {(
                [
                  ["Night Light ⚙", "nightlight"],
                  ["Focus ⚙", "quiethours"],
                  ["Quiet ⚙", "notifications"],
                  ["Display ⚙", "display"],
                ] as const
              ).map(([label, page]) => (
                <button
                  key={page}
                  type="button"
                  onClick={() => {
                    if (isTauriRuntime()) void openWindowsSettingsPage(page);
                    else onOpenSettings();
                  }}
                  style={{ background: "var(--pill-tile-bg)", color: "var(--pill-muted)" }}
                  className="px-2 py-1 rounded-[8px] text-[10px] font-medium hover:bg-[var(--pill-tile-hover)] cursor-pointer transition-colors"
                >
                  {label}
                </button>
              ))}
            </div>

            {/* 4. Background / Running Apps Icon Grid (Windows 11 Tray Style) */}
            <div className="pt-1 flex flex-col gap-1.5">
              <div className="flex items-center justify-between px-0.5">
                <span style={{ color: "var(--pill-muted)" }} className="text-[11.5px] font-medium">
                  Background &amp; running apps ({runningApps.length})
                </span>
                <span style={{ color: "var(--pill-muted)" }} className="text-[10px]">
                  Click to focus · × close
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-[86px] overflow-y-auto pr-0.5">
                {runningApps.length === 0 ? (
                  <div style={{ color: "var(--pill-muted)" }} className="w-full text-[11px] py-2 text-center">
                    No background windows open
                  </div>
                ) : (
                  runningApps.map((win) => {
                    const proc = (win.processName || win.title).toLowerCase();
                    const badge = proc.includes("chrome")
                      ? { g: "Ch", bg: "linear-gradient(135deg,#F59E0B,#EF4444)" }
                      : proc.includes("msedge") || proc.includes("edge")
                      ? { g: "e", bg: "linear-gradient(135deg,#38BDF8,#2563EB)" }
                      : proc.includes("code")
                      ? { g: "</>", bg: "linear-gradient(135deg,#38BDF8,#0284C7)" }
                      : proc.includes("explorer")
                      ? { g: "FE", bg: "linear-gradient(135deg,#FCD34D,#F59E0B)" }
                      : proc.includes("terminal") || proc.includes("cmd") || proc.includes("powershell")
                      ? { g: ">_", bg: "linear-gradient(135deg,#334155,#0F172A)" }
                      : proc.includes("spotify")
                      ? { g: "♫", bg: "linear-gradient(135deg,#22C55E,#15803D)" }
                      : proc.includes("discord")
                      ? { g: "Dc", bg: "linear-gradient(135deg,#818CF8,#5865F2)" }
                      : proc.includes("whatsapp")
                      ? { g: "WA", bg: "linear-gradient(135deg,#22C55E,#16A34A)" }
                      : {
                          g: win.title.slice(0, 2).toUpperCase(),
                          bg: "linear-gradient(135deg,#6366F1,#8B5CF6)",
                        };
                    return (
                      <div key={win.hwnd} className="relative group">
                        <button
                          type="button"
                          onClick={() => {
                            if (isTauriRuntime()) void focusNativeWindow(win.hwnd);
                            onFlashBanner(`Focused ${win.title}`);
                            onClose();
                          }}
                          title={win.title}
                          style={{ background: badge.bg }}
                          className="w-9 h-9 rounded-[11px] text-white text-[11px] font-bold flex items-center justify-center shadow-sm hover:scale-105 transition-transform cursor-pointer"
                        >
                          {badge.g}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isTauriRuntime()) void closeNativeWindow(win.hwnd);
                            setRunningApps((prev) => prev.filter((x) => x.hwnd !== win.hwnd));
                            onFlashBanner(`Closed ${win.title}`);
                          }}
                          title={`Close ${win.title}`}
                          className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] leading-none flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* 5. Footer: Battery % + Lock / Settings / Power (with wake-safe Sleep!) */}
            <div style={{ borderTop: "1px solid var(--pill-divider)" }} className="pt-2 flex items-center justify-between text-[12px] relative">
              <div className="flex items-center gap-2 font-medium pl-1">
                <BatteryIcon size={18} percent={batteryPct} />
                <span>{batteryPct}%</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handlePowerAction("lock")}
                  title="Lock"
                  className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--pill-tile-hover)] cursor-pointer"
                >
                  <LockSvg />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenSettings();
                    onClose();
                  }}
                  title="Settings"
                  className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--pill-tile-hover)] cursor-pointer"
                >
                  <GearSvg />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPowerMenuOpen((v) => !v);
                  }}
                  title="Power Options"
                  className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--pill-tile-hover)] cursor-pointer"
                >
                  <PowerSvg />
                </button>
              </div>

              <AnimatePresence>
                {powerMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.94 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.94 }}
                    transition={WIN12_SPRING_SNAPPY}
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      background: "var(--pill-tray-bg)",
                      border: "var(--pill-border)",
                      color: "var(--pill-text)",
                    }}
                    className="absolute bottom-11 right-0 w-[164px] p-1.5 rounded-[14px] shadow-2xl flex flex-col gap-0.5 z-50"
                  >
                    <button
                      type="button"
                      onClick={() => handlePowerAction("sleep")}
                      className="text-left px-3 py-1.5 rounded-[9px] text-[12px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
                    >
                      Sleep (Wake-Safe)
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePowerAction("lock")}
                      className="text-left px-3 py-1.5 rounded-[9px] text-[12px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
                    >
                      Lock PC
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePowerAction("restart")}
                      className="text-left px-3 py-1.5 rounded-[9px] text-[12px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
                    >
                      Restart
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePowerAction("shutdown")}
                      className="text-left px-3 py-1.5 rounded-[9px] text-[12px] text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                    >
                      Shut down
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key={`sub-${subPage}`}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={WIN12_SPRING_SNAPPY}
            className="flex flex-col flex-1 justify-between gap-3"
          >
            <div className="flex items-center justify-between px-1 pt-0.5">
              <button
                type="button"
                onClick={() => setSubPage(null)}
                className="flex items-center gap-2.5 text-[14px] font-semibold cursor-pointer hover:opacity-80"
              >
                <span className="w-7 h-7 rounded-full hover:bg-[var(--pill-tile-hover)] flex items-center justify-center">
                  ←
                </span>
                <span>
                  {subPage === "wifi"
                    ? "Wi-Fi"
                    : subPage === "bluetooth"
                    ? "Bluetooth"
                    : subPage === "sound"
                    ? "Sound"
                    : "Power"}
                </span>
              </button>

              {(subPage === "wifi" || subPage === "bluetooth") && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsScanning(true);
                      window.setTimeout(() => setIsScanning(false), 1800);
                      if (subPage === "wifi") {
                        onRefreshWifi?.();
                        onFlashBanner("Scanning Wi-Fi networks…");
                      } else {
                        onRefreshBluetooth?.();
                        onFlashBanner("Scanning Bluetooth devices…");
                      }
                    }}
                    style={{ background: "var(--pill-tile-bg)", color: "var(--pill-muted)" }}
                    className="px-2 py-1 rounded-[8px] text-[10.5px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
                    title="Scan again"
                  >
                    {isScanning ? "Refreshing…" : "Scan ↻"}
                  </button>
                  <SmoothToggleSwitch
                    checked={subPage === "wifi" ? wifiEnabled : bluetoothEnabled}
                    onChange={subPage === "wifi" ? onToggleWifi : onToggleBluetooth}
                  />
                </div>
              )}
            </div>

            <div className="flex-1 flex flex-col gap-1.5 max-h-[250px] overflow-y-auto pr-1">
              {subPage === "wifi" &&
                (wifiEnabled ? (
                  <>
                    {wifiNetworks.some((n) => n.location_blocked) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (isTauriRuntime()) void openWindowsSettingsPage("location");
                        }}
                        style={{ background: "var(--smooth-accent-soft)", color: "var(--pill-text)" }}
                        className="w-full px-3 py-2 rounded-[12px] text-left text-[11px] leading-snug mb-1 cursor-pointer hover:opacity-90"
                      >
                        <strong>Nearby Wi-Fi hidden by Windows:</strong> Turn on Location access to scan all networks ↗
                      </button>
                    )}
                    {wifiNetworks.length === 0 && (
                      <div style={{ color: "var(--pill-muted)" }} className="text-[11.5px] py-4 text-center">
                        No Wi-Fi networks found. Click Scan ↻
                      </div>
                    )}
                    {wifiNetworks.map((net) => {
                    const isExp = expandedWifiSsid === net.ssid;
                    return (
                      <div
                        key={net.ssid}
                        style={
                          net.connected || isExp
                            ? { background: "var(--smooth-accent-soft)", borderColor: "var(--smooth-accent)" }
                            : undefined
                        }
                        className={`rounded-[14px] border transition-colors ${
                          net.connected || isExp ? "" : "border-transparent hover:bg-[var(--pill-tile-hover)]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setExpandedWifiSsid(isExp ? null : net.ssid);
                            setWifiPassword("");
                          }}
                          className="w-full px-3 py-2.5 flex items-center justify-between text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <WifiIcon size={16} />
                            <div className="min-w-0">
                              <div className="text-[12.5px] font-medium truncate">{net.ssid}</div>
                              <div style={{ color: "var(--pill-muted)" }} className="text-[10.5px]">
                                {net.connected ? "Connected · Secured" : net.secured ? "Secured" : "Open"}
                              </div>
                            </div>
                          </div>
                          {net.secured && <span style={{ color: "var(--pill-muted)" }}><LockSvg /></span>}
                        </button>

                        {isExp && (
                          <div className="px-3 pb-2.5 flex flex-col gap-2">
                            {net.connected ? (
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => {
                                    void disconnectRealWifi().then(onFlashBanner);
                                    setExpandedWifiSsid(null);
                                  }}
                                  style={{ background: "var(--pill-tile-bg)" }}
                                  className="px-2.5 py-1 rounded-[9px] text-[11px] font-medium hover:bg-[var(--pill-tile-hover)] cursor-pointer"
                                >
                                  Disconnect
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    void forgetRealWifi(net.ssid).then(onFlashBanner);
                                    setExpandedWifiSsid(null);
                                  }}
                                  style={{ background: "var(--pill-tile-bg)" }}
                                  className="px-2.5 py-1 rounded-[9px] text-[11px] font-medium text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                                >
                                  Forget
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isTauriRuntime()) void openWindowsSettingsPage("wifi");
                                    else onOpenSettings();
                                  }}
                                  style={{ background: "var(--pill-tile-bg)", color: "var(--pill-muted)" }}
                                  className="px-2.5 py-1 rounded-[9px] text-[11px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
                                >
                                  Properties ↗
                                </button>
                              </div>
                            ) : (
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  onSelectWifi(net.ssid);
                                  void connectRealWifiWithPassword(net.ssid, wifiPassword || undefined)
                                    .then(onFlashBanner)
                                    .catch((err) => onFlashBanner(String(err)));
                                  setWifiPassword("");
                                  setExpandedWifiSsid(null);
                                }}
                                className="flex flex-col gap-1.5"
                              >
                                {net.secured && (
                                  <input
                                    type="password"
                                    value={wifiPassword}
                                    onChange={(e) => setWifiPassword(e.target.value)}
                                    placeholder="Network password (blank if saved)"
                                    style={{
                                      background: "var(--pill-tile-bg)",
                                      border: "1px solid var(--pill-divider)",
                                      color: "var(--pill-text)",
                                    }}
                                    className="w-full px-2.5 py-1.5 rounded-[9px] text-[11.5px] outline-none"
                                  />
                                )}
                                <div className="flex items-center gap-1.5 justify-end">
                                  <button
                                    type="button"
                                    onClick={() => setExpandedWifiSsid(null)}
                                    style={{ background: "var(--pill-tile-bg)", color: "var(--pill-muted)" }}
                                    className="px-2.5 py-1 rounded-[9px] text-[11px] cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="submit"
                                    style={{
                                      background: "var(--smooth-accent)",
                                      color: "var(--smooth-accent-ink)",
                                    }}
                                    className="px-3 py-1 rounded-[9px] text-[11px] font-semibold cursor-pointer"
                                  >
                                    Connect
                                  </button>
                                </div>
                              </form>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  </>
                ) : (
                  <div style={{ color: "var(--pill-muted)" }} className="flex-1 flex items-center justify-center text-[12px]">
                    Wi-Fi is turned off
                  </div>
                ))}

              {subPage === "bluetooth" &&
                (bluetoothEnabled ? (
                  bluetoothDevices.length === 0 ? (
                    <div style={{ color: "var(--pill-muted)" }} className="text-[11.5px] py-6 text-center">
                      No Bluetooth devices found. Click Scan ↻
                    </div>
                  ) : (
                    bluetoothDevices.map((dev) => {
                      const isPaired = dev.paired !== false;
                      const lowName = dev.name.toLowerCase();
                      const devGlyph =
                        lowName.includes("airpods") || lowName.includes("buds") || lowName.includes("headphone") || lowName.includes("wh-")
                          ? "🎧"
                          : lowName.includes("mouse")
                          ? "🖱"
                          : lowName.includes("keyboard")
                          ? "⌨"
                          : lowName.includes("phone") || lowName.includes("iphone") || lowName.includes("pixel")
                          ? "📱"
                          : null;
                      return (
                        <div
                          key={dev.id}
                          style={
                            dev.connected
                              ? { background: "var(--smooth-accent-soft)", borderColor: "var(--smooth-accent)" }
                              : { background: "var(--pill-tile-bg)", borderColor: "transparent" }
                          }
                          className="px-3 py-2 rounded-[14px] border flex items-center justify-between gap-2 transition-colors hover:bg-[var(--pill-tile-hover)]"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              style={{ background: "var(--pill-tile-hover)", color: "var(--pill-text)" }}
                              className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-[13px]"
                            >
                              {devGlyph ?? <BluetoothIcon size={14} />}
                            </span>
                            <div className="min-w-0">
                              <div className="text-[12.5px] font-medium truncate">{dev.name}</div>
                              <div style={{ color: "var(--pill-muted)" }} className="text-[10.5px]">
                                {dev.connected
                                  ? `Connected${dev.battery ? ` · ${dev.battery}%` : ""}`
                                  : isPaired
                                  ? "Paired"
                                  : "Nearby"}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onToggleBluetoothDevice(dev.id);
                              if (isTauriRuntime()) {
                                void connectRealBluetoothDevice(dev.id, dev.name, isPaired)
                                  .then((msg) => {
                                    onFlashBanner(msg);
                                    window.setTimeout(() => onRefreshBluetooth?.(), 1500);
                                  })
                                  .catch((e) => onFlashBanner(String(e)));
                              }
                            }}
                            style={
                              dev.connected
                                ? { background: "var(--smooth-accent)", color: "var(--smooth-accent-ink)" }
                                : { background: "var(--pill-tile-hover)", color: "var(--pill-text)" }
                            }
                            className="px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 cursor-pointer hover:brightness-105 transition-all"
                          >
                            {dev.connected ? "Connected" : isPaired ? "Connect" : "Pair"}
                          </button>
                        </div>
                      );
                    })
                  )
                ) : (
                  <div style={{ color: "var(--pill-muted)" }} className="flex-1 flex items-center justify-center text-[12px]">
                    Bluetooth is turned off
                  </div>
                ))}

              {subPage === "sound" && (
                <div className="flex flex-col gap-2.5">
                  {/* Play through (Output devices) */}
                  <div className="flex flex-col gap-1">
                    <span style={{ color: "var(--pill-muted)" }} className="text-[10.5px] font-semibold uppercase tracking-wider px-1">
                      Play through
                    </span>
                    {audioOutputs.length === 0 ? (
                      <div style={{ color: "var(--pill-muted)" }} className="text-[11.5px] py-3 text-center">
                        No active audio outputs detected
                      </div>
                    ) : (
                      audioOutputs.map((out) => (
                        <button
                          key={out.id}
                          type="button"
                          onClick={() => {
                            setAudioOutputs((prev) =>
                              prev.map((a) => ({ ...a, isDefault: a.id === out.id }))
                            );
                            if (isTauriRuntime()) {
                              void setDefaultAudioOutput(out.id)
                                .then(() => onFlashBanner(`Switched audio to ${out.name}`))
                                .catch((e) => onFlashBanner(String(e)));
                            }
                          }}
                          style={
                            out.isDefault
                              ? { background: "var(--smooth-accent-soft)", borderColor: "var(--smooth-accent)" }
                              : { background: "var(--pill-tile-bg)", borderColor: "transparent" }
                          }
                          className="px-3 py-2 rounded-[14px] border flex items-center justify-between text-left cursor-pointer transition-colors hover:bg-[var(--pill-tile-hover)]"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <VolumeIcon size={15} level={volume} />
                            <span className="text-[12px] font-medium truncate">{out.name}</span>
                          </div>
                          {out.isDefault && (
                            <span className="text-[12px] font-bold shrink-0" style={{ color: "var(--smooth-accent)" }}>
                              ✓
                            </span>
                          )}
                        </button>
                      ))
                    )}
                  </div>

                  {/* Apps (Per-App WASAPI Volume Mixer) */}
                  <div className="flex flex-col gap-1.5 pt-1" style={{ borderTop: "1px solid var(--pill-divider)" }}>
                    <span style={{ color: "var(--pill-muted)" }} className="text-[10.5px] font-semibold uppercase tracking-wider px-1">
                      Apps
                    </span>
                    {audioSessions.length === 0 ? (
                      <div style={{ color: "var(--pill-muted)" }} className="text-[11px] py-2 text-center">
                        No apps currently playing audio
                      </div>
                    ) : (
                      audioSessions.map((sess) => (
                        <div
                          key={`${sess.pid}-${sess.isSystemSounds ? "sys" : "app"}`}
                          style={{ background: "var(--pill-tile-bg)" }}
                          className="px-3 py-2 rounded-[13px] flex flex-col gap-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11.5px] font-medium truncate">{sess.name}</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span style={{ color: "var(--pill-muted)" }} className="text-[10.5px] tabular-nums w-7 text-right">
                                {sess.muted ? "Mute" : `${sess.volume}%`}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const nextMuted = !sess.muted;
                                  setAudioSessions((prev) =>
                                    prev.map((s) =>
                                      s.pid === sess.pid && s.isSystemSounds === sess.isSystemSounds
                                        ? { ...s, muted: nextMuted }
                                        : s
                                    )
                                  );
                                  void setAudioSessionMute(sess.pid, nextMuted);
                                }}
                                style={{
                                  background: sess.muted ? "var(--smooth-accent)" : "var(--pill-tile-hover)",
                                  color: sess.muted ? "var(--smooth-accent-ink)" : "var(--pill-text)",
                                }}
                                className="w-6 h-6 rounded-full flex items-center justify-center cursor-pointer"
                                title={sess.muted ? `Unmute ${sess.name}` : `Mute ${sess.name}`}
                              >
                                <VolumeIcon size={12} level={sess.muted ? 0 : sess.volume} />
                              </button>
                            </div>
                          </div>
                          <div className="relative h-2 w-full rounded-full overflow-hidden" style={{ background: "var(--pill-divider)" }}>
                            <div
                              style={{
                                width: `${sess.muted ? 0 : sess.volume}%`,
                                background: "var(--smooth-accent)",
                              }}
                              className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-75"
                            />
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={sess.muted ? 0 : sess.volume}
                              aria-label={`${sess.name} volume`}
                              onChange={(e) => {
                                const nextVol = Number(e.target.value);
                                setAudioSessions((prev) =>
                                  prev.map((s) =>
                                    s.pid === sess.pid && s.isSystemSounds === sess.isSystemSounds
                                      ? { ...s, volume: nextVol, muted: nextVol === 0 }
                                      : s
                                  )
                                );
                                void setAudioSessionVolume(sess.pid, nextVol);
                              }}
                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {subPage === "power" && (
                <div className="flex flex-col gap-3">
                  {/* Green Circular Battery Ring */}
                  <div
                    style={{ background: "var(--pill-tile-bg)" }}
                    className="p-3.5 rounded-[18px] flex items-center gap-4"
                  >
                    <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
                      <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64">
                        <circle
                          cx="32"
                          cy="32"
                          r="26"
                          fill="none"
                          stroke="var(--pill-divider)"
                          strokeWidth="6"
                        />
                        <circle
                          cx="32"
                          cy="32"
                          r="26"
                          fill="none"
                          stroke="#22C55E"
                          strokeWidth="6"
                          strokeLinecap="round"
                          strokeDasharray={`${2 * Math.PI * 26}`}
                          strokeDashoffset={`${2 * Math.PI * 26 * (1 - Math.max(0, Math.min(100, batteryPct)) / 100)}`}
                          className="transition-[stroke-dashoffset] duration-300"
                        />
                      </svg>
                      <span className="absolute text-[13.5px] font-bold tabular-nums">{batteryPct}%</span>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-semibold">
                        {isCharging ? "Plugged in" : "On battery"}
                      </div>
                      <div style={{ color: "var(--pill-muted)" }} className="text-[11px] mt-0.5">
                        {isCharging
                          ? batteryPct >= 99
                            ? "Fully charged · Smart charging active"
                            : "Charging · Optimal battery health"
                          : "Adaptive power efficiency active"}
                      </div>
                    </div>
                  </div>

                  {/* 3-Way Segmented Mode Selector */}
                  <div className="flex flex-col gap-1.5">
                    <span style={{ color: "var(--pill-muted)" }} className="text-[10.5px] font-semibold uppercase tracking-wider px-1">
                      Mode
                    </span>
                    <div
                      style={{ background: "var(--pill-tile-bg)" }}
                      className="p-1 rounded-[14px] grid grid-cols-3 gap-1"
                    >
                      {POWER_MODES.map((pm, idx) => {
                        const active = idx === powerIdx;
                        return (
                          <button
                            key={pm.short}
                            type="button"
                            onClick={() => {
                              setPowerIdx(idx);
                              const m = idx === 0 ? "efficiency" : idx === 1 ? "balanced" : "performance";
                              if (isTauriRuntime()) void setWindowsPowerMode(m).then(onFlashBanner);
                              else onFlashBanner(`Power mode: ${pm.short}`);
                            }}
                            style={
                              active
                                ? { background: "var(--smooth-accent)", color: "var(--smooth-accent-ink)" }
                                : { color: "var(--pill-text)" }
                            }
                            className={`py-2 rounded-[10px] text-[11.5px] font-semibold transition-all cursor-pointer ${
                              active ? "shadow-sm" : "hover:bg-[var(--pill-tile-hover)]"
                            }`}
                          >
                            {pm.short}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Active Plan Card */}
                  <div
                    style={{ background: "var(--pill-tile-bg)" }}
                    className="px-3.5 py-2.5 rounded-[14px] flex items-center justify-between gap-2"
                  >
                    <div>
                      <div style={{ color: "var(--pill-muted)" }} className="text-[10px] uppercase tracking-wider font-semibold">
                        Plan
                      </div>
                      <div className="text-[12.5px] font-semibold mt-0.5">
                        {POWER_MODES[powerIdx].name}
                      </div>
                      <div style={{ color: "var(--pill-muted)" }} className="text-[10.5px]">
                        {POWER_MODES[powerIdx].desc}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {subPage === "bluetooth" ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (isTauriRuntime()) void openWindowsSettingsPage("bluetooth");
                    else onOpenSettings();
                    onClose();
                  }}
                  style={{ background: "var(--smooth-accent-soft)", color: "var(--pill-text)" }}
                  className="h-[38px] rounded-[12px] hover:brightness-105 text-[12px] font-semibold transition-all cursor-pointer"
                >
                  + Devices
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (isTauriRuntime()) void openWindowsSettingsPage("bluetooth");
                    else onOpenSettings();
                    onClose();
                  }}
                  style={{ background: "var(--pill-tile-bg)", color: "var(--pill-text)" }}
                  className="h-[38px] rounded-[12px] hover:brightness-105 text-[12px] font-medium transition-all cursor-pointer"
                >
                  Bluetooth settings
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (isTauriRuntime()) {
                    const page =
                      subPage === "wifi"
                        ? "wifi"
                        : subPage === "sound"
                        ? "sound"
                        : "power";
                    void openWindowsSettingsPage(page);
                  } else {
                    onOpenSettings();
                  }
                  onClose();
                }}
                style={{ background: "var(--pill-tile-bg)", color: "var(--pill-text)" }}
                className="w-full h-[38px] rounded-[12px] hover:brightness-105 text-[12px] font-medium transition-all cursor-pointer"
              >
                {subPage === "wifi"
                  ? "Network settings"
                  : subPage === "sound"
                  ? "Sound settings"
                  : "Power settings"}
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.aside>
  );
}

function SmoothMainCard({
  title,
  tooltip,
  active,
  icon,
  onToggle,
  onOpenSub,
}: {
  title: string;
  tooltip: string;
  active: boolean;
  icon: React.ReactNode;
  onToggle: () => void;
  onOpenSub: () => void;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={onOpenSub}
      style={{
        background: active ? "var(--smooth-accent-soft)" : "var(--pill-tile-bg)",
        border: "1px solid var(--pill-divider)",
      }}
      className="relative h-[54px] px-2.5 rounded-[16px] flex items-center justify-between gap-2 cursor-pointer hover:brightness-110 transition-all"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggle();
          }}
          style={{
            background: active ? "var(--smooth-accent)" : "var(--pill-tile-hover)",
            color: active ? "var(--smooth-accent-ink)" : "var(--pill-text)",
          }}
          className="w-9 h-9 rounded-full shrink-0 flex items-center justify-center cursor-pointer transition-colors"
        >
          {icon}
        </button>
        <span className="text-[12.5px] font-semibold truncate">{title}</span>
      </div>
      <span style={{ color: "var(--pill-muted)" }} className="shrink-0">
        <ChevronRightIcon size={13} />
      </span>

      <AnimatePresence>
        {hovered && (
          <motion.div
            initial={{ opacity: 0, y: 4, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 2, scale: 0.94 }}
            transition={{ duration: 0.12 }}
            style={{ background: "var(--pill-tooltip-bg)", color: "var(--pill-tooltip-text)", border: "var(--pill-border)" }}
            className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-[9px] text-[11px] font-medium whitespace-nowrap shadow-2xl z-[80]"
          >
            {tooltip}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SmoothPillSlider({
  value,
  min,
  max,
  onChange,
  icon,
  ariaLabel,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (val: number) => void;
  icon: React.ReactNode;
  ariaLabel: string;
}) {
  const pct = Math.max(12, Math.min(100, ((value - min) / (max - min)) * 100));

  return (
    <div style={{ background: "var(--pill-tile-bg)" }} className="relative h-[38px] w-full rounded-full overflow-hidden flex items-center">
      <div
        style={{ width: `${pct}%`, background: "var(--smooth-accent)" }}
        className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-75"
      />
      <span
        style={{ color: "var(--smooth-accent-ink)" }}
        className="relative z-10 ml-3 pointer-events-none flex items-center"
      >
        {icon}
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={ariaLabel}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-20"
      />
    </div>
  );
}

function QuickTile({
  icon,
  tooltip,
  active,
  onClick,
}: {
  icon: React.ReactNode;
  tooltip: string;
  active: boolean;
  onClick: () => void;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      className="relative"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        type="button"
        onClick={onClick}
        aria-label={tooltip}
        style={{
          background: active ? "var(--smooth-accent)" : "var(--pill-tile-bg)",
          color: active ? "var(--smooth-accent-ink)" : "var(--pill-text)",
          border: "1px solid var(--pill-divider)",
        }}
        className="w-full h-[54px] rounded-[16px] flex items-center justify-center cursor-pointer transition-all hover:brightness-110 active:scale-95"
      >
        {icon}
      </button>

      <AnimatePresence>
        {hovered && (
          <motion.div
            initial={{ opacity: 0, y: 4, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 2, scale: 0.94 }}
            transition={{ duration: 0.12 }}
            style={{ background: "var(--pill-tooltip-bg)", color: "var(--pill-tooltip-text)", border: "var(--pill-border)" }}
            className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-[8px] text-[10.5px] font-medium whitespace-nowrap shadow-xl z-50"
          >
            {tooltip}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SmoothToggleSwitch({ checked, onChange }: { checked: boolean; onChange: () => void }) {
  return (
    <button
      type="button"
      onClick={onChange}
      style={{
        background: checked ? "var(--smooth-accent)" : "var(--pill-tile-hover)",
      }}
      className="w-11 h-6 rounded-full p-0.5 flex items-center transition-colors cursor-pointer"
    >
      <span
        style={{
          transform: checked ? "translateX(20px)" : "translateX(0px)",
          background: checked ? "var(--smooth-accent-ink)" : "#FFFFFF",
        }}
        className="w-5 h-5 rounded-full transition-transform shadow"
      />
    </button>
  );
}

const LeafSvg = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
    <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
  </svg>
);
const BellSvg = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
  </svg>
);
const TargetSvg = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="1.5" fill="currentColor" />
  </svg>
);
const ThemeSvg = ({ dark }: { dark: boolean }) =>
  dark ? (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
  ) : (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
  );
const ScreenshotSvg = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="16" rx="3" />
    <circle cx="9" cy="10" r="1.5" />
    <path d="m21 15-4.5-4.5L9 18" />
  </svg>
);
const PipetteSvg = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="m2 22 1-1h3l9-9" />
    <path d="M3 21v-3l9-9" />
    <path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z" />
  </svg>
);
const NightLightSvg = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    <circle cx="12" cy="12" r="4.5" />
    <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4" />
  </svg>
);
const CastSvg = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 8V6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6" />
    <path d="M2 12a9 9 0 0 1 8 8" />
    <path d="M2 16a5 5 0 0 1 4 4" />
    <line x1="2" x2="2.01" y1="20" y2="20" />
  </svg>
);
const AccessSvg = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="5" r="2" />
    <path d="M5 9h14M12 9v5m0 0-3 6m3-6 3 6" />
  </svg>
);
const LockSvg = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
);
const GearSvg = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.66 0-1.25.4-1.51 1Z" />
  </svg>
);
const PowerSvg = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
    <path d="M12 3v8" />
    <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
  </svg>
);
