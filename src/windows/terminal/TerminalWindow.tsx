import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { WIN12_SPRING_FLUID } from "../../design-system/motion";
import {
  isTauriRuntime,
  launchNativeApp,
  runTerminalCommand,
  syncWindowsTerminalTheme,
} from "../../ipc/commands";

interface TerminalWindowProps {
  username?: string;
  isDarkTheme?: boolean;
  onFlashBanner?: (msg: string) => void;
  onClose: () => void;
}

interface TerminalLine {
  id: string;
  kind: "banner" | "prompt" | "stdout" | "stderr";
  text: string;
}

interface TerminalTab {
  id: string;
  shell: "cmd" | "powershell";
  title: string;
  cwd: string;
  lines: TerminalLine[];
  history: string[];
  historyIdx: number;
}

function createInitialTab(shell: "cmd" | "powershell", username: string): TerminalTab {
  const defaultCwd = `C:\\Users\\${username}`;
  const banner =
    shell === "cmd"
      ? `Microsoft Windows [Version 10.0.26100.Win12]\n(c) Microsoft Corporation. All rights reserved.`
      : `Windows PowerShell\nCopyright (C) Microsoft Corporation. All rights reserved.\nFrosted Win12 Shell Terminal ready.`;
  return {
    id: `term-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    shell,
    title: shell === "cmd" ? "Command Prompt" : "PowerShell",
    cwd: defaultCwd,
    lines: [{ id: "banner-0", kind: "banner", text: banner }],
    history: [],
    historyIdx: -1,
  };
}

export function TerminalWindow({
  username = "Azhaan",
  isDarkTheme = false,
  onFlashBanner,
  onClose,
}: TerminalWindowProps) {
  const [maximized, setMaximized] = useState(false);
  const [tabs, setTabs] = useState<TerminalTab[]>(() => [createInitialTab("cmd", username)]);
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0].id);
  const [input, setInput] = useState("");
  const [running, setRunning] = useState(false);
  const [syncingWt, setSyncingWt] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [activeTab.lines.length, activeTab.id]);

  useEffect(() => {
    inputRef.current?.focus();
  }, [activeTab.id]);

  const updateTab = (id: string, fn: (tab: TerminalTab) => TerminalTab) => {
    setTabs((prev) => prev.map((t) => (t.id === id ? fn(t) : t)));
  };

  const addTab = (shell: "cmd" | "powershell") => {
    const next = createInitialTab(shell, username);
    setTabs((prev) => [...prev, next]);
    setActiveTabId(next.id);
    setInput("");
  };

  const closeTab = (id: string) => {
    if (tabs.length === 1) {
      onClose();
      return;
    }
    const remaining = tabs.filter((t) => t.id !== id);
    setTabs(remaining);
    if (activeTabId === id) {
      setActiveTabId(remaining[remaining.length - 1].id);
    }
  };

  const promptPrefix =
    activeTab.shell === "cmd" ? `${activeTab.cwd}>` : `PS ${activeTab.cwd}>`;

  const handleRun = async () => {
    const cmd = input.trim();
    const tabId = activeTab.id;
    const prefix = promptPrefix;
    setInput("");

    if (!cmd) {
      updateTab(tabId, (t) => ({
        ...t,
        lines: [...t.lines, { id: `p-${Date.now()}`, kind: "prompt", text: prefix }],
      }));
      return;
    }

    const low = cmd.toLowerCase();
    if (low === "cls" || low === "clear") {
      updateTab(tabId, (t) => ({
        ...t,
        lines: [],
        history: [cmd, ...t.history.slice(0, 49)],
        historyIdx: -1,
      }));
      return;
    }
    if (low === "exit") {
      closeTab(tabId);
      return;
    }

    updateTab(tabId, (t) => ({
      ...t,
      lines: [
        ...t.lines,
        { id: `p-${Date.now()}`, kind: "prompt", text: `${prefix} ${cmd}` },
      ],
      history: [cmd, ...t.history.slice(0, 49)],
      historyIdx: -1,
    }));

    setRunning(true);
    try {
      const res = await runTerminalCommand(activeTab.shell, cmd, activeTab.cwd);
      updateTab(tabId, (t) => {
        const nextLines = [...t.lines];
        if (res.stdout.trim().length > 0) {
          nextLines.push({
            id: `out-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            kind: "stdout",
            text: res.stdout.replace(/\r\n/g, "\n").trimEnd(),
          });
        }
        if (res.stderr.trim().length > 0) {
          nextLines.push({
            id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            kind: "stderr",
            text: res.stderr.replace(/\r\n/g, "\n").trimEnd(),
          });
        }
        return {
          ...t,
          cwd: res.cwd || t.cwd,
          lines: nextLines,
        };
      });
    } catch (err) {
      updateTab(tabId, (t) => ({
        ...t,
        lines: [
          ...t.lines,
          { id: `err-${Date.now()}`, kind: "stderr", text: String(err) },
        ],
      }));
    } finally {
      setRunning(false);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  };

  const handleSyncWt = async () => {
    setSyncingWt(true);
    try {
      const msg = await syncWindowsTerminalTheme(isDarkTheme);
      onFlashBanner?.(msg);
    } catch (err) {
      onFlashBanner?.(String(err));
    } finally {
      setSyncingWt(false);
    }
  };

  return (
    <motion.div
      drag={!maximized}
      dragMomentum={false}
      dragElastic={0.04}
      initial={{ opacity: 0, scale: 0.94, y: 20 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.94, y: 16 }}
      transition={WIN12_SPRING_FLUID}
      onClick={(e) => {
        e.stopPropagation();
        inputRef.current?.focus();
      }}
      style={{
        borderRadius: maximized ? 14 : "22px",
        width: maximized ? "calc(100vw - 24px)" : "min(860px, 92vw)",
        height: maximized ? "calc(100vh - 88px)" : "min(520px, 74vh)",
        top: maximized ? 12 : "11%",
        left: maximized ? 12 : "calc(50% - min(430px, 46vw))",
        background: isDarkTheme
          ? "rgba(18, 16, 26, 0.72)"
          : "rgba(248, 248, 252, 0.74)",
        border: isDarkTheme
          ? "1px solid rgba(255, 255, 255, 0.16)"
          : "1px solid rgba(255, 255, 255, 0.65)",
        backdropFilter: "blur(36px) saturate(190%)",
        WebkitBackdropFilter: "blur(36px) saturate(190%)",
        boxShadow: isDarkTheme
          ? "0 28px 70px rgba(0, 0, 0, 0.56), inset 0 1px 0 rgba(255, 255, 255, 0.14)"
          : "0 24px 60px rgba(15, 23, 42, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.90)",
        color: isDarkTheme ? "#F4F4F5" : "#18181B",
      }}
      className="fixed z-40 flex flex-col overflow-hidden select-none"
    >
      {/* Frosted Titlebar + Tabs */}
      <div
        className="h-[44px] px-3 flex items-center justify-between gap-2 shrink-0 cursor-grab active:cursor-grabbing"
        style={{
          background: isDarkTheme ? "rgba(255, 255, 255, 0.04)" : "rgba(255, 255, 255, 0.42)",
          borderBottom: "1px solid var(--pill-divider)",
        }}
      >
        <div className="flex items-center gap-1.5 overflow-x-auto min-w-0" onPointerDown={(e) => e.stopPropagation()}>
          {tabs.map((tab) => {
            const active = tab.id === activeTab.id;
            return (
              <div
                key={tab.id}
                onClick={() => setActiveTabId(tab.id)}
                style={{
                  background: active ? "var(--pill-tile-hover)" : "transparent",
                  border: active ? "1px solid var(--pill-divider)" : "1px solid transparent",
                }}
                className="h-[30px] px-3 rounded-full flex items-center gap-2 text-[11.5px] font-medium cursor-pointer shrink-0 transition-colors"
              >
                <span className="font-mono text-[11px]" style={{ color: "var(--smooth-accent)" }}>
                  {tab.shell === "cmd" ? ">_" : "PS"}
                </span>
                <span className="max-w-[125px] truncate">{tab.title}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(tab.id);
                  }}
                  className="w-4 h-4 rounded-full flex items-center justify-center text-[10px] opacity-60 hover:opacity-100 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            );
          })}
          <button
            type="button"
            onClick={() => addTab("cmd")}
            className="h-7 px-2 rounded-full flex items-center justify-center text-[11px] font-medium hover:bg-[var(--pill-tile-hover)] cursor-pointer"
            title="New Command Prompt tab"
          >
            + CMD
          </button>
          <button
            type="button"
            onClick={() => addTab("powershell")}
            className="h-7 px-2 rounded-full flex items-center justify-center text-[11px] font-medium hover:bg-[var(--pill-tile-hover)] cursor-pointer"
            title="New PowerShell tab"
          >
            + PS
          </button>
        </div>

        {/* Right Controls: Sync WT Theme + Native WT + Window Controls */}
        <div className="flex items-center gap-1 shrink-0" onPointerDown={(e) => e.stopPropagation()}>
          <button
            type="button"
            disabled={syncingWt}
            onClick={() => void handleSyncWt()}
            style={{ background: "var(--pill-tile-bg)", color: "var(--pill-muted)" }}
            className="h-7 px-2.5 rounded-[8px] text-[10.5px] font-medium hover:bg-[var(--pill-tile-hover)] cursor-pointer disabled:opacity-50"
            title="Apply frosted acrylic glass theme to native Windows Terminal (with automatic backup)"
          >
            {syncingWt ? "Syncing…" : "Sync WT Glass"}
          </button>
          <button
            type="button"
            onClick={() => {
              if (isTauriRuntime()) void launchNativeApp("terminal");
              else onFlashBanner?.("Opening native Windows Terminal (wt.exe)");
            }}
            style={{ background: "var(--pill-tile-bg)", color: "var(--pill-muted)" }}
            className="h-7 px-2.5 rounded-[8px] text-[10.5px] font-medium hover:bg-[var(--pill-tile-hover)] cursor-pointer mr-1"
            title="Open native Windows Terminal (wt.exe)"
          >
            WT ↗
          </button>
          <button
            type="button"
            onClick={() => setMaximized((m) => !m)}
            className="w-8 h-7 rounded-[8px] flex items-center justify-center hover:bg-[var(--pill-tile-hover)] cursor-pointer text-[12px]"
            title="Maximize"
          >
            {maximized ? "❐" : "□"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-7 rounded-[8px] flex items-center justify-center hover:bg-rose-500 hover:text-white cursor-pointer text-[12px]"
            title="Close"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Frosted Transparent Terminal Viewport */}
      <div
        ref={scrollRef}
        onPointerDown={(e) => e.stopPropagation()}
        className="flex-1 overflow-y-auto p-4 font-mono text-[13px] leading-[1.55] select-text cursor-text"
      >
        {activeTab.lines.map((line) => (
          <pre
            key={line.id}
            className={`whitespace-pre-wrap break-words font-mono m-0 mb-1 ${
              line.kind === "stderr"
                ? "text-rose-400"
                : line.kind === "banner"
                ? "opacity-75 mb-3"
                : line.kind === "prompt"
                ? "font-semibold"
                : ""
            }`}
          >
            {line.text}
          </pre>
        ))}

        {/* Active Prompt Input */}
        <div className="flex items-center gap-1.5 mt-1">
          <span className="font-semibold shrink-0" style={{ color: "var(--smooth-accent)" }}>
            {promptPrefix}
          </span>
          <input
            ref={inputRef}
            type="text"
            value={input}
            disabled={running}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void handleRun();
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                if (activeTab.history.length > 0) {
                  const nextIdx = Math.min(activeTab.history.length - 1, activeTab.historyIdx + 1);
                  setInput(activeTab.history[nextIdx]);
                  updateTab(activeTab.id, (t) => ({ ...t, historyIdx: nextIdx }));
                }
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                if (activeTab.historyIdx > 0) {
                  const nextIdx = activeTab.historyIdx - 1;
                  setInput(activeTab.history[nextIdx]);
                  updateTab(activeTab.id, (t) => ({ ...t, historyIdx: nextIdx }));
                } else {
                  setInput("");
                  updateTab(activeTab.id, (t) => ({ ...t, historyIdx: -1 }));
                }
              }
            }}
            spellCheck={false}
            autoComplete="off"
            placeholder={running ? "Running…" : ""}
            style={{ color: "inherit" }}
            className="flex-1 bg-transparent border-none outline-none font-mono text-[13px]"
          />
        </div>
      </div>
    </motion.div>
  );
}
