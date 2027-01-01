
interface IconProps {
  size?: number;
}

/** Windows 12 Fluent 3D / Glassmorphism Sidebar Icons for File Explorer */

export function FluentHomeIcon({ size = 20 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <defs>
        <linearGradient id="fh-roof" x1="2" y1="3" x2="22" y2="14" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF5CA8" />
          <stop offset="55%" stopColor="#A855F7" />
          <stop offset="100%" stopColor="#6366F1" />
        </linearGradient>
        <linearGradient id="fh-body" x1="5" y1="9" x2="19" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F5D0FE" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#818CF8" stopOpacity="0.88" />
        </linearGradient>
      </defs>
      <path
        d="M5 10.5L12 5L19 10.5V19C19 20.1 18.1 21 17 21H7C5.9 21 5 20.1 5 19V10.5Z"
        fill="url(#fh-body)"
      />
      <path
        d="M9.75 21V15.5C9.75 14.67 10.42 14 11.25 14H12.75C13.58 14 14.25 14.67 14.25 15.5V21H9.75Z"
        fill="#312E81"
        fillOpacity="0.62"
      />
      <path
        d="M2.6 11.2L10.9 4.35C11.54 3.82 12.46 3.82 13.1 4.35L21.4 11.2C21.88 11.6 21.95 12.31 21.55 12.79C21.15 13.27 20.44 13.34 19.96 12.94L12 6.37L4.04 12.94C3.56 13.34 2.85 13.27 2.45 12.79C2.05 12.31 2.12 11.6 2.6 11.2Z"
        fill="url(#fh-roof)"
      />
    </svg>
  );
}

export function FluentOneDriveIcon({ size = 20 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <defs>
        <linearGradient id="fod-back" x1="4" y1="6" x2="18" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
        <linearGradient id="fod-front" x1="8" y1="10" x2="21" y2="19" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7DD3FC" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <path
        d="M7.5 18H16.8C19.12 18 21 16.21 21 14C21 11.97 19.42 10.3 17.38 10.04C16.76 7.43 14.43 5.5 11.65 5.5C8.55 5.5 6.02 7.9 5.81 10.95C4.21 11.35 3 12.79 3 14.5C3 16.43 4.57 18 6.5 18H7.5Z"
        fill="url(#fod-back)"
      />
      <path
        d="M11.8 18H17.2C19.3 18 21 16.36 21 14.34C21 12.46 19.53 10.92 17.66 10.71C16.92 9.46 15.56 8.62 14 8.62C11.98 8.62 10.3 10.05 9.91 11.95C8.51 12.22 7.45 13.45 7.45 14.93C7.45 16.63 8.83 18 10.52 18H11.8Z"
        fill="url(#fod-front)"
        fillOpacity="0.92"
      />
    </svg>
  );
}

export function FluentDesktopIcon({ size = 20 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <defs>
        <linearGradient id="fdt-screen" x1="3" y1="4" x2="21" y2="17" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="50%" stopColor="#818CF8" />
          <stop offset="100%" stopColor="#EC4899" />
        </linearGradient>
      </defs>
      <rect x="2.5" y="4" width="19" height="13" rx="3" fill="url(#fdt-screen)" />
      <rect x="4" y="5.5" width="16" height="10" rx="1.8" fill="white" fillOpacity="0.16" />
      <rect x="7.5" y="13.2" width="9" height="1.5" rx="0.75" fill="white" fillOpacity="0.9" />
      <path d="M9.5 17H14.5L15.4 20H8.6L9.5 17Z" fill="#94A3B8" />
      <rect x="7" y="19.5" width="10" height="1.4" rx="0.7" fill="#CBD5E1" />
    </svg>
  );
}

export function FluentDocumentsIcon({ size = 20 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <defs>
        <linearGradient id="fdoc-bg" x1="5" y1="2.5" x2="19" y2="21.5" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="100%" stopColor="#93C5FD" />
        </linearGradient>
        <linearGradient id="fdoc-fold" x1="14" y1="3" x2="19" y2="8" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#6366F1" />
        </linearGradient>
      </defs>
      <path
        d="M6.5 3H14L19 8V19C19 20.1 18.1 21 17 21H6.5C5.4 21 4.5 20.1 4.5 19V5C4.5 3.9 5.4 3 6.5 3Z"
        fill="url(#fdoc-bg)"
      />
      <path d="M14 3V6.8C14 7.46 14.54 8 15.2 8H19L14 3Z" fill="url(#fdoc-fold)" />
      <rect x="7.5" y="11" width="8.5" height="1.5" rx="0.75" fill="#1D4ED8" fillOpacity="0.7" />
      <rect x="7.5" y="14" width="8.5" height="1.5" rx="0.75" fill="#1D4ED8" fillOpacity="0.5" />
      <rect x="7.5" y="17" width="5.5" height="1.5" rx="0.75" fill="#1D4ED8" fillOpacity="0.38" />
    </svg>
  );
}

export function FluentDownloadsIcon({ size = 20 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <defs>
        <linearGradient id="fdl-pill" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#0D9488" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="18" height="18" rx="5.5" fill="url(#fdl-pill)" />
      <path
        d="M12 7V14.5M12 14.5L8.6 11.1M12 14.5L15.4 11.1"
        stroke="white"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M7.5 17.5H16.5" stroke="white" strokeWidth="1.9" strokeLinecap="round" strokeOpacity="0.9" />
    </svg>
  );
}

export function FluentPicturesIcon({ size = 20 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <defs>
        <linearGradient id="fpic-sky" x1="3" y1="4" x2="21" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F472B6" />
          <stop offset="50%" stopColor="#A78BFA" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
        <linearGradient id="fpic-mnt" x1="4" y1="12" x2="20" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4338CA" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#1E1B4B" stopOpacity="0.9" />
        </linearGradient>
      </defs>
      <rect x="2.5" y="4" width="19" height="16" rx="4" fill="url(#fpic-sky)" />
      <circle cx="8.5" cy="9.2" r="2" fill="#FEF08A" />
      <path
        d="M3.5 18L9.2 12.2C9.8 11.6 10.8 11.6 11.4 12.2L14.2 15L16.3 13C16.9 12.4 17.8 12.4 18.4 13L21 15.6V17.5C21 18.9 19.9 20 18.5 20H5.5C4.4 20 3.5 19.1 3.5 18Z"
        fill="url(#fpic-mnt)"
      />
    </svg>
  );
}

export function FluentThisPcIcon({ size = 20 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <defs>
        <linearGradient id="fpc-grad" x1="3" y1="5" x2="21" y2="17" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#6366F1" />
        </linearGradient>
      </defs>
      <rect x="4" y="4.5" width="16" height="11.5" rx="2.6" fill="url(#fpc-grad)" />
      <rect x="5.6" y="6" width="12.8" height="8.5" rx="1.4" fill="white" fillOpacity="0.18" />
      <path
        d="M2.2 17.6C2.2 17.27 2.47 17 2.8 17H21.2C21.53 17 21.8 17.27 21.8 17.6C21.8 18.65 20.95 19.5 19.9 19.5H4.1C3.05 19.5 2.2 18.65 2.2 17.6Z"
        fill="#CBD5E1"
      />
    </svg>
  );
}

export function FluentNetworkIcon({ size = 20 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <defs>
        <linearGradient id="fnet-grad" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="100%" stopColor="#3B82F6" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="9" fill="url(#fnet-grad)" />
      <ellipse cx="12" cy="12" rx="4.2" ry="8.8" stroke="white" strokeWidth="1.35" strokeOpacity="0.85" />
      <path d="M3.5 9.2H20.5M3.5 14.8H20.5" stroke="white" strokeWidth="1.35" strokeOpacity="0.85" />
    </svg>
  );
}

export function FluentFolderMiniIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <defs>
        <linearGradient id="ffm-back" x1="2" y1="4" x2="22" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id="ffm-front" x1="3" y1="9" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      <path d="M3 7.5C3 6.1 4.1 5 5.5 5H9.6L11.5 7H18.5C19.9 7 21 8.1 21 9.5V17.5C21 18.9 19.9 20 18.5 20H5.5C4.1 20 3 18.9 3 17.5V7.5Z" fill="url(#ffm-back)" />
      <rect x="3" y="9" width="18" height="11" rx="2.5" fill="url(#ffm-front)" />
    </svg>
  );
}

export function FluentFileMiniIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M6 3H14L18.5 7.5V19C18.5 20.1 17.6 21 16.5 21H6C4.9 21 4 20.1 4 19V5C4 3.9 4.9 3 6 3Z" fill="#E2E8F0" />
      <path d="M14 3V7.5H18.5L14 3Z" fill="#94A3B8" />
      <rect x="7" y="11" width="8" height="1.5" rx="0.75" fill="#64748B" />
      <rect x="7" y="14.5" width="6" height="1.5" rx="0.75" fill="#94A3B8" />
    </svg>
  );
}
