// The menu uses the same symbol at row size and in the projected selection.
const line = (d, extra = "") =>
  `<svg aria-hidden="true" viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linejoin="miter" stroke-linecap="square"><path d="${d}"/>${extra}</svg>`;
const dot = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;
const text = (name) =>
  `<svg aria-hidden="true" viewBox="0 0 36 36"><text x="18" y="24.5" text-anchor="middle" fill="currentColor" stroke="none" style="font:800 italic 16px var(--os-type);letter-spacing:-.7px">${name}</text></svg>`;
export const symbols = {
  chats: line("M3 9l4-4h22v16l-4 4H13l-7 6v-6H3z M9 12h14M9 17h9 M33 11v13l-5 5h-9"),
  citinet: line("M26 30H12l-8-8v-9l8-8h13l6 6v10l-4 4h-5V12h-7l-4 4v5l3 3h4l4-4"),
  news: text("N54"),
  wallet: line("M3 10l5-5h19v5M3 10h29v17l-4 4H3z M32 16H21l-3 3v3l3 3h11", dot(23, 20.5, 1.65)),
  darknet: line("M3 7l9 3 6-5 6 5 9-3-4 16-6 2-5 6-5-6-6-2z M9 14l6 3-1 2-4-1zM27 14l-6 3 1 2 4-1z M18 21v3"),
  shop: line("M3 11l5-5h20l5 5v15l-4 4H3zM3 13h30M12 6l-2 7M24 6l2 7M9 18v6h4v-6zM23 18v6h4v-6zM16 27h4"),
  gigs: line("M5 8h26v19l-4 4H5z M13 8V4h10v4M5 15l4 4h6v-2h6v2h6l4-4 M15 19v3h6v-3"),
  scanner: line("M4 13V6h8m12 0h8v7m0 10v7h-8m-12 0H4v-7M6 18l7-6h10l7 6-7 6H13z", dot(18, 18, 3.8)),
  map: line("M3 9l10-4 10 4 10-4v22l-10 4-10-4-10 4z M13 5v8m0 8v6m10-18v5m0 10v7M8 21l8-6 4 5 8-6"),
  settings: line("M4 8h4m8 0h16M8 5h8v6H8zM4 18h16m8 0h4m-12-3h8v6h-8zM4 28h8m8 0h12m-20-3h8v6h-8z"),
  gallery: line("M4 10l4-4h24v20l-4 4H4z M4 25l9-10 6 6 4-4 9 9", dot(23, 12, 2.4)),
  bookmarks: line("M8 4h20v27l-10-7-10 7zM14 11h8m-8 5h5"),
  contacts: line("M6 8l4-4h21v24l-4 4H6z M3 12h6M3 18h6M3 24h6M13 25v-3l4-3h5l4 3v3", dot(19.5, 12.5, 4)),
  calls: line("M5 5h7l3 8-4 3 9 9 3-4 8 3v6l-5 2-8-3L6 17 3 9z M20 4a12 12 0 0 1 12 12M20 10a6 6 0 0 1 6 6"),
  browser: line(
    "M4 18h28M18 4c-9 6-9 22 0 28c9-6 9-22 0-28M6 11h24M6 25h24",
    '<circle cx="18" cy="18" r="14"/>',
  ),
  notifications: line("M4 26h28l-4-6v-8l-6-6h-8l-6 6v8z M18 3v3M14 30l2 2h4l2-2M3 14v-4l4-4M33 14v-4l-4-4"),
  netwatch: line("M18 3l14 6v10l-5 7-9 6-9-6-5-7V9z M8 17l7-5h6l7 5-7 5h-6z", dot(18, 17, 2.6)),
  feed: line(
    "M10 6a13 13 0 0 0 0 20M26 6a13 13 0 0 1 0 20M13 11a7 7 0 0 0 0 10M23 11a7 7 0 0 1 0 10M14 31l4-12 4 12",
    dot(18, 16, 2.9),
  ),
  orders: line("M7 4h22v27l-6-3-5 3-5-3-6 3z M12 11h12M12 16h8M12 22h12"),
  phone: line("M8 3h17v27H8z M8 8h17M8 24h17M15 27h3 M29 22q4 5 0 10M5 22q-4 5 0 10"),
};
symbols["chat-thread"] = symbols.chats;
symbols.profile = symbols.contacts;
symbols.story = symbols.gigs;
symbols["gm-deck"] = symbols.settings;
