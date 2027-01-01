import { useState } from "react";
import { motion } from "framer-motion";
import { WIN12_SPRING_FLUID } from "../../design-system/motion";
import type { SceneId } from "../../ipc/events";
import { SCENE_PALETTES } from "../../store/shellStore";

export interface VirtualDesktopItem {
  id: string;
  name: string;
  scene: SceneId;
  customWallpaper: string | null;
  explorerOpen: boolean;
  settingsOpen: boolean;
}

interface VirtualDesktopsFlyoutProps {
  desktops: VirtualDesktopItem[];
  activeDesktopId: string;
  onSelectDesktop: (id: string) => void;
  onCreateDesktop: () => void;
  onRemoveDesktop: (id: string) => void;
  onRenameDesktop: (id: string, name: string) => void;
  onClose: () => void;
}

export function VirtualDesktopsFlyout({
  desktops,
  activeDesktopId,
  onSelectDesktop,
  onCreateDesktop,
  onRemoveDesktop,
  onRenameDesktop,
  onClose,
}: VirtualDesktopsFlyoutProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");

  return (
    <motion.div
      initial={{ opacity: 0, y: 18, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 14, scale: 0.96 }}
      transition={WIN12_SPRING_FLUID}
      onClick={(e) => e.stopPropagation()}
      style={{
        borderRadius: "20px",
        background: "var(--pill-tray-bg, rgba(18, 16, 26, 0.90))",
        border: "var(--pill-border, 1px solid rgba(255, 255, 255, 0.12))",
        backdropFilter: "var(--pill-backdrop, blur(32px) saturate(180%))",
        WebkitBackdropFilter: "var(--pill-backdrop, blur(32px) saturate(180%))",
        boxShadow: "var(--pill-tray-shadow, 0 24px 60px rgba(0, 0, 0, 0.55))",
        color: "var(--pill-text, #FFFFFF)",
      }}
      className="fixed bottom-[76px] left-1/2 -translate-x-1/2 z-40 px-4 py-3.5 max-w-[92vw] overflow-x-auto"
    >
      <div className="flex items-center justify-between mb-2.5 px-1">
        <span className="text-[12.5px] font-semibold">Virtual Desktops</span>
        <span style={{ color: "var(--pill-muted)" }} className="text-[11px]">Double-click a name to rename</span>
      </div>

      <div className="flex items-center gap-3">
        {desktops.map((desk, index) => {
          const isActive = desk.id === activeDesktopId;
          const pal = SCENE_PALETTES[desk.scene] ?? SCENE_PALETTES["neon-plum"];
          const openCount = (desk.explorerOpen ? 1 : 0) + (desk.settingsOpen ? 1 : 0);

          return (
            <div key={desk.id} className="group flex flex-col items-center gap-1.5 shrink-0">
              <div
                onClick={() => {
                  onSelectDesktop(desk.id);
                  onClose();
                }}
                style={{
                  background: desk.customWallpaper
                    ? `url(${desk.customWallpaper}) center/cover no-repeat`
                    : pal.swatch,
                  outline: isActive
                    ? "2.5px solid var(--smooth-accent)"
                    : "1px solid rgba(255,255,255,0.16)",
                  outlineOffset: "2px",
                }}
                className="relative w-[156px] h-[92px] rounded-[12px] overflow-hidden cursor-pointer transition-transform hover:scale-[1.03]"
              >
                {/* Mini window preview indicator */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/15" />
                <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-md text-[10px] font-semibold">
                  {index + 1}
                </div>
                {openCount > 0 && (
                  <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-white/15 backdrop-blur-md text-[10px]">
                    {openCount} app{openCount > 1 ? "s" : ""} open
                  </div>
                )}
                {desktops.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveDesktop(desk.id);
                    }}
                    title="Close desktop"
                    className="opacity-0 group-hover:opacity-100 absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/65 hover:bg-rose-500 text-white text-[12px] flex items-center justify-center transition-all cursor-pointer"
                  >
                    ×
                  </button>
                )}
              </div>

              {editingId === desk.id ? (
                <input
                  autoFocus
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  onBlur={() => {
                    if (draftName.trim()) onRenameDesktop(desk.id, draftName.trim());
                    setEditingId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      if (draftName.trim()) onRenameDesktop(desk.id, draftName.trim());
                      setEditingId(null);
                    }
                  }}
                  className="w-[140px] px-2 py-0.5 rounded-md bg-white/15 text-[11.5px] text-center outline-none"
                />
              ) : (
                <span
                  onDoubleClick={() => {
                    setEditingId(desk.id);
                    setDraftName(desk.name);
                  }}
                  style={isActive ? { color: "var(--smooth-accent)" } : undefined}
                  className={`text-[11.5px] font-medium cursor-text ${
                    isActive ? "" : "text-white/75"
                  }`}
                >
                  {desk.name}
                </span>
              )}
            </div>
          );
        })}

        {/* + New Desktop Button Card */}
        <button
          type="button"
          onClick={onCreateDesktop}
          className="flex flex-col items-center gap-1.5 shrink-0 cursor-pointer group"
        >
          <div className="w-[156px] h-[92px] rounded-[12px] border border-dashed border-white/25 bg-white/5 group-hover:bg-white/12 flex flex-col items-center justify-center gap-1 transition-all">
            <span
              style={{ background: "var(--smooth-accent-soft)", color: "var(--smooth-accent)" }}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[20px] leading-none"
            >
              +
            </span>
          </div>
          <span className="text-[11.5px] font-medium text-white/80 group-hover:text-white">
            New desktop
          </span>
        </button>
      </div>
    </motion.div>
  );
}
