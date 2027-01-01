import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { WIN12_SPRING_SNAPPY } from "../../design-system/motion";
import {
  BatteryIcon,
  BluetoothIcon,
  VolumeIcon,
  WifiIcon,
} from "../../design-system/icons/Win12Icons";

interface BluetoothToastState {
  deviceName: string;
  deviceId: string;
}

interface RightSystemPillProps {
  wifiEnabled: boolean;
  volume: number;
  onVolumeChange: (val: number) => void;
  quickSettingsOpen: boolean;
  onToggleQuickSettings: () => void;
  btToast: BluetoothToastState | null;
  onDisconnectBtToast: (deviceId: string) => void;
  notificationCount: number;
}

export function RightSystemPill({
  wifiEnabled,
  volume,
  onVolumeChange,
  quickSettingsOpen,
  onToggleQuickSettings,
  btToast,
  onDisconnectBtToast,
  notificationCount,
}: RightSystemPillProps) {
  const [inlineVolumeOpen, setInlineVolumeOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const time = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
  const date = now.toLocaleDateString([], { month: "long", day: "numeric" });

  return (
    <motion.div
      layout
      transition={WIN12_SPRING_SNAPPY}
      style={{ borderRadius: "var(--radius-pill)" }}
      className="win12-glass h-[52px] px-2 flex items-center gap-1.5 overflow-hidden"
    >
      {/* Segment 1: Status & Inline Expanding Action (Volume Slider / Bluetooth Toast) */}
      <motion.div
        layout
        transition={WIN12_SPRING_SNAPPY}
        className="h-[38px] px-2 rounded-[11px] flex items-center gap-2.5"
        style={{
          background:
            inlineVolumeOpen || btToast ? "var(--surface-glass-subtle)" : "transparent",
        }}
        onWheel={(e) => {
          e.preventDefault();
          const delta = e.deltaY < 0 ? 5 : -5;
          onVolumeChange(Math.min(100, Math.max(0, volume + delta)));
          setInlineVolumeOpen(true);
        }}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {btToast ? (
            <motion.div
              key="bt-toast"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 12 }}
              transition={WIN12_SPRING_SNAPPY}
              className="flex items-center gap-2.5 whitespace-nowrap"
            >
              <span
                className="w-7 h-7 rounded-full flex items-center justify-center"
                style={{ background: "var(--accent-soft)", color: "var(--accent-bright)" }}
              >
                <BluetoothIcon size={14} />
              </span>
              <div className="flex flex-col leading-tight">
                <span className="text-[12px] font-semibold">{btToast.deviceName}</span>
                <span className="text-[10.5px]" style={{ color: "var(--text-secondary)" }}>
                  Connected
                </span>
              </div>
              <button
                type="button"
                onClick={() => onDisconnectBtToast(btToast.deviceId)}
                className="ml-1 px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer hover:opacity-90"
                style={{ background: "var(--surface-glass-hover)", color: "var(--text-primary)" }}
              >
                Disconnect
              </button>
            </motion.div>
          ) : (
            <motion.div
              key="status-icons"
              layout
              className="flex items-center gap-2"
            >
              <button
                type="button"
                onClick={onToggleQuickSettings}
                className="p-1 rounded-lg hover:bg-[var(--surface-glass-hover)] cursor-pointer"
                title="Wi-Fi & Quick Settings"
              >
                <WifiIcon size={16} off={!wifiEnabled} />
              </button>

              {/* Inline Expanding Volume Control */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setInlineVolumeOpen((v) => !v)}
                  className="p-1 rounded-lg hover:bg-[var(--surface-glass-hover)] cursor-pointer"
                  title="Click or scroll for inline volume"
                >
                  <VolumeIcon size={16} level={volume} />
                </button>

                <AnimatePresence initial={false}>
                  {inlineVolumeOpen && (
                    <motion.div
                      initial={{ opacity: 0, width: 0 }}
                      animate={{ opacity: 1, width: 118 }}
                      exit={{ opacity: 0, width: 0 }}
                      transition={WIN12_SPRING_SNAPPY}
                      className="flex items-center gap-2 overflow-hidden"
                    >
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={volume}
                        onChange={(e) => onVolumeChange(Number(e.target.value))}
                        className="w-[84px] accent-[var(--accent)] cursor-pointer h-1"
                        aria-label="System Volume"
                      />
                      <span className="text-[11px] font-mono w-6 text-right" style={{ color: "var(--text-secondary)" }}>
                        {volume}
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <button
                type="button"
                onClick={onToggleQuickSettings}
                className="p-1 rounded-lg hover:bg-[var(--surface-glass-hover)] cursor-pointer"
                title="Battery 94%"
              >
                <BatteryIcon size={18} percent={94} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* Subtle Divider */}
      <div className="h-6 w-[1px]" style={{ background: "var(--border-luminous)" }} />

      {/* Segment 2: Stacked Clock + Date + Notification Badge */}
      <button
        type="button"
        onClick={onToggleQuickSettings}
        className="h-[38px] px-2.5 rounded-[11px] flex items-center gap-2.5 cursor-pointer transition-colors hover:bg-[var(--surface-glass-hover)]"
        style={{
          background: quickSettingsOpen ? "var(--surface-glass-subtle)" : "transparent",
        }}
      >
        <div className="flex flex-col items-end leading-tight">
          <span className="text-[12.5px] font-semibold tracking-tight">{time}</span>
          <span className="text-[10.5px]" style={{ color: "var(--text-secondary)" }}>
            {date}
          </span>
        </div>
        <span
          className="min-w-[20px] h-[20px] px-1.5 rounded-full text-[11px] font-semibold flex items-center justify-center"
          style={{ background: "var(--accent)", color: "var(--accent-text)" }}
        >
          {notificationCount}
        </span>
      </button>
    </motion.div>
  );
}
