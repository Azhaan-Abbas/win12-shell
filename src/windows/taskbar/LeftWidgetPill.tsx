import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { WIN12_SPRING_SNAPPY } from "../../design-system/motion";
import { ChevronRightIcon } from "../../design-system/icons/Win12Icons";

type ExpandedWidget = "weather" | "calendar" | "stocks" | "media";

const TRACKS = [
  { title: "Midnight Glass", artist: "Aether Waves", art: "linear-gradient(135deg, #FF2299, #6366F1)" },
  { title: "Iridescent Sky", artist: "Lumen Drift", art: "linear-gradient(135deg, #34D399, #3B82F6)" },
  { title: "Warm Terracotta", artist: "Solstice Club", art: "linear-gradient(135deg, #FB923C, #E11D48)" },
];

export function LeftWidgetPill() {
  const [expanded, setExpanded] = useState<ExpandedWidget>("weather");
  const [isPlaying, setIsPlaying] = useState(true);
  const [trackIndex, setTrackIndex] = useState(0);

  const track = TRACKS[trackIndex];

  const cycleTrack = (dir: -1 | 1) => {
    setTrackIndex((i) => (i + dir + TRACKS.length) % TRACKS.length);
    setIsPlaying(true);
  };

  return (
    <motion.div
      layout
      transition={WIN12_SPRING_SNAPPY}
      style={{ borderRadius: "var(--radius-pill)" }}
      className="win12-glass h-[52px] px-2 flex items-center gap-1.5 overflow-hidden"
    >
      {/* 1. Weather Mini-Widget */}
      <motion.button
        layout
        transition={WIN12_SPRING_SNAPPY}
        type="button"
        onClick={() => setExpanded("weather")}
        className="h-[38px] px-2.5 rounded-[11px] flex items-center gap-2 cursor-pointer transition-colors hover:bg-[var(--surface-glass-hover)]"
        style={{
          background: expanded === "weather" ? "var(--surface-glass-subtle)" : "transparent",
        }}
      >
        <span className="text-[16px] leading-none">⛅</span>
        <AnimatePresence mode="popLayout" initial={false}>
          {expanded === "weather" ? (
            <motion.div
              key="weather-full"
              initial={{ opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: "auto" }}
              exit={{ opacity: 0, width: 0 }}
              transition={WIN12_SPRING_SNAPPY}
              className="flex flex-col items-start text-left overflow-hidden whitespace-nowrap"
            >
              <span className="text-[12.5px] font-semibold leading-tight">24°C · Sunny</span>
              <span className="text-[10.5px] leading-tight" style={{ color: "var(--text-secondary)" }}>
                Attock · H:27° L:14°
              </span>
            </motion.div>
          ) : (
            <motion.span
              key="weather-mini"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="text-[12px] font-semibold whitespace-nowrap"
            >
              24°
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>

      {/* 2. Upcoming Calendar Event Mini-Widget */}
      <motion.button
        layout
        transition={WIN12_SPRING_SNAPPY}
        type="button"
        onClick={() => setExpanded("calendar")}
        className="h-[38px] px-2.5 rounded-[11px] flex items-center gap-2 cursor-pointer transition-colors hover:bg-[var(--surface-glass-hover)]"
        style={{
          background: expanded === "calendar" ? "var(--surface-glass-subtle)" : "transparent",
        }}
      >
        <span className="w-2.5 h-2.5 rounded-full bg-[#38BDF8] shrink-0" />
        <AnimatePresence mode="popLayout" initial={false}>
          {expanded === "calendar" ? (
            <motion.div
              key="cal-full"
              initial={{ opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: "auto" }}
              exit={{ opacity: 0, width: 0 }}
              transition={WIN12_SPRING_SNAPPY}
              className="flex items-center gap-1.5 overflow-hidden whitespace-nowrap"
            >
              <div className="flex flex-col items-start text-left">
                <span className="text-[12px] font-semibold leading-tight">Team Presentation</span>
                <span className="text-[10.5px] leading-tight" style={{ color: "var(--text-secondary)" }}>
                  Today · 15:00
                </span>
              </div>
              <ChevronRightIcon size={13} />
            </motion.div>
          ) : (
            <motion.span
              key="cal-mini"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="text-[11.5px] font-medium whitespace-nowrap"
              style={{ color: "var(--text-secondary)" }}
            >
              15:00
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>

      {/* 3. Stocks / Watchlist Mini-Widget */}
      <motion.button
        layout
        transition={WIN12_SPRING_SNAPPY}
        type="button"
        onClick={() => setExpanded("stocks")}
        className="h-[38px] px-2.5 rounded-[11px] flex items-center gap-1.5 cursor-pointer transition-colors hover:bg-[var(--surface-glass-hover)]"
        style={{
          background: expanded === "stocks" ? "var(--surface-glass-subtle)" : "transparent",
        }}
      >
        <span className="text-[#22C55E] text-[11px] font-bold">▲</span>
        <AnimatePresence mode="popLayout" initial={false}>
          {expanded === "stocks" ? (
            <motion.div
              key="stocks-full"
              initial={{ opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: "auto" }}
              exit={{ opacity: 0, width: 0 }}
              transition={WIN12_SPRING_SNAPPY}
              className="flex flex-col items-start text-left overflow-hidden whitespace-nowrap"
            >
              <span className="text-[12px] font-semibold leading-tight">MSFT · 428.60</span>
              <span className="text-[10.5px] font-medium leading-tight text-[#22C55E]">
                +1.46 (+0.34%)
              </span>
            </motion.div>
          ) : (
            <motion.span
              key="stocks-mini"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="text-[11.5px] font-semibold whitespace-nowrap"
            >
              MSFT <span className="text-[#22C55E]">+1.46</span>
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>

      {/* 4. Live Media / Now Playing Action */}
      <motion.div
        layout
        transition={WIN12_SPRING_SNAPPY}
        onClick={() => expanded !== "media" && setExpanded("media")}
        className="h-[38px] rounded-[11px] flex items-center gap-2 px-2 cursor-pointer transition-colors hover:bg-[var(--surface-glass-hover)]"
        style={{
          background: expanded === "media" ? "var(--surface-glass-subtle)" : "transparent",
        }}
      >
        <div
          style={{ background: track.art }}
          className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 shadow-sm relative"
        >
          {/* Animated live equalizer bars */}
          <div className="flex items-end gap-[2px] h-3">
            {[0.4, 0.85, 0.6].map((h, i) => (
              <motion.span
                key={i}
                animate={
                  isPlaying
                    ? { height: ["35%", "100%", "45%", "90%"] }
                    : { height: `${Math.round(h * 100)}%` }
                }
                transition={
                  isPlaying
                    ? { duration: 0.75 + i * 0.15, repeat: Infinity, ease: "easeInOut" }
                    : { duration: 0.2 }
                }
                className="w-[2.5px] rounded-full bg-white"
              />
            ))}
          </div>
        </div>

        <AnimatePresence mode="popLayout" initial={false}>
          {expanded === "media" && (
            <motion.div
              key="media-full"
              initial={{ opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: "auto" }}
              exit={{ opacity: 0, width: 0 }}
              transition={WIN12_SPRING_SNAPPY}
              className="flex items-center gap-2.5 overflow-hidden whitespace-nowrap pr-1"
            >
              <div className="flex flex-col items-start text-left max-w-[108px]">
                <span className="text-[12px] font-semibold leading-tight truncate w-full">
                  {track.title}
                </span>
                <span className="text-[10.5px] leading-tight truncate w-full" style={{ color: "var(--text-secondary)" }}>
                  {track.artist}
                </span>
              </div>
              <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => cycleTrack(-1)}
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] hover:bg-[var(--surface-glass-hover)] cursor-pointer"
                  title="Previous track"
                >
                  ⏮
                </button>
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] cursor-pointer"
                  style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                  title={isPlaying ? "Pause" : "Play"}
                >
                  {isPlaying ? "❚❚" : "▶"}
                </button>
                <button
                  type="button"
                  onClick={() => cycleTrack(1)}
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] hover:bg-[var(--surface-glass-hover)] cursor-pointer"
                  title="Next track"
                >
                  ⏭
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}
