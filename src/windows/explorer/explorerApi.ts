import { invoke } from "@tauri-apps/api/core";
import type {
  CollectionItemRecord,
  FsEntry,
  KnownFolders,
  TagRecord,
  VirtualCollectionRecord,
} from "./explorerTypes";

function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

// Browser preview fallback mock filesystem so `npm run dev` stays 100% interactive
const MOCK_FOLDERS: KnownFolders = {
  home: "C:\\Users\\Demo",
  desktop: "C:\\Users\\Demo\\Desktop",
  documents: "C:\\Users\\Demo\\Documents",
  downloads: "C:\\Users\\Demo\\Downloads",
  pictures: "C:\\Users\\Demo\\Pictures",
  drives: [
    { label: "Local Disk (C:)", path: "C:\\" },
    { label: "Projects (D:)", path: "D:\\" },
  ],
};

const now = Date.now();
const MOCK_FS: Record<string, FsEntry[]> = {
  "C:\\Users\\Demo\\Desktop": [
    { name: "Win12_Concept_Deck.pptx", path: "C:\\Users\\Demo\\Desktop\\Win12_Concept_Deck.pptx", isDir: false, size: 8420100, ext: "PPTX", modifiedMs: now - 3600_000 },
    { name: "Project V", path: "C:\\Users\\Demo\\Desktop\\Project V", isDir: true, size: 0, ext: "", modifiedMs: now - 7200_000 },
    { name: "Shader_Notes.md", path: "C:\\Users\\Demo\\Desktop\\Shader_Notes.md", isDir: false, size: 14200, ext: "MD", modifiedMs: now - 14400_000 },
  ],
  "C:\\Users\\Demo\\Desktop\\Project V": [
    { name: "Hero_Ribbon_Intro.aep", path: "C:\\Users\\Demo\\Desktop\\Project V\\Hero_Ribbon_Intro.aep", isDir: false, size: 42100400, ext: "AEP", modifiedMs: now - 5400_000 },
    { name: "Specs_Final.docx", path: "C:\\Users\\Demo\\Desktop\\Project V\\Specs_Final.docx", isDir: false, size: 284100, ext: "DOCX", modifiedMs: now - 9000_000 },
  ],
  "C:\\Users\\Demo\\Documents": [
    { name: "Q4_Budget_2026.xlsx", path: "C:\\Users\\Demo\\Documents\\Q4_Budget_2026.xlsx", isDir: false, size: 192400, ext: "XLSX", modifiedMs: now - 18000_000 },
    { name: "Architecture_Blueprint.pdf", path: "C:\\Users\\Demo\\Documents\\Architecture_Blueprint.pdf", isDir: false, size: 3250000, ext: "PDF", modifiedMs: now - 86400_000 },
    { name: "Design Tokens", path: "C:\\Users\\Demo\\Documents\\Design Tokens", isDir: true, size: 0, ext: "", modifiedMs: now - 172800_000 },
  ],
  "C:\\Users\\Demo\\Downloads": [
    { name: "win12-shell-setup.msi", path: "C:\\Users\\Demo\\Downloads\\win12-shell-setup.msi", isDir: false, size: 14800000, ext: "MSI", modifiedMs: now - 4200_000 },
    { name: "SegoeUIVariable.zip", path: "C:\\Users\\Demo\\Downloads\\SegoeUIVariable.zip", isDir: false, size: 6420000, ext: "ZIP", modifiedMs: now - 43200_000 },
  ],
  "C:\\Users\\Demo\\Pictures": [
    { name: "Neon_Plum_4K.png", path: "C:\\Users\\Demo\\Pictures\\Neon_Plum_4K.png", isDir: false, size: 6120000, ext: "PNG", modifiedMs: now - 2100_000 },
    { name: "Iridescent_Pearl_4K.png", path: "C:\\Users\\Demo\\Pictures\\Iridescent_Pearl_4K.png", isDir: false, size: 5840000, ext: "PNG", modifiedMs: now - 6400_000 },
    { name: "Warm_Ceramic_4K.png", path: "C:\\Users\\Demo\\Pictures\\Warm_Ceramic_4K.png", isDir: false, size: 5420000, ext: "PNG", modifiedMs: now - 11000_000 },
  ],
};

const DEFAULT_TAGS: TagRecord[] = [
  { id: "work", name: "Work", color: "#FB7185" },
  { id: "important", name: "Important", color: "#E91E8C" },
  { id: "project", name: "Project", color: "#F59E0B" },
  { id: "design", name: "Design", color: "#A855F7" },
  { id: "family", name: "Family", color: "#14B8A6" },
  { id: "trips", name: "Trips", color: "#EF4444" },
  { id: "finance", name: "Finance", color: "#38BDF8" },
];

export async function getKnownFolders(): Promise<KnownFolders> {
  if (isTauri()) return invoke<KnownFolders>("get_known_folders");
  return MOCK_FOLDERS;
}

export async function listDirectory(path: string): Promise<FsEntry[]> {
  if (isTauri()) return invoke<FsEntry[]>("list_directory", { path });
  return MOCK_FS[path] ? [...MOCK_FS[path]] : [];
}

export async function createFolder(parent: string, name: string): Promise<FsEntry> {
  if (isTauri()) return invoke<FsEntry>("create_folder", { parent, name });
  const entry: FsEntry = {
    name,
    path: `${parent}\\${name}`,
    isDir: true,
    size: 0,
    ext: "",
    modifiedMs: Date.now(),
  };
  MOCK_FS[parent] = [entry, ...(MOCK_FS[parent] ?? [])];
  MOCK_FS[entry.path] = [];
  return entry;
}

export async function createTextFile(parent: string, name: string): Promise<FsEntry> {
  if (isTauri()) return invoke<FsEntry>("create_text_file", { parent, name });
  const entry: FsEntry = {
    name,
    path: `${parent}\\${name}`,
    isDir: false,
    size: 0,
    ext: "TXT",
    modifiedMs: Date.now(),
  };
  MOCK_FS[parent] = [...(MOCK_FS[parent] ?? []), entry];
  return entry;
}

export async function renameEntry(oldPath: string, newName: string): Promise<string> {
  if (isTauri()) return invoke<string>("rename_entry", { oldPath, newName });
  for (const dir of Object.keys(MOCK_FS)) {
    const idx = MOCK_FS[dir].findIndex((e) => e.path === oldPath);
    if (idx !== -1) {
      const nextPath = `${dir}\\${newName}`;
      MOCK_FS[dir][idx] = { ...MOCK_FS[dir][idx], name: newName, path: nextPath };
      return nextPath;
    }
  }
  return oldPath;
}

export async function deleteToTrash(paths: string[]): Promise<void> {
  if (isTauri()) return invoke<void>("delete_to_trash", { paths });
  const set = new Set(paths);
  for (const dir of Object.keys(MOCK_FS)) {
    MOCK_FS[dir] = MOCK_FS[dir].filter((e) => !set.has(e.path));
  }
}

export async function copyOrMoveEntries(sources: string[], destDir: string, isCut: boolean): Promise<number> {
  if (isTauri()) return invoke<number>("copy_or_move_entries", { sources, destDir, isCut });
  return sources.length;
}

export async function openFileDefault(path: string): Promise<void> {
  if (isTauri()) return invoke<void>("open_file_default", { path });
}

export async function listTags(): Promise<TagRecord[]> {
  if (isTauri()) return invoke<TagRecord[]>("list_tags");
  try {
    const raw = localStorage.getItem("win12-tags");
    return raw ? (JSON.parse(raw) as TagRecord[]) : DEFAULT_TAGS;
  } catch {
    return DEFAULT_TAGS;
  }
}

export async function createTag(name: string, color: string): Promise<TagRecord> {
  if (isTauri()) return invoke<TagRecord>("create_tag", { name, color });
  const existing = await listTags();
  const next: TagRecord = { id: `tag-${Date.now()}`, name, color };
  localStorage.setItem("win12-tags", JSON.stringify([...existing, next]));
  return next;
}

export async function getAllFileTags(): Promise<Record<string, string[]>> {
  if (isTauri()) return invoke<Record<string, string[]>>("get_all_file_tags");
  try {
    const raw = localStorage.getItem("win12-file-tags");
    return raw
      ? (JSON.parse(raw) as Record<string, string[]>)
      : {
          "C:\\Users\\Demo\\Desktop\\Win12_Concept_Deck.pptx": ["work", "important"],
          "C:\\Users\\Demo\\Pictures\\Neon_Plum_4K.png": ["design", "project"],
          "C:\\Users\\Demo\\Documents\\Q4_Budget_2026.xlsx": ["finance"],
        };
  } catch {
    return {};
  }
}

export async function toggleFileTag(filePath: string, tagId: string): Promise<boolean> {
  if (isTauri()) return invoke<boolean>("toggle_file_tag", { filePath, tagId });
  const map = await getAllFileTags();
  const list = map[filePath] ?? [];
  const exists = list.includes(tagId);
  map[filePath] = exists ? list.filter((t) => t !== tagId) : [...list, tagId];
  localStorage.setItem("win12-file-tags", JSON.stringify(map));
  return !exists;
}

export async function listCollections(): Promise<VirtualCollectionRecord[]> {
  if (isTauri()) return invoke<VirtualCollectionRecord[]>("list_collections");
  try {
    const raw = localStorage.getItem("win12-collections");
    return raw
      ? (JSON.parse(raw) as VirtualCollectionRecord[])
      : [
          {
            id: "col-launch",
            name: "Win12 Launch Kit",
            items: [
              { filePath: "C:\\Users\\Demo\\Pictures\\Neon_Plum_4K.png", fileName: "Neon_Plum_4K.png", isDir: false },
              { filePath: "C:\\Users\\Demo\\Desktop\\Win12_Concept_Deck.pptx", fileName: "Win12_Concept_Deck.pptx", isDir: false },
            ],
          },
        ];
  } catch {
    return [];
  }
}

export async function createCollection(
  name: string,
  items: CollectionItemRecord[]
): Promise<VirtualCollectionRecord> {
  if (isTauri()) return invoke<VirtualCollectionRecord>("create_collection", { name, items });
  const existing = await listCollections();
  const next: VirtualCollectionRecord = { id: `col-${Date.now()}`, name, items };
  localStorage.setItem("win12-collections", JSON.stringify([next, ...existing]));
  return next;
}

export async function deleteCollection(id: string): Promise<void> {
  if (isTauri()) return invoke<void>("delete_collection", { id });
  const existing = await listCollections();
  localStorage.setItem("win12-collections", JSON.stringify(existing.filter((c) => c.id !== id)));
}
