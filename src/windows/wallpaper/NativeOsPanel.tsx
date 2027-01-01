import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { WIN12_SPRING_FLUID } from "../../design-system/motion";
import {
  attachWallpaperWorkerW,
  createRestorePoint,
  detachWallpaperWorkerW,
  emergencyRestoreShell,
  focusNativeWindow,
  isTauriRuntime,
  listNativeWindows,
  openSystemRestoreUi,
  setNativeTaskbarHidden,
  snapNativeSplitPair,
  type NativeWindowInfo,
} from "../../ipc/commands";

interface NativeOsPanelProps {
  wallpaperAttached: boolean;
  onWallpaperAttachedChange: (v: boolean) => void;
  taskbarHidden: boolean;
  onTaskbarHiddenChange: (v: boolean) => void;
  gpuAutoReason: string;
  onStatus: (msg: string) => void;
  onClose: () => void;
}

export function NativeOsPanel({
  wallpaperAttached,
  onWallpaperAttachedChange,
  taskbarHidden,
  onTaskbarHiddenChange,
  gpuAutoReason,
  onStatus,
  onClose,
}: NativeOsPanelProps) {
  const [windows, setWindows] = useState<NativeWindowInfo[]>([]);
  const [selectedPair, setSelectedPair] = useState<number[]>([]);
  const [creatingRestore, setCreatingRestore] = useState(false);
  const [restoreCreatedAt, setRestoreCreatedAt] = useState<string | null>(() => {
    try {
      return localStorage.getItem("win12-restore-point-at");
    } catch {
      return null;
    }
  });
  const nativeAvailable = isTauriRuntime();

  const refreshWindows = async () => {
    const list = await listNativeWindows();
    setWindows(list);
  };

  useEffect(() => {
    void refreshWindows();
  }, []);

  const handleCreateRestorePoint = async () => {
    setCreatingRestore(true);
    try {
      const msg = await createRestorePoint("Win12 Shell Safe Backup");
      const stamp = new Date().toLocaleString();
      setRestoreCreatedAt(stamp);
      try {
        localStorage.setItem("win12-restore-point-at", stamp);
      } catch {
        // ignore
      }
      onStatus(msg);
    } catch (err) {
      onStatus(String(err));
    } finally {
      setCreatingRestore(false);
    }
  };

  const handleOpenRestoreWizard = async () => {
    try {
      const msg = await openSystemRestoreUi();
      onStatus(msg);
    } catch (err) {
      onStatus(String(err));
    }
  };

  const handleEmergencyRestore = async () => {
    try {
      const msg = await emergencyRestoreShell();
      onWallpaperAttachedChange(false);
      onTaskbarHiddenChange(false);
      onStatus(msg);
    } catch (err) {
      onStatus(String(err));
    }
  };

  const toggleWorkerW = async () => {
    try {
      if (wallpaperAttached) {
        await detachWallpaperWorkerW();
        onWallpaperAttachedChange(false);
        onStatus("Detached Scenes wallpaper back to normal window");
      } else {
        await attachWallpaperWorkerW();
        onWallpaperAttachedChange(true);
        onStatus("Attached 3D Scenes wallpaper behind Windows desktop icons (WorkerW)");
      }
    } catch (err) {
      onStatus(String(err));
    }
  };

  const toggleNativeTaskbar = async () => {
    try {
      const next = !taskbarHidden;
      await setNativeTaskbarHidden(next);
      onTaskbarHiddenChange(next);
      onStatus(
        next
          ? "Windows 11 taskbar hidden (crash-safe recovery armed)"
          : "Restored native Windows 11 taskbar"
      );
    } catch (err) {
      onStatus(String(err));
    }
  };

  const togglePairSelection = (hwnd: number) => {
    setSelectedPair((prev) =>
      prev.includes(hwnd)
        ? prev.filter((x) => x !== hwnd)
        : prev.length >= 2
          ? [prev[1], hwnd]
          : [...prev, hwnd]
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10, scale: 0.96 }}
      transition={WIN12_SPRING_FLUID}
      onClick={(e) => e.stopPropagation()}
      style={{ borderRadius: "var(--radius-window)" }}
      className="win12-glass-strong fixed top-14 right-4 w-[384px] max-w-[94vw] max-h-[82vh] overflow-y-auto p-4 z-40 flex flex-col gap-3.5"
    >
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-[14px] font-semibold">Native Windows 11 Integration</h3>
          <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
            {nativeAvailable ? "Win12 Shell .EXE Win32 Engine Active" : "Browser Preview (Build .EXE for native Win11)"}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-[var(--surface-glass-hover)] cursor-pointer text-[12px]"
        >
          ✕
        </button>
      </div>

      {/* 0. Windows 11 System Restore Point & Emergency Recovery Shield */}
      <div
        style={{
          borderRadius: "var(--radius-card)",
          background: "linear-gradient(135deg, rgba(16, 185, 129, 0.14), rgba(56, 189, 248, 0.08))",
          border: "1px solid rgba(16, 185, 129, 0.32)",
        }}
        className="p-3 flex flex-col gap-2"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[12.5px] font-semibold flex items-center gap-1.5">
              <span>🛡</span>
              <span>Windows System Restore Point</span>
            </div>
            <div className="text-[10.5px]" style={{ color: "var(--text-secondary)" }}>
              {restoreCreatedAt
                ? `Last saved: ${restoreCreatedAt}`
                : "Create a real Windows 11 restore point before shell changes"}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            disabled={creatingRestore}
            onClick={() => void handleCreateRestorePoint()}
            style={{ background: "#10B981", color: "#042F2E" }}
            className="flex-1 py-1.5 px-2.5 rounded-[10px] text-[11px] font-bold cursor-pointer hover:brightness-110 disabled:opacity-60"
          >
            {creatingRestore ? "Creating…" : "+ Create Restore Point"}
          </button>
          <button
            type="button"
            onClick={() => void handleOpenRestoreWizard()}
            className="win12-chip !py-1.5 !px-2.5 !text-[11px]"
          >
            Open Restore
          </button>
        </div>
        <button
          type="button"
          onClick={() => void handleEmergencyRestore()}
          className="w-full py-1.5 px-2.5 rounded-[10px] text-[11px] font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/35 hover:bg-rose-500/30 cursor-pointer transition-colors"
        >
          Emergency Restore Stock Windows 11 Taskbar
        </button>
      </div>

      {/* 1. WorkerW Behind-Icons Wallpaper Toggle */}
      <div
        style={{ borderRadius: "var(--radius-card)", background: "var(--surface-glass-subtle)" }}
        className="p-3 flex items-center justify-between gap-2"
      >
        <div>
          <div className="text-[12.5px] font-semibold">Live Desktop Wallpaper</div>
          <div className="text-[10.5px]" style={{ color: "var(--text-secondary)" }}>
            Embeds behind desktop icons via Progman → WorkerW
          </div>
        </div>
        <button
          type="button"
          onClick={() => void toggleWorkerW()}
          className="win12-chip !py-1.5 !px-3 !text-[11.5px] shrink-0"
          data-active={wallpaperAttached}
        >
          {wallpaperAttached ? "Detach" : "Attach"}
        </button>
      </div>

      {/* 2. Crash-Safe Native Taskbar Toggle */}
      <div
        style={{ borderRadius: "var(--radius-card)", background: "var(--surface-glass-subtle)" }}
        className="p-3 flex items-center justify-between gap-2"
      >
        <div>
          <div className="text-[12.5px] font-semibold">Replace Win11 Taskbar</div>
          <div className="text-[10.5px]" style={{ color: "var(--text-secondary)" }}>
            Crash-safe panic hook restores Shell_TrayWnd on exit
          </div>
        </div>
        <button
          type="button"
          onClick={() => void toggleNativeTaskbar()}
          className="win12-chip !py-1.5 !px-3 !text-[11.5px] shrink-0"
          data-active={taskbarHidden}
        >
          {taskbarHidden ? "Restore" : "Hide Native"}
        </button>
      </div>

      {/* 3. Fullscreen / Battery GPU Guard Status */}
      <div
        style={{ borderRadius: "var(--radius-card)", background: "var(--surface-glass-subtle)" }}
        className="px-3 py-2 flex items-center justify-between text-[11.5px]"
      >
        <span style={{ color: "var(--text-secondary)" }}>Fullscreen / Battery GPU Guard</span>
        <span className="font-semibold" style={{ color: "var(--accent-bright)" }}>
          {gpuAutoReason}
        </span>
      </div>

      {/* 4. Native Win32 Running Windows + 50/50 Split Pair Snap */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-semibold">Running Windows Apps ({windows.length})</span>
          <button
            type="button"
            onClick={() => void refreshWindows()}
            className="text-[11px] cursor-pointer hover:underline"
            style={{ color: "var(--accent-bright)" }}
          >
            Refresh
          </button>
        </div>

        <div className="max-h-[150px] overflow-y-auto flex flex-col gap-1">
          {windows.length === 0 ? (
            <div className="text-[11px] py-3 text-center" style={{ color: "var(--text-secondary)" }}>
              {nativeAvailable ? "No other open desktop windows detected" : "Available in native Windows .exe"}
            </div>
          ) : (
            windows.slice(0, 12).map((w) => {
              const selected = selectedPair.includes(w.hwnd);
              return (
                <div
                  key={w.hwnd}
                  className="px-2.5 py-1.5 rounded-[9px] flex items-center justify-between gap-2 text-[11.5px]"
                  style={{ background: selected ? "var(--accent-soft)" : "var(--surface-glass-subtle)" }}
                >
                  <button
                    type="button"
                    onClick={() => void focusNativeWindow(w.hwnd)}
                    className="truncate text-left flex-1 cursor-pointer hover:underline"
                  >
                    {w.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => togglePairSelection(w.hwnd)}
                    className="px-2 py-0.5 rounded-full text-[10px] cursor-pointer"
                    style={{
                      background: selected ? "var(--accent)" : "var(--surface-glass-hover)",
                      color: selected ? "var(--accent-text)" : "var(--text-primary)",
                    }}
                  >
                    {selected ? "Paired" : "Split"}
                  </button>
                </div>
              );
            })
          )}
        </div>

        {selectedPair.length === 2 && (
          <button
            type="button"
            onClick={async () => {
              await snapNativeSplitPair(selectedPair[0], selectedPair[1]);
              onStatus("Snapped two native Windows apps into 50/50 Split Screen");
            }}
            className="win12-chip justify-center !py-1.5"
            style={{ background: "var(--accent)", color: "var(--accent-text)" }}
          >
            Snap Selected Pair 50/50 Side-by-Side
          </button>
        )}
      </div>
    </motion.div>
  );
}
