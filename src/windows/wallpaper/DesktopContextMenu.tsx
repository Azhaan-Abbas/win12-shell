import { useState } from "react";
import { motion } from "framer-motion";
import { WIN12_SPRING_SNAPPY } from "../../design-system/motion";

interface DesktopContextMenuProps {
  x: number;
  y: number;
  onRefresh: () => void;
  onNewFolder: () => void;
  onOpenDisplaySettings: () => void;
  onOpenPersonalize: () => void;
  onOpenGraphicsDrivers: () => void;
  onOpenTerminal: () => void;
  onOpenWidgetsDrawer: () => void;
  onOpenMoreOptions: () => void;
  onClose: () => void;
}

export function DesktopContextMenu({
  x,
  y,
  onRefresh,
  onNewFolder,
  onOpenDisplaySettings,
  onOpenPersonalize,
  onOpenGraphicsDrivers,
  onOpenTerminal,
  onOpenWidgetsDrawer,
  onOpenMoreOptions,
  onClose,
}: DesktopContextMenuProps) {
  const [subMenu, setSubMenu] = useState<"view" | "sort" | "new" | null>(null);

  const clampedX = Math.min(Math.max(12, x), Math.max(12, window.innerWidth - 260));
  const clampedY = Math.min(Math.max(12, y), Math.max(12, window.innerHeight - 360));

  const run = (fn: () => void) => {
    fn();
    onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.94, y: -4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.94, y: -4 }}
      transition={WIN12_SPRING_SNAPPY}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        left: clampedX,
        top: clampedY,
        background: "var(--pill-tray-bg, rgba(16, 17, 24, 0.94))",
        border: "var(--pill-border, 1px solid rgba(255, 255, 255, 0.12))",
        backdropFilter: "var(--pill-backdrop, blur(32px) saturate(180%))",
        WebkitBackdropFilter: "var(--pill-backdrop, blur(32px) saturate(180%))",
        boxShadow: "var(--pill-tray-shadow, 0 24px 60px rgba(0,0,0,0.62))",
        color: "var(--pill-text, #FFFFFF)",
      }}
      className="fixed z-50 w-[238px] p-1.5 rounded-[16px] flex flex-col gap-0.5 select-none text-[12.5px]"
    >
      {/* View */}
      <div className="relative" onMouseEnter={() => setSubMenu("view")} onMouseLeave={() => setSubMenu(null)}>
        <button
          type="button"
          className="w-full px-3 py-1.5 rounded-[10px] flex items-center justify-between hover:bg-[var(--pill-tile-hover)] cursor-pointer"
        >
          <span>View</span>
          <span style={{ color: "var(--pill-muted)" }}>›</span>
        </button>
        {subMenu === "view" && (
          <div
            style={{
              background: "var(--pill-tray-bg)",
              border: "var(--pill-border)",
              color: "var(--pill-text)",
            }}
            className="absolute left-full top-0 ml-1 w-[170px] p-1.5 rounded-[12px] shadow-2xl flex flex-col gap-0.5"
          >
            {["Large icons", "Medium icons", "Small icons", "Show desktop widgets"].map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => run(opt.includes("widgets") ? onOpenWidgetsDrawer : onRefresh)}
                className="w-full text-left px-2.5 py-1.5 rounded-[8px] text-[12px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
              >
                {opt}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Sort by */}
      <div className="relative" onMouseEnter={() => setSubMenu("sort")} onMouseLeave={() => setSubMenu(null)}>
        <button
          type="button"
          className="w-full px-3 py-1.5 rounded-[10px] flex items-center justify-between hover:bg-[var(--pill-tile-hover)] cursor-pointer"
        >
          <span>Sort by</span>
          <span style={{ color: "var(--pill-muted)" }}>›</span>
        </button>
        {subMenu === "sort" && (
          <div
            style={{
              background: "var(--pill-tray-bg)",
              border: "var(--pill-border)",
              color: "var(--pill-text)",
            }}
            className="absolute left-full top-0 ml-1 w-[150px] p-1.5 rounded-[12px] shadow-2xl flex flex-col gap-0.5"
          >
            {["Name", "Size", "Item type", "Date modified"].map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => run(onRefresh)}
                className="w-full text-left px-2.5 py-1.5 rounded-[8px] text-[12px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
              >
                {opt}
              </button>
            ))}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => run(onRefresh)}
        className="w-full text-left px-3 py-1.5 rounded-[10px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
      >
        Refresh
      </button>

      <div className="h-[1px] my-1" style={{ background: "var(--pill-divider)" }} />

      {/* New */}
      <div className="relative" onMouseEnter={() => setSubMenu("new")} onMouseLeave={() => setSubMenu(null)}>
        <button
          type="button"
          className="w-full px-3 py-1.5 rounded-[10px] flex items-center justify-between hover:bg-[var(--pill-tile-hover)] cursor-pointer"
        >
          <span>New</span>
          <span style={{ color: "var(--pill-muted)" }}>›</span>
        </button>
        {subMenu === "new" && (
          <div
            style={{
              background: "var(--pill-tray-bg)",
              border: "var(--pill-border)",
              color: "var(--pill-text)",
            }}
            className="absolute left-full top-0 ml-1 w-[170px] p-1.5 rounded-[12px] shadow-2xl flex flex-col gap-0.5"
          >
            <button
              type="button"
              onClick={() => run(onNewFolder)}
              className="w-full text-left px-2.5 py-1.5 rounded-[8px] text-[12px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
            >
              Folder
            </button>
            <button
              type="button"
              onClick={() => run(onOpenWidgetsDrawer)}
              className="w-full text-left px-2.5 py-1.5 rounded-[8px] text-[12px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
            >
              Desktop Widget
            </button>
          </div>
        )}
      </div>

      <div className="h-[1px] my-1" style={{ background: "var(--pill-divider)" }} />

      <button
        type="button"
        onClick={() => run(onOpenDisplaySettings)}
        className="w-full text-left px-3 py-1.5 rounded-[10px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
      >
        Display settings
      </button>
      <button
        type="button"
        onClick={() => run(onOpenPersonalize)}
        className="w-full text-left px-3 py-1.5 rounded-[10px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
      >
        Personalize
      </button>
      <button
        type="button"
        onClick={() => run(onOpenGraphicsDrivers)}
        className="w-full text-left px-3 py-1.5 rounded-[10px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
      >
        Graphics drivers
      </button>
      <button
        type="button"
        onClick={() => run(onOpenTerminal)}
        className="w-full text-left px-3 py-1.5 rounded-[10px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
      >
        Open in Terminal
      </button>

      <div className="h-[1px] my-1" style={{ background: "var(--pill-divider)" }} />

      <button
        type="button"
        onClick={() => run(onOpenMoreOptions)}
        className="w-full text-left px-3 py-1.5 rounded-[10px] hover:bg-[var(--pill-tile-hover)] cursor-pointer font-medium"
        style={{ color: "var(--smooth-accent)" }}
      >
        Show more options
      </button>
    </motion.div>
  );
}
