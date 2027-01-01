import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { WIN12_SPRING_FLUID, WIN12_SPRING_SNAPPY } from "../../design-system/motion";
import { ChevronRightIcon, ExplorerIcon, SearchIcon } from "../../design-system/icons/Win12Icons";
import {
  FluentDesktopIcon,
  FluentDocumentsIcon,
  FluentDownloadsIcon,
  FluentFileMiniIcon,
  FluentFolderMiniIcon,
  FluentHomeIcon,
  FluentNetworkIcon,
  FluentOneDriveIcon,
  FluentPicturesIcon,
  FluentThisPcIcon,
} from "../../design-system/icons/ExplorerIcons";
import {
  copyOrMoveEntries,
  createCollection,
  createFolder,
  createTag,
  createTextFile,
  deleteCollection,
  deleteToTrash,
  getAllFileTags,
  getKnownFolders,
  listCollections,
  listDirectory,
  listTags,
  openFileDefault,
  renameEntry,
  toggleFileTag,
} from "./explorerApi";
import type {
  CollectionItemRecord,
  ExplorerTab,
  FsEntry,
  KnownFolders,
  TagRecord,
  VirtualCollectionRecord,
} from "./explorerTypes";
import { SplitCompanionPane } from "./SplitCompanionPane";
import {
  compressToZip,
  extractZipArchive,
  launchNativeApp,
  openWithDialog,
} from "../../ipc/commands";

interface FileExplorerWindowProps {
  onClose: () => void;
  onMinimize: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "—";
  const units = ["B", "KB", "MB", "GB"];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

function makeHomeTab(): ExplorerTab {
  return {
    id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: "Home",
    mode: "home",
    path: "",
    history: [""],
    historyIndex: 0,
  };
}

export function FileExplorerWindow({ onClose, onMinimize }: FileExplorerWindowProps) {
  const [maximized, setMaximized] = useState(false);
  const [knownFolders, setKnownFolders] = useState<KnownFolders | null>(null);
  const [tabs, setTabs] = useState<ExplorerTab[]>(() => [makeHomeTab()]);
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0].id);

  const [entries, setEntries] = useState<FsEntry[]>([]);
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [viewStyle, setViewStyle] = useState<"grid" | "list">("grid");
  const [sortBy, setSortBy] = useState<"name" | "modified" | "size">("name");
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const [clipboard, setClipboard] = useState<{ paths: string[]; isCut: boolean } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [fileCtxMenu, setFileCtxMenu] = useState<{ x: number; y: number; entry: FsEntry } | null>(null);

  // Bottom 3-Pill Bar: Tags | Drag and Collect | Search
  const [tagsBarOpen, setTagsBarOpen] = useState(false);
  const [tags, setTags] = useState<TagRecord[]>([]);
  const [fileTagsMap, setFileTagsMap] = useState<Record<string, string[]>>({});
  const [tagPopoverPath, setTagPopoverPath] = useState<string | null>(null);
  const [newTagName, setNewTagName] = useState("");

  const [collectOpen, setCollectOpen] = useState(false);
  const [stagedItems, setStagedItems] = useState<CollectionItemRecord[]>([]);
  const [collections, setCollections] = useState<VirtualCollectionRecord[]>([]);
  const [collectionDraftName, setCollectionDraftName] = useState("");
  const [namingCollection, setNamingCollection] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Module 6: In-Window Split Screen
  const [splitOpen, setSplitOpen] = useState(false);
  const [splitPercent, setSplitPercent] = useState(54);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? tabs[0],
    [tabs, activeTabId]
  );

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((c) => (c === msg ? null : c)), 2200);
  };

  useEffect(() => {
    void (async () => {
      const [folders, loadedTags, loadedFileTags, loadedCols] = await Promise.all([
        getKnownFolders(),
        listTags(),
        getAllFileTags(),
        listCollections(),
      ]);
      setKnownFolders(folders);
      setTags(loadedTags);
      setFileTagsMap(loadedFileTags);
      setCollections(loadedCols);
    })();
  }, []);

  const refreshDirectory = async (path: string) => {
    if (!path) {
      setEntries([]);
      return;
    }
    try {
      const list = await listDirectory(path);
      setEntries(list);
    } catch (err) {
      notify(String(err));
      setEntries([]);
    }
  };

  useEffect(() => {
    setSelectedPaths([]);
    if (activeTab.mode === "folder") {
      void refreshDirectory(activeTab.path);
    } else {
      setEntries([]);
    }
  }, [activeTab.id, activeTab.mode, activeTab.path]);

  const updateActiveTab = (patch: Partial<ExplorerTab>) => {
    setTabs((prev) => prev.map((t) => (t.id === activeTab.id ? { ...t, ...patch } : t)));
  };

  const navigateToFolder = (path: string, title?: string) => {
    const label = title || path.split(/[\\/]/).filter(Boolean).pop() || path;
    const nextHist = activeTab.history.slice(0, activeTab.historyIndex + 1);
    nextHist.push(path);
    updateActiveTab({
      mode: "folder",
      path,
      title: label,
      tagId: undefined,
      collectionId: undefined,
      history: nextHist,
      historyIndex: nextHist.length - 1,
    });
  };

  const navigateHome = () => {
    updateActiveTab({ mode: "home", path: "", title: "Home", tagId: undefined, collectionId: undefined });
  };

  const navigateThisPc = () => {
    updateActiveTab({ mode: "this-pc", path: "", title: "This PC", tagId: undefined, collectionId: undefined });
  };

  const navigateToTag = (tag: TagRecord) => {
    updateActiveTab({
      mode: "tag",
      path: "",
      title: `# ${tag.name}`,
      tagId: tag.id,
      collectionId: undefined,
    });
  };

  const navigateToCollection = (col: VirtualCollectionRecord) => {
    updateActiveTab({
      mode: "collection",
      path: "",
      title: col.name,
      collectionId: col.id,
      tagId: undefined,
    });
  };

  const goBack = () => {
    if (activeTab.historyIndex <= 0) {
      navigateHome();
      return;
    }
    const nextIdx = activeTab.historyIndex - 1;
    const prevPath = activeTab.history[nextIdx];
    if (!prevPath) {
      updateActiveTab({ mode: "home", path: "", title: "Home", historyIndex: nextIdx });
    } else {
      const label = prevPath.split(/[\\/]/).filter(Boolean).pop() || prevPath;
      updateActiveTab({ mode: "folder", path: prevPath, title: label, historyIndex: nextIdx });
    }
  };

  const goForward = () => {
    if (activeTab.historyIndex >= activeTab.history.length - 1) return;
    const nextIdx = activeTab.historyIndex + 1;
    const nextPath = activeTab.history[nextIdx];
    if (nextPath) {
      const label = nextPath.split(/[\\/]/).filter(Boolean).pop() || nextPath;
      updateActiveTab({ mode: "folder", path: nextPath, title: label, historyIndex: nextIdx });
    }
  };

  const addTab = () => {
    const t = makeHomeTab();
    setTabs((prev) => [...prev, t]);
    setActiveTabId(t.id);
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

  const stageFile = (item: CollectionItemRecord) => {
    setStagedItems((prev) =>
      prev.some((x) => x.filePath === item.filePath) ? prev : [...prev, item]
    );
    setCollectOpen(true);
  };

  const handleToggleTag = async (filePath: string, tagId: string) => {
    const added = await toggleFileTag(filePath, tagId);
    setFileTagsMap((prev) => {
      const curr = prev[filePath] ?? [];
      return {
        ...prev,
        [filePath]: added ? [...curr, tagId] : curr.filter((id) => id !== tagId),
      };
    });
  };

  const handleCreateCustomTag = async () => {
    const clean = newTagName.trim();
    if (!clean) return;
    const created = await createTag(clean, "#EC4899");
    setTags((prev) => [...prev, created]);
    setNewTagName("");
    notify(`Created tag "${created.name}"`);
  };

  const handleSaveCollection = async () => {
    const name = collectionDraftName.trim() || `Collection ${collections.length + 1}`;
    if (stagedItems.length === 0) return;
    const created = await createCollection(name, stagedItems);
    setCollections((prev) => [created, ...prev]);
    setCollectionDraftName("");
    setNamingCollection(false);
    notify(`Saved Virtual Collection "${created.name}"`);
  };

  const handleNewFolder = async () => {
    setNewMenuOpen(false);
    if (activeTab.mode !== "folder") {
      notify("Open a folder first to create a new folder");
      return;
    }
    const name = window.prompt("New folder name:", "New Folder");
    if (!name) return;
    await createFolder(activeTab.path, name);
    await refreshDirectory(activeTab.path);
    notify(`Created folder "${name}"`);
  };

  const handleNewTextDoc = async () => {
    setNewMenuOpen(false);
    if (activeTab.mode !== "folder") {
      notify("Open a folder first to create a document");
      return;
    }
    const name = window.prompt("New text file name:", "Notes.txt");
    if (!name) return;
    await createTextFile(activeTab.path, name);
    await refreshDirectory(activeTab.path);
    notify(`Created "${name}"`);
  };

  const handleRenameSelected = async () => {
    if (selectedPaths.length !== 1) return;
    const target = selectedPaths[0];
    const currentName = target.split(/[\\/]/).pop() ?? "";
    const nextName = window.prompt("Rename item:", currentName);
    if (!nextName || nextName === currentName) return;
    await renameEntry(target, nextName);
    if (activeTab.mode === "folder") await refreshDirectory(activeTab.path);
    notify(`Renamed to "${nextName}"`);
  };

  const handleDeleteSelected = async () => {
    if (selectedPaths.length === 0) return;
    await deleteToTrash(selectedPaths);
    if (activeTab.mode === "folder") await refreshDirectory(activeTab.path);
    notify(`Moved ${selectedPaths.length} item(s) to Recycle Bin`);
  };

  const handlePaste = async () => {
    if (!clipboard || activeTab.mode !== "folder") return;
    const n = await copyOrMoveEntries(clipboard.paths, activeTab.path, clipboard.isCut);
    if (clipboard.isCut) setClipboard(null);
    await refreshDirectory(activeTab.path);
    notify(`${clipboard.isCut ? "Moved" : "Copied"} ${n} item(s)`);
  };

  const visibleEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q ? entries.filter((e) => e.name.toLowerCase().includes(q)) : entries;
    return [...filtered].sort((a, b) => {
      if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
      if (sortBy === "size") return b.size - a.size;
      if (sortBy === "modified") return b.modifiedMs - a.modifiedMs;
      return a.name.localeCompare(b.name);
    });
  }, [entries, searchQuery, sortBy]);

  const taggedFilePaths = useMemo(() => {
    if (activeTab.mode !== "tag" || !activeTab.tagId) return [];
    return Object.entries(fileTagsMap)
      .filter(([, ids]) => ids.includes(activeTab.tagId!))
      .map(([path]) => path);
  }, [activeTab.mode, activeTab.tagId, fileTagsMap]);

  const activeCollection = useMemo(
    () => collections.find((c) => c.id === activeTab.collectionId) ?? null,
    [collections, activeTab.collectionId]
  );

  return (
    <motion.div
      drag={!maximized}
      dragMomentum={false}
      dragElastic={0.04}
      initial={{ opacity: 0, scale: 0.94, y: 24 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.94, y: 20 }}
      transition={WIN12_SPRING_FLUID}
      onClick={(e) => {
        e.stopPropagation();
        if (fileCtxMenu) setFileCtxMenu(null);
        setNewMenuOpen(false);
        setTagPopoverPath(null);
      }}
      style={{
        borderRadius: maximized ? 14 : "24px",
        width: maximized ? "calc(100vw - 24px)" : "min(1120px, 92vw)",
        height: maximized ? "calc(100vh - 88px)" : "min(680px, 78vh)",
        top: maximized ? 12 : "8%",
        left: maximized ? 12 : "calc(50% - min(560px, 46vw))",
        background: "var(--pill-tray-bg, rgba(248, 248, 252, 0.88))",
        border: "var(--pill-border, 1px solid rgba(255, 255, 255, 0.62))",
        backdropFilter: "var(--pill-backdrop, blur(32px) saturate(185%))",
        WebkitBackdropFilter: "var(--pill-backdrop, blur(32px) saturate(185%))",
        boxShadow: "var(--pill-tray-shadow, 0 24px 56px rgba(15, 23, 42, 0.22))",
        color: "var(--pill-text, #18181B)",
      }}
      className="fixed z-30 flex flex-col overflow-hidden select-none"
    >
      {/* 1. Integrated Titlebar + Pill Tab Strip */}
      <div
        className="h-[46px] px-3 flex items-center justify-between gap-2 shrink-0 cursor-grab active:cursor-grabbing"
        style={{ borderBottom: "1px solid var(--pill-divider)" }}
      >
        <div className="flex items-center gap-1.5 overflow-x-auto min-w-0" onPointerDown={(e) => e.stopPropagation()}>
          {tabs.map((tab) => {
            const isActive = tab.id === activeTab.id;
            return (
              <div
                key={tab.id}
                onClick={() => setActiveTabId(tab.id)}
                className="h-[32px] px-3 rounded-full flex items-center gap-2 text-[12px] font-medium cursor-pointer shrink-0 transition-colors"
                style={{
                  background: isActive ? "var(--pill-tile-hover)" : "transparent",
                  border: isActive ? "1px solid var(--pill-divider)" : "1px solid transparent",
                }}
              >
                <ExplorerIcon size={15} />
                <span className="max-w-[130px] truncate">{tab.title}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(tab.id);
                  }}
                  className="w-4 h-4 rounded-full flex items-center justify-center text-[10px] opacity-60 hover:opacity-100 hover:bg-[var(--pill-tile-hover)] cursor-pointer"
                >
                  ✕
                </button>
              </div>
            );
          })}
          <button
            type="button"
            onClick={addTab}
            className="w-7 h-7 rounded-full flex items-center justify-center text-[15px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
            title="New Tab"
          >
            +
          </button>
        </div>

        {/* Window Controls */}
        <div className="flex items-center gap-1 shrink-0" onPointerDown={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => void launchNativeApp("explorer")}
            style={{ background: "var(--pill-tile-bg)", color: "var(--pill-muted)" }}
            className="h-7 px-2.5 rounded-[8px] flex items-center gap-1 hover:bg-[var(--pill-tile-hover)] cursor-pointer text-[11px] font-medium mr-1"
            title="Open native Windows 11 File Explorer"
          >
            Classic ↗
          </button>
          <button
            type="button"
            onClick={onMinimize}
            className="w-8 h-7 rounded-[8px] flex items-center justify-center hover:bg-[var(--pill-tile-hover)] cursor-pointer text-[12px]"
            title="Minimize"
          >
            ─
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

      {/* 2. Body: Left Sidebar + Main Explorer Canvas (+ Optional Split Companion Pane) */}
      <div className="flex-1 flex min-h-0">
        {/* Left Navigation Sidebar */}
        <aside
          className="w-[218px] p-3 flex flex-col justify-between shrink-0 overflow-y-auto"
          style={{
            background: "var(--pill-tile-bg)",
            borderRight: "1px solid var(--pill-divider)",
          }}
        >
          <div className="flex flex-col gap-3">
            {/* Top Quick Pills */}
            <div className="flex flex-col gap-1">
              <SidebarRow label="Home" icon={<FluentHomeIcon size={20} />} active={activeTab.mode === "home"} chevron onClick={navigateHome} />
              <SidebarRow
                label="OneDrive"
                icon={<FluentOneDriveIcon size={20} />}
                active={false}
                chevron
                onClick={() => knownFolders && navigateToFolder(knownFolders.documents, "OneDrive")}
              />
            </div>

            {/* Pinned User Folders */}
            <div className="flex flex-col gap-0.5 pt-2" style={{ borderTop: "1px solid var(--pill-divider)" }}>
              <SidebarRow
                label="Desktop"
                icon={<FluentDesktopIcon size={20} />}
                active={activeTab.path === knownFolders?.desktop}
                onClick={() => knownFolders && navigateToFolder(knownFolders.desktop, "Desktop")}
              />
              <SidebarRow
                label="Documents"
                icon={<FluentDocumentsIcon size={20} />}
                active={activeTab.path === knownFolders?.documents}
                onClick={() => knownFolders && navigateToFolder(knownFolders.documents, "Documents")}
              />
              <SidebarRow
                label="Downloads"
                icon={<FluentDownloadsIcon size={20} />}
                active={activeTab.path === knownFolders?.downloads}
                onClick={() => knownFolders && navigateToFolder(knownFolders.downloads, "Downloads")}
              />
              <SidebarRow
                label="Pictures"
                icon={<FluentPicturesIcon size={20} />}
                active={activeTab.path === knownFolders?.pictures}
                onClick={() => knownFolders && navigateToFolder(knownFolders.pictures, "Pictures")}
              />
            </div>

            {/* System Section */}
            <div className="flex flex-col gap-0.5 pt-2" style={{ borderTop: "1px solid var(--pill-divider)" }}>
              <SidebarRow label="This PC" icon={<FluentThisPcIcon size={20} />} active={activeTab.mode === "this-pc"} onClick={navigateThisPc} />
              <SidebarRow label="Network" icon={<FluentNetworkIcon size={20} />} active={false} onClick={() => notify("No remote shares mounted")} />
            </div>
          </div>

          {/* Bottom-Left Pinned Virtual Collections Badge */}
          <div className="pt-3 mt-3" style={{ borderTop: "1px solid var(--pill-divider)" }}>
            <div className="text-[10.5px] font-semibold uppercase tracking-wider px-2 mb-1.5" style={{ color: "var(--pill-muted)" }}>
              Collections ({collections.length})
            </div>
            <div className="flex flex-col gap-1">
              {collections.map((col) => (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => navigateToCollection(col)}
                  className="px-2 py-1.5 rounded-[10px] flex items-center gap-2.5 text-left cursor-pointer hover:bg-[var(--pill-tile-hover)]"
                  style={{
                    background: activeTab.collectionId === col.id ? "var(--accent-soft)" : "transparent",
                  }}
                >
                  {/* Stacked Mini Preview Thumbnails */}
                  <div className="relative w-7 h-7 shrink-0">
                    <span className="absolute top-0 left-0 w-5 h-5 rounded-[5px] bg-gradient-to-br from-pink-500 to-purple-500 opacity-75" />
                    <span className="absolute bottom-0 right-0 w-5 h-5 rounded-[5px] bg-gradient-to-br from-sky-400 to-indigo-500 border border-white/30" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-medium truncate">{col.name}</div>
                    <div className="text-[10px]" style={{ color: "var(--pill-muted)" }}>
                      {col.items.length} items
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Main Explorer Canvas + Optional Split Pane */}
        <div className="flex-1 flex min-w-0 relative">
          <div
            style={{ width: splitOpen ? `${splitPercent}%` : "100%" }}
            className="h-full flex flex-col min-w-0 relative"
          >
            {/* Minimalist Command Toolbar */}
            <div
              className="h-[46px] px-3.5 flex items-center justify-between gap-2 shrink-0"
              style={{ borderBottom: "1px solid var(--pill-divider)" }}
            >
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={goBack} className="w-7 h-7 rounded-lg hover:bg-[var(--pill-tile-hover)] cursor-pointer" title="Back">
                  ←
                </button>
                <button type="button" onClick={goForward} className="w-7 h-7 rounded-lg hover:bg-[var(--pill-tile-hover)] cursor-pointer" title="Forward">
                  →
                </button>

                {/* + New Dropdown */}
                <div className="relative ml-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setNewMenuOpen((v) => !v);
                    }}
                    className="win12-chip !py-1 !px-3 !text-[12px]"
                    style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                  >
                    + New ▾
                  </button>
                  {newMenuOpen && (
                    <div className="win12-glass-strong absolute top-9 left-0 w-[160px] p-1.5 rounded-[12px] flex flex-col gap-0.5 z-40">
                      <button type="button" onClick={() => void handleNewFolder()} className="text-left px-2.5 py-1.5 rounded-lg text-[12px] hover:bg-[var(--pill-tile-hover)] cursor-pointer">
                        📁 New Folder
                      </button>
                      <button type="button" onClick={() => void handleNewTextDoc()} className="text-left px-2.5 py-1.5 rounded-lg text-[12px] hover:bg-[var(--pill-tile-hover)] cursor-pointer">
                        📄 Text Document
                      </button>
                    </div>
                  )}
                </div>

                <div className="h-5 w-[1px] mx-1" style={{ background: "var(--pill-divider)" }} />

                <ToolbarIconBtn label="Copy" disabled={selectedPaths.length === 0} onClick={() => { setClipboard({ paths: selectedPaths, isCut: false }); notify("Copied to clipboard"); }}>
                  ⧉
                </ToolbarIconBtn>
                <ToolbarIconBtn label="Cut" disabled={selectedPaths.length === 0} onClick={() => { setClipboard({ paths: selectedPaths, isCut: true }); notify("Cut to clipboard"); }}>
                  ✂
                </ToolbarIconBtn>
                <ToolbarIconBtn label="Paste" disabled={!clipboard} onClick={() => void handlePaste()}>
                  📋
                </ToolbarIconBtn>
                <ToolbarIconBtn label="Rename" disabled={selectedPaths.length !== 1} onClick={() => void handleRenameSelected()}>
                  ✎
                </ToolbarIconBtn>
                <ToolbarIconBtn label="Delete to Recycle Bin" disabled={selectedPaths.length === 0} onClick={() => void handleDeleteSelected()}>
                  🗑
                </ToolbarIconBtn>
              </div>

              <div className="flex items-center gap-1.5">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as "name" | "modified" | "size")}
                  className="bg-transparent text-[11.5px] px-2 py-1 rounded-lg border border-[var(--pill-divider)] outline-none cursor-pointer"
                >
                  <option value="name" className="text-black">Sort: Name</option>
                  <option value="modified" className="text-black">Sort: Date</option>
                  <option value="size" className="text-black">Sort: Size</option>
                </select>

                <button
                  type="button"
                  onClick={() => setViewStyle((v) => (v === "grid" ? "list" : "grid"))}
                  className="win12-chip !py-1 !px-2.5 !text-[11.5px]"
                >
                  {viewStyle === "grid" ? "⊞ Grid" : "☰ List"}
                </button>

                {/* Module 6: In-Window Split Screen Toggle */}
                <button
                  type="button"
                  onClick={() => setSplitOpen((v) => !v)}
                  className="win12-chip !py-1 !px-2.5 !text-[11.5px]"
                  data-active={splitOpen}
                  title="In-Window Split Screen Multitasking"
                >
                  ◫ Split
                </button>
              </div>
            </div>

            {/* Explorer Content Viewport */}
            <div className="flex-1 overflow-y-auto p-5 pb-28">
              {toast && (
                <div className="mb-3 px-3 py-1.5 rounded-full text-[11.5px] font-medium inline-block" style={{ background: "var(--accent-soft)", color: "var(--smooth-accent)" }}>
                  {toast}
                </div>
              )}

              {/* HOME VIEW */}
              {activeTab.mode === "home" && (
                <div className="flex flex-col gap-6">
                  <div>
                    <h3 className="text-[13px] font-semibold mb-3">Quick Access</h3>
                    <div className="grid grid-cols-4 gap-3">
                      {[
                        { label: "Desktop", path: knownFolders?.desktop, icon: <FluentDesktopIcon size={26} /> },
                        { label: "Documents", path: knownFolders?.documents, icon: <FluentDocumentsIcon size={26} /> },
                        { label: "Downloads", path: knownFolders?.downloads, icon: <FluentDownloadsIcon size={26} /> },
                        { label: "Pictures", path: knownFolders?.pictures, icon: <FluentPicturesIcon size={26} /> },
                      ].map((f) => (
                        <button
                          key={f.label}
                          type="button"
                          onClick={() => f.path && navigateToFolder(f.path, f.label)}
                          style={{
                            borderRadius: "var(--radius-card)",
                            background: "var(--pill-tile-bg)",
                            border: "1px solid var(--pill-divider)",
                          }}
                          className="p-4 flex flex-col items-center gap-2 cursor-pointer transition-transform hover:scale-[1.02]"
                        >
                          <ExplorerIcon size={38} />
                          <span className="text-[12.5px] font-semibold">{f.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-[13px] font-semibold mb-3">Favorites</h3>
                    <div className="grid grid-cols-3 gap-2.5">
                      {[
                        { name: "Win12_Concept_Deck.pptx", sub: "Desktop", ext: "PPTX", color: "#EA580C" },
                        { name: "Neon_Plum_4K.png", sub: "Pictures", ext: "PNG", color: "#E91E8C" },
                        { name: "Architecture_Blueprint.pdf", sub: "Documents", ext: "PDF", color: "#2563EB" },
                      ].map((fav) => (
                        <div
                          key={fav.name}
                          style={{
                            borderRadius: "var(--radius-card)",
                            background: "var(--pill-tile-bg)",
                          }}
                          className="p-3 flex items-center gap-3"
                        >
                          <span style={{ background: fav.color }} className="w-9 h-9 rounded-[10px] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                            {fav.ext}
                          </span>
                          <div className="min-w-0">
                            <div className="text-[12px] font-semibold truncate">{fav.name}</div>
                            <div className="text-[10.5px]" style={{ color: "var(--pill-muted)" }}>{fav.sub}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-[13px] font-semibold mb-3">Recent Files</h3>
                    <div className="grid grid-cols-2 gap-2.5">
                      {[
                        { name: "Shader_Notes.md", path: "Desktop > Win12", ago: "1h ago" },
                        { name: "Iridescent_Pearl_4K.png", path: "Pictures > Scenes", ago: "2h ago" },
                        { name: "Q4_Budget_2026.xlsx", path: "Documents > Finance", ago: "5h ago" },
                        { name: "Hero_Ribbon_Intro.aep", path: "Desktop > Project V", ago: "1d ago" },
                      ].map((r) => (
                        <div
                          key={r.name}
                          style={{
                            borderRadius: "var(--radius-card)",
                            background: "var(--pill-tile-bg)",
                          }}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-[12.5px] font-medium truncate">{r.name}</div>
                            <div className="text-[10.5px] truncate" style={{ color: "var(--pill-muted)" }}>{r.path}</div>
                          </div>
                          <span className="text-[10.5px] shrink-0" style={{ color: "var(--pill-muted)" }}>{r.ago}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* THIS PC VIEW */}
              {activeTab.mode === "this-pc" && (
                <div className="flex flex-col gap-4">
                  <h3 className="text-[13px] font-semibold">Devices and Drives</h3>
                  <div className="grid grid-cols-2 gap-3">
                    {(knownFolders?.drives ?? []).map((drv) => (
                      <button
                        key={drv.path}
                        type="button"
                        onClick={() => navigateToFolder(drv.path, drv.label)}
                        style={{
                          borderRadius: "var(--radius-card)",
                          background: "var(--pill-tile-bg)",
                          border: "1px solid var(--pill-divider)",
                        }}
                        className="p-4 flex items-center gap-3.5 text-left cursor-pointer hover:bg-[var(--pill-tile-hover)]"
                      >
                        <span className="text-2xl">💾</span>
                        <div className="flex-1">
                          <div className="text-[13px] font-semibold">{drv.label}</div>
                          <div className="w-full h-2 rounded-full mt-2 overflow-hidden bg-white/10">
                            <div className="h-full w-[62%] rounded-full" style={{ background: "var(--accent)" }} />
                          </div>
                          <div className="text-[10.5px] mt-1" style={{ color: "var(--pill-muted)" }}>
                            {drv.path}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* FOLDER VIEW */}
              {activeTab.mode === "folder" && (
                <div>
                  <div className="text-[11px] font-mono mb-3 truncate" style={{ color: "var(--pill-muted)" }}>
                    {activeTab.path} · {visibleEntries.length} items
                  </div>

                  {visibleEntries.length === 0 ? (
                    <div className="py-16 text-center text-[12.5px]" style={{ color: "var(--pill-muted)" }}>
                      This folder is empty
                    </div>
                  ) : (
                    <div className={viewStyle === "grid" ? "grid grid-cols-4 gap-2.5" : "flex flex-col gap-1"}>
                      {visibleEntries.map((item) => {
                        const isSelected = selectedPaths.includes(item.path);
                        const itemTags = (fileTagsMap[item.path] ?? [])
                          .map((tid) => tags.find((t) => t.id === tid))
                          .filter(Boolean) as TagRecord[];

                        return (
                          <div
                            key={item.path}
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData(
                                "application/x-win12-file",
                                JSON.stringify({ filePath: item.path, fileName: item.name, isDir: item.isDir })
                              );
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedPaths((prev) =>
                                e.ctrlKey
                                  ? prev.includes(item.path)
                                    ? prev.filter((p) => p !== item.path)
                                    : [...prev, item.path]
                                  : [item.path]
                              );
                            }}
                            onDoubleClick={() => {
                              if (item.isDir) navigateToFolder(item.path, item.name);
                              else void openFileDefault(item.path);
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setSelectedPaths([item.path]);
                              setFileCtxMenu({ x: e.clientX, y: e.clientY, entry: item });
                            }}
                            style={{
                              borderRadius: "var(--radius-card)",
                              background: isSelected ? "var(--accent-soft)" : "var(--pill-tile-bg)",
                              border: isSelected ? "1px solid var(--accent)" : "1px solid transparent",
                            }}
                            className={`group relative cursor-pointer transition-colors hover:bg-[var(--pill-tile-hover)] ${
                              viewStyle === "grid"
                                ? "p-3 flex flex-col items-center gap-2 text-center"
                                : "px-3 py-2 flex items-center gap-3"
                            }`}
                          >
                            {/* Quick Tag & Collect Buttons on Hover */}
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="opacity-0 group-hover:opacity-100 transition-opacity absolute top-1.5 right-1.5 flex items-center gap-1"
                            >
                              <button
                                type="button"
                                onClick={() => setTagPopoverPath((p) => (p === item.path ? null : item.path))}
                                className="w-6 h-6 rounded-full text-[11px] flex items-center justify-center win12-glass-strong cursor-pointer"
                                title="Tag item"
                              >
                                🏷
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  stageFile({ filePath: item.path, fileName: item.name, isDir: item.isDir })
                                }
                                className="w-6 h-6 rounded-full text-[11px] flex items-center justify-center win12-glass-strong cursor-pointer"
                                title="Add to Drag & Collect"
                              >
                                +
                              </button>
                            </div>

                            {item.isDir ? (
                              <ExplorerIcon size={viewStyle === "grid" ? 36 : 22} />
                            ) : (
                              <span
                                className={`${
                                  viewStyle === "grid" ? "w-10 h-10 text-[11px]" : "w-7 h-7 text-[9.5px]"
                                } rounded-[9px] font-bold flex items-center justify-center shrink-0`}
                                style={{ background: "var(--pill-tile-hover)" }}
                              >
                                {item.ext || "FILE"}
                              </span>
                            )}

                            <div className="min-w-0 flex-1 w-full">
                              <div className="text-[12px] font-medium truncate">{item.name}</div>
                              {viewStyle === "list" && (
                                <div className="text-[10.5px]" style={{ color: "var(--pill-muted)" }}>
                                  {formatBytes(item.size)}
                                </div>
                              )}
                            </div>

                            {/* Color-Coded Tag Dots */}
                            {itemTags.length > 0 && (
                              <div className="flex items-center gap-1">
                                {itemTags.map((t) => (
                                  <span
                                    key={t.id}
                                    title={t.name}
                                    style={{ background: t.color }}
                                    className="w-2.5 h-2.5 rounded-full"
                                  />
                                ))}
                              </div>
                            )}

                            {/* Inline Tag Assignment Popover */}
                            {tagPopoverPath === item.path && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="win12-glass-strong absolute top-8 right-1 z-40 p-2 rounded-[12px] w-[150px] flex flex-col gap-1 text-left"
                              >
                                <div className="text-[10px] font-semibold uppercase opacity-65 px-1">
                                  Assign Tags
                                </div>
                                {tags.map((t) => {
                                  const has = (fileTagsMap[item.path] ?? []).includes(t.id);
                                  return (
                                    <button
                                      key={t.id}
                                      type="button"
                                      onClick={() => void handleToggleTag(item.path, t.id)}
                                      className="px-2 py-1 rounded-lg flex items-center gap-2 text-[11.5px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
                                    >
                                      <span style={{ background: t.color }} className="w-2.5 h-2.5 rounded-full" />
                                      <span className="flex-1 truncate">{t.name}</span>
                                      {has && <span>✓</span>}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* CROSS-FOLDER TAG FILTER VIEW */}
              {activeTab.mode === "tag" && (
                <div className="flex flex-col gap-3">
                  <h3 className="text-[14px] font-semibold">
                    All files tagged {activeTab.title} ({taggedFilePaths.length})
                  </h3>
                  {taggedFilePaths.length === 0 ? (
                    <div className="py-12 text-center text-[12.5px]" style={{ color: "var(--pill-muted)" }}>
                      No files have this tag yet. Hover any file in a folder and click 🏷 to tag it.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {taggedFilePaths.map((p) => (
                        <div
                          key={p}
                          onDoubleClick={() => void openFileDefault(p)}
                          style={{ borderRadius: "var(--radius-card)", background: "var(--pill-tile-bg)" }}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-[var(--pill-tile-hover)]"
                        >
                          <div className="min-w-0">
                            <div className="text-[12.5px] font-medium truncate">{p.split(/[\\/]/).pop()}</div>
                            <div className="text-[10.5px] font-mono truncate" style={{ color: "var(--pill-muted)" }}>
                              {p}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => activeTab.tagId && void handleToggleTag(p, activeTab.tagId)}
                            className="text-[11px] px-2 py-0.5 rounded-full hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                          >
                            Remove Tag
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* VIRTUAL COLLECTION VIEW */}
              {activeTab.mode === "collection" && activeCollection && (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-[14px] font-semibold">{activeCollection.name}</h3>
                      <p className="text-[11px]" style={{ color: "var(--pill-muted)" }}>
                        Virtual Collection — grouped across folders without moving or duplicating files on disk
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteCollection(activeCollection.id);
                        setCollections((prev) => prev.filter((c) => c.id !== activeCollection.id));
                        navigateHome();
                      }}
                      className="win12-chip !py-1 !px-3 !text-[11.5px] text-rose-400"
                    >
                      Delete Collection
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {activeCollection.items.map((it) => (
                      <div
                        key={it.filePath}
                        onDoubleClick={() => void openFileDefault(it.filePath)}
                        style={{ borderRadius: "var(--radius-card)", background: "var(--pill-tile-bg)" }}
                        className="p-3 flex items-center gap-3 cursor-pointer hover:bg-[var(--pill-tile-hover)]"
                      >
                        <span>{it.isDir ? <FluentFolderMiniIcon size={20} /> : <FluentFileMiniIcon size={20} />}</span>
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-medium truncate">{it.fileName}</div>
                          <div className="text-[10.5px] font-mono truncate" style={{ color: "var(--pill-muted)" }}>
                            {it.filePath}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 3. FLOATING BOTTOM 3-PILL BAR: Tags | Drag and Collect | Search */}
            <div className="pointer-events-none absolute bottom-4 inset-x-0 flex flex-col items-center gap-2.5 z-30 px-4">
              {/* Slide-Out Color-Coded Tags Bar */}
              <AnimatePresence>
                {tagsBarOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 12, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                    transition={WIN12_SPRING_SNAPPY}
                    className="pointer-events-auto win12-glass-strong px-3 py-2 rounded-full flex items-center gap-1.5 flex-wrap justify-center max-w-[92%]"
                  >
                    {tags.map((tag) => (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => navigateToTag(tag)}
                        className="px-2.5 py-1 rounded-full text-[11.5px] font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--pill-tile-hover)]"
                        style={{
                          background: activeTab.tagId === tag.id ? "var(--pill-tile-hover)" : "transparent",
                        }}
                      >
                        <span style={{ background: tag.color }} className="w-2.5 h-2.5 rounded-full" />
                        <span>{tag.name}</span>
                      </button>
                    ))}
                    <div className="flex items-center gap-1 pl-1.5" style={{ borderLeft: "1px solid var(--pill-divider)" }}>
                      <input
                        type="text"
                        value={newTagName}
                        onChange={(e) => setNewTagName(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && void handleCreateCustomTag()}
                        placeholder="+ Tag"
                        className="w-[62px] bg-transparent outline-none text-[11.5px]"
                      />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Floating "Drag and Collect" Persistent Staging Tray */}
              <AnimatePresence>
                {collectOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 14, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 12, scale: 0.96 }}
                    transition={WIN12_SPRING_SNAPPY}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "copy";
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const raw = e.dataTransfer.getData("application/x-win12-file");
                      if (!raw) return;
                      try {
                        stageFile(JSON.parse(raw) as CollectionItemRecord);
                      } catch {
                        // ignore
                      }
                    }}
                    style={{ borderRadius: "var(--radius-pill)" }}
                    className="pointer-events-auto win12-glass-strong w-[520px] max-w-[94%] p-3 flex flex-col gap-2.5"
                  >
                    {/* Quick Action Bar directly above Staging Tray */}
                    <div className="flex items-center justify-between gap-1.5 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setNamingCollection(true)}
                          disabled={stagedItems.length === 0}
                          className="win12-chip !py-1 !px-2.5 !text-[11px] disabled:opacity-40"
                          style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                        >
                          Create Collection
                        </button>
                        <button
                          type="button"
                          disabled={stagedItems.length === 0}
                          onClick={() => {
                            setClipboard({ paths: stagedItems.map((i) => i.filePath), isCut: false });
                            notify(`Copied ${stagedItems.length} staged item(s)`);
                          }}
                          className="win12-chip !py-1 !px-2.5 !text-[11px] disabled:opacity-40"
                        >
                          Copy
                        </button>
                        <button
                          type="button"
                          disabled={stagedItems.length === 0}
                          onClick={() => notify("Share sheet ready (Phase 5)")}
                          className="win12-chip !py-1 !px-2.5 !text-[11px] disabled:opacity-40"
                        >
                          Share
                        </button>
                        <button
                          type="button"
                          disabled={stagedItems.length === 0}
                          onClick={async () => {
                            await deleteToTrash(stagedItems.map((i) => i.filePath));
                            setStagedItems([]);
                            notify("Moved staged items to Recycle Bin");
                          }}
                          className="win12-chip !py-1 !px-2.5 !text-[11px] text-rose-400 disabled:opacity-40"
                        >
                          Delete
                        </button>
                      </div>
                      {stagedItems.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setStagedItems([])}
                          className="text-[11px] opacity-70 hover:opacity-100 cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    {namingCollection && (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          autoFocus
                          value={collectionDraftName}
                          onChange={(e) => setCollectionDraftName(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && void handleSaveCollection()}
                          placeholder="Name your Virtual Collection…"
                          className="flex-1 px-3 py-1 rounded-full text-[12px] outline-none"
                          style={{ background: "var(--pill-tile-bg)", border: "1px solid var(--pill-divider)" }}
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveCollection()}
                          className="px-3 py-1 rounded-full text-[11.5px] font-semibold cursor-pointer"
                          style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                        >
                          Save
                        </button>
                      </div>
                    )}

                    {/* Staged Items Dropzone */}
                    <div
                      className="min-h-[62px] rounded-[12px] p-2 flex items-center gap-2 overflow-x-auto"
                      style={{
                        background: "var(--pill-tile-bg)",
                        border: "1px dashed var(--pill-divider)",
                      }}
                    >
                      {stagedItems.length === 0 ? (
                        <div className="w-full text-center text-[12px]" style={{ color: "var(--pill-muted)" }}>
                          + Drag and drop items here across folders & tabs
                        </div>
                      ) : (
                        stagedItems.map((it) => (
                          <div
                            key={it.filePath}
                            className="px-2.5 py-1.5 rounded-[9px] flex items-center gap-2 shrink-0 text-[11.5px]"
                            style={{ background: "var(--pill-tile-bg)" }}
                          >
                            <span>{it.isDir ? <FluentFolderMiniIcon size={18} /> : <FluentFileMiniIcon size={18} />}</span>
                            <span className="max-w-[120px] truncate">{it.fileName}</span>
                            <button
                              type="button"
                              onClick={() => setStagedItems((p) => p.filter((x) => x.filePath !== it.filePath))}
                              className="opacity-60 hover:opacity-100 cursor-pointer text-[10px]"
                            >
                              ✕
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Bottom 3-Pill Bar */}
              <div className="pointer-events-auto win12-glass-strong px-2 py-1.5 rounded-full flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTagsBarOpen((v) => !v)}
                  className="win12-chip !py-1.5 !px-3.5 !text-[12px]"
                  data-active={tagsBarOpen || activeTab.mode === "tag"}
                >
                  🏷 Tags
                </button>

                <button
                  type="button"
                  onClick={() => setCollectOpen((v) => !v)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setCollectOpen(true);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const raw = e.dataTransfer.getData("application/x-win12-file");
                    if (raw) {
                      try {
                        stageFile(JSON.parse(raw) as CollectionItemRecord);
                      } catch {
                        // ignore
                      }
                    }
                  }}
                  className="win12-chip !py-1.5 !px-3.5 !text-[12px]"
                  data-active={collectOpen}
                >
                  ✦ Drag and Collect {stagedItems.length > 0 ? `(${stagedItems.length})` : ""}
                </button>

                {searchOpen ? (
                  <div className="flex items-center gap-1.5 px-3 py-1 rounded-full" style={{ background: "var(--pill-tile-bg)" }}>
                    <SearchIcon size={14} />
                    <input
                      type="text"
                      autoFocus
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter files…"
                      className="w-[120px] bg-transparent outline-none text-[12px]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setSearchOpen(false);
                      }}
                      className="text-[11px] opacity-70 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSearchOpen(true)}
                    className="win12-chip !py-1.5 !px-3.5 !text-[12px]"
                  >
                    <SearchIcon size={13} />
                    <span>Search</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Draggable Split Divider + Right Companion Pane */}
          {splitOpen && (
            <>
              <div
                onPointerDown={(e) => {
                  const startX = e.clientX;
                  const startPct = splitPercent;
                  const parentW = e.currentTarget.parentElement?.clientWidth || 900;
                  const onMove = (mv: PointerEvent) => {
                    const deltaPct = ((mv.clientX - startX) / parentW) * 100;
                    setSplitPercent(Math.min(72, Math.max(32, startPct + deltaPct)));
                  };
                  const onUp = () => {
                    window.removeEventListener("pointermove", onMove);
                    window.removeEventListener("pointerup", onUp);
                  };
                  window.addEventListener("pointermove", onMove);
                  window.addEventListener("pointerup", onUp);
                }}
                className="w-1.5 cursor-col-resize hover:bg-[var(--accent)] transition-colors shrink-0"
                title="Drag to resize split panes"
              />
              <div style={{ width: `${100 - splitPercent}%` }} className="h-full min-w-0">
                <SplitCompanionPane
                  knownFolders={knownFolders}
                  onCloseSplit={() => setSplitOpen(false)}
                />
              </div>
            </>
          )}
        </div>
      </div>
    
      {/* Windows 11 File/Folder Right-Click Context Menu */}
      <AnimatePresence>
        {fileCtxMenu && (
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: -4 }}
            transition={WIN12_SPRING_SNAPPY}
            onClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => e.preventDefault()}
            style={{
              left: Math.min(fileCtxMenu.x, Math.max(12, window.innerWidth - 230)),
              top: Math.min(fileCtxMenu.y, Math.max(12, window.innerHeight - 360)),
              background: "var(--pill-tray-bg)",
              border: "1px solid var(--pill-divider)",
            }}
            className="fixed z-50 w-[216px] p-1.5 rounded-[14px] shadow-2xl flex flex-col gap-0.5 text-[12px] select-none"
          >
            <button
              type="button"
              onClick={() => {
                if (fileCtxMenu.entry.isDir) navigateToFolder(fileCtxMenu.entry.path, fileCtxMenu.entry.name);
                else void openFileDefault(fileCtxMenu.entry.path);
                setFileCtxMenu(null);
              }}
              className="text-left px-2.5 py-1.5 rounded-[8px] font-semibold hover:bg-[var(--pill-tile-hover)] cursor-pointer"
            >
              Open
            </button>
            {!fileCtxMenu.entry.isDir && (
              <button
                type="button"
                onClick={() => {
                  void openWithDialog(fileCtxMenu.entry.path);
                  notify(`Open with: ${fileCtxMenu.entry.name}`);
                  setFileCtxMenu(null);
                }}
                className="text-left px-2.5 py-1.5 rounded-[8px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
              >
                Open with…
              </button>
            )}
            <div className="h-[1px] my-0.5" style={{ background: "var(--pill-divider)" }} />
            <button
              type="button"
              onClick={() => {
                setClipboard({ paths: [fileCtxMenu.entry.path], isCut: false });
                notify(`Copied ${fileCtxMenu.entry.name}`);
                setFileCtxMenu(null);
              }}
              className="text-left px-2.5 py-1.5 rounded-[8px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
            >
              Copy
            </button>
            <button
              type="button"
              onClick={() => {
                setClipboard({ paths: [fileCtxMenu.entry.path], isCut: true });
                notify(`Cut ${fileCtxMenu.entry.name}`);
                setFileCtxMenu(null);
              }}
              className="text-left px-2.5 py-1.5 rounded-[8px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
            >
              Cut
            </button>
            {clipboard && activeTab.mode === "folder" && (
              <button
                type="button"
                onClick={() => {
                  void copyOrMoveEntries(clipboard.paths, activeTab.path, clipboard.isCut).then(() => {
                    notify(clipboard.isCut ? "Moved item(s)" : "Pasted item(s)");
                    if (clipboard.isCut) setClipboard(null);
                    void refreshDirectory(activeTab.path);
                  });
                  setFileCtxMenu(null);
                }}
                className="text-left px-2.5 py-1.5 rounded-[8px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
              >
                Paste here
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const nextName = window.prompt("Rename to:", fileCtxMenu.entry.name);
                if (nextName && nextName.trim() && nextName !== fileCtxMenu.entry.name) {
                  void renameEntry(fileCtxMenu.entry.path, nextName.trim()).then(() => {
                    notify(`Renamed to ${nextName.trim()}`);
                    if (activeTab.mode === "folder") void refreshDirectory(activeTab.path);
                  });
                }
                setFileCtxMenu(null);
              }}
              className="text-left px-2.5 py-1.5 rounded-[8px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
            >
              Rename
            </button>
            <div className="h-[1px] my-0.5" style={{ background: "var(--pill-divider)" }} />
            <button
              type="button"
              onClick={() => {
                void compressToZip(fileCtxMenu.entry.path)
                  .then((m) => {
                    notify(m);
                    if (activeTab.mode === "folder") void refreshDirectory(activeTab.path);
                  })
                  .catch((e) => notify(String(e)));
                setFileCtxMenu(null);
              }}
              className="text-left px-2.5 py-1.5 rounded-[8px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
            >
              Compress to ZIP
            </button>
            {fileCtxMenu.entry.name.toLowerCase().endsWith(".zip") && (
              <button
                type="button"
                onClick={() => {
                  void extractZipArchive(fileCtxMenu.entry.path)
                    .then((m) => {
                      notify(m);
                      if (activeTab.mode === "folder") void refreshDirectory(activeTab.path);
                    })
                    .catch((e) => notify(String(e)));
                  setFileCtxMenu(null);
                }}
                className="text-left px-2.5 py-1.5 rounded-[8px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
              >
                Extract All…
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                stageFile({
                  filePath: fileCtxMenu.entry.path,
                  fileName: fileCtxMenu.entry.name,
                  isDir: fileCtxMenu.entry.isDir,
                });
                notify(`Added ${fileCtxMenu.entry.name} to Favorites / Collect`);
                setFileCtxMenu(null);
              }}
              className="text-left px-2.5 py-1.5 rounded-[8px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
            >
              Add to Favorites
            </button>
            <button
              type="button"
              onClick={() => {
                void launchNativeApp("terminal");
                notify("Opened in Terminal");
                setFileCtxMenu(null);
              }}
              className="text-left px-2.5 py-1.5 rounded-[8px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
            >
              Open in Terminal
            </button>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(fileCtxMenu.entry.path);
                notify("Copied path for sharing");
                setFileCtxMenu(null);
              }}
              className="text-left px-2.5 py-1.5 rounded-[8px] hover:bg-[var(--pill-tile-hover)] cursor-pointer"
            >
              Copy path / Share
            </button>
            <div className="h-[1px] my-0.5" style={{ background: "var(--pill-divider)" }} />
            <button
              type="button"
              onClick={() => {
                void deleteToTrash([fileCtxMenu.entry.path]).then(() => {
                  notify(`Moved ${fileCtxMenu.entry.name} to Recycle Bin`);
                  if (activeTab.mode === "folder") void refreshDirectory(activeTab.path);
                });
                setFileCtxMenu(null);
              }}
              className="text-left px-2.5 py-1.5 rounded-[8px] text-rose-400 hover:bg-rose-500/15 cursor-pointer"
            >
              Delete
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function SidebarRow({
  label,
  icon,
  active,
  chevron,
  onClick,
}: {
  label: string;
  icon: React.ReactNode;
  active: boolean;
  chevron?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="px-2.5 py-2 rounded-[10px] flex items-center justify-between text-[12.5px] font-medium cursor-pointer transition-colors hover:bg-[var(--pill-tile-hover)]"
      style={{
        background: active ? "var(--accent-soft)" : "transparent",
      }}
    >
      <span className="flex items-center gap-2.5">
        <span>{icon}</span>
        <span>{label}</span>
      </span>
      {chevron && <ChevronRightIcon size={13} />}
    </button>
  );
}

function ToolbarIconBtn({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={label}
      className="w-7 h-7 rounded-lg flex items-center justify-center text-[13px] hover:bg-[var(--pill-tile-hover)] cursor-pointer disabled:opacity-30 disabled:cursor-default"
    >
      {children}
    </button>
  );
}
