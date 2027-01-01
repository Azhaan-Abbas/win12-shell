import React from "react";
import type { ShellAppItem } from "../../ipc/events";

interface IconProps {
  size?: number;
  className?: string;
}

interface StartIconProps extends IconProps {
  color?: string;
}

/** Authentic Windows 11 Start Button: 4-pane Fluent grid with optional custom color */
export function StartIcon({ size = 22, className = "", color }: StartIconProps) {
  const useCustom = Boolean(color && color !== "default");
  const fillVal = useCustom ? color : "url(#win11StartGrad)";
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
      {!useCustom && (
        <defs>
          <linearGradient id="win11StartGrad" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#60CDFF" />
            <stop offset="50%" stopColor="#2899F5" />
            <stop offset="100%" stopColor="#0067C0" />
          </linearGradient>
        </defs>
      )}
      <rect x="2.5" y="2.5" width="8.7" height="8.7" rx="1.6" fill={fillVal} fillOpacity={useCustom ? 1 : 1} />
      <rect x="12.8" y="2.5" width="8.7" height="8.7" rx="1.6" fill={fillVal} fillOpacity={useCustom ? 0.92 : 1} />
      <rect x="2.5" y="12.8" width="8.7" height="8.7" rx="1.6" fill={fillVal} fillOpacity={useCustom ? 0.86 : 1} />
      <rect x="12.8" y="12.8" width="8.7" height="8.7" rx="1.6" fill={fillVal} fillOpacity={useCustom ? 0.78 : 1} />
    </svg>
  );
}

/** Task View: 2 overlapping rounded squares with translucent depth */
export function TaskViewIcon({ size = 20, className = "" }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
      <rect x="3" y="5" width="12" height="12" rx="3.2" fill="currentColor" fillOpacity="0.28" stroke="currentColor" strokeWidth="1.5" />
      <rect x="9" y="8" width="12" height="12" rx="3.2" fill="var(--surface-glass-strong)" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

/** Minimal Search Magnifying Glass */
export function SearchIcon({ size = 19, className = "" }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
      <circle cx="10.75" cy="10.75" r="6.75" stroke="currentColor" strokeWidth="1.9" />
      <path d="M15.8 15.8L20.5 20.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

/** Authentic Windows 11 File Explorer Icon */
export function ExplorerIcon({ size = 24, className = "" }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={className}>
      <defs>
        <linearGradient id="win11FolderBack" x1="3" y1="4" x2="24" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F5B316" />
          <stop offset="100%" stopColor="#D9820B" />
        </linearGradient>
        <linearGradient id="win11FolderFront" x1="3" y1="9" x2="25" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE17D" />
          <stop offset="100%" stopColor="#F8B924" />
        </linearGradient>
      </defs>
      <path
        d="M3 8.2C3 6.4 4.4 5 6.2 5H11.2C12 5 12.7 5.3 13.3 5.9L14.5 7.1H21.8C23.6 7.1 25 8.5 25 10.3V20C25 21.8 23.6 23.2 21.8 23.2H6.2C4.4 23.2 3 21.8 3 20V8.2Z"
        fill="url(#win11FolderBack)"
      />
      <rect x="3" y="9.4" width="22" height="13.8" rx="3" fill="url(#win11FolderFront)" />
      <rect x="8.8" y="19.2" width="10.4" height="4" rx="1.6" fill="#0078D4" />
      <rect x="10.4" y="20.4" width="7.2" height="1.6" rx="0.8" fill="#60CDFF" />
    </svg>
  );
}

/** Authentic Microsoft Edge Icon */
export function EdgeIcon({ size = 24 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none">
      <defs>
        <linearGradient id="edgeTop" x1="4" y1="4" x2="24" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#35C1F1" />
          <stop offset="55%" stopColor="#2CD19F" />
          <stop offset="100%" stopColor="#0E85D0" />
        </linearGradient>
        <linearGradient id="edgeBot" x1="5" y1="14" x2="22" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0C59A4" />
          <stop offset="100%" stopColor="#1B9CE2" />
        </linearGradient>
      </defs>
      <circle cx="14" cy="14" r="11" fill="url(#edgeBot)" />
      <path d="M24.2 13.5C24.2 7.8 19.6 3.2 14 3.2C9.2 3.2 5.2 6.5 4.1 11C6.2 8.4 9.5 7.4 13 8.1C16.7 8.8 19 11.4 18.2 14.3C17.6 16.4 15.2 17.5 13 17C14.7 19.5 18.7 19.8 21.8 17.8C23.3 16.8 24.2 15.2 24.2 13.5Z" fill="url(#edgeTop)" />
      <path d="M12.6 10.6C9.7 11.1 8 14 8.8 17.1C9.5 20.1 12.5 22.1 16 22C18.3 22 20.4 21.1 21.8 19.6C19.6 22.8 15.8 24.8 11.7 24.3C6.8 23.6 3.2 19.3 3.2 14.2C3.2 11.6 4.2 9.2 5.9 7.4C7.5 8.8 9.9 10.1 12.6 10.6Z" fill="#0B6BCB" fillOpacity="0.88" />
    </svg>
  );
}

/** Authentic Visual Studio Code Icon */
export function VsCodeIcon({ size = 24 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none">
      <path d="M20.2 3.4L24.5 5.4V22.6L20.2 24.6L18.5 23.2V4.8L20.2 3.4Z" fill="#1F9CF0" />
      <path d="M20.2 3.4L10.8 12.2L5.5 8.2L3.5 9.3V18.7L5.5 19.8L10.8 15.8L20.2 24.6V19.6L13.7 14L20.2 8.4V3.4Z" fill="#007ACC" />
      <path d="M20.2 8.4L10.8 15.8L5.5 19.8L3.5 18.7L10.8 12.2L20.2 3.4V8.4Z" fill="#29A8FF" />
    </svg>
  );
}

/** Authentic Windows 11 Photos Icon */
export function PhotosAppIcon({ size = 24 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none">
      <defs>
        <linearGradient id="win11PhotosSky" x1="3" y1="4" x2="25" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60CDFF" />
          <stop offset="100%" stopColor="#0078D4" />
        </linearGradient>
      </defs>
      <rect x="2.5" y="4.5" width="23" height="19" rx="4" fill="url(#win11PhotosSky)" />
      <circle cx="19.5" cy="10" r="2.4" fill="#FDE047" />
      <path d="M2.5 20.2L9.8 12.5C10.5 11.8 11.6 11.8 12.3 12.5L18.4 18.8L21.1 16C21.8 15.3 22.9 15.3 23.6 16L25.5 18V19.5C25.5 21.7 23.7 23.5 21.5 23.5H6.5C4.3 23.5 2.5 21.7 2.5 19.5V20.2Z" fill="#0B5CAD" />
      <path d="M2.5 20.4L9.8 13C10.4 12.3 11.5 12.3 12.1 13L19.8 23.5H6.5C4.3 23.5 2.5 21.7 2.5 19.5V20.4Z" fill="#22A7F0" />
    </svg>
  );
}

/** Authentic Windows Terminal Icon */
export function TerminalAppIcon({ size = 24 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none">
      <rect x="2.5" y="4.5" width="23" height="19" rx="3.8" fill="#1F242D" stroke="#475569" strokeWidth="1" />
      <rect x="2.5" y="4.5" width="23" height="4.2" rx="2" fill="#334155" />
      <path d="M7.2 13L11.2 16L7.2 19" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M13.5 19H19.5" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}

/** Authentic Windows 11 Settings Fluent Gear Icon */
export function SettingsAppIcon({ size = 24 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none">
      <defs>
        <linearGradient id="win11Gear" x1="4" y1="4" x2="24" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#94A3B8" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
      </defs>
      <path
        d="M11.7 3.5H16.3L17.1 6.3C17.8 6.6 18.5 7 19.1 7.5L21.9 6.6L24.2 10.6L22.1 12.6C22.2 13.1 22.3 13.5 22.3 14C22.3 14.5 22.2 14.9 22.1 15.4L24.2 17.4L21.9 21.4L19.1 20.5C18.5 21 17.8 21.4 17.1 21.7L16.3 24.5H11.7L10.9 21.7C10.2 21.4 9.5 21 8.9 20.5L6.1 21.4L3.8 17.4L5.9 15.4C5.8 14.9 5.7 14.5 5.7 14C5.7 13.5 5.8 13.1 5.9 12.6L3.8 10.6L6.1 6.6L8.9 7.5C9.5 7 10.2 6.6 10.9 6.3L11.7 3.5Z"
        fill="url(#win11Gear)"
      />
      <circle cx="14" cy="14" r="4.6" fill="#0EA5E9" />
      <circle cx="14" cy="14" r="2.4" fill="#E0F2FE" />
    </svg>
  );
}

/** Authentic Microsoft Store Icon */
export function StoreAppIcon({ size = 24 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none">
      <path d="M9.5 8V6.8C9.5 5.1 10.9 3.8 12.6 3.8H15.4C17.1 3.8 18.5 5.1 18.5 6.8V8" stroke="#CBD5E1" strokeWidth="2" strokeLinecap="round" />
      <rect x="3.5" y="7.5" width="21" height="17" rx="3.4" fill="#F8FAFC" />
      <rect x="8.8" y="11.5" width="4.6" height="4.6" rx="0.8" fill="#F25022" />
      <rect x="14.6" y="11.5" width="4.6" height="4.6" rx="0.8" fill="#7FBA00" />
      <rect x="8.8" y="17.3" width="4.6" height="4.6" rx="0.8" fill="#00A4EF" />
      <rect x="14.6" y="17.3" width="4.6" height="4.6" rx="0.8" fill="#FFB900" />
    </svg>
  );
}

/** Authentic Google Chrome Icon */
export function ChromeAppIcon({ size = 24 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none">
      <circle cx="14" cy="14" r="11" fill="#FBBC05" />
      <path d="M14 3C18.5 3 22.4 5.7 24.1 9.6H14C11.6 9.6 9.6 11.6 9.6 14C9.6 14.8 9.8 15.6 10.2 16.2L5.1 7.4C7.1 4.7 10.3 3 14 3Z" fill="#EA4335" />
      <path d="M3 14C3 11.5 3.8 9.2 5.1 7.4L10.2 16.2C11 17.5 12.4 18.4 14 18.4C14.5 18.4 15 18.3 15.5 18.1L10.8 24.5C6.2 23.1 3 18.9 3 14Z" fill="#34A853" />
      <circle cx="14" cy="14" r="5" fill="#FFFFFF" />
      <circle cx="14" cy="14" r="3.8" fill="#1A73E8" />
    </svg>
  );
}

/** Authentic Spotify Icon */
export function SpotifyAppIcon({ size = 24 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none">
      <circle cx="14" cy="14" r="11" fill="#1DB954" />
      <path d="M8.5 11.2C12.2 10.1 16.8 10.4 20 12.2" stroke="#111216" strokeWidth="2" strokeLinecap="round" />
      <path d="M9.4 14.8C12.4 14 16 14.2 18.7 15.7" stroke="#111216" strokeWidth="1.75" strokeLinecap="round" />
      <path d="M10.4 18.1C12.7 17.5 15.4 17.7 17.5 18.8" stroke="#111216" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/** Authentic Discord Icon */
export function DiscordAppIcon({ size = 24 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none">
      <rect x="2.5" y="2.5" width="23" height="23" rx="6.5" fill="#5865F2" />
      <path d="M19.4 9.5C18.2 8.9 16.9 8.5 15.6 8.3L15.1 9.4C13.7 9.2 12.3 9.2 10.9 9.4L10.4 8.3C9.1 8.5 7.8 8.9 6.6 9.5C4.2 13.1 3.6 16.6 3.9 20C5.4 21.1 7 21.8 8.7 22.3L9.7 20.9C9.1 20.7 8.6 20.4 8.1 20.1L8.5 19.8C11.9 21.4 16.1 21.4 19.5 19.8L19.9 20.1C19.4 20.4 18.9 20.7 18.3 20.9L19.3 22.3C21 21.8 22.6 21.1 24.1 20C24.5 16.1 23.5 12.6 19.4 9.5ZM10.8 17.4C9.8 17.4 9 16.5 9 15.4C9 14.3 9.8 13.4 10.8 13.4C11.8 13.4 12.6 14.3 12.6 15.4C12.6 16.5 11.8 17.4 10.8 17.4ZM17.2 17.4C16.2 17.4 15.4 16.5 15.4 15.4C15.4 14.3 16.2 13.4 17.2 13.4C18.2 13.4 19 14.3 19 15.4C19 16.5 18.2 17.4 17.2 17.4Z" fill="#FFFFFF" />
    </svg>
  );
}

/** Authentic Figma Icon */
export function FigmaAppIcon({ size = 24 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none">
      <rect x="2.5" y="2.5" width="23" height="23" rx="6" fill="#1E1E24" />
      <path d="M10.5 7.5H14V12H10.5C9.25 12 8.25 11 8.25 9.75C8.25 8.5 9.25 7.5 10.5 7.5Z" fill="#F24E1E" />
      <path d="M14 7.5H17.5C18.75 7.5 19.75 8.5 19.75 9.75C19.75 11 18.75 12 17.5 12H14V7.5Z" fill="#FF7262" />
      <path d="M10.5 12H14V16.5H10.5C9.25 16.5 8.25 15.5 8.25 14.25C8.25 13 9.25 12 10.5 12Z" fill="#A259FF" />
      <circle cx="16.8" cy="14.25" r="2.25" fill="#1ABCFE" />
      <path d="M10.5 16.5H14V18.75C14 20 13 21 11.75 21H10.5C9.25 21 8.25 20 8.25 18.75C8.25 17.5 9.25 16.5 10.5 16.5Z" fill="#0ACF83" />
    </svg>
  );
}

/** Dynamic Calendar Tile displaying the real current day of the month */
export function DynamicCalendarIcon({ size = 24, className = "" }: IconProps) {
  const day = new Date().getDate();
  return (
    <div
      style={{ width: size, height: size }}
      className={`relative rounded-[7px] bg-white text-[#161B26] shadow-sm flex flex-col overflow-hidden shrink-0 ${className}`}
    >
      <div className="h-[30%] w-full bg-[#0078D4]" />
      <div className="flex-1 flex items-center justify-center font-bold text-[11px] leading-none tracking-tight">
        {day}
      </div>
    </div>
  );
}

/** Soft-gradient fallback badge for other apps */
export function AppBadgeIcon({
  bg,
  glyph,
  size = 24,
}: {
  bg: string;
  glyph: React.ReactNode;
  size?: number;
}) {
  return (
    <div
      style={{ width: size, height: size, background: bg }}
      className="rounded-[7px] flex items-center justify-center text-white font-semibold text-[11px] shadow-sm shrink-0"
    >
      {glyph}
    </div>
  );
}

/** Unified Authentic Windows 11 + Internet App Icon Resolver */
export function Win11AppIcon({ app, size = 24 }: { app: ShellAppItem; size?: number }) {
  switch (app.id) {
    case "explorer":
      return <ExplorerIcon size={size + 2} />;
    case "edge":
      return <EdgeIcon size={size + 1} />;
    case "vscode":
      return <VsCodeIcon size={size} />;
    case "photos":
      return <PhotosAppIcon size={size + 1} />;
    case "terminal":
      return <TerminalAppIcon size={size + 1} />;
    case "settings":
      return <SettingsAppIcon size={size + 1} />;
    case "store":
      return <StoreAppIcon size={size + 1} />;
    case "calendar":
      return <DynamicCalendarIcon size={size} />;
    case "chrome":
      return <ChromeAppIcon size={size + 1} />;
    case "spotify":
      return <SpotifyAppIcon size={size + 1} />;
    case "discord":
      return <DiscordAppIcon size={size} />;
    case "figma":
      return <FigmaAppIcon size={size} />;
    default:
      return <AppBadgeIcon bg={app.bg} glyph={app.glyph} size={size} />;
  }
}

export function WifiIcon({ size = 16, off = false }: { size?: number; off?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M2.5 8.8C7.8 4.4 16.2 4.4 21.5 8.8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" opacity={off ? 0.35 : 1} />
      <path d="M5.8 12.4C9.3 9.4 14.7 9.4 18.2 12.4" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" opacity={off ? 0.35 : 1} />
      <path d="M9.2 16C10.8 14.6 13.2 14.6 14.8 16" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" opacity={off ? 0.35 : 1} />
      <circle cx="12" cy="19.2" r="1.4" fill="currentColor" opacity={off ? 0.35 : 1} />
      {off && <path d="M4 4L20 20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />}
    </svg>
  );
}

export function VolumeIcon({ size = 16, level = 70 }: { size?: number; level?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M4 9.5H8L13 5V19L8 14.5H4V9.5Z" fill="currentColor" />
      {level === 0 ? (
        <path d="M16.5 9.5L21 14M21 9.5L16.5 14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      ) : (
        <>
          <path d="M16.2 9.2C17.4 10.6 17.4 13.4 16.2 14.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          {level > 45 && (
            <path d="M19 6.8C21.2 9.5 21.2 14.5 19 17.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          )}
        </>
      )}
    </svg>
  );
}

export function BatteryIcon({ size = 18, percent = 92 }: { size?: number; percent?: number }) {
  const fillW = Math.max(2, Math.round((percent / 100) * 13));
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="2.5" y="7" width="17" height="10" rx="2.6" stroke="currentColor" strokeWidth="1.6" />
      <rect x="4.5" y="9" width={fillW} height="6" rx="1.2" fill="currentColor" />
      <path d="M21.2 10.2V13.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function BluetoothIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M7 7.5L17 16.5L12 21V3L17 7.5L7 16.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function BrightnessIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="4.2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 2.5V5M12 19V21.5M2.5 12H5M19 12H21.5M5.3 5.3L7.1 7.1M16.9 16.9L18.7 18.7M18.7 5.3L16.9 7.1M7.1 16.9L5.3 18.7" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

export function ChevronRightIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M9.5 6L15.5 12L9.5 18" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
