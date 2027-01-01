import type { BluetoothDevice, ShellAppItem, WifiNetwork } from "../ipc/events";

export const INITIAL_DOCK_APPS: ShellAppItem[] = [
  { id: "explorer", name: "File Explorer", category: "System", bg: "linear-gradient(135deg, #FCD34D, #F59E0B)", glyph: "FE", pinned: true, running: false },
  { id: "edge", name: "Microsoft Edge", category: "Browser", bg: "linear-gradient(135deg, #38BDF8, #2563EB)", glyph: "e", pinned: true, running: false },
  { id: "store", name: "Microsoft Store", category: "System", bg: "linear-gradient(135deg, #818CF8, #4F46E5)", glyph: "St", pinned: true, running: false },
  { id: "photos", name: "Photos", category: "Media", bg: "linear-gradient(135deg, #34D399, #0EA5E9)", glyph: "Ph", pinned: true, running: false },
  { id: "vscode", name: "VS Code", category: "Developer", bg: "linear-gradient(135deg, #38BDF8, #0284C7)", glyph: "</>", pinned: true, running: false },
  { id: "terminal", name: "Terminal", category: "Developer", bg: "linear-gradient(135deg, #334155, #0F172A)", glyph: ">_", pinned: true, running: false },
  { id: "chrome", name: "Chrome", category: "Browser", bg: "linear-gradient(135deg, #F59E0B, #EF4444)", glyph: "Ch", pinned: true, running: false, mostUsed: true },
  { id: "spotify", name: "Spotify", category: "Media", bg: "linear-gradient(135deg, #22C55E, #15803D)", glyph: "♫", pinned: true, running: false, mostUsed: true },
  { id: "calendar", name: "Calendar", category: "Productivity", bg: "#FFFFFF", glyph: "CAL", pinned: true, running: false },
  { id: "settings", name: "Settings", category: "System", bg: "linear-gradient(135deg, #64748B, #334155)", glyph: "⚙", pinned: true, running: false },
];

export const START_PINNED_APPS: ShellAppItem[] = [
  ...INITIAL_DOCK_APPS,
  { id: "mail", name: "Mail", category: "Communication", bg: "linear-gradient(135deg, #60A5FA, #2563EB)", glyph: "✉", pinned: true, mostUsed: true },
  { id: "discord", name: "Discord", category: "Communication", bg: "linear-gradient(135deg, #818CF8, #4F46E5)", glyph: "Di", pinned: true, mostUsed: true },
  { id: "figma", name: "Figma", category: "Design", bg: "linear-gradient(135deg, #F472B6, #9333EA)", glyph: "Fg", pinned: true, mostUsed: true },
  { id: "notion", name: "Notion", category: "Productivity", bg: "linear-gradient(135deg, #27272A, #09090B)", glyph: "N", pinned: true },
  { id: "calculator", name: "Calculator", category: "Utilities", bg: "linear-gradient(135deg, #475569, #1E293B)", glyph: "±", pinned: true },
];

export const ALL_START_APPS: ShellAppItem[] = [
  ...START_PINNED_APPS,
  { id: "aftereffects", name: "Adobe After Effects", category: "Design", bg: "linear-gradient(135deg, #4C1D95, #1E1B4B)", glyph: "Ae", mostUsed: true },
  { id: "audacity", name: "Audacity", category: "Media", bg: "linear-gradient(135deg, #2563EB, #1D4ED8)", glyph: "Au" },
  { id: "blender", name: "Blender", category: "Design", bg: "linear-gradient(135deg, #FB923C, #EA580C)", glyph: "Bl" },
  { id: "clock", name: "Clock", category: "Utilities", bg: "linear-gradient(135deg, #06B6D4, #0284C7)", glyph: "Cl" },
  { id: "git", name: "GitHub Desktop", category: "Developer", bg: "linear-gradient(135deg, #7C3AED, #4C1D95)", glyph: "Gh" },
  { id: "notes", name: "Sticky Notes", category: "Productivity", bg: "linear-gradient(135deg, #FACC15, #EAB308)", glyph: "Sn" },
  { id: "obs", name: "OBS Studio", category: "Media", bg: "linear-gradient(135deg, #3F3F46, #18181B)", glyph: "OB" },
  { id: "onenote", name: "OneNote", category: "Productivity", bg: "linear-gradient(135deg, #A855F7, #6B21A8)", glyph: "On" },
  { id: "powershell", name: "PowerShell", category: "Developer", bg: "linear-gradient(135deg, #2563EB, #1E3A8A)", glyph: "PS" },
  { id: "snipping", name: "Snipping Tool", category: "Utilities", bg: "linear-gradient(135deg, #F43F5E, #BE123C)", glyph: "Sn" },
  { id: "taskmgr", name: "Task Manager", category: "System", bg: "linear-gradient(135deg, #10B981, #047857)", glyph: "TM" },
  { id: "weather", name: "Weather", category: "Utilities", bg: "linear-gradient(135deg, #38BDF8, #0369A1)", glyph: "☀" },
  { id: "xbox", name: "Xbox", category: "Gaming", bg: "linear-gradient(135deg, #22C55E, #166534)", glyph: "Xb" },
].sort((a, b) => a.name.localeCompare(b.name));

export interface RecentFileItem {
  id: string;
  name: string;
  path: string;
  ago: string;
  badgeColor: string;
  ext: string;
}

export const RECENT_FILES: RecentFileItem[] = [
  { id: "r1", name: "Win12_Design_System.fig", path: "Documents > Projects > Win12", ago: "1h ago", badgeColor: "#A855F7", ext: "FIG" },
  { id: "r2", name: "Q4_Product_Roadmap.pptx", path: "OneDrive > Work > Presentations", ago: "2h ago", badgeColor: "#EA580C", ext: "PPT" },
  { id: "r3", name: "Shader_Notes_v3.md", path: "Documents > Win12-Shell", ago: "5h ago", badgeColor: "#2563EB", ext: "MD" },
  { id: "r4", name: "Studio_Wallpaper_4K.png", path: "Pictures > Concept Art", ago: "1d ago", badgeColor: "#10B981", ext: "PNG" },
];

export const INITIAL_WIFI_NETWORKS: WifiNetwork[] = [
  { ssid: "Studio_5G_Fiber", signal: 3, secured: true, connected: true },
  { ssid: "Home_Mesh_6E", signal: 3, secured: true, connected: false },
  { ssid: "Pixel_Hotspot", signal: 2, secured: true, connected: false },
  { ssid: "Guest_Network", signal: 1, secured: false, connected: false },
];

export const INITIAL_BLUETOOTH_DEVICES: BluetoothDevice[] = [
  { id: "bt-1", name: "Sony WH-1000XM5", kind: "headphones", battery: 88, connected: true },
  { id: "bt-2", name: "Pixel Buds Pro 2", kind: "earbuds", battery: 95, connected: false },
  { id: "bt-3", name: "MX Master 3S", kind: "mouse", battery: 72, connected: true },
  { id: "bt-4", name: "Keychron Q1 Pro", kind: "keyboard", battery: 64, connected: false },
];
