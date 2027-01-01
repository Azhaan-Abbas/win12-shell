export interface FsEntry {
  name: string;
  path: string;
  isDir: boolean;
  size: number;
  ext: string;
  modifiedMs: number;
}

export interface DriveInfo {
  label: string;
  path: string;
}

export interface KnownFolders {
  home: string;
  desktop: string;
  documents: string;
  downloads: string;
  pictures: string;
  drives: DriveInfo[];
}

export interface TagRecord {
  id: string;
  name: string;
  color: string;
}

export interface CollectionItemRecord {
  filePath: string;
  fileName: string;
  isDir: boolean;
}

export interface VirtualCollectionRecord {
  id: string;
  name: string;
  items: CollectionItemRecord[];
}

export type ExplorerViewMode = "home" | "folder" | "tag" | "collection" | "this-pc";

export interface ExplorerTab {
  id: string;
  title: string;
  mode: ExplorerViewMode;
  path: string;
  tagId?: string;
  collectionId?: string;
  history: string[];
  historyIndex: number;
}
