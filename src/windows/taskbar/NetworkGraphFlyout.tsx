import { motion } from "framer-motion";
import { WIN12_SPRING_FLUID } from "../../design-system/motion";
import { isTauriRuntime, openWindowsSettingsPage } from "../../ipc/commands";

export interface NetSample {
  down: number;
  up: number;
}

interface NetworkGraphFlyoutProps {
  history: NetSample[];
  current: NetSample;
  onOpenNetworkSettings: () => void;
  onClose: () => void;
}

function buildAreaPath(values: number[], width: number, height: number, maxVal: number): { line: string; area: string } {
  if (values.length === 0) return { line: "", area: "" };
  const stepX = width / Math.max(values.length - 1, 1);
  const coords = values.map((v, i) => ({
    x: i * stepX,
    y: height - (Math.min(v, maxVal) / Math.max(maxVal, 1)) * (height - 10) - 5,
  }));
  if (coords.length === 1) {
    const line = `M 0,${coords[0].y.toFixed(1)} L ${width.toFixed(1)},${coords[0].y.toFixed(1)}`;
    return { line, area: `${line} L ${width.toFixed(1)},${height} L 0,${height} Z` };
  }
  let line = `M ${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const curr = coords[i];
    const next = coords[i + 1];
    const midX = ((curr.x + next.x) / 2).toFixed(1);
    const midY = ((curr.y + next.y) / 2).toFixed(1);
    line += ` Q ${curr.x.toFixed(1)},${curr.y.toFixed(1)} ${midX},${midY}`;
  }
  const last = coords[coords.length - 1];
  line += ` T ${last.x.toFixed(1)},${last.y.toFixed(1)}`;
  const area = `${line} L ${width.toFixed(1)},${height} L 0,${height} Z`;
  return { line, area };
}

function formatRate(kbps: number): string {
  if (kbps >= 1024) return `${(kbps / 1024).toFixed(2)} MB/s`;
  return `${kbps} KB/s`;
}

export function NetworkGraphFlyout({
  history,
  current,
  onOpenNetworkSettings,
  onClose,
}: NetworkGraphFlyoutProps) {
  const downVals = history.map((s) => s.down);
  const upVals = history.map((s) => s.up);
  const peakDown = Math.max(10, ...downVals);
  const peakUp = Math.max(10, ...upVals);
  const scaleMax = Math.max(20, peakDown, peakUp);

  const W = 280;
  const H = 96;
  const downPaths = buildAreaPath(downVals, W, H, scaleMax);
  const upPaths = buildAreaPath(upVals, W, H, scaleMax);

  return (
    <motion.aside
      initial={{ opacity: 0, y: 14, scaleY: 0.84, scaleX: 0.94 }}
      animate={{ opacity: 1, y: 0, scaleY: 1, scaleX: 1 }}
      exit={{ opacity: 0, y: 10, scaleY: 0.86, scaleX: 0.95 }}
      transition={WIN12_SPRING_FLUID}
      onClick={(e) => e.stopPropagation()}
      style={{
        borderRadius: "24px",
        transformOrigin: "bottom right",
        background: "var(--pill-tray-bg, rgba(14, 14, 18, 0.95))",
        border: "var(--pill-border, 1px solid rgba(255, 255, 255, 0.09))",
        backdropFilter: "var(--pill-backdrop, blur(36px) saturate(185%))",
        WebkitBackdropFilter: "var(--pill-backdrop, blur(36px) saturate(185%))",
        boxShadow: "var(--pill-tray-shadow, 0 26px 68px rgba(0, 0, 0, 0.68))",
        color: "var(--pill-text, #FFFFFF)",
      }}
      className="w-[318px] p-4 flex flex-col gap-3 select-none"
    >
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[13.5px] font-semibold tracking-tight">Live Network Activity</div>
          <div style={{ color: "var(--pill-muted)" }} className="text-[10.5px]">
            Real-time throughput monitor
          </div>
        </div>
        <span
          style={{ background: "var(--smooth-accent-soft)", color: "var(--smooth-accent)" }}
          className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
        >
          LIVE
        </span>
      </div>

      {/* Live Download & Upload Readouts */}
      <div className="grid grid-cols-2 gap-2">
        <div
          style={{ background: "var(--pill-tile-bg)", border: "1px solid var(--pill-divider)" }}
          className="p-2.5 rounded-[14px]"
        >
          <div className="flex items-center gap-1.5 text-[10.5px]" style={{ color: "var(--pill-muted)" }}>
            <span className="w-2 h-2 rounded-full bg-sky-400" />
            <span>Download</span>
          </div>
          <div className="text-[15px] font-mono font-bold mt-0.5 text-sky-400">
            {formatRate(current.down)}
          </div>
          <div style={{ color: "var(--pill-muted)" }} className="text-[9.5px] font-mono">
            Peak {formatRate(peakDown)}
          </div>
        </div>

        <div
          style={{ background: "var(--pill-tile-bg)", border: "1px solid var(--pill-divider)" }}
          className="p-2.5 rounded-[14px]"
        >
          <div className="flex items-center gap-1.5 text-[10.5px]" style={{ color: "var(--pill-muted)" }}>
            <span className="w-2 h-2 rounded-full" style={{ background: "var(--smooth-accent)" }} />
            <span>Upload</span>
          </div>
          <div
            className="text-[15px] font-mono font-bold mt-0.5"
            style={{ color: "var(--smooth-accent)" }}
          >
            {formatRate(current.up)}
          </div>
          <div style={{ color: "var(--pill-muted)" }} className="text-[9.5px] font-mono">
            Peak {formatRate(peakUp)}
          </div>
        </div>
      </div>

      {/* Real-Time SVG Area Chart */}
      <div
        style={{ background: "var(--pill-tile-bg)", border: "1px solid var(--pill-divider)" }}
        className="rounded-[16px] p-2.5 overflow-hidden"
      >
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[96px] overflow-visible">
          <defs>
            <linearGradient id="netDownFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.38" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id="netUpFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" style={{ stopColor: "var(--smooth-accent, #A78BFA)", stopOpacity: 0.36 }} />
              <stop offset="100%" style={{ stopColor: "var(--smooth-accent, #A78BFA)", stopOpacity: 0.02 }} />
            </linearGradient>
          </defs>
          {/* Subtle grid lines */}
          {[0.25, 0.5, 0.75].map((g) => (
            <line
              key={g}
              x1={0}
              x2={W}
              y1={H * g}
              y2={H * g}
              stroke="currentColor"
              strokeOpacity="0.1"
              strokeDasharray="3 3"
            />
          ))}
          {downPaths.area && <path d={downPaths.area} fill="url(#netDownFill)" />}
          {downPaths.line && (
            <path d={downPaths.line} fill="none" stroke="#38BDF8" strokeWidth="2" strokeLinejoin="round" />
          )}
          {upPaths.area && <path d={upPaths.area} fill="url(#netUpFill)" />}
          {upPaths.line && (
            <path
              d={upPaths.line}
              fill="none"
              stroke="var(--smooth-accent, #A78BFA)"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          )}
        </svg>
      </div>

      <button
        type="button"
        onClick={() => {
          if (isTauriRuntime()) void openWindowsSettingsPage("wifi");
          else onOpenNetworkSettings();
          onClose();
        }}
        style={{ background: "var(--pill-tile-bg)", color: "var(--pill-text)" }}
        className="w-full h-[36px] rounded-[12px] hover:brightness-110 text-[12px] font-medium cursor-pointer"
      >
        Network & Internet settings
      </button>
    </motion.aside>
  );
}
