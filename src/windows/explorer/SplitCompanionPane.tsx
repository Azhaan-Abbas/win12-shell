import { useState } from "react";
import type { FsEntry, KnownFolders } from "./explorerTypes";
import { listDirectory } from "./explorerApi";
import { ExplorerIcon } from "../../design-system/icons/Win12Icons";

type SplitAppKind = "picker" | "explorer-second" | "notes" | "terminal" | "chat";

interface SplitCompanionPaneProps {
  knownFolders: KnownFolders | null;
  onCloseSplit: () => void;
}

export function SplitCompanionPane({ knownFolders, onCloseSplit }: SplitCompanionPaneProps) {
  const [paneKind, setPaneKind] = useState<SplitAppKind>("picker");
  const [secondPath, setSecondPath] = useState<string>("");
  const [secondEntries, setSecondEntries] = useState<FsEntry[]>([]);
  const [notesText, setNotesText] = useState(
    "Win12 Shell — Split Screen Notes\n\n• Drag files into Drag & Collect across tabs\n• Tag assets with Work / Design / Project\n• Phase 5 adds Win32 two-app SetWinEventHook sync"
  );
  const [termLines, setTermLines] = useState<string[]>([
    "Windows PowerShell 7.5 — Win12 Split Pane",
    "PS C:\\Win12Shell> cargo check --release",
    "Finished `release` profile in 1.42s",
  ]);
  const [termInput, setTermInput] = useState("");
  const [chatMsgs, setChatMsgs] = useState([
    { sender: "Design Team", text: "Uploaded the 4K Iridescent Pearl renders to Pictures.", time: "13:20" },
    { sender: "You", text: "Got them—dragging them into the Win12 Launch Collection now.", time: "13:24" },
  ]);
  const [chatDraft, setChatDraft] = useState("");

  const openSecondFolder = async (path: string) => {
    setSecondPath(path);
    const list = await listDirectory(path);
    setSecondEntries(list);
    setPaneKind("explorer-second");
  };

  return (
    <div
      className="h-full flex flex-col min-w-0"
      style={{
        background: "var(--surface-glass-subtle)",
        borderLeft: "1px solid var(--border-luminous)",
      }}
    >
      {/* Split Pane Header */}
      <div
        className="h-[44px] px-3.5 flex items-center justify-between shrink-0"
        style={{ borderBottom: "1px solid var(--border-luminous)" }}
      >
        <div className="flex items-center gap-2 text-[12px] font-semibold">
          <span>In-Window Split</span>
          {paneKind !== "picker" && (
            <button
              type="button"
              onClick={() => setPaneKind("picker")}
              className="px-2 py-0.5 rounded-full text-[10.5px] cursor-pointer hover:opacity-85"
              style={{ background: "var(--surface-glass-hover)", color: "var(--text-secondary)" }}
            >
              Switch App
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onCloseSplit}
          className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-[var(--surface-glass-hover)] cursor-pointer text-[12px]"
          title="Close Split Screen"
        >
          ✕
        </button>
      </div>

      {/* Picker or Active Companion Pane */}
      <div className="flex-1 overflow-y-auto p-4">
        {paneKind === "picker" && (
          <div className="h-full flex flex-col justify-center gap-4">
            <div className="text-center">
              <div className="text-[14px] font-semibold">Choose a window to pair side-by-side</div>
              <div className="text-[11.5px] mt-1" style={{ color: "var(--text-secondary)" }}>
                Both panes share one outer frame and synchronized divider
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {[
                {
                  id: "explorer-second" as const,
                  title: "Dual-Pane Explorer",
                  sub: "Browse Pictures or Documents",
                  icon: <ExplorerIcon size={24} />,
                  onClick: () =>
                    void openSecondFolder(knownFolders?.pictures || knownFolders?.documents || ""),
                },
                {
                  id: "notes" as const,
                  title: "Quick Notes",
                  sub: "Side-by-side scratchpad",
                  icon: <span className="text-lg">📝</span>,
                  onClick: () => setPaneKind("notes"),
                },
                {
                  id: "terminal" as const,
                  title: "Terminal",
                  sub: "PowerShell companion",
                  icon: <span className="font-mono text-sm font-bold">&gt;_</span>,
                  onClick: () => setPaneKind("terminal"),
                },
                {
                  id: "chat" as const,
                  title: "Team Chat",
                  sub: "Live discussion pane",
                  icon: <span className="text-lg">💬</span>,
                  onClick: () => setPaneKind("chat"),
                },
              ].map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={card.onClick}
                  style={{
                    borderRadius: "var(--radius-card)",
                    background: "var(--surface-glass)",
                    border: "1px solid var(--border-luminous)",
                  }}
                  className="p-3.5 flex flex-col items-start gap-2 text-left cursor-pointer transition-transform hover:scale-[1.02]"
                >
                  <div
                    className="w-9 h-9 rounded-[10px] flex items-center justify-center"
                    style={{ background: "var(--surface-glass-subtle)" }}
                  >
                    {card.icon}
                  </div>
                  <div>
                    <div className="text-[12.5px] font-semibold">{card.title}</div>
                    <div className="text-[10.5px]" style={{ color: "var(--text-secondary)" }}>
                      {card.sub}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {paneKind === "explorer-second" && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { label: "Desktop", p: knownFolders?.desktop },
                { label: "Documents", p: knownFolders?.documents },
                { label: "Downloads", p: knownFolders?.downloads },
                { label: "Pictures", p: knownFolders?.pictures },
              ].map(
                (f) =>
                  f.p && (
                    <button
                      key={f.label}
                      type="button"
                      onClick={() => void openSecondFolder(f.p!)}
                      className="win12-chip !py-1 !px-2.5 !text-[11px]"
                      data-active={secondPath === f.p}
                    >
                      {f.label}
                    </button>
                  )
              )}
            </div>
            <div className="text-[11px] font-mono truncate opacity-70 px-1">{secondPath}</div>
            <div className="flex flex-col gap-1 mt-1">
              {secondEntries.map((item) => (
                <div
                  key={item.path}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(
                      "application/x-win12-file",
                      JSON.stringify({ filePath: item.path, fileName: item.name, isDir: item.isDir })
                    );
                  }}
                  onDoubleClick={() => item.isDir && void openSecondFolder(item.path)}
                  className="px-2.5 py-2 rounded-[10px] flex items-center gap-2.5 cursor-pointer hover:bg-[var(--surface-glass-hover)]"
                >
                  <span>{item.isDir ? "📁" : "📄"}</span>
                  <span className="text-[12px] truncate flex-1">{item.name}</span>
                  <span className="text-[10px] opacity-60">{item.ext || "DIR"}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {paneKind === "notes" && (
          <textarea
            value={notesText}
            onChange={(e) => setNotesText(e.target.value)}
            className="w-full h-full min-h-[360px] bg-transparent border-none outline-none resize-none text-[12.5px] leading-relaxed text-[var(--text-primary)]"
          />
        )}

        {paneKind === "terminal" && (
          <div className="h-full flex flex-col font-mono text-[11.5px] gap-2">
            <div className="flex-1 flex flex-col gap-1 overflow-y-auto">
              {termLines.map((line, i) => (
                <div key={i} className="opacity-90 whitespace-pre-wrap">
                  {line}
                </div>
              ))}
            </div>
            <div className="flex items-center gap-1.5 pt-2" style={{ borderTop: "1px solid var(--border-luminous)" }}>
              <span style={{ color: "var(--accent-bright)" }}>&gt;</span>
              <input
                type="text"
                value={termInput}
                onChange={(e) => setTermInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && termInput.trim()) {
                    const cmd = termInput.trim();
                    setTermLines((prev) => [...prev, `PS C:\\Win12Shell> ${cmd}`, `Executed '${cmd}' (Phase 4 preview)`]);
                    setTermInput("");
                  }
                }}
                placeholder="Type a command…"
                className="flex-1 bg-transparent border-none outline-none text-[var(--text-primary)]"
              />
            </div>
          </div>
        )}

        {paneKind === "chat" && (
          <div className="h-full flex flex-col gap-3">
            <div className="flex-1 flex flex-col gap-2 overflow-y-auto">
              {chatMsgs.map((m, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-[12px]"
                  style={{
                    background: m.sender === "You" ? "var(--accent-soft)" : "var(--surface-glass)",
                  }}
                >
                  <div className="flex items-center justify-between text-[10.5px] opacity-75 mb-0.5">
                    <span className="font-semibold">{m.sender}</span>
                    <span>{m.time}</span>
                  </div>
                  <div className="text-[12px]">{m.text}</div>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && chatDraft.trim()) {
                    setChatMsgs((p) => [...p, { sender: "You", text: chatDraft.trim(), time: "Now" }]);
                    setChatDraft("");
                  }
                }}
                placeholder="Reply in split pane…"
                className="flex-1 px-3 py-1.5 rounded-full text-[12px] outline-none"
                style={{ background: "var(--surface-glass)", border: "1px solid var(--border-luminous)" }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
