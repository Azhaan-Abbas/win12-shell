import { motion } from "framer-motion";
import { WIN12_SPRING_SNAPPY } from "../../design-system/motion";

interface TaskbarContextMenuProps {
  x: number;
  y: number;
  widgetsVisible: boolean;
  placedWidgetCount: number;
  wallpaperPaused: boolean;
  fps: number;
  onOpenSettings: () => void;
  onOpenWallpapers: () => void;
  onOpenWidgetsDrawer: () => void;
  onToggleDesktopWidgets: () => void;
  onOpenVirtualDesktops: () => void;
  onOpenNativeOs: () => void;
  onTogglePauseWallpaper: () => void;
  onExitShell?: () => void;
  onClose: () => void;
}

export function TaskbarContextMenu({
  x,
  y,
  widgetsVisible,
  placedWidgetCount,
  wallpaperPaused,
  fps,
  onOpenSettings,
  onOpenWallpapers,
  onOpenWidgetsDrawer,
  onToggleDesktopWidgets,
  onOpenVirtualDesktops,
  onOpenNativeOs,
  onTogglePauseWallpaper,
  onExitShell,
  onClose,
}: TaskbarContextMenuProps) {
  const clampedX = Math.min(Math.max(12, x - 125), window.innerWidth - 266);
  const clampedY = Math.max(12, Math.min(y - 340, window.innerHeight - 390));

  const run = (fn: () => void) => {
    fn();
    onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.95 }}
      transition={WIN12_SPRING_SNAPPY}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        left: clampedX,
        top: clampedY,
        borderRadius: "16px",
        background: "var(--pill-tray-bg, rgba(18, 16, 26, 0.94))",
        border: "var(--pill-border, 1px solid rgba(255, 255, 255, 0.12))",
        backdropFilter: "var(--pill-backdrop, blur(32px) saturate(180%))",
        WebkitBackdropFilter: "var(--pill-backdrop, blur(32px) saturate(180%))",
        boxShadow: "var(--pill-tray-shadow, 0 20px 50px rgba(0, 0, 0, 0.55))",
        color: "var(--pill-text, #FFFFFF)",
      }}
      className="fixed z-50 w-[252px] p-1.5 flex flex-col gap-0.5 select-none"
    >
      <div style={{ color: "var(--pill-muted)" }} className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider">
        Win12 Taskbar
      </div>

      <MenuItem
        icon="🎨"
        label="Wallpapers & Scenes"
        shortcut="Quick bar"
        onClick={() => run(onOpenWallpapers)}
      />
      <MenuItem
        icon="⚙️"
        label="Settings & Colors"
        shortcut="Theme"
        onClick={() => run(onOpenSettings)}
      />

      <div className="my-1 h-[1px] mx-2" style={{ background: "var(--pill-divider, rgba(255,255,255,0.1))" }} />

      <MenuItem
        icon="🧩"
        label="Add Desktop Widgets"
        onClick={() => run(onOpenWidgetsDrawer)}
      />
      {placedWidgetCount > 0 && (
        <MenuItem
          icon={widgetsVisible ? "👁" : "✨"}
          label={widgetsVisible ? "Hide Desktop Widgets" : `Show Widgets (${placedWidgetCount})`}
          onClick={() => run(onToggleDesktopWidgets)}
        />
      )}
      <MenuItem
        icon="🖥️"
        label="Virtual Desktops"
        shortcut="+ New"
        onClick={() => run(onOpenVirtualDesktops)}
      />

      <div className="my-1 h-[1px] mx-2" style={{ background: "var(--pill-divider, rgba(255,255,255,0.1))" }} />

      <MenuItem
        icon="🛡"
        label="Restore Point & Win11 OS"
        onClick={() => run(onOpenNativeOs)}
      />
      <MenuItem
        icon={wallpaperPaused ? "▶" : "⏸"}
        label={wallpaperPaused ? "Resume Live Wallpaper" : "Pause Live Wallpaper"}
        shortcut={wallpaperPaused ? "Paused" : `${fps} FPS`}
        onClick={() => run(onTogglePauseWallpaper)}
      />

      {onExitShell && (
        <>
          <div className="my-1 h-[1px] mx-2" style={{ background: "var(--pill-divider, rgba(255,255,255,0.1))" }} />
          <button
            type="button"
            onClick={() => run(onExitShell)}
            className="w-full px-2.5 py-2 rounded-[10px] flex items-center gap-2.5 text-left text-[12px] font-semibold text-rose-400 hover:bg-rose-500/15 transition-colors cursor-pointer"
          >
            <span className="w-4 text-center">⏻</span>
            <span>Exit &amp; Restore Windows 11</span>
          </button>
        </>
      )}
    </motion.div>
  );
}

function MenuItem({
  icon,
  label,
  shortcut,
  onClick,
}: {
  icon: string;
  label: string;
  shortcut?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full px-2.5 py-2 rounded-[10px] flex items-center justify-between text-left text-[12.5px] font-medium hover:bg-white/10 transition-colors cursor-pointer"
    >
      <span className="flex items-center gap-2.5">
        <span className="text-[13.5px] w-4 text-center">{icon}</span>
        <span>{label}</span>
      </span>
      {shortcut && (
        <span style={{ color: "var(--pill-muted)" }} className="text-[10.5px] font-mono">
          {shortcut}
        </span>
      )}
    </button>
  );
}
