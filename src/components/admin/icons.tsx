import type { ReactNode, SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

/** Rounded, light-stroke icons in the spirit of Apple's SF Symbols. */
function Svg({ size = 24, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height={size}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={1.8}
      viewBox="0 0 24 24"
      width={size}
      {...rest}
    >
      {children}
    </svg>
  );
}

export const HomeIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3.5 10.6 12 3.8l8.5 6.8" />
    <path d="M5.5 9.2v9.3a1.5 1.5 0 0 0 1.5 1.5h3.2v-5.2a1.8 1.8 0 0 1 3.6 0V20H17a1.5 1.5 0 0 0 1.5-1.5V9.2" />
  </Svg>
);
/** Money coming in (donation): arrow into a tray. */
export const InIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.8" />
    <path d="M12 7.5v8" />
    <path d="m8.6 12.4 3.4 3.4 3.4-3.4" />
  </Svg>
);
/** Money going out (expense). */
export const OutIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.8" />
    <path d="M12 16.5v-8" />
    <path d="m8.6 11.6 3.4-3.4 3.4 3.4" />
  </Svg>
);
export const ChartIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect height="7" rx="1.4" width="3.6" x="4" y="13" />
    <rect height="12" rx="1.4" width="3.6" x="10.2" y="8" />
    <rect height="16" rx="1.4" width="3.6" x="16.4" y="4" />
  </Svg>
);
export const PlusIcon = (p: IconProps) => (
  <Svg {...p}><path d="M12 5v14" /><path d="M5 12h14" /></Svg>
);
export const SearchIcon = (p: IconProps) => (
  <Svg {...p}><circle cx="10.8" cy="10.8" r="6.3" /><path d="m15.6 15.6 4.4 4.4" /></Svg>
);
export const CloseIcon = (p: IconProps) => (
  <Svg {...p}><path d="M17.5 6.5 6.5 17.5" /><path d="m6.5 6.5 11 11" /></Svg>
);
export const EditIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M14.8 5.2 18.8 9.2" />
    <path d="M4 20l1-4.3L15.6 5a2.1 2.1 0 0 1 3 0l.4.4a2.1 2.1 0 0 1 0 3L8.3 19z" />
  </Svg>
);
export const TrashIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4.5 6.5h15" />
    <path d="M9.5 6.5V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v1.5" />
    <path d="M6.5 6.5 7.3 19a1.6 1.6 0 0 0 1.6 1.5h6.2a1.6 1.6 0 0 0 1.6-1.5l.8-12.5" />
    <path d="M10 10.5v6" /><path d="M14 10.5v6" />
  </Svg>
);
export const CameraIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2l1.4-2h5.8l1.4 2h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z" />
    <circle cx="12" cy="12.6" r="3.4" />
  </Svg>
);
export const CheckIcon = (p: IconProps) => (
  <Svg {...p}><path d="m5 12.5 4.2 4.2L19 7" /></Svg>
);
export const LogoutIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M14 4.5H7A1.5 1.5 0 0 0 5.5 6v12A1.5 1.5 0 0 0 7 19.5h7" />
    <path d="M10.5 12h9.5" /><path d="m16.8 8.6 3.4 3.4-3.4 3.4" />
  </Svg>
);
export const UsersIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="9" cy="8.2" r="3.4" />
    <path d="M3.2 19.5a5.8 5.8 0 0 1 11.6 0" />
    <path d="M15.6 5.2a3.2 3.2 0 0 1 0 6.1" />
    <path d="M17.4 14.3a5.4 5.4 0 0 1 3.4 5.2" />
  </Svg>
);
export const ShieldIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3.4 5 6.1v5.4c0 4.4 3 7.6 7 9.1 4-1.5 7-4.7 7-9.1V6.1z" />
    <path d="m9.2 12 2 2 3.8-3.9" />
  </Svg>
);
export const ChevronRightIcon = (p: IconProps) => (
  <Svg {...p}><path d="m9.5 6 6 6-6 6" /></Svg>
);
export const ChevronDownIcon = (p: IconProps) => (
  <Svg {...p}><path d="m6 9.5 6 6 6-6" /></Svg>
);
export const AlertIcon = (p: IconProps) => (
  <Svg {...p}><circle cx="12" cy="12" r="8.8" /><path d="M12 7.8v5" /><path d="M12 16.3v.01" /></Svg>
);
export const FileIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M13.5 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8.5z" />
    <path d="M13.5 3.5v5h5" />
  </Svg>
);
export const GlobeIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.8" />
    <path d="M3.4 12h17.2" />
    <path d="M12 3.2c2.4 2.4 3.6 5.4 3.6 8.8s-1.2 6.4-3.6 8.8c-2.4-2.4-3.6-5.4-3.6-8.8S9.6 5.6 12 3.2z" />
  </Svg>
);
export const SunMoonIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3.2a8.8 8.8 0 1 0 8.8 8.8A6.8 6.8 0 0 1 12 3.2z" />
  </Svg>
);
export const DownloadIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 4v11" /><path d="m7.8 11 4.2 4.2 4.2-4.2" />
    <path d="M5 19.5h14" />
  </Svg>
);
export const SettingsIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.5-2-3.4-2.3.9a7.5 7.5 0 0 0-2.6-1.5L14.1 2.5h-4.2L9.5 5a7.5 7.5 0 0 0-2.6 1.5l-2.3-.9-2 3.4 2 1.5a7.6 7.6 0 0 0 0 3l-2 1.5 2 3.4 2.3-.9a7.5 7.5 0 0 0 2.6 1.5l.4 2.5h4.2l.4-2.5a7.5 7.5 0 0 0 2.6-1.5l2.3.9 2-3.4z" />
  </Svg>
);
