import { useRef, useState } from "react";
import { motion } from "framer-motion";
import { WIN12_SPRING_FLUID } from "../../design-system/motion";
import type { SceneId } from "../../ipc/events";
import { SCENE_LIST, SCENE_PALETTES } from "../../store/shellStore";

export interface CustomWallpaperItem {
  id: string;
  label: string;
  value: string;
  isImage: boolean;
  isVideo?: boolean;
}

interface WallpaperQuickFlyoutProps {
  activeScene: SceneId;
  customWallpaper: string | null;
  uploadedWallpapers: CustomWallpaperItem[];
  onSelectLiveScene: (scene: SceneId) => void;
  onSelectCustomWallpaper: (value: string, isVideo?: boolean) => void;
  onUploadWallpaper: (item: CustomWallpaperItem) => void;
  onOpenPersonalisation: () => void;
  onClose: () => void;
}

export function WallpaperQuickFlyout({
  activeScene,
  customWallpaper,
  uploadedWallpapers,
  onSelectLiveScene,
  onSelectCustomWallpaper,
  onUploadWallpaper,
  onOpenPersonalisation,
  onClose,
}: WallpaperQuickFlyoutProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const ingestFile = (file: File | undefined) => {
    if (!file) return;
    const isVid = file.type.startsWith("video/") || /\.(mp4|webm)$/i.test(file.name);
    if (isVid) {
      const objUrl = URL.createObjectURL(file);
      const item: CustomWallpaperItem = {
        id: `user-vid-${Date.now()}`,
        label: file.name.replace(/\.[^.]+$/, ""),
        value: objUrl,
        isImage: false,
        isVideo: true,
      };
      onUploadWallpaper(item);
      onSelectCustomWallpaper(objUrl, true);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        const item: CustomWallpaperItem = {
          id: `user-wp-${Date.now()}`,
          label: file.name.replace(/\.[^.]+$/, ""),
          value: reader.result,
          isImage: true,
          isVideo: false,
        };
        onUploadWallpaper(item);
        onSelectCustomWallpaper(reader.result, false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    ingestFile(e.target.files?.[0]);
    e.target.value = "";
  };

  return (
    <motion.aside
      initial={{ opacity: 0, y: 14, scaleY: 0.84, scaleX: 0.94 }}
      animate={{ opacity: 1, y: 0, scaleY: 1, scaleX: 1 }}
      exit={{ opacity: 0, y: 10, scaleY: 0.86, scaleX: 0.95 }}
      transition={WIN12_SPRING_FLUID}
      onClick={(e) => e.stopPropagation()}
      onDragOver={(e) => {
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragActive(false);
        ingestFile(e.dataTransfer.files?.[0]);
      }}
      style={{
        borderRadius: "24px",
        transformOrigin: "bottom center",
        background: "var(--pill-tray-bg, rgba(14, 14, 18, 0.95))",
        border: dragActive
          ? "1.5px solid var(--smooth-accent)"
          : "var(--pill-border, 1px solid rgba(255, 255, 255, 0.09))",
        backdropFilter: "var(--pill-backdrop, blur(36px) saturate(185%))",
        WebkitBackdropFilter: "var(--pill-backdrop, blur(36px) saturate(185%))",
        boxShadow: "var(--pill-tray-shadow, 0 26px 68px rgba(0, 0, 0, 0.68))",
        color: "var(--pill-text, #FFFFFF)",
      }}
      className="w-[354px] p-4 flex flex-col gap-3 select-none"
    >
      <div className="flex items-center justify-between px-0.5">
        <div>
          <span className="text-[14px] font-semibold tracking-tight">Wallpaper</span>
          <div style={{ color: "var(--pill-muted)" }} className="text-[10px]">
            Drop image or MP4/WebM video here
          </div>
        </div>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          style={{ background: "var(--pill-tile-bg)", color: "var(--pill-text)" }}
          className="px-2.5 py-1 rounded-full hover:brightness-110 text-[11px] font-medium transition-all cursor-pointer"
        >
          + Image / Video
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/mp4,video/webm"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>

      {/* 3-Column Grid: ONLY the 9 Interactive Ribbon Wallpapers + User Uploaded Images/Videos */}
      <div className="grid grid-cols-3 gap-2.5 max-h-[310px] overflow-y-auto pr-1">
        {SCENE_LIST.map((id) => {
          const pal = SCENE_PALETTES[id];
          const isSelected = !customWallpaper && activeScene === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectLiveScene(id)}
              title={`${pal.label} (3D Interactive Ribbon)`}
              style={{
                background: pal.backdropCss,
                outline: isSelected
                  ? "2.5px solid var(--smooth-accent)"
                  : "1px solid var(--pill-divider)",
                outlineOffset: "1.5px",
              }}
              className="relative h-[64px] rounded-[11px] overflow-hidden cursor-pointer transition-transform hover:scale-[1.04] group"
            >
              <img
                src={pal.thumbImg}
                alt={pal.label}
                style={{ filter: pal.ribbonFilter === "none" ? undefined : pal.ribbonFilter }}
                className="w-full h-full object-contain scale-110"
              />
              <span
                style={{ color: "var(--smooth-accent)" }}
                className="absolute top-1 left-1 px-1.5 py-[1px] rounded-full bg-black/65 text-[8px] font-bold tracking-wider"
              >
                3D
              </span>
              {isSelected && (
                <span
                  style={{ background: "var(--smooth-accent)", color: "var(--smooth-accent-ink)" }}
                  className="absolute top-1 right-1 w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold shadow-sm"
                >
                  ✓
                </span>
              )}
              <span className="opacity-0 group-hover:opacity-100 absolute inset-x-0 bottom-0 bg-black/75 text-white text-[9.5px] py-0.5 text-center truncate px-1 transition-opacity">
                {pal.label}
              </span>
            </button>
          );
        })}

        {uploadedWallpapers.map((wp) => {
          const isSelected = customWallpaper === wp.value;
          return (
            <button
              key={wp.id}
              type="button"
              onClick={() => onSelectCustomWallpaper(wp.value, wp.isVideo)}
              title={wp.label}
              style={{
                background: wp.isVideo ? "#0B0D14" : `url(${wp.value}) center/cover no-repeat`,
                outline: isSelected
                  ? "2.5px solid var(--smooth-accent)"
                  : "1px solid var(--pill-divider)",
                outlineOffset: "1.5px",
              }}
              className="relative h-[64px] rounded-[11px] overflow-hidden cursor-pointer transition-transform hover:scale-[1.04] group"
            >
              {wp.isVideo && (
                <>
                  <video
                    src={wp.value}
                    muted
                    loop
                    autoPlay
                    playsInline
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-1 left-1 px-1.5 py-[1px] rounded-full bg-black/70 text-emerald-300 text-[8px] font-bold">
                    VIDEO
                  </span>
                </>
              )}
              <span className="opacity-0 group-hover:opacity-100 absolute inset-x-0 bottom-0 bg-black/75 text-white text-[9.5px] py-0.5 text-center truncate px-1 transition-opacity">
                {wp.label}
              </span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => {
          onOpenPersonalisation();
          onClose();
        }}
        style={{ background: "var(--pill-tile-bg)", color: "var(--pill-text)" }}
        className="w-full h-[38px] rounded-[12px] hover:brightness-110 text-[12.5px] font-medium transition-all cursor-pointer"
      >
        Personalisation
      </button>
    </motion.aside>
  );
}
