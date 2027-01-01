import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { ShellAppItem } from "../../ipc/events";
import { WIN12_SPRING_SNAPPY } from "../../design-system/motion";
import {
  AppBadgeIcon,
  DynamicCalendarIcon,
  ExplorerIcon,
  SearchIcon,
  StartIcon,
  TaskViewIcon,
} from "../../design-system/icons/Win12Icons";

interface CenterDockPillProps {
  apps: ShellAppItem[];
  activeAppId: string;
  startOpen: boolean;
  onToggleStart: () => void;
  onOpenSearch: () => void;
  onSelectApp: (id: string) => void;
  onTogglePinApp: (id: string) => void;
  onCloseApp: (id: string) => void;
}

export function CenterDockPill({
  apps,
  activeAppId,
  startOpen,
  onToggleStart,
  onOpenSearch,
  onSelectApp,
  onTogglePinApp,
  onCloseApp,
}: CenterDockPillProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{ id: string; x: number } | null>(null);

  const renderAppIcon = (app: ShellAppItem) => {
    if (app.id === "explorer") return <ExplorerIcon size={26} />;
    if (app.id === "calendar") return <DynamicCalendarIcon size={24} />;
    return <AppBadgeIcon bg={app.bg} glyph={app.glyph} size={24} />;
  };

  return (
    <div className="relative" onMouseLeave={() => setContextMenu(null)}>
      <motion.div
        layout
        transition={WIN12_SPRING_SNAPPY}
        style={{ borderRadius: "var(--radius-pill)" }}
        className="win12-glass h-[52px] px-2.5 flex items-center gap-1"
      >
        {/* Left Utility Cluster: Start | Task View | Search */}
        <DockButton
          label="Start"
          active={startOpen}
          onClick={onToggleStart}
          onHover={setHoveredId}
          hoveredId={hoveredId}
          id="util-start"
        >
          <StartIcon size={22} />
        </DockButton>

        <DockButton
          label="Task View"
          active={false}
          onClick={() => onSelectApp("task-view")}
          onHover={setHoveredId}
          hoveredId={hoveredId}
          id="util-taskview"
        >
          <TaskViewIcon size={20} />
        </DockButton>

        <DockButton
          label="Search"
          active={false}
          onClick={onOpenSearch}
          onHover={setHoveredId}
          hoveredId={hoveredId}
          id="util-search"
        >
          <SearchIcon size={19} />
        </DockButton>

        {/* Crisp Vertical Divider */}
        <div
          className="h-6 w-[1px] mx-1.5"
          style={{ background: "var(--border-luminous)" }}
        />

        {/* Pinned & Running App Icons */}
        {apps.map((app) => {
          const isFocused = activeAppId === app.id;
          return (
            <div
              key={app.id}
              className="relative"
              onContextMenu={(e) => {
                e.preventDefault();
                setContextMenu({ id: app.id, x: 0 });
              }}
            >
              <motion.button
                type="button"
                whileHover={{ y: -3, scale: 1.07 }}
                whileTap={{ scale: 0.94 }}
                transition={WIN12_SPRING_SNAPPY}
                onMouseEnter={() => setHoveredId(app.id)}
                onMouseLeave={() => setHoveredId((prev) => (prev === app.id ? null : prev))}
                onClick={() => onSelectApp(app.id)}
                className="relative w-[40px] h-[40px] rounded-[11px] flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--surface-glass-hover)]"
                style={{
                  background: isFocused ? "var(--surface-glass-subtle)" : "transparent",
                }}
              >
                {renderAppIcon(app)}

                {/* Running / Focused indicator pill */}
                {app.running && (
                  <motion.span
                    layoutId={`indicator-${app.id}`}
                    className="absolute bottom-[3px] rounded-full"
                    style={{
                      width: isFocused ? 14 : 5,
                      height: 3,
                      background: isFocused ? "var(--accent-bright)" : "var(--text-secondary)",
                    }}
                  />
                )}
              </motion.button>

              {/* Floating Hover Tooltip */}
              <AnimatePresence>
                {hoveredId === app.id && !contextMenu && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.94 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.95 }}
                    transition={{ duration: 0.14 }}
                    className="win12-glass-strong pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-[9px] text-[11.5px] font-medium whitespace-nowrap"
                  >
                    {app.name}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Right-Click Context Menu */}
              <AnimatePresence>
                {contextMenu?.id === app.id && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.94 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.94 }}
                    transition={WIN12_SPRING_SNAPPY}
                    className="win12-glass-strong absolute bottom-[52px] left-1/2 -translate-x-1/2 w-[150px] p-1.5 rounded-[12px] flex flex-col gap-0.5 z-50"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectApp(app.id);
                        setContextMenu(null);
                      }}
                      className="text-left px-2.5 py-1.5 rounded-[8px] text-[12px] hover:bg-[var(--surface-glass-hover)] cursor-pointer"
                    >
                      New Window
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onTogglePinApp(app.id);
                        setContextMenu(null);
                      }}
                      className="text-left px-2.5 py-1.5 rounded-[8px] text-[12px] hover:bg-[var(--surface-glass-hover)] cursor-pointer"
                    >
                      {app.pinned ? "Unpin from Dock" : "Pin to Dock"}
                    </button>
                    {app.running && (
                      <button
                        type="button"
                        onClick={() => {
                          onCloseApp(app.id);
                          setContextMenu(null);
                        }}
                        className="text-left px-2.5 py-1.5 rounded-[8px] text-[12px] text-rose-400 hover:bg-[var(--surface-glass-hover)] cursor-pointer"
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
    </div>
  );
}

function DockButton({
  id,
  label,
  active,
  onClick,
  hoveredId,
  onHover,
  children,
}: {
  id: string;
  label: string;
  active: boolean;
  onClick: () => void;
  hoveredId: string | null;
  onHover: (id: string | null) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="relative">
      <motion.button
        type="button"
        whileHover={{ y: -2, scale: 1.06 }}
        whileTap={{ scale: 0.93 }}
        transition={WIN12_SPRING_SNAPPY}
        onMouseEnter={() => onHover(id)}
        onMouseLeave={() => onHover(hoveredId === id ? null : hoveredId)}
        onClick={onClick}
        className="w-[40px] h-[40px] rounded-[11px] flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--surface-glass-hover)]"
        style={{
          background: active ? "var(--accent-soft)" : "transparent",
        }}
      >
        {children}
      </motion.button>
      <AnimatePresence>
        {hoveredId === id && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.95 }}
            transition={{ duration: 0.14 }}
            className="win12-glass-strong pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-[9px] text-[11.5px] font-medium whitespace-nowrap"
          >
            {label}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
