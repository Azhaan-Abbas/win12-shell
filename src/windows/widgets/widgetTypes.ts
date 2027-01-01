export type WidgetKind =
  | "weather"
  | "calendar"
  | "todo"
  | "photos"
  | "watchlist"
  | "music"
  | "worldclock"
  | "system"
  | "notes"
  | "battery";

export type WidgetSize = "S" | "M" | "L";

export interface PlacedWidget {
  instanceId: string;
  kind: WidgetKind;
  size: WidgetSize;
  /** Top-left pixel position on desktop */
  x: number;
  y: number;
}

export interface WidgetDimensions {
  width: number;
  height: number;
}

export const WIDGET_SIZE_MAP: Record<WidgetSize, WidgetDimensions> = {
  S: { width: 176, height: 176 },
  M: { width: 320, height: 176 },
  L: { width: 340, height: 300 },
};

export interface WidgetCatalogEntry {
  kind: WidgetKind;
  title: string;
  subtitle: string;
  defaultSize: WidgetSize;
}

export const WIDGET_CATALOG: WidgetCatalogEntry[] = [
  { kind: "weather", title: "Weather", subtitle: "Live forecast & precipitation", defaultSize: "M" },
  { kind: "music", title: "Now Playing", subtitle: "Media controls & visualizer", defaultSize: "M" },
  { kind: "worldclock", title: "World Clock", subtitle: "Live global time zones", defaultSize: "M" },
  { kind: "system", title: "System Monitor", subtitle: "CPU, RAM, GPU & thermals", defaultSize: "M" },
  { kind: "battery", title: "Devices & Battery", subtitle: "Laptop & wireless gear rings", defaultSize: "M" },
  { kind: "notes", title: "Quick Note", subtitle: "Editable desktop sticky note", defaultSize: "M" },
  { kind: "calendar", title: "Calendar", subtitle: "Day strip & upcoming events", defaultSize: "M" },
  { kind: "todo", title: "To Do", subtitle: "My Day checkable tasks", defaultSize: "M" },
  { kind: "photos", title: "Photos", subtitle: "On This Day collage", defaultSize: "M" },
  { kind: "watchlist", title: "Watchlist", subtitle: "Tracked stocks & deltas", defaultSize: "M" },
];
