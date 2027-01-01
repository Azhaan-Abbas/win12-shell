import { useRef, useState } from "react";
import { motion } from "framer-motion";
import { WIN12_SPRING_FLUID } from "../../design-system/motion";
import { WIDGET_CATALOG, WIDGET_SIZE_MAP, type WidgetKind, type WidgetSize } from "./widgetTypes";
import { WidgetCardContent } from "./WidgetCards";

interface WidgetDrawerProps {
  snapToGrid: boolean;
  onToggleSnap: () => void;
  onAddWidget: (kind: WidgetKind, size: WidgetSize, dropX?: number, dropY?: number) => void;
  onClose: () => void;
}

const SIZES: WidgetSize[] = ["S", "M", "L"];

interface GhostDrag {
  kind: WidgetKind;
  size: WidgetSize;
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  moved: boolean;
}

export function WidgetDrawer({
  snapToGrid,
  onToggleSnap,
  onAddWidget,
  onClose,
}: WidgetDrawerProps) {
  const [selectedSizes, setSelectedSizes] = useState<Record<WidgetKind, WidgetSize>>({
    weather: "M",
    music: "M",
    worldclock: "M",
    system: "M",
    battery: "M",
    notes: "M",
    calendar: "M",
    todo: "M",
    photos: "M",
    watchlist: "M",
  });

  const [ghost, setGhost] = useState<GhostDrag | null>(null);
  const ghostRef = useRef<GhostDrag | null>(null);

  const setSize = (kind: WidgetKind, size: WidgetSize) => {
    setSelectedSizes((prev) => ({ ...prev, [kind]: size }));
  };

  const handleCardPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    kind: WidgetKind,
    size: WidgetSize
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const next: GhostDrag = {
      kind,
      size,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      moved: false,
    };
    ghostRef.current = next;
    setGhost(next);
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = ghostRef.current;
    if (!g || e.pointerId !== g.pointerId) return;
    const dist = Math.hypot(e.clientX - g.startX, e.clientY - g.startY);
    const moved = g.moved || dist > 8;
    const next: GhostDrag = { ...g, x: e.clientX, y: e.clientY, moved };
    ghostRef.current = next;
    setGhost(next);
  };

  const handleCardPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = ghostRef.current;
    if (!g || e.pointerId !== g.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    ghostRef.current = null;
    setGhost(null);

    if (g.moved && e.clientX > 360) {
      const dim = WIDGET_SIZE_MAP[g.size];
      const dropX = Math.max(24, Math.min(Math.round(e.clientX - dim.width / 2), window.innerWidth - dim.width - 24));
      const dropY = Math.max(24, Math.min(Math.round(e.clientY - dim.height / 2), window.innerHeight - dim.height - 96));
      onAddWidget(g.kind, g.size, dropX, dropY);
    }
  };

  return (
    <>
      <motion.aside
        initial={{ x: -410, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: -410, opacity: 0 }}
        transition={WIN12_SPRING_FLUID}
        onClick={(e) => e.stopPropagation()}
        style={{ borderRadius: "var(--radius-window)" }}
        className="win12-glass-strong fixed top-4 bottom-[86px] left-4 w-[368px] max-w-[90vw] z-40 flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div
          className="px-4 py-3.5 flex items-center justify-between shrink-0"
          style={{ borderBottom: "1px solid var(--border-luminous)" }}
        >
          <div>
            <h2 className="text-[15px] font-semibold tracking-tight">Widgets</h2>
            <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
              Drag onto desktop or click + Add
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleSnap}
              className="win12-chip !py-1 !px-2.5 !text-[11px]"
              data-active={snapToGrid}
              title="Toggle magnetic 24px grid alignment"
            >
              Grid Snap
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-[var(--surface-glass-hover)] cursor-pointer text-[13px]"
              title="Close Widgets Drawer"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Scrollable S/M/L Widget Cards */}
        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-5">
          {WIDGET_CATALOG.map((entry) => {
            const currentSize = selectedSizes[entry.kind];
            return (
              <div key={entry.kind} className="flex flex-col gap-2">
                <div className="flex items-center justify-between px-1">
                  <div>
                    <span className="text-[12.5px] font-semibold">{entry.title}</span>
                    <span className="text-[11px] ml-2" style={{ color: "var(--text-secondary)" }}>
                      {entry.subtitle}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAddWidget(entry.kind, currentSize)}
                    className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold cursor-pointer transition-opacity hover:opacity-90"
                    style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                  >
                    + Add
                  </button>
                </div>

                {/* Pointer-Draggable Preview Card (works smoothly across Windows 11 overlay!) */}
                <div
                  onPointerDown={(e) => handleCardPointerDown(e, entry.kind, currentSize)}
                  onPointerMove={handleCardPointerMove}
                  onPointerUp={handleCardPointerUp}
                  onPointerCancel={handleCardPointerUp}
                  style={{
                    borderRadius: "var(--radius-pill)",
                    background: "var(--surface-glass)",
                    border: "1px solid var(--border-luminous)",
                    height: currentSize === "L" ? 215 : 158,
                    touchAction: "none",
                  }}
                  className="p-3.5 cursor-grab active:cursor-grabbing transition-all hover:scale-[1.01] select-none"
                >
                  <WidgetCardContent kind={entry.kind} size={currentSize} interactive={false} />
                </div>

                {/* S | M | L Size Selector Pill Underneath Card */}
                <div className="flex items-center justify-center">
                  <div
                    className="inline-flex items-center p-0.5 rounded-full gap-0.5"
                    style={{
                      background: "var(--surface-glass-subtle)",
                      border: "1px solid var(--border-luminous)",
                    }}
                  >
                    {SIZES.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSize(entry.kind, s)}
                        className="w-7 h-5 rounded-full text-[10.5px] font-semibold cursor-pointer transition-colors"
                        style={{
                          background: currentSize === s ? "var(--accent)" : "transparent",
                          color: currentSize === s ? "var(--accent-text)" : "var(--text-secondary)",
                        }}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </motion.aside>

      {/* Floating Ghost Preview while dragging widget onto desktop */}
      {ghost && ghost.moved && (
        <div
          style={{
            position: "fixed",
            left: ghost.x - WIDGET_SIZE_MAP[ghost.size].width / 2,
            top: ghost.y - WIDGET_SIZE_MAP[ghost.size].height / 2,
            width: WIDGET_SIZE_MAP[ghost.size].width,
            height: WIDGET_SIZE_MAP[ghost.size].height,
            borderRadius: "var(--radius-pill)",
            zIndex: 90,
            pointerEvents: "none",
            opacity: ghost.x > 360 ? 0.94 : 0.65,
            transform: ghost.x > 360 ? "scale(1.02)" : "scale(0.92)",
            transition: "transform 120ms ease, opacity 120ms ease",
          }}
          className="win12-glass-strong p-4 shadow-2xl"
        >
          <WidgetCardContent kind={ghost.kind} size={ghost.size} interactive={false} />
        </div>
      )}
    </>
  );
}
