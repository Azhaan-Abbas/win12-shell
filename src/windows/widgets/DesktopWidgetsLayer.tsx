import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { WIN12_SPRING_FLUID } from "../../design-system/motion";
import type { NormalizedWidgetBounds } from "../../ipc/events";
import type { WidgetThemeMode } from "../settings/SettingsWindow";
import {
  WIDGET_SIZE_MAP,
  type PlacedWidget,
  type WidgetSize,
} from "./widgetTypes";
import { WidgetCardContent } from "./WidgetCards";

interface DesktopWidgetsLayerProps {
  widgets: PlacedWidget[];
  snapToGrid: boolean;
  widgetTheme?: WidgetThemeMode;
  onMoveWidget: (instanceId: string, x: number, y: number) => void;
  onLiveMoveWidget?: (instanceId: string, x: number, y: number) => void;
  onResizeWidget: (instanceId: string, size: WidgetSize) => void;
  onRemoveWidget: (instanceId: string) => void;
  onBoundsChange: (bounds: NormalizedWidgetBounds[]) => void;
  onHoverWidget?: (hovered: boolean) => void;
  readOnly?: boolean;
  /** Invisible drag/resize proxy for the taskbar overlay so visual widgets ALWAYS stay under ribbons & behind apps! */
  proxyOnly?: boolean;
}

const SIZES: WidgetSize[] = ["S", "M", "L"];
const GRID_STEP = 24;

function snap(val: number, enabled: boolean): number {
  return enabled ? Math.round(val / GRID_STEP) * GRID_STEP : Math.round(val);
}

interface DragState {
  instanceId: string;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  originX: number;
  originY: number;
  currentX: number;
  currentY: number;
  width: number;
  height: number;
}

export function DesktopWidgetsLayer({
  widgets,
  snapToGrid,
  widgetTheme = "auto",
  onMoveWidget,
  onLiveMoveWidget,
  onResizeWidget,
  onRemoveWidget,
  onBoundsChange,
  onHoverWidget,
  readOnly = false,
  proxyOnly = false,
}: DesktopWidgetsLayerProps) {
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const dragRef = useRef<DragState | null>(null);
  const [activeDrag, setActiveDrag] = useState<{ id: string; x: number; y: number } | null>(null);

  const emitAllBounds = (overrideDrag?: { id: string; x: number; y: number } | null) => {
    const vw = Math.max(window.innerWidth, 1);
    const vh = Math.max(window.innerHeight, 1);
    const bounds: NormalizedWidgetBounds[] = [];
    const dragInfo = overrideDrag !== undefined ? overrideDrag : activeDrag;

    for (const w of widgets) {
      const dim = WIDGET_SIZE_MAP[w.size];
      const wx = dragInfo && dragInfo.id === w.instanceId ? dragInfo.x : w.x;
      const wy = dragInfo && dragInfo.id === w.instanceId ? dragInfo.y : w.y;
      const cx = wx + dim.width / 2;
      const cy = wy + dim.height / 2;
      bounds.push({
        id: w.instanceId,
        x: (cx / vw) * 2 - 1,
        y: -((cy / vh) * 2 - 1),
        width: dim.width / vw,
        height: dim.height / vh,
      });
    }
    onBoundsChange(bounds);
  };

  useEffect(() => {
    emitAllBounds(null);
    const onResize = () => emitAllBounds(null);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [widgets]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>, w: PlacedWidget) => {
    if (readOnly || e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest("button, input, textarea, select, a")) return;

    e.stopPropagation();
    const dim = WIDGET_SIZE_MAP[w.size];
    e.currentTarget.setPointerCapture(e.pointerId);

    dragRef.current = {
      instanceId: w.instanceId,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: w.x,
      originY: w.y,
      currentX: w.x,
      currentY: w.y,
      width: dim.width,
      height: dim.height,
    };
    setActiveDrag({ id: w.instanceId, x: w.x, y: w.y });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;

    const dx = e.clientX - d.startClientX;
    const dy = e.clientY - d.startClientY;
    const nextX = Math.min(
      Math.max(12, Math.round(d.originX + dx)),
      Math.max(12, window.innerWidth - d.width - 12)
    );
    const nextY = Math.min(
      Math.max(12, Math.round(d.originY + dy)),
      Math.max(12, window.innerHeight - d.height - 82)
    );

    d.currentX = nextX;
    d.currentY = nextY;
    const next = { id: d.instanceId, x: nextX, y: nextY };
    setActiveDrag(next);
    emitAllBounds(next);
    onLiveMoveWidget?.(d.instanceId, nextX, nextY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    const finalX = snap(d.currentX, snapToGrid);
    const finalY = snap(d.currentY, snapToGrid);
    const id = d.instanceId;
    dragRef.current = null;
    setActiveDrag(null);
    onMoveWidget(id, finalX, finalY);
  };

  const themeVars: React.CSSProperties =
    widgetTheme === "dark"
      ? ({
          "--surface-glass": "rgba(18, 20, 28, 0.78)",
          "--surface-glass-strong": "rgba(14, 16, 24, 0.90)",
          "--surface-glass-subtle": "rgba(255, 255, 255, 0.08)",
          "--surface-glass-hover": "rgba(255, 255, 255, 0.14)",
          "--border-luminous": "rgba(255, 255, 255, 0.16)",
          "--text-primary": "#F8FAFC",
          "--text-secondary": "rgba(241, 245, 249, 0.68)",
          background: "rgba(18, 20, 28, 0.78)",
          color: "#F8FAFC",
        } as React.CSSProperties)
      : widgetTheme === "light"
      ? ({
          "--surface-glass": "rgba(255, 255, 255, 0.88)",
          "--surface-glass-strong": "rgba(255, 255, 255, 0.96)",
          "--surface-glass-subtle": "rgba(15, 23, 42, 0.06)",
          "--surface-glass-hover": "rgba(15, 23, 42, 0.10)",
          "--border-luminous": "rgba(15, 23, 42, 0.14)",
          "--text-primary": "#0F172A",
          "--text-secondary": "rgba(15, 23, 42, 0.62)",
          background: "rgba(255, 255, 255, 0.88)",
          color: "#0F172A",
        } as React.CSSProperties)
      : ({
          "--surface-glass": "var(--pill-tray-bg)",
          "--surface-glass-strong": "var(--pill-tray-bg)",
          "--surface-glass-subtle": "var(--pill-tile-bg)",
          "--surface-glass-hover": "var(--pill-tile-hover)",
          "--border-luminous": "var(--pill-divider)",
          "--text-primary": "var(--pill-text)",
          "--text-secondary": "var(--pill-muted)",
          background: "var(--pill-tray-bg)",
          border: "var(--pill-border)",
          backdropFilter: "var(--pill-backdrop)",
          WebkitBackdropFilter: "var(--pill-backdrop)",
          boxShadow: "var(--pill-shadow)",
          color: "var(--pill-text)",
        } as React.CSSProperties);

  return (
    <div className="pointer-events-none fixed inset-0 z-20">
      <AnimatePresence>
        {widgets.map((w) => {
          const dim = WIDGET_SIZE_MAP[w.size];
          const isDragging = activeDrag?.id === w.instanceId;
          const posX = isDragging ? activeDrag.x : w.x;
          const posY = isDragging ? activeDrag.y : w.y;

          return (
            <motion.div
              key={w.instanceId}
              ref={(el) => {
                itemRefs.current[w.instanceId] = el;
              }}
              onPointerEnter={() => onHoverWidget?.(true)}
              onPointerLeave={() => onHoverWidget?.(false)}
              onPointerDown={(e) => handlePointerDown(e, w)}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{
                opacity: 1,
                scale: isDragging ? 1.02 : 1,
                width: dim.width,
                height: dim.height,
              }}
              exit={{ opacity: 0, scale: 0.86 }}
              transition={WIN12_SPRING_FLUID}
              onClick={(e) => e.stopPropagation()}
              style={{
                ...(proxyOnly ? { background: "transparent", boxShadow: "none", border: "none" } : themeVars),
                left: posX,
                top: posY,
                borderRadius: "var(--radius-pill)",
                zIndex: isDragging ? 35 : 20,
                touchAction: "none",
              }}
              className={`${
                proxyOnly
                  ? "group fixed select-none hover:ring-1 hover:ring-white/35 transition-shadow"
                  : "win12-glass group fixed p-4 select-none"
              } ${readOnly ? "pointer-events-none" : "pointer-events-auto cursor-grab active:cursor-grabbing"}`}
            >
              {/* Hover S/M/L Resize & Remove Pill */}
              {!readOnly && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute -top-3 right-2.5 flex items-center gap-1 px-1.5 py-0.5 rounded-full z-10 win12-glass-strong"
              >
                {SIZES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onResizeWidget(w.instanceId, s);
                    }}
                    className="w-5 h-5 rounded-full text-[10px] font-bold cursor-pointer"
                    style={{
                      background: w.size === s ? "var(--smooth-accent, var(--accent))" : "transparent",
                      color: w.size === s ? "var(--smooth-accent-ink, #0B0D14)" : "var(--text-secondary)",
                    }}
                  >
                    {s}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveWidget(w.instanceId);
                  }}
                  className="w-5 h-5 rounded-full text-[11px] flex items-center justify-center hover:text-rose-400 cursor-pointer"
                  title="Remove widget"
                >
                  ✕
                </button>
              </div>
              )}

              {!proxyOnly && <WidgetCardContent kind={w.kind} size={w.size} interactive={!readOnly} />}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
