import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement>;
const base = (p: P) => ({
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  ...p,
});

export const IconDashboard = (p: P) => (
  <svg {...base(p)}><rect x="3" y="3" width="7.5" height="9" rx="2" /><rect x="13.5" y="3" width="7.5" height="5.5" rx="2" /><rect x="13.5" y="12" width="7.5" height="9" rx="2" /><rect x="3" y="15.5" width="7.5" height="5.5" rx="2" /></svg>
);
export const IconUsers = (p: P) => (
  <svg {...base(p)}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.1 6.5 5.5" /><path d="M16 4.7a3.5 3.5 0 0 1 0 6.6M18 14.9c1.9.7 3.2 2.4 3.5 5.1" /></svg>
);
export const IconSliders = (p: P) => (
  <svg {...base(p)}><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></svg>
);
export const IconLog = (p: P) => (
  <svg {...base(p)}><path d="M5 4h14v16H5z" /><path d="M8.5 9h7M8.5 12.5h7M8.5 16h4" /></svg>
);
export const IconFlow = (p: P) => (
  <svg {...base(p)}><rect x="3" y="3.5" width="6" height="6" rx="1.8" /><rect x="15" y="14.5" width="6" height="6" rx="1.8" /><path d="M9 6.5h3.5a2.5 2.5 0 0 1 2.5 2.5v5.5" /></svg>
);
export const IconPulse = (p: P) => (
  <svg {...base(p)}><path d="M3 12h4l2.5-6 4 12 2.5-6H21" /></svg>
);
export const IconWallet = (p: P) => (
  <svg {...base(p)}><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H19v14H6.5A2.5 2.5 0 0 1 4 16.5z" /><path d="M19 9.5h-4a2 2 0 0 0 0 4h4" /></svg>
);
export const IconPix = (p: P) => (
  <svg {...base(p)}><path d="M12 3l4.2 4.2a2.4 2.4 0 0 1 0 3.4L12 15 7.8 10.6a2.4 2.4 0 0 1 0-3.4z" transform="translate(0 2)" /><path d="M3 12h3.5M17.5 12H21" /></svg>
);
export const IconCheck = (p: P) => (
  <svg {...base(p)}><circle cx="12" cy="12" r="9" /><path d="m8 12.3 2.8 2.8L16 9.5" /></svg>
);
export const IconTrendUp = (p: P) => (
  <svg {...base(p)}><path d="m3 17 6-6 4 4 8-8" /><path d="M15 7h6v6" /></svg>
);
export const IconTrendDown = (p: P) => (
  <svg {...base(p)}><path d="m3 7 6 6 4-4 8 8" /><path d="M15 17h6v-6" /></svg>
);
export const IconBot = (p: P) => (
  <svg {...base(p)}><rect x="4" y="8" width="16" height="11" rx="3" /><path d="M12 4v4M9 13v1.5M15 13v1.5" /><circle cx="12" cy="3.5" r="1" /></svg>
);
export const IconFlame = (p: P) => (
  <svg {...base(p)}><path d="M12 3c.5 3-3.5 4.7-3.5 8.6A3.6 3.6 0 0 0 12 15a3.6 3.6 0 0 0 3.5-3.4c0-1-.3-1.8-.8-2.6 2.6 1.3 4.3 3.8 4.3 6.6A7 7 0 0 1 12 22a7 7 0 0 1-7-7c0-4.3 3.4-5.7 7-12z" /></svg>
);
export const IconRefresh = (p: P) => (
  <svg {...base(p)}><path d="M20 11a8 8 0 0 0-14.3-4.6L4 8.5M4 4v4.5h4.5M4 13a8 8 0 0 0 14.3 4.6L20 15.5M20 20v-4.5h-4.5" /></svg>
);
export const IconClock = (p: P) => (
  <svg {...base(p)}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
);
export const IconMore = (p: P) => (
  <svg {...base(p)}><circle cx="5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="19" cy="12" r="1.2" /></svg>
);
export const IconClose = (p: P) => (
  <svg {...base(p)}><path d="M6 6l12 12M18 6 6 18" /></svg>
);
export const IconArrowLeft = (p: P) => (
  <svg {...base(p)}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
);
export const IconSparkle = (p: P) => (
  <svg {...base(p)}><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /><path d="M19 16v4M17 18h4" /></svg>
);
export const IconImage = (p: P) => (
  <svg {...base(p)}><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="1.8" /><path d="m21 16-5-5-8 8" /></svg>
);
export const IconChat = (p: P) => (
  <svg {...base(p)}><path d="M5 5h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-5 3.5V18H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" /></svg>
);
