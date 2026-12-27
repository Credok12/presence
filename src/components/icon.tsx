const PATHS = {
  home: <path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" />,
  user: <><circle cx="12" cy="8" r="3.8" /><path d="M4.500 20c1-3.800 4-5.500 7.500-5.500s6.500 1.700 7.500 5.500" /></>,
  users: <><circle cx="9" cy="8.500" r="3.500" /><path d="M2.500 19.500c.8-3.400 3.300-5 6.500-5s5.700 1.600 6.500 5M16 5.300a3.500 3.500 0 0 1 0 6.400M18 14.900c1.900.7 3.100 2.200 3.600 4.600" /></>,
  scan: <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7.500 12h9" />,
  right: <path d="M9.500 5.500L16 12l-6.500 6.500" />,
  left: <path d="M14.500 5.500L8 12l6.500 6.500" />,
  search: <><circle cx="11" cy="11" r="6.500" /><path d="M16 16l4.500 4.500" /></>,
  check: <path d="M5 12.500l4.500 4.500L19 7.500" />,
  grid: <><rect x="4" y="4" width="6.500" height="6.500" rx="1.500" /><rect x="13.500" y="4" width="6.500" height="6.500" rx="1.500" /><rect x="4" y="13.500" width="6.500" height="6.500" rx="1.500" /><rect x="13.500" y="13.500" width="6.500" height="6.500" rx="1.500" /></>,
  book: <><path d="M5 5.500A1.500 1.500 0 0 1 6.500 4H19v13H6.500A1.500 1.500 0 0 0 5 18.500z" /><path d="M5 18.500A1.500 1.500 0 0 0 6.500 20H19v-3" /></>,
  id: <><rect x="3.500" y="5" width="17" height="14" rx="2.500" /><circle cx="9" cy="11" r="2" /><path d="M6 16c.5-1.500 1.600-2.200 3-2.200s2.500.7 3 2.200M14.500 10h3M14.500 13.500h3" /></>,
  up: <path d="M12 16V5M7.500 9L12 4.500 16.500 9M5 16.500V19a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2.500" />,
  down: <path d="M12 4v11.500M7.500 11.500L12 16l4.500-4.500M5 20h14" />,
  plus: <path d="M12 5v14M5 12h14" />,
  print: <path d="M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-5.500A1.500 1.500 0 0 1 5.500 9h13a1.500 1.500 0 0 1 1.500 1.500V16a1 1 0 0 1-1 1h-2M7 14h10v6H7z" />,
  clock: <><circle cx="12" cy="12" r="8" /><path d="M12 7.500V12l3 2" /></>,
  chart: <path d="M6 19v-6M12 19V5M18 19v-9" />,
  list: <><rect x="4" y="5" width="16" height="15" rx="2.500" /><path d="M4 10h16M8.500 3v4M15.500 3v4" /></>,
  lock: <><rect x="5" y="10.500" width="14" height="9.500" rx="2.500" /><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500" /></>,
  camera: <><path d="M4 8.500A1.500 1.500 0 0 1 5.500 7H8l1.500-2.500h5L16 7h2.500A1.500 1.500 0 0 1 20 8.500v9a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 17.500z" /><circle cx="12" cy="13" r="3.500" /></>,
  offline: <><path d="M7 18.500a4.500 4.500 0 0 1-.6-8.900 6 6 0 0 1 9.900-2.300M18.300 10.600A4 4 0 0 1 17.500 18.500H11M4 4l16 16" /></>,
  eye: <><path d="M2.500 12c2-4.200 5.400-6.500 9.500-6.500s7.500 2.300 9.500 6.500c-2 4.200-5.400 6.500-9.500 6.500S4.500 16.200 2.500 12z" /><circle cx="12" cy="12" r="3" /></>,
  eyeOff: <path d="M9.500 5.800a9.700 9.700 0 0 1 2.500-.3c4.100 0 7.500 2.300 9.500 6.500a13 13 0 0 1-2.700 3.700M6.300 7.300A12.500 12.500 0 0 0 2.500 12c2 4.200 5.400 6.500 9.500 6.500a10 10 0 0 0 5-1.300M10 10a3 3 0 0 0 4.100 4.200M4 4l16 16" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  file: <path d="M6 4h8l4.500 4.500V20H6zM14 4v4.500h4.500M9 13h6M9 16.500h6" />,
};
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, width = 1.8 }: { name: IconName; size?: number; width?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      {PATHS[name]}
    </svg>
  );
}
