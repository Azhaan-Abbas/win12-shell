import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { WIN12_SPRING_FLUID, WIN12_SPRING_SNAPPY } from "../../design-system/motion";
import { ALL_START_APPS, RECENT_FILES, START_PINNED_APPS } from "../../store/shellData";
import {
  ChevronRightIcon,
  SearchIcon,
  Win11AppIcon,
} from "../../design-system/icons/Win12Icons";
import type { ShellAppItem } from "../../ipc/events";
import {
  isTauriRuntime,
  launchAppAction,
  runPowerAction,
  searchWindowsSystem,
  type SystemSearchHit,
} from "../../ipc/commands";

interface StartMenuProps {
  username?: string;
  autoFocusSearch?: boolean;
  showRecent?: boolean;
  gridCols?: 4 | 5 | 6;
  showAllApps?: boolean;
  onLaunchApp: (appName: string) => void;
  onPinToTaskbar?: (appName: string) => void;
  onFlashBanner?: (msg: string) => void;
  onClose: () => void;
}

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export function StartMenu({
  username = "Azhaan",
  autoFocusSearch = false,
  showRecent = true,
  gridCols = 5,
  showAllApps = true,
  onLaunchApp,
  onPinToTaskbar,
  onFlashBanner,
  onClose,
}: StartMenuProps) {
  const [query, setQuery] = useState("");
  const [systemHits, setSystemHits] = useState<SystemSearchHit[]>([]);
  const [selectedHit, setSelectedHit] = useState<SystemSearchHit | null>(null);
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => START_PINNED_APPS.map((a) => a.id));
  const [powerOpen, setPowerOpen] = useState(false);

  const searchRef = useRef<HTMLInputElement | null>(null);
  const letterRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (autoFocusSearch) {
      searchRef.current?.focus();
    }
  }, [autoFocusSearch]);

  // Real Windows 11 system-wide search (Recycle Bin, Control Panel, Start Menu .lnk apps, user files)
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSystemHits([]);
      setSelectedHit(null);
      return;
    }
    const timer = window.setTimeout(() => {
      void searchWindowsSystem(trimmed).then((hits) => {
        setSystemHits(hits);
        setSelectedHit(hits[0] ?? null);
      });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [query]);

  const pinnedApps = useMemo(
    () => ALL_START_APPS.filter((a) => pinnedIds.includes(a.id)).slice(0, gridCols * 3),
    [pinnedIds, gridCols]
  );

  const mostUsedApps = useMemo(() => ALL_START_APPS.filter((a) => a.mostUsed).slice(0, 5), []);

  const filteredApps = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ALL_START_APPS;
    return ALL_START_APPS.filter(
      (a) => a.name.toLowerCase().includes(q) || (a.category ?? "").toLowerCase().includes(q)
    );
  }, [query]);

  const groupedByLetter = useMemo(() => {
    const map = new Map<string, ShellAppItem[]>();
    for (const app of filteredApps) {
      const letter = app.name[0].toUpperCase();
      const list = map.get(letter) ?? [];
      list.push(app);
      map.set(letter, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [filteredApps]);

  const availableLetters = useMemo(() => new Set(groupedByLetter.map(([l]) => l)), [groupedByLetter]);

  const runSearchAction = (hit: SystemSearchHit, action: "open" | "run_admin" | "open_location" | "uninstall") => {
    if (action === "open" && hit.name === "File Explorer") {
      onLaunchApp("File Explorer");
      onClose();
      return;
    }
    void launchAppAction(hit.target, action)
      .then((msg) => onFlashBanner?.(msg))
      .catch((e) => onFlashBanner?.(String(e)));
    if (action === "open" || action === "run_admin") onClose();
  };

  const handlePower = (action: "lock" | "sleep" | "restart" | "shutdown") => {
    setPowerOpen(false);
    if (isTauriRuntime()) {
      void runPowerAction(action)
        .then((msg) => msg && onFlashBanner?.(msg))
        .catch((e) => onFlashBanner?.(String(e)));
    } else {
      onFlashBanner?.(`Power: ${action} (native Windows 11 in .EXE)`);
    }
    if (action === "lock" || action === "sleep") onClose();
  };

  const gridClass =
    gridCols === 4 ? "grid-cols-4" : gridCols === 6 ? "grid-cols-6" : "grid-cols-5";

  return (
    <motion.section
      initial={{ opacity: 0, y: 20, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 14, scale: 0.96 }}
      transition={WIN12_SPRING_FLUID}
      onClick={() => powerOpen && setPowerOpen(false)}
      style={{
        borderRadius: "24px",
        background: "var(--pill-tray-bg, rgba(248, 248, 252, 0.86))",
        border: "var(--pill-border, 1px solid rgba(255, 255, 255, 0.62))",
        backdropFilter: "var(--pill-backdrop, blur(32px) saturate(185%))",
        WebkitBackdropFilter: "var(--pill-backdrop, blur(32px) saturate(185%))",
        boxShadow: "var(--pill-tray-shadow, 0 24px 56px rgba(15, 23, 42, 0.22))",
        color: "var(--pill-text, #18181B)",
      }}
      className="fixed bottom-[86px] left-1/2 -translate-x-1/2 w-[800px] max-w-[94vw] h-[556px] z-40 flex flex-col overflow-hidden select-none"
    >
      {/* Dual-Column Body */}
      <div className="flex-1 flex min-h-0">
        {/* Left Column: Pinned Grid + Recent Files (or Search Action Preview when searching) */}
        <div className={`${showAllApps ? "w-[55%]" : "w-full"} p-5 flex flex-col gap-5 overflow-y-auto`}>
          {query.trim() && selectedHit ? (
            <div className="flex flex-col gap-3 flex-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--pill-muted)" }}>
                Best Match Actions
              </div>
              <div
                style={{ background: "var(--pill-tile-bg)", border: "1px solid var(--pill-divider)" }}
                className="p-4 rounded-[16px] flex flex-col gap-3"
              >
                <div className="flex items-center gap-3">
                  <div
                    style={{ background: "var(--smooth-accent-soft)", color: "var(--smooth-accent)" }}
                    className="w-11 h-11 rounded-[12px] flex items-center justify-center text-[18px] font-bold shrink-0"
                  >
                    {selectedHit.kind === "system" ? "⚙" : selectedHit.kind === "folder" ? "📁" : "⚡"}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[15px] font-semibold truncate">{selectedHit.name}</div>
                    <div className="text-[11.5px] truncate" style={{ color: "var(--pill-muted)" }}>
                      {selectedHit.subtitle}
                    </div>
                  </div>
                </div>

                <div className="h-[1px]" style={{ background: "var(--pill-divider)" }} />

                {/* Windows 11 Search Actions */}
                <div className="flex flex-col gap-1 text-[12.5px]">
                  <button
                    type="button"
                    onClick={() => runSearchAction(selectedHit, "open")}
                    className="w-full text-left px-3 py-2 rounded-[10px] hover:bg-[var(--pill-tile-hover)] font-medium cursor-pointer"
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    onClick={() => runSearchAction(selectedHit, "run_admin")}
                    className="w-full text-left px-3 py-2 rounded-[10px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
                  >
                    Run as administrator
                  </button>
                  <button
                    type="button"
                    onClick={() => runSearchAction(selectedHit, "open_location")}
                    className="w-full text-left px-3 py-2 rounded-[10px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
                  >
                    Open file location
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const matched = ALL_START_APPS.find(
                        (a) => a.name.toLowerCase() === selectedHit.name.toLowerCase()
                      );
                      if (matched && !pinnedIds.includes(matched.id)) {
                        setPinnedIds((p) => [matched.id, ...p]);
                      }
                      onFlashBanner?.(`Pinned ${selectedHit.name} to Start`);
                    }}
                    className="w-full text-left px-3 py-2 rounded-[10px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
                  >
                    Pin to Start
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onPinToTaskbar?.(selectedHit.name);
                      onFlashBanner?.(`Pinned ${selectedHit.name} to Taskbar`);
                    }}
                    className="w-full text-left px-3 py-2 rounded-[10px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
                  >
                    Pin to Taskbar
                  </button>
                  <button
                    type="button"
                    onClick={() => runSearchAction(selectedHit, "uninstall")}
                    className="w-full text-left px-3 py-2 rounded-[10px] text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                  >
                    Uninstall
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-[13px] font-semibold tracking-tight">Pinned</h2>
                  <span className="text-[11px]" style={{ color: "var(--pill-muted)" }}>
                    {gridCols} × 3 Grid
                  </span>
                </div>

                <div className={`grid ${gridClass} gap-1.5`}>
                  {pinnedApps.map((app) => (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => {
                        onLaunchApp(app.name);
                        onClose();
                      }}
                      className="p-2 rounded-[11px] flex flex-col items-center gap-1.5 cursor-pointer transition-colors hover:bg-[var(--pill-tile-hover)]"
                    >
                      <Win11AppIcon app={app} size={28} />
                      <span className="text-[11px] leading-tight text-center truncate w-full">
                        {app.name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {showRecent && (
                <div className="flex-1 flex flex-col">
                  <div className="flex items-center justify-between mb-2">
                    <button
                      type="button"
                      className="flex items-center gap-1 text-[13px] font-semibold cursor-pointer hover:opacity-80"
                    >
                      <span>Recent</span>
                      <ChevronRightIcon size={14} />
                    </button>
                  </div>

                  <div className="flex flex-col gap-1">
                    {RECENT_FILES.map((file) => (
                      <button
                        key={file.id}
                        type="button"
                        onClick={() => {
                          onLaunchApp(file.name);
                          onClose();
                        }}
                        className="px-2.5 py-2 rounded-[10px] flex items-center gap-3 text-left cursor-pointer transition-colors hover:bg-[var(--pill-tile-hover)]"
                      >
                        <span
                          style={{ background: file.badgeColor }}
                          className="w-8 h-8 rounded-[9px] text-white text-[10px] font-bold flex items-center justify-center shrink-0"
                        >
                          {file.ext}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-[12.5px] font-medium truncate">{file.name}</div>
                          <div className="text-[11px] truncate" style={{ color: "var(--pill-muted)" }}>
                            {file.path}
                          </div>
                        </div>
                        <span className="text-[11px] shrink-0" style={{ color: "var(--pill-muted)" }}>
                          {file.ago}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Right Column: Real Windows Search + All Apps */}
        {showAllApps && (
          <div
            className="w-[45%] p-5 pr-2 flex flex-col min-h-0"
            style={{
              background: "var(--pill-tile-bg)",
              borderLeft: "1px solid var(--pill-divider)",
            }}
          >
            <div className="pr-3">
              <h2 className="text-[13px] font-semibold mb-2.5">
                {query.trim() ? "Windows Search" : "All Apps"}
              </h2>
              <div
                className="h-[36px] px-3 rounded-full flex items-center gap-2 mb-3"
                style={{
                  background: "var(--pill-tile-bg)",
                  border: "1px solid var(--pill-divider)",
                }}
              >
                <SearchIcon size={15} />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && selectedHit) {
                      runSearchAction(selectedHit, "open");
                    }
                  }}
                  placeholder="Search apps, Recycle Bin, files…"
                  className="bg-transparent border-none outline-none text-[12.5px] flex-1 text-[var(--pill-text)] placeholder:text-[var(--pill-muted)]"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    className="text-[11px] px-1.5 opacity-70 hover:opacity-100 cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 flex min-h-0">
              <div className="flex-1 overflow-y-auto pr-2 flex flex-col gap-3">
                {/* Real Windows System Search Results */}
                {query.trim() && systemHits.length > 0 && (
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider mb-1.5 px-2" style={{ color: "var(--smooth-accent)" }}>
                      Windows & Files
                    </div>
                    <div className="flex flex-col gap-0.5">
                      {systemHits.map((hit) => {
                        const isSel = selectedHit?.id === hit.id;
                        return (
                          <button
                            key={hit.id}
                            type="button"
                            onMouseEnter={() => setSelectedHit(hit)}
                            onClick={() => runSearchAction(hit, "open")}
                            style={
                              isSel
                                ? { background: "var(--smooth-accent-soft)", borderColor: "var(--smooth-accent)" }
                                : undefined
                            }
                            className="px-2.5 py-2 rounded-[10px] border border-transparent flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[var(--pill-tile-hover)]"
                          >
                            <div className="min-w-0">
                              <div className="text-[12.5px] font-medium truncate">{hit.name}</div>
                              <div className="text-[10.5px] truncate" style={{ color: "var(--pill-muted)" }}>
                                {hit.subtitle}
                              </div>
                            </div>
                            <ChevronRightIcon size={12} />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {!query && (
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider mb-1.5 px-2" style={{ color: "var(--pill-muted)" }}>
                      Most Used
                    </div>
                    <div className="flex flex-col gap-0.5">
                      {mostUsedApps.map((app) => (
                        <button
                          key={`most-${app.id}`}
                          type="button"
                          onClick={() => {
                            onLaunchApp(app.name);
                            onClose();
                          }}
                          className="px-2 py-1.5 rounded-[9px] flex items-center gap-2.5 text-left cursor-pointer hover:bg-[var(--pill-tile-hover)]"
                        >
                          <Win11AppIcon app={app} size={22} />
                          <span className="text-[12.5px] font-medium truncate">{app.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {groupedByLetter.map(([letter, list]) => (
                  <div
                    key={letter}
                    ref={(el) => {
                      letterRefs.current[letter] = el;
                    }}
                  >
                    <div
                      className="text-[11.5px] font-bold px-2 mb-1"
                      style={{ color: "var(--smooth-accent)" }}
                    >
                      {letter}
                    </div>
                    <div className="flex flex-col gap-0.5">
                      {list.map((app) => (
                        <button
                          key={app.id}
                          type="button"
                          onClick={() => {
                            onLaunchApp(app.name);
                            onClose();
                          }}
                          className="px-2 py-1.5 rounded-[9px] flex items-center gap-2.5 text-left cursor-pointer hover:bg-[var(--pill-tile-hover)]"
                        >
                          <Win11AppIcon app={app} size={20} />
                          <span className="text-[12.5px] truncate">{app.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}

                {groupedByLetter.length === 0 && systemHits.length === 0 && (
                  <div className="text-[12px] text-center py-8" style={{ color: "var(--pill-muted)" }}>
                    No apps or files matching "{query}"
                  </div>
                )}
              </div>

              {!query && (
                <div className="w-[20px] flex flex-col items-center justify-center gap-[1px] select-none">
                  {ALPHABET.map((letter) => {
                    const enabled = availableLetters.has(letter);
                    return (
                      <button
                        key={letter}
                        type="button"
                        disabled={!enabled}
                        onClick={() =>
                          letterRefs.current[letter]?.scrollIntoView({ behavior: "smooth", block: "start" })
                        }
                        className="text-[9.5px] leading-[13px] font-semibold w-full text-center rounded cursor-pointer disabled:opacity-25 disabled:cursor-default hover:text-[var(--smooth-accent)]"
                        style={{ color: enabled ? "var(--pill-muted)" : "var(--pill-muted)" }}
                      >
                        {letter}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer Bar: User Profile + Crisp SVG Settings / Lock / Power Popover */}
      <div
        className="h-[52px] px-5 flex items-center justify-between shrink-0 relative"
        style={{
          background: "var(--pill-tile-bg)",
          borderTop: "1px solid var(--pill-divider)",
        }}
      >
        <div className="flex items-center gap-2.5">
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center text-[12px] font-bold text-white shadow-sm"
            style={{ background: "linear-gradient(135deg, var(--smooth-accent), #6366F1)" }}
          >
            {username.slice(0, 2).toUpperCase()}
          </div>
          <span className="text-[13px] font-semibold">{username}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              onLaunchApp("Settings");
              onClose();
            }}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--pill-tile-hover)] cursor-pointer"
            title="Settings"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.66 0-1.25.4-1.51 1Z" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => handlePower("lock")}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--pill-tile-hover)] cursor-pointer"
            title="Lock"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <rect x="5" y="11" width="14" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPowerOpen((v) => !v);
            }}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--pill-tile-hover)] cursor-pointer"
            title="Power"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
              <path d="M12 3v8" />
              <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
            </svg>
          </button>
        </div>

        <AnimatePresence>
          {powerOpen && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.94 }}
              transition={WIN12_SPRING_SNAPPY}
              onClick={(e) => e.stopPropagation()}
              style={{
                background: "var(--pill-tray-bg)",
                border: "1px solid var(--pill-divider)",
              }}
              className="absolute bottom-[58px] right-4 w-[166px] p-1.5 rounded-[14px] shadow-2xl flex flex-col gap-0.5 z-50"
            >
              <button
                type="button"
                onClick={() => handlePower("sleep")}
                className="text-left px-3 py-1.5 rounded-[9px] text-[12px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
              >
                Sleep (Wake-Safe)
              </button>
              <button
                type="button"
                onClick={() => handlePower("lock")}
                className="text-left px-3 py-1.5 rounded-[9px] text-[12px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
              >
                Lock PC
              </button>
              <button
                type="button"
                onClick={() => handlePower("restart")}
                className="text-left px-3 py-1.5 rounded-[9px] text-[12px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
              >
                Restart
              </button>
              <button
                type="button"
                onClick={() => handlePower("shutdown")}
                className="text-left px-3 py-1.5 rounded-[9px] text-[12px] text-rose-400 hover:bg-rose-500/15 cursor-pointer"
              >
                Shut down
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.section>
  );
}
