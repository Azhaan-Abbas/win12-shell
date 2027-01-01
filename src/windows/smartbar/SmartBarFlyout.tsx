import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { WIN12_SPRING_FLUID } from "../../design-system/motion";
import {
  copyStashToClipboard,
  isTauriRuntime,
  sendMediaKey,
  startNativeDrag,
} from "../../ipc/commands";

export interface StashItem {
  id: string;
  name: string;
  kind: "screenshot" | "image" | "file" | "text";
  filePaths?: string[];
  text?: string;
  previewUrl?: string;
  isCut?: boolean;
  age: string;
}

export interface SmartTodoItem {
  id: string;
  text: string;
  done: boolean;
}

export interface SmartNotificationItem {
  id: string;
  app?: string;
  title: string;
  body: string;
  age: string;
}

export interface MediaTrackState {
  active: boolean;
  title: string;
  artist: string;
  app?: string;
  playing: boolean;
  progressSec: number;
  durationSec: number;
  artBg: string;
  thumbnailUrl?: string | null;
}

interface SmartBarFlyoutProps {
  username?: string;
  media: MediaTrackState;
  onTogglePlay: () => void;
  onSeekMedia: (sec: number) => void;
  focusSecondsLeft: number | null;
  focusRunning: boolean;
  onStartFocus: (minutes: number) => void;
  onToggleFocusPause: () => void;
  onResetFocus: () => void;
  stash: StashItem[];
  onAddStashItem: (item: StashItem) => void;
  onRemoveStashItem: (id: string) => void;
  todos: SmartTodoItem[];
  onToggleTodo: (id: string) => void;
  onAddTodo: (text: string) => void;
  onRemoveTodo: (id: string) => void;
  notifications: SmartNotificationItem[];
  onDismissNotification: (id: string) => void;
  onClearNotifications: () => void;
  onFlashBanner?: (msg: string) => void;
  externalDropOver?: boolean;
  onOpenSettings: () => void;
  onClose: () => void;
}

function formatClockTime(sec: number) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function getGreeting(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function SmartBarFlyout({
  username = "Azhaan",
  media,
  onTogglePlay,
  onSeekMedia,
  focusSecondsLeft,
  focusRunning,
  onStartFocus,
  onToggleFocusPause,
  onResetFocus,
  stash,
  onAddStashItem,
  onRemoveStashItem,
  todos,
  onToggleTodo,
  onAddTodo,
  onRemoveTodo,
  notifications,
  onDismissNotification,
  onClearNotifications,
  onFlashBanner,
  externalDropOver = false,
  onOpenSettings,
  onClose,
}: SmartBarFlyoutProps) {
  const [activeTab, setActiveTab] = useState<"stash" | "todo" | "notifications">("stash");
  const [timerInput, setTimerInput] = useState("");
  const [quickAdd, setQuickAdd] = useState("");
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDayIdx, setSelectedDayIdx] = useState(() => (new Date().getDay() + 6) % 7);
  const [dayEvents, setDayEvents] = useState<Record<string, string[]>>(() => {
    try {
      const saved = localStorage.getItem("win12-smartbar-events");
      return saved ? (JSON.parse(saved) as Record<string, string[]>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("win12-smartbar-events", JSON.stringify(dayEvents));
    } catch {
      // ignore
    }
  }, [dayEvents]);
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragStartRef = useRef<{ item: StashItem; x: number; y: number; fired: boolean } | null>(
    null
  );
  const lastDragTsRef = useRef<number>(0);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Global mousemove/mouseup listeners so fast outward drags past the flyout border always fire native OLE drag!
  useEffect(() => {
    const onWinMove = (e: MouseEvent) => {
      const d = dragStartRef.current;
      if (!d || d.fired) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) >= 6) {
        d.fired = true;
        lastDragTsRef.current = Date.now();
        const paths = d.item.filePaths ?? [];
        const text = d.item.text ?? (paths.length === 0 ? d.item.name : null);
        if (isTauriRuntime() && (paths.length > 0 || text)) {
          void startNativeDrag(paths, text);
        }
      }
    };
    const onWinUp = () => {
      dragStartRef.current = null;
    };
    window.addEventListener("mousemove", onWinMove);
    window.addEventListener("mouseup", onWinUp);
    return () => {
      window.removeEventListener("mousemove", onWinMove);
      window.removeEventListener("mouseup", onWinUp);
    };
  }, []);

  const greeting = getGreeting(now.getHours());
  const timeStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
  const dateStr = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
  const monthYear = now.toLocaleDateString([], { month: "long", year: "numeric" });

  const monday = new Date(now);
  const dow = (now.getDay() + 6) % 7;
  monday.setDate(now.getDate() - dow + weekOffset * 7);
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return {
      label: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][i],
      dateNum: d.getDate(),
      key: d.toISOString().slice(0, 10),
      isToday: d.toDateString() === now.toDateString(),
    };
  });

  const selectedDay = weekDays[selectedDayIdx] ?? weekDays[0];
  const selectedEvents = dayEvents[selectedDay.key] ?? [];

  const handleStashFiles = (files: FileList | null) => {
    if (!files) return;
    Array.from(files).forEach((file) => {
      if (file.type.startsWith("image/")) {
        const reader = new FileReader();
        reader.onload = () => {
          onAddStashItem({
            id: `stash-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            name: file.name,
            kind: "image",
            previewUrl: typeof reader.result === "string" ? reader.result : undefined,
            age: "now",
          });
        };
        reader.readAsDataURL(file);
      } else {
        onAddStashItem({
          id: `stash-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          name: file.name,
          kind: "file",
          age: "now",
        });
      }
    });
  };

  const handleParseCustomTimer = () => {
    const trimmed = timerInput.trim();
    if (!trimmed) return;
    const hrMatch = trimmed.match(/(\d+)\s*h/i);
    const minMatch = trimmed.match(/(\d+)\s*m/i);
    let totalMins = 0;
    if (hrMatch) totalMins += parseInt(hrMatch[1], 10) * 60;
    if (minMatch) totalMins += parseInt(minMatch[1], 10);
    if (!hrMatch && !minMatch) {
      const plain = parseInt(trimmed, 10);
      if (!Number.isNaN(plain) && plain > 0) totalMins = plain;
    }
    if (totalMins > 0) {
      onStartFocus(totalMins);
      setTimerInput("");
    }
  };

  const handleQuickAddSubmit = () => {
    const clean = quickAdd.trim();
    if (!clean) return;
    if (activeTab === "todo") {
      onAddTodo(clean);
    } else {
      setDayEvents((prev) => ({
        ...prev,
        [selectedDay.key]: [...(prev[selectedDay.key] ?? []), clean],
      }));
    }
    setQuickAdd("");
  };

  const handleStashMouseDown = (e: React.MouseEvent, item: StashItem) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button")) return;
    dragStartRef.current = { item, x: e.clientX, y: e.clientY, fired: false };
  };

  const handleStashMouseMove = (e: React.MouseEvent) => {
    const d = dragStartRef.current;
    if (!d || d.fired) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) >= 6) {
      d.fired = true;
      lastDragTsRef.current = Date.now();
      const paths = d.item.filePaths ?? [];
      const text = d.item.text ?? (paths.length === 0 ? d.item.name : null);
      if (isTauriRuntime() && (paths.length > 0 || text)) {
        void startNativeDrag(paths, text);
      }
    }
  };

  const handleStashMouseUp = () => {
    dragStartRef.current = null;
  };

  const handleStashClick = (item: StashItem) => {
    if (Date.now() - lastDragTsRef.current < 450) return;
    if (item.previewUrl && item.kind === "screenshot") {
      setPreviewImg(previewImg === item.previewUrl ? null : item.previewUrl);
    }
    const paths = item.filePaths ?? [];
    const text = item.text ?? null;
    if (isTauriRuntime() && (paths.length > 0 || text)) {
      void copyStashToClipboard(paths, text).then((ok) => {
        if (ok) onFlashBanner?.(`Copied "${item.name}" to clipboard`);
      });
    } else if (text && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
      onFlashBanner?.(`Copied "${item.name}"`);
    }
  };

  const pendingTodoCount = todos.filter((t) => !t.done).length;

  return (
    <motion.aside
      data-smartbar-drop="true"
      initial={{ opacity: 0, y: 14, scaleY: 0.84, scaleX: 0.94 }}
      animate={{ opacity: 1, y: 0, scaleY: 1, scaleX: 1 }}
      exit={{ opacity: 0, y: 10, scaleY: 0.86, scaleX: 0.95 }}
      transition={WIN12_SPRING_FLUID}
      onClick={(e) => e.stopPropagation()}
      onMouseMove={handleStashMouseMove}
      onMouseUp={handleStashMouseUp}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }}
      onDrop={(e) => {
        e.preventDefault();
        handleStashFiles(e.dataTransfer.files);
        setActiveTab("stash");
      }}
      style={{
        borderRadius: "24px",
        transformOrigin: "bottom center",
        background: "var(--pill-tray-bg, rgba(14, 14, 18, 0.95))",
        border: externalDropOver
          ? "1.5px solid var(--smooth-accent)"
          : "var(--pill-border, 1px solid rgba(255, 255, 255, 0.09))",
        backdropFilter: "var(--pill-backdrop, blur(36px) saturate(185%))",
        WebkitBackdropFilter: "var(--pill-backdrop, blur(36px) saturate(185%))",
        boxShadow: "var(--pill-tray-shadow, 0 26px 68px rgba(0, 0, 0, 0.68))",
        color: "var(--pill-text, #FFFFFF)",
      }}
      className="w-[388px] max-w-[92vw] p-4 flex flex-col gap-3 select-none"
    >
      {/* 1. Smooth Greeting Header */}
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[16px] font-semibold tracking-tight">
            {greeting}, {username}
          </div>
          <div style={{ color: "var(--pill-muted)" }} className="text-[11.5px]">
            {dateStr}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[22px] font-semibold tracking-tight leading-none">{timeStr}</span>
          <button
            type="button"
            onClick={() => {
              onOpenSettings();
              onClose();
            }}
            title="Settings"
            style={{ color: "var(--pill-muted)" }}
            className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-[var(--pill-tile-hover)] cursor-pointer"
          >
            ⚙
          </button>
        </div>
      </div>

      {/* 2. Live Media / Video Player Card (only shown when real media is active!) */}
      {media.active && (
        <div
          style={{
            background: "var(--pill-tile-bg)",
            border: "1px solid var(--pill-divider)",
          }}
          className="p-3 rounded-[18px] flex items-center gap-3"
        >
          {media.thumbnailUrl ? (
            <img
              src={media.thumbnailUrl}
              alt=""
              className="w-12 h-12 rounded-[12px] object-cover shrink-0 shadow-md"
            />
          ) : (
            <div
              style={{ background: media.artBg }}
              className="w-12 h-12 rounded-[12px] shrink-0 shadow-md flex items-center justify-center text-white text-[16px] font-bold"
            >
              ♫
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[12.5px] font-semibold truncate">{media.title}</div>
              {media.playing && (
                <div className="flex items-end gap-[2px] h-3 shrink-0">
                  {[0, 1, 2, 3].map((i) => (
                    <motion.span
                      key={i}
                      animate={{ height: ["28%", "100%", "40%", "85%", "28%"] }}
                      transition={{
                        duration: 0.72 + i * 0.14,
                        repeat: Infinity,
                        ease: "easeInOut",
                      }}
                      style={{ background: "var(--smooth-accent)" }}
                      className="w-[2.5px] rounded-full"
                    />
                  ))}
                </div>
              )}
            </div>
            <div style={{ color: "var(--pill-muted)" }} className="text-[11px] truncate">
              {media.artist}
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <span style={{ color: "var(--pill-muted)" }} className="text-[9.5px] tabular-nums">
                {formatClockTime(media.progressSec)}
              </span>
              <input
                type="range"
                min={0}
                max={Math.max(1, media.durationSec)}
                value={Math.min(media.progressSec, Math.max(1, media.durationSec))}
                onChange={(e) => onSeekMedia(Number(e.target.value))}
                className="flex-1 h-1 accent-[var(--smooth-accent)] cursor-pointer"
              />
              <span style={{ color: "var(--pill-muted)" }} className="text-[9.5px] tabular-nums">
                {formatClockTime(media.durationSec)}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => void sendMediaKey("prev")}
              style={{ color: "var(--pill-muted)" }}
              className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--pill-tile-hover)] text-[11px] cursor-pointer"
              title="Previous"
            >
              ⏮
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              style={{
                background: "var(--smooth-accent)",
                color: "var(--smooth-accent-ink)",
              }}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold cursor-pointer shadow-sm"
              title={media.playing ? "Pause" : "Play"}
            >
              {media.playing ? "❚❚" : "▶"}
            </button>
            <button
              type="button"
              onClick={() => void sendMediaKey("next")}
              style={{ color: "var(--pill-muted)" }}
              className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--pill-tile-hover)] text-[11px] cursor-pointer"
              title="Next"
            >
              ⏭
            </button>
          </div>
        </div>
      )}

      {/* 3. Smooth Quick Focus / Timer Row */}
      <div
        style={{
          background: "var(--pill-tile-bg)",
          border: "1px solid var(--pill-divider)",
        }}
        className="px-2.5 py-1.5 rounded-[14px] flex items-center gap-1.5"
      >
        <span style={{ color: "var(--pill-muted)" }} className="text-[12px]">
          ⏱
        </span>
        {focusSecondsLeft !== null ? (
          <div className="flex-1 flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-semibold tabular-nums">
              {formatClockTime(focusSecondsLeft)}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onToggleFocusPause}
                style={{ background: "var(--pill-tile-hover)" }}
                className="px-2.5 py-1 rounded-[9px] text-[11px] font-medium cursor-pointer"
              >
                {focusRunning ? "Pause" : "Resume"}
              </button>
              <button
                type="button"
                onClick={onResetFocus}
                style={{ color: "var(--pill-muted)" }}
                className="px-2 py-1 rounded-[9px] text-[11px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>
        ) : (
          <>
            <input
              type="text"
              value={timerInput}
              onChange={(e) => setTimerInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleParseCustomTimer();
              }}
              placeholder="Timer: 1h 30..."
              style={{ color: "var(--pill-text)" }}
              className="flex-1 min-w-0 bg-transparent text-[11.5px] outline-none placeholder:opacity-55"
            />
            <button
              type="button"
              onClick={() => onStartFocus(5)}
              style={{ background: "var(--pill-tile-hover)" }}
              className="px-2 py-1 rounded-[9px] text-[10.5px] font-medium cursor-pointer hover:opacity-90"
            >
              5 min
            </button>
            <button
              type="button"
              onClick={() => onStartFocus(15)}
              style={{ background: "var(--pill-tile-hover)" }}
              className="px-2 py-1 rounded-[9px] text-[10.5px] font-medium cursor-pointer hover:opacity-90"
            >
              15 min
            </button>
            <button
              type="button"
              onClick={() => onStartFocus(45)}
              style={{
                background: "var(--smooth-accent)",
                color: "var(--smooth-accent-ink)",
              }}
              className="px-2.5 py-1 rounded-[10px] text-[10.5px] font-semibold cursor-pointer"
            >
              ◎ Focus 45
            </button>
          </>
        )}
      </div>

      {/* 4. Smooth Segmented Tabs: Stash | To do | Notifications */}
      <div
        style={{ background: "var(--pill-tile-bg)" }}
        className="grid grid-cols-3 gap-1 p-1 rounded-[13px] text-[11.5px] font-medium"
      >
        {(
          [
            ["stash", `Stash${stash.length > 0 ? ` ${stash.length}` : ""}`],
            ["todo", `To do${pendingTodoCount > 0 ? ` ${pendingTodoCount}` : ""}`],
            ["notifications", `Notifications${notifications.length > 0 ? ` ${notifications.length}` : ""}`],
          ] as const
        ).map(([tab, label]) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            style={
              activeTab === tab
                ? { background: "var(--pill-tile-hover)", color: "var(--pill-text)" }
                : { color: "var(--pill-muted)" }
            }
            className={`py-1.5 rounded-[9px] transition-all cursor-pointer truncate px-1 ${activeTab === tab ? "shadow-sm font-semibold" : ""}`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* 5. Active Tab Content */}
      <div className="min-h-[168px] max-h-[225px] overflow-y-auto flex flex-col gap-1 pr-0.5">
        {activeTab === "stash" && (
          <>
            <div className="flex items-center justify-between px-1 pb-0.5">
              <span style={{ color: "var(--pill-muted)" }} className="text-[10.5px]">
                Drag any item out to another app · Click to copy
              </span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                style={{ color: "var(--smooth-accent)" }}
                className="text-[10.5px] font-semibold cursor-pointer hover:underline"
              >
                + Add
              </button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  handleStashFiles(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>

            {stash.length === 0 ? (
              <div
                style={{ color: "var(--pill-muted)" }}
                className="flex-1 flex flex-col items-center justify-center py-8 text-center text-[11.5px] gap-1"
              >
                <span>Nothing stashed yet</span>
                <span className="text-[10.5px] opacity-75">
                  Take a screenshot, copy/cut a file, or drop items here
                </span>
              </div>
            ) : (
              stash.map((item) => (
                <div
                  key={item.id}
                  onMouseDown={(e) => handleStashMouseDown(e, item)}
                  onClick={() => handleStashClick(item)}
                  title="Drag out to any app or click to copy"
                  className="group px-2.5 py-2 rounded-[12px] hover:bg-[var(--pill-tile-hover)] flex items-center gap-2.5 cursor-grab active:cursor-grabbing transition-colors"
                >
                  {item.previewUrl ? (
                    <img
                      src={item.previewUrl}
                      alt=""
                      draggable={false}
                      className="w-8 h-8 rounded-[8px] object-cover shrink-0 shadow-sm"
                    />
                  ) : (
                    <div
                      style={{ background: "var(--pill-tile-bg)", color: "var(--pill-muted)" }}
                      className="w-8 h-8 rounded-[8px] shrink-0 flex items-center justify-center text-[11px] font-semibold"
                    >
                      {item.kind === "text" ? "Aa" : item.kind === "screenshot" ? "🖼" : "📄"}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[12px] font-medium truncate">{item.name}</span>
                      {item.isCut && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-500/20 text-amber-300 shrink-0">
                          CUT
                        </span>
                      )}
                    </div>
                  </div>

                  <span style={{ color: "var(--pill-muted)" }} className="text-[10.5px] shrink-0">
                    {item.age}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveStashItem(item.id);
                    }}
                    style={{ color: "var(--pill-muted)" }}
                    className="w-5 h-5 rounded-full flex items-center justify-center hover:text-rose-400 cursor-pointer text-[12px]"
                    title="Remove"
                  >
                    ×
                  </button>
                </div>
              ))
            )}

            {previewImg && (
              <div
                onClick={() => setPreviewImg(null)}
                style={{ background: "var(--pill-tile-bg)" }}
                className="mt-1 p-2 rounded-[14px] flex flex-col items-center gap-1 cursor-pointer"
              >
                <img
                  src={previewImg}
                  alt="Screenshot preview"
                  className="max-h-[120px] rounded-[10px] object-contain"
                />
                <span style={{ color: "var(--pill-muted)" }} className="text-[10px]">
                  Click preview to close
                </span>
              </div>
            )}
          </>
        )}

        {activeTab === "todo" && (
          <>
            {todos.length === 0 ? (
              <div style={{ color: "var(--pill-muted)" }} className="py-8 text-center text-[11.5px]">
                No tasks yet — add one below
              </div>
            ) : (
              todos.map((t) => (
                <div
                  key={t.id}
                  className="px-2.5 py-2 rounded-[12px] hover:bg-[var(--pill-tile-hover)] flex items-center gap-2.5"
                >
                  <button
                    type="button"
                    onClick={() => onToggleTodo(t.id)}
                    style={{
                      borderColor: t.done ? "var(--smooth-accent)" : "var(--pill-divider)",
                      background: t.done ? "var(--smooth-accent)" : "transparent",
                      color: "var(--smooth-accent-ink)",
                    }}
                    className="w-4 h-4 rounded-full border flex items-center justify-center text-[10px] font-bold cursor-pointer shrink-0"
                  >
                    {t.done ? "✓" : ""}
                  </button>
                  <span
                    className={`flex-1 text-[12px] truncate ${t.done ? "line-through opacity-50" : ""}`}
                  >
                    {t.text}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveTodo(t.id)}
                    style={{ color: "var(--pill-muted)" }}
                    className="w-5 h-5 rounded-full flex items-center justify-center hover:text-rose-400 cursor-pointer text-[12px]"
                  >
                    ×
                  </button>
                </div>
              ))
            )}
          </>
        )}

        {activeTab === "notifications" && (
          <>
            {notifications.length > 0 && (
              <div className="flex justify-end px-1 pb-0.5">
                <button
                  type="button"
                  onClick={onClearNotifications}
                  style={{ color: "var(--pill-muted)" }}
                  className="text-[10.5px] hover:underline cursor-pointer"
                >
                  Clear all
                </button>
              </div>
            )}
            {notifications.length === 0 ? (
              <div style={{ color: "var(--pill-muted)" }} className="py-8 text-center text-[11.5px]">
                All caught up — no new notifications
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  style={{ background: "var(--pill-tile-bg)" }}
                  className="px-3 py-2 rounded-[12px] flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {n.app && (
                        <span
                          style={{ color: "var(--smooth-accent)" }}
                          className="text-[10px] font-semibold shrink-0"
                        >
                          {n.app}
                        </span>
                      )}
                      <span className="text-[12px] font-semibold truncate">{n.title}</span>
                    </div>
                    {n.body && (
                      <div style={{ color: "var(--pill-muted)" }} className="text-[11px] line-clamp-2">
                        {n.body}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span style={{ color: "var(--pill-muted)" }} className="text-[10px]">
                      {n.age}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDismissNotification(n.id)}
                      style={{ color: "var(--pill-muted)" }}
                      className="w-4 h-4 flex items-center justify-center hover:text-rose-400 cursor-pointer text-[12px]"
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))
            )}
          </>
        )}
      </div>

      {/* 6. Smooth Calendar Week Strip & Quick-Add Bar */}
      <div
        style={{ borderTop: "1px solid var(--pill-divider)" }}
        className="pt-2.5 flex flex-col gap-2"
      >
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[12.5px] font-semibold">{monthYear}</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setWeekOffset((w) => w - 1)}
              style={{ color: "var(--pill-muted)" }}
              className="w-6 h-6 rounded-full hover:bg-[var(--pill-tile-hover)] flex items-center justify-center cursor-pointer"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={() => setWeekOffset((w) => w + 1)}
              style={{ color: "var(--pill-muted)" }}
              className="w-6 h-6 rounded-full hover:bg-[var(--pill-tile-hover)] flex items-center justify-center cursor-pointer"
            >
              ›
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center">
          {weekDays.map((d, idx) => {
            const selected = idx === selectedDayIdx;
            return (
              <button
                key={d.key}
                type="button"
                onClick={() => setSelectedDayIdx(idx)}
                className="flex flex-col items-center gap-1 py-1 rounded-[10px] cursor-pointer hover:bg-[var(--pill-tile-hover)]"
              >
                <span style={{ color: "var(--pill-muted)" }} className="text-[10px]">
                  {d.label}
                </span>
                <span
                  style={
                    selected || d.isToday
                      ? {
                          background: "var(--smooth-accent)",
                          color: "var(--smooth-accent-ink)",
                        }
                      : undefined
                  }
                  className="w-7 h-7 rounded-[9px] flex items-center justify-center text-[12px] font-semibold"
                >
                  {d.dateNum}
                </span>
              </button>
            );
          })}
        </div>

        {selectedEvents.length === 0 ? (
          <div style={{ color: "var(--pill-muted)" }} className="text-[11px] px-1">
            Nothing planned
          </div>
        ) : (
          <div className="flex flex-col gap-1 px-1">
            {selectedEvents.map((ev, i) => (
              <div key={i} className="text-[11.5px] flex items-center justify-between gap-1.5 group">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    style={{ background: "var(--smooth-accent)" }}
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                  />
                  <span className="truncate">{ev}</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDayEvents((prev) => ({
                      ...prev,
                      [selectedDay.key]: (prev[selectedDay.key] ?? []).filter((_, idx) => idx !== i),
                    }))
                  }
                  style={{ color: "var(--pill-muted)" }}
                  className="opacity-0 group-hover:opacity-100 hover:text-rose-400 text-[11px] px-1 cursor-pointer transition-opacity"
                  title="Remove event"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}

        <div
          style={{ background: "var(--pill-tile-bg)" }}
          className="px-3 py-1.5 rounded-[12px] flex items-center gap-2"
        >
          <span style={{ color: "var(--pill-muted)" }} className="text-[13px]">
            +
          </span>
          <input
            type="text"
            value={quickAdd}
            onChange={(e) => setQuickAdd(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleQuickAddSubmit();
            }}
            placeholder={activeTab === "todo" ? "Add a task…" : "Add to today: lunch 13:00"}
            style={{ color: "var(--pill-text)" }}
            className="flex-1 bg-transparent text-[11.5px] outline-none placeholder:opacity-55"
          />
        </div>
      </div>
    </motion.aside>
  );
}
