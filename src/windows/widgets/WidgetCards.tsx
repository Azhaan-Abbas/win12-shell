import { useEffect, useState } from "react";
import type { WidgetKind, WidgetSize } from "./widgetTypes";

interface WidgetCardProps {
  kind: WidgetKind;
  size: WidgetSize;
  interactive?: boolean;
}

interface TodoItem {
  id: string;
  text: string;
  category: string;
  done: boolean;
}

interface CalEvent {
  id: string;
  day: number;
  title: string;
  time: string;
  color: string;
}

const DEFAULT_TODOS: TodoItem[] = [
  { id: "t1", text: "Review Win12 shader motion", category: "Design", done: true },
  { id: "t2", text: "Test widget parting physics", category: "Engineering", done: false },
  { id: "t3", text: "Prepare Phase 4 Explorer plan", category: "Product", done: false },
];

const DEFAULT_EVENTS: CalEvent[] = [
  { id: "e1", day: 26, title: "Design System Review", time: "15:00", color: "#38BDF8" },
  { id: "e2", day: 26, title: "Shader Performance Sync", time: "17:30", color: "#F472B6" },
  { id: "e3", day: 27, title: "Sprint Demo", time: "11:00", color: "#34D399" },
  { id: "e4", day: 28, title: "Weekend Architecture Notes", time: "14:00", color: "#FBBF24" },
];

const STOCKS = [
  { ticker: "MSFT", name: "Microsoft", price: "428.60", delta: "+1.46%", up: true },
  { ticker: "NVDA", name: "NVIDIA", price: "141.85", delta: "+2.84%", up: true },
  { ticker: "AAPL", name: "Apple", price: "252.10", delta: "-0.38%", up: false },
  { ticker: "GOOGL", name: "Alphabet", price: "194.40", delta: "+0.92%", up: true },
];

const PHOTO_MEMORIES = [
  { id: "p1", label: "Northern Lights", grad: "linear-gradient(135deg, #0EA5E9, #6366F1, #EC4899)" },
  { id: "p2", label: "Golden Dunes", grad: "linear-gradient(135deg, #F59E0B, #EA580C, #7C2D12)" },
  { id: "p3", label: "Alpine Mist", grad: "linear-gradient(135deg, #34D399, #0F766E, #1E293B)" },
  { id: "p4", label: "Neon Dusk", grad: "linear-gradient(135deg, #A855F7, #EC4899, #1E1B4B)" },
];

export function WidgetCardContent({ kind, size, interactive = true }: WidgetCardProps) {
  switch (kind) {
    case "weather":
      return <WeatherWidget size={size} />;
    case "todo":
      return <TodoWidget size={size} interactive={interactive} />;
    case "calendar":
      return <CalendarWidget size={size} interactive={interactive} />;
    case "photos":
      return <PhotosWidget size={size} interactive={interactive} />;
    case "watchlist":
      return <WatchlistWidget size={size} />;
    case "music":
      return <MusicWidget size={size} interactive={interactive} />;
    case "worldclock":
      return <WorldClockWidget size={size} />;
    case "system":
      return <SystemMonitorWidget size={size} />;
    case "battery":
      return <BatteryRingsWidget size={size} />;
    case "notes":
      return <QuickNoteWidget size={size} interactive={interactive} />;
  }
}

function WeatherWidget({ size }: { size: WidgetSize }) {
  const forecast = [
    { day: "Sat", icon: "⛅", hi: "24°", lo: "13°" },
    { day: "Sun", icon: "☀", hi: "26°", lo: "14°" },
    { day: "Mon", icon: "🌤", hi: "23°", lo: "12°" },
    { day: "Tue", icon: "🌧", hi: "19°", lo: "10°" },
    { day: "Wed", icon: "☀", hi: "25°", lo: "13°" },
  ];

  return (
    <div className="h-full flex flex-col justify-between">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
            Attock
          </div>
          <div className="text-[32px] font-semibold leading-none mt-1 tracking-tight">24°</div>
          <div className="text-[12px] mt-1" style={{ color: "var(--text-secondary)" }}>
            Partly Sunny · Rain 10%
          </div>
        </div>
        <div
          className="w-10 h-10 rounded-2xl flex items-center justify-center text-[20px]"
          style={{ background: "var(--accent-soft)" }}
        >
          ⛅
        </div>
      </div>

      {size !== "S" && (
        <div
          className="grid grid-cols-5 gap-1 pt-2.5 mt-2 text-center"
          style={{ borderTop: "1px solid var(--border-luminous)" }}
        >
          {forecast.map((d) => (
            <div key={d.day} className="flex flex-col items-center gap-0.5">
              <span className="text-[10px]" style={{ color: "var(--text-secondary)" }}>{d.day}</span>
              <span className="text-[13px]">{d.icon}</span>
              <span className="text-[11px] font-semibold">{d.hi}</span>
            </div>
          ))}
        </div>
      )}

      {size === "L" && (
        <div className="mt-3 pt-2.5 flex items-center justify-between text-[11.5px]" style={{ borderTop: "1px solid var(--border-luminous)", color: "var(--text-secondary)" }}>
          <span>Humidity 42% · Wind 9 km/h</span>
          <span className="font-semibold" style={{ color: "var(--accent-bright)" }}>
            See full forecast →
          </span>
        </div>
      )}
    </div>
  );
}

function TodoWidget({ size, interactive }: { size: WidgetSize; interactive: boolean }) {
  const [items, setItems] = useState<TodoItem[]>(() => {
    try {
      const saved = localStorage.getItem("win12-todos");
      return saved ? (JSON.parse(saved) as TodoItem[]) : DEFAULT_TODOS;
    } catch {
      return DEFAULT_TODOS;
    }
  });
  const [draft, setDraft] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem("win12-todos", JSON.stringify(items));
    } catch {
      // ignore storage quota errors
    }
  }, [items]);

  const toggle = (id: string) => {
    if (!interactive) return;
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, done: !it.done } : it)));
  };

  const addTask = () => {
    const t = draft.trim();
    if (!t) return;
    setItems((prev) => [{ id: `t-${Date.now()}`, text: t, category: "My Day", done: false }, ...prev]);
    setDraft("");
  };

  const visibleCount = size === "S" ? 2 : size === "M" ? 3 : 5;

  return (
    <div className="h-full flex flex-col justify-between gap-2">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[13px] font-semibold">My Day</div>
          <div className="text-[10.5px]" style={{ color: "var(--text-secondary)" }}>
            {items.filter((i) => !i.done).length} remaining
          </div>
        </div>
        <span
          className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
          style={{ background: "var(--accent-soft)", color: "var(--accent-bright)" }}
        >
          To Do
        </span>
      </div>

      <div className="flex-1 flex flex-col gap-1.5 overflow-y-auto">
        {items.slice(0, visibleCount).map((item) => (
          <button
            key={item.id}
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => toggle(item.id)}
            className="flex items-center gap-2 text-left px-2 py-1 rounded-[9px] hover:bg-[var(--surface-glass-hover)] cursor-pointer"
          >
            <span
              className="w-4 h-4 rounded-full border flex items-center justify-center text-[10px] shrink-0"
              style={{
                borderColor: item.done ? "var(--accent)" : "var(--border-luminous)",
                background: item.done ? "var(--accent)" : "transparent",
                color: "#fff",
              }}
            >
              {item.done ? "✓" : ""}
            </span>
            <span
              className={`text-[12px] truncate flex-1 ${item.done ? "line-through opacity-55" : ""}`}
            >
              {item.text}
            </span>
          </button>
        ))}
      </div>

      {interactive && size !== "S" && (
        <div
          className="flex items-center gap-1.5 pt-1.5"
          style={{ borderTop: "1px solid var(--border-luminous)" }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addTask()}
            placeholder="+ Add a task"
            className="flex-1 bg-transparent border-none outline-none text-[11.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
          <button
            type="button"
            onClick={addTask}
            className="w-6 h-6 rounded-full text-[13px] font-bold flex items-center justify-center cursor-pointer"
            style={{ background: "var(--accent)", color: "var(--accent-text)" }}
          >
            +
          </button>
        </div>
      )}
    </div>
  );
}

function CalendarWidget({ size, interactive }: { size: WidgetSize; interactive: boolean }) {
  const days = [26, 27, 28, 29];
  const [selectedDay, setSelectedDay] = useState(26);
  const [events, setEvents] = useState<CalEvent[]>(DEFAULT_EVENTS);
  const [newTitle, setNewTitle] = useState("");
  const [adding, setAdding] = useState(false);

  const dayEvents = events.filter((e) => e.day === selectedDay);

  const addEvent = () => {
    const title = newTitle.trim();
    if (!title) return;
    setEvents((prev) => [
      ...prev,
      { id: `e-${Date.now()}`, day: selectedDay, title, time: "16:00", color: "#A855F7" },
    ]);
    setNewTitle("");
    setAdding(false);
  };

  return (
    <div className="h-full flex flex-col justify-between gap-2">
      <div className="flex items-center justify-between">
        <div className="text-[13px] font-semibold">December</div>
        <div className="flex items-center gap-1" onPointerDown={(e) => e.stopPropagation()}>
          {days.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => interactive && setSelectedDay(d)}
              className="w-6 h-6 rounded-full text-[11px] font-semibold cursor-pointer transition-colors"
              style={{
                background: selectedDay === d ? "var(--accent)" : "var(--surface-glass-subtle)",
                color: selectedDay === d ? "var(--accent-text)" : "var(--text-secondary)",
              }}
            >
              {d}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 flex flex-col gap-1.5 overflow-y-auto">
        {dayEvents.length > 0 ? (
          dayEvents.slice(0, size === "L" ? 4 : 2).map((ev) => (
            <div
              key={ev.id}
              className="px-2.5 py-1.5 rounded-[10px] flex items-center gap-2"
              style={{ background: "var(--surface-glass-subtle)" }}
            >
              <span className="w-1 h-6 rounded-full shrink-0" style={{ background: ev.color }} />
              <div className="min-w-0 flex-1">
                <div className="text-[12px] font-medium truncate">{ev.title}</div>
                <div className="text-[10.5px]" style={{ color: "var(--text-secondary)" }}>
                  {ev.time}
                </div>
              </div>
            </div>
          ))
        ) : (
          <div className="text-[11.5px] py-3 text-center" style={{ color: "var(--text-secondary)" }}>
            No events scheduled
          </div>
        )}
      </div>

      {interactive && size === "L" && (
        <div onPointerDown={(e) => e.stopPropagation()}>
          {adding ? (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addEvent()}
                placeholder="Event title…"
                className="flex-1 bg-transparent border-b border-[var(--border-luminous)] outline-none text-[11.5px] py-0.5"
              />
              <button
                type="button"
                onClick={addEvent}
                className="px-2 py-0.5 rounded-full text-[11px] font-medium cursor-pointer"
                style={{ background: "var(--accent)", color: "var(--accent-text)" }}
              >
                Add
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="text-[11.5px] font-medium cursor-pointer hover:opacity-80"
              style={{ color: "var(--accent-bright)" }}
            >
              + New event on Dec {selectedDay}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function PhotosWidget({ size, interactive }: { size: WidgetSize; interactive: boolean }) {
  const [customUrls, setCustomUrls] = useState<string[]>([]);

  const handlePickPhotos = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const urls = Array.from(files).slice(0, 4).map((f) => URL.createObjectURL(f));
    setCustomUrls(urls);
  };

  const count = size === "S" ? 1 : size === "M" ? 2 : 4;

  return (
    <div className="h-full flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[12.5px] font-semibold">On This Day</div>
          <div className="text-[10.5px]" style={{ color: "var(--text-secondary)" }}>
            Memories · 2025
          </div>
        </div>
        {interactive && (
          <label
            onPointerDown={(e) => e.stopPropagation()}
            className="text-[10.5px] font-medium px-2 py-0.5 rounded-full cursor-pointer hover:opacity-85"
            style={{ background: "var(--surface-glass-subtle)", color: "var(--text-secondary)" }}
          >
            Pick Folder
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => handlePickPhotos(e.target.files)}
            />
          </label>
        )}
      </div>

      <div
        className={`flex-1 grid gap-1.5 ${
          count === 1 ? "grid-cols-1" : "grid-cols-2"
        }`}
      >
        {Array.from({ length: count }).map((_, idx) => {
          const custom = customUrls[idx];
          const mem = PHOTO_MEMORIES[idx % PHOTO_MEMORIES.length];
          return (
            <div
              key={mem.id}
              style={{
                background: custom ? `url(${custom}) center/cover` : mem.grad,
              }}
              className="rounded-[10px] relative overflow-hidden flex items-end p-2"
            >
              <span className="text-[10px] font-semibold text-white drop-shadow">
                {custom ? `Photo ${idx + 1}` : mem.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function WatchlistWidget({ size }: { size: WidgetSize }) {
  const visible = size === "S" ? STOCKS.slice(0, 2) : size === "M" ? STOCKS.slice(0, 3) : STOCKS;
  return (
    <div className="h-full flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <div className="text-[13px] font-semibold">Watchlist</div>
        <span className="text-[10.5px]" style={{ color: "var(--text-secondary)" }}>
          Markets Live
        </span>
      </div>

      <div className="flex-1 flex flex-col justify-center gap-1.5">
        {visible.map((s) => (
          <div
            key={s.ticker}
            className="px-2 py-1.5 rounded-[9px] flex items-center justify-between"
            style={{ background: "var(--surface-glass-subtle)" }}
          >
            <div>
              <div className="text-[12px] font-semibold leading-tight">{s.ticker}</div>
              {size !== "S" && (
                <div className="text-[10px]" style={{ color: "var(--text-secondary)" }}>
                  {s.name}
                </div>
              )}
            </div>
            <div className="text-right">
              <div className="text-[12px] font-mono font-semibold">{s.price}</div>
              <div
                className={`text-[10px] font-semibold ${
                  s.up ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {s.delta}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}


const DEMO_TRACKS = [
  { title: "Midnight Glass", artist: "Avdan Synth", grad: "linear-gradient(135deg, #EC4899, #7C3AED, #0F172A)", duration: 214 },
  { title: "Neon Horizon", artist: "Fluent Wave", grad: "linear-gradient(135deg, #06B6D4, #3B82F6, #1E1B4B)", duration: 196 },
  { title: "Velvet Cobalt", artist: "Studio 12", grad: "linear-gradient(135deg, #4F46E5, #1D4ED8, #090A14)", duration: 238 },
];

function MusicWidget({ size, interactive }: { size: WidgetSize; interactive: boolean }) {
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [sec, setSec] = useState(64);
  const track = DEMO_TRACKS[idx];

  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => {
      setSec((s) => (s + 1 >= track.duration ? 0 : s + 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [playing, track.duration]);

  const pct = Math.min(100, (sec / track.duration) * 100);
  const fmt = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;

  return (
    <div className="h-full flex flex-col justify-between gap-2">
      <div className="flex items-center gap-3">
        <div
          style={{ background: track.grad }}
          className="w-12 h-12 rounded-[12px] shrink-0 shadow-md flex items-center justify-center text-white text-[18px]"
        >
          ♫
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold truncate">{track.title}</div>
          <div className="text-[11px] truncate" style={{ color: "var(--text-secondary)" }}>
            {track.artist}
          </div>
          {size !== "S" && (
            <div className="flex items-end gap-[2.5px] h-3 mt-1">
              {[0, 1, 2, 3, 4, 5].map((b) => (
                <span
                  key={b}
                  className={playing ? "animate-pulse" : "opacity-40"}
                  style={{
                    width: "3px",
                    height: playing ? `${5 + ((b * 5) % 8)}px` : "3px",
                    borderRadius: "999px",
                    background: "var(--accent)",
                    animationDelay: `${b * 110}ms`,
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
        <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ background: "var(--surface-glass-subtle)" }}>
          <div style={{ width: `${pct}%`, background: "var(--accent)" }} className="h-full rounded-full transition-all duration-300" />
        </div>
        {size !== "S" && (
          <div className="flex justify-between text-[10px] font-mono" style={{ color: "var(--text-secondary)" }}>
            <span>{fmt(sec)}</span>
            <span>{fmt(track.duration)}</span>
          </div>
        )}
        <div className="flex items-center justify-center gap-3 pt-0.5">
          <button
            type="button"
            onClick={() => interactive && setIdx((i) => (i - 1 + DEMO_TRACKS.length) % DEMO_TRACKS.length)}
            className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-[var(--surface-glass-hover)] cursor-pointer text-[12px]"
          >
            ⏮
          </button>
          <button
            type="button"
            onClick={() => interactive && setPlaying((p) => !p)}
            style={{ background: "var(--accent)", color: "var(--accent-text)" }}
            className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer text-[12px] font-bold shadow"
          >
            {playing ? "❚❚" : "▶"}
          </button>
          <button
            type="button"
            onClick={() => interactive && setIdx((i) => (i + 1) % DEMO_TRACKS.length)}
            className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-[var(--surface-glass-hover)] cursor-pointer text-[12px]"
          >
            ⏭
          </button>
        </div>
      </div>
    </div>
  );
}

function WorldClockWidget({ size }: { size: WidgetSize }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const zones = [
    { city: "Attock", tz: "Asia/Karachi", tag: "PKT" },
    { city: "London", tz: "Europe/London", tag: "GMT" },
    { city: "New York", tz: "America/New_York", tag: "EST" },
    { city: "Tokyo", tz: "Asia/Tokyo", tag: "JST" },
  ];

  const visible = size === "S" ? zones.slice(0, 2) : size === "M" ? zones.slice(0, 3) : zones;

  return (
    <div className="h-full flex flex-col justify-between gap-2">
      <div className="flex items-center justify-between">
        <div className="text-[13px] font-semibold">World Clock</div>
        <span className="text-[10.5px] font-mono" style={{ color: "var(--accent-bright)" }}>
          {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })}
        </span>
      </div>
      <div className="flex-1 flex flex-col justify-center gap-1.5">
        {visible.map((z) => {
          let tStr = "--:--";
          try {
            tStr = now.toLocaleTimeString([], { timeZone: z.tz, hour: "2-digit", minute: "2-digit", hour12: false });
          } catch {
            tStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
          }
          return (
            <div
              key={z.city}
              className="px-2.5 py-1.5 rounded-[10px] flex items-center justify-between"
              style={{ background: "var(--surface-glass-subtle)" }}
            >
              <div>
                <div className="text-[12px] font-semibold leading-tight">{z.city}</div>
                {size !== "S" && (
                  <div className="text-[9.5px]" style={{ color: "var(--text-secondary)" }}>
                    {z.tag}
                  </div>
                )}
              </div>
              <div className="text-[14px] font-mono font-semibold tabular-nums">{tStr}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SystemMonitorWidget({ size }: { size: WidgetSize }) {
  const [stats, setStats] = useState({ cpu: 24, ram: 58, gpu: 31, temp: 52 });
  useEffect(() => {
    const t = window.setInterval(() => {
      setStats((s) => ({
        cpu: Math.max(8, Math.min(88, Math.round(s.cpu + (Math.random() - 0.5) * 8))),
        ram: Math.max(40, Math.min(82, Math.round(s.ram + (Math.random() - 0.5) * 3))),
        gpu: Math.max(10, Math.min(85, Math.round(s.gpu + (Math.random() - 0.5) * 10))),
        temp: Math.max(44, Math.min(72, Math.round(s.temp + (Math.random() - 0.5) * 3))),
      }));
    }, 1800);
    return () => window.clearInterval(t);
  }, []);

  const rows = [
    { label: "CPU", val: stats.cpu, color: "#38BDF8" },
    { label: "RAM", val: stats.ram, color: "#A78BFA" },
    { label: "GPU", val: stats.gpu, color: "#34D399" },
  ];

  return (
    <div className="h-full flex flex-col justify-between gap-2">
      <div className="flex items-center justify-between">
        <div className="text-[13px] font-semibold">System</div>
        <span className="text-[10.5px] font-mono px-2 py-0.5 rounded-full" style={{ background: "var(--surface-glass-subtle)", color: "var(--text-secondary)" }}>
          {stats.temp}°C · 18W
        </span>
      </div>
      <div className="flex-1 flex flex-col justify-center gap-2">
        {rows.slice(0, size === "S" ? 2 : 3).map((r) => (
          <div key={r.label} className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium">{r.label}</span>
              <span className="font-mono font-semibold">{r.val}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ background: "var(--surface-glass-subtle)" }}>
              <div style={{ width: `${r.val}%`, background: r.color }} className="h-full rounded-full transition-all duration-500" />
            </div>
          </div>
        ))}
      </div>
      {size === "L" && (
        <div className="pt-2 flex items-center justify-between text-[11px]" style={{ borderTop: "1px solid var(--border-luminous)", color: "var(--text-secondary)" }}>
          <span>NVMe SSD: 342 GB free</span>
          <span>60 FPS · Ultra</span>
        </div>
      )}
    </div>
  );
}

function BatteryRingsWidget({ size }: { size: WidgetSize }) {
  const devices = [
    { name: "Laptop", pct: 86, color: "#34D399", glyph: "💻" },
    { name: "Sony XM5", pct: 88, color: "#38BDF8", glyph: "🎧" },
    { name: "MX Master", pct: 72, color: "#A78BFA", glyph: "🖱" },
    { name: "Keychron", pct: 64, color: "#FBBF24", glyph: "⌨" },
  ];
  const visible = size === "S" ? devices.slice(0, 2) : devices;
  const r = 18;
  const circ = 2 * Math.PI * r;

  return (
    <div className="h-full flex flex-col justify-between gap-2">
      <div className="flex items-center justify-between">
        <div className="text-[13px] font-semibold">Batteries</div>
        <span className="text-[10.5px]" style={{ color: "var(--text-secondary)" }}>Connected</span>
      </div>
      <div className={`flex-1 grid ${size === "S" ? "grid-cols-2" : "grid-cols-4"} gap-2 items-center`}>
        {visible.map((d) => (
          <div key={d.name} className="flex flex-col items-center gap-1">
            <div className="relative w-12 h-12 flex items-center justify-center">
              <svg width="46" height="46" viewBox="0 0 46 46" className="-rotate-90">
                <circle cx="23" cy="23" r={r} fill="none" stroke="rgba(148,163,184,0.22)" strokeWidth="4" />
                <circle
                  cx="23"
                  cy="23"
                  r={r}
                  fill="none"
                  stroke={d.color}
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={circ}
                  strokeDashoffset={circ * (1 - d.pct / 100)}
                />
              </svg>
              <span className="absolute text-[11px] font-mono font-bold">{d.pct}%</span>
            </div>
            <span className="text-[10px] truncate max-w-full" style={{ color: "var(--text-secondary)" }}>
              {d.name}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function QuickNoteWidget({ size, interactive }: { size: WidgetSize; interactive: boolean }) {
  const [note, setNote] = useState(() => {
    try {
      return localStorage.getItem("win12-quick-note") ?? "Ideas for Win12 desktop:\n• Try Liquid Glass taskbar\n• Test Velvet Cobalt ribbons";
    } catch {
      return "Ideas for Win12 desktop...";
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("win12-quick-note", note);
    } catch {
      // ignore
    }
  }, [note]);

  return (
    <div className="h-full flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <div className="text-[13px] font-semibold">Quick Note</div>
        <span className="w-2.5 h-2.5 rounded-full" style={{ background: "var(--accent)" }} />
      </div>
      <textarea
        value={note}
        readOnly={!interactive}
        onPointerDown={(e) => e.stopPropagation()}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Type a quick note..."
        className={`flex-1 w-full resize-none bg-transparent border-none outline-none text-[12px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] ${size === "S" ? "text-[11px]" : ""}`}
      />
    </div>
  );
}
