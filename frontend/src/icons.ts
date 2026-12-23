import { Html } from "./html";

/** Line icons on a 24 by 24 grid, drawn in the text colour. */
const PATHS = {
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM16 16l5 5",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4ZM10 21h4",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5",
  moon: "M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z",
  star: "M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8Z",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
  check: "M4 12.5 9.5 18 20 6.5",
  cross: "M6 6l12 12M18 6 6 18",
  question: "M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4M12 17.5v.5",
  plane: "M3 13l18-9-6 17-3.5-7Z",
  box: "M4 8l8-4 8 4v8l-8 4-8-4ZM4 8l8 4 8-4M12 12v8",
  card: "M3 6h18v12H3ZM3 10h18M6 15h4",
  tag: "M4 4h8l8 8-8 8-8-8ZM8 8h.01",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3.5 2",
  link: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
  mail: "M3 6h18v12H3ZM3 7l9 7 9-7",
  copy: "M8 8h12v12H8ZM4 16V4h12",
  scale: "M12 4v16M7 20h10M5 7h14M5 7l-3 7h6ZM19 7l-3 7h6Z",
  plus: "M12 5v14M5 12h14",
  pin: "M12 21s7-6 7-12a7 7 0 0 0-14 0c0 6 7 12 7 12ZM12 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z",
  trend: "M3 17l6-6 4 4 8-9M15 6h6v6",
  note: "M5 3h10l4 4v14H5ZM9 11h6M9 15h6",
  menu: "M4 7h16M4 12h16M4 17h16",
  facebook: "M14 21v-8h3l.5-4H14V7c0-1.2.5-2 2-2h2V2h-3c-3 0-5 1.8-5 5v2H7v4h3v8",
  instagram: "M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4ZM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM17 7h.01",
  discord: "M7 6c3-1.3 7-1.3 10 0 2 3 3.5 6.5 3.5 11-1.5 1.2-3 2-4.5 2l-1.2-2h-5.6L8 19c-1.5 0-3-.8-4.5-2C3.5 12.5 5 9 7 6ZM9 13h.01M15 13h.01",
  telegram: "M21 4 3 11l6 2 2 6 3-4 5 4ZM9 13l8-6",
  reddit: "M12 9c5 0 9 2.5 9 6s-4 6-9 6-9-2.5-9-6 4-6 9-6ZM12 9l1.5-6L18 4M9 14h.01M15 14h.01M9 17.5c2 1 4 1 6 0",
  x: "M4 4l16 16M20 4 4 20",
  youtube: "M3 7c0-1 1-2 2-2h14c1 0 2 1 2 2v10c0 1-1 2-2 2H5c-1 0-2-1-2-2ZM10 9v6l5-3Z",
  whatsapp: "M4 20l1.3-4A8.5 8.5 0 1 1 8.5 19ZM9 9c0 3 3 6 6 6",
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
  rss: "M5 5a14 14 0 0 1 14 14M5 11a8 8 0 0 1 8 8M6 18h.01",
} as const;

export type Icon = keyof typeof PATHS;

export const icon = (name: Icon): Html =>
  new Html(`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${PATHS[name]}"/></svg>`);

const PLATFORMS: Record<string, Icon> = {
  facebook_group: "facebook",
  facebook_page: "facebook",
  newsletter: "mail",
  email: "mail",
  phone: "whatsapp",
  marketplace: "tag",
  forum: "globe",
};
export const platformIcon = (platform: string): Html =>
  icon(platform in PATHS ? (platform as Icon) : (PLATFORMS[platform] ?? "globe"));
