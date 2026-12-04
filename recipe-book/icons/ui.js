// Passed Down — UI glyphs (RB-KITCHEN-UI).
// The working marks for buttons and labels: the same pen as the illustrations, pared back to ink
// line only, with at most one small spot accent where it adds warmth. Drawn big on the 64 grid.
//
// Line weight: the app sets these at 14–26 px, where the house 2.6 line would print as a hairline
// (0.8 px at 20 px) beside bold labels. Each glyph's main strokes therefore sit in an inner
// <g stroke-width="4.2">, which gives the line at 22 px the same optical weight as an
// illustration's line at 36 px. Interior details stay at the standard 2.6.
// (To go back to the plain house line everywhere, strip the stroke-width attributes.)
//
// A few glyphs carry an invisible zero-area <path class="solid" d="M… v… z"/>: the renderer's line
// filter clips 12% beyond the ink group's bounding box, so a flat shape (minus, link) needs its
// box stretched or the stroke is cut to a sliver at sizes where the filter is on.

export const UI = {
  add: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M32 10c.800 14-.800 29 0 44M10 32c14-.800 29 .800 44 0"/></g></g>`,
  },

  minus: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M10 32c14-.800 29 .800 44 0"/></g><path class="solid" d="M32 18v28z"/></g>`,
  },

  // A pencil with a well-chewed end.
  edit: {
    art: `<g class="spot" transform="translate(2 2)"><path d="M42.500 13.500l6.300-6.300c2-2 4-1 3.500 1 2-.500 3 1 2.500 2.500 1.500.500 2.500 2.500 2 4.500l-6.300 6.300z"/></g>
<g class="ink"><g stroke-width="4.2"><path d="M14.900 41.100L48.800 7.200c2-2 4-1 3.500 1 2-.500 3 1 2.500 2.500 1.500.500 2.500 2.500 2 4.500L22.900 49.100"/><path d="M14.900 41.100L9 55l13.900-5.900"/></g><path d="M42.500 13.500l8 8"/><path class="solid" d="M8 56l3.200-7 3.800 3.800z"/></g>`,
  },

  // A little bin, lid ajar.
  delete: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M15 27l3 26c.300 2.500 2 4 4.500 4h19c2.500 0 4.200-1.500 4.500-4l3-26"/><path d="M12 26.500h40"/><path d="M10 21l43-8"/><path d="M25 18c-1-4 .500-6.500 3.500-7l6-1c3-.500 5 1 5.500 5"/></g><path d="M25.500 34l1 16M32 34v16M38.500 34l-1 16"/></g>`,
  },

  search: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M30 9c10 1 17 9 17 19S39 46 28 46 9 38 9 28 15 10 24 9"/><path d="M41.500 41.500L55.500 55.500"/></g><path d="M17.500 26c1-4 3.500-6.500 7.500-7.500"/></g>`,
  },

  heart: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M32 55C17 44 7 34 7 22c0-7 5.500-12 12-12 5.500 0 10 3 13 8.500 3-5.500 7.500-8.500 13-8.500 6.500 0 12 5 12 12 0 12-10 21.500-23 31.500"/></g></g>`,
  },

  'heart-filled': {
    art: `<g class="spot" transform="translate(2 2)"><path d="M32 55C17 44 7 34 7 22c0-7 5.500-12 12-12 5.500 0 10 3 13 8.500 3-5.500 7.500-8.500 13-8.500 6.500 0 12 5 12 12 0 12-10 22-25 33z"/></g>
<g class="ink"><g stroke-width="4.2"><path d="M32 55C17 44 7 34 7 22c0-7 5.500-12 12-12 5.500 0 10 3 13 8.500 3-5.500 7.500-8.500 13-8.500 6.500 0 12 5 12 12 0 12-10 21.500-23 31.500"/></g><path d="M15 23c.500-3.500 2.500-5.500 5.500-6"/></g>`,
  },

  star: {
    art: `<g class="spot3" transform="translate(2 2)"><path d="M32 9l6.500 16.100 17.300 1.200-13.300 11.100 4.200 16.800L32 45l-14.700 9.200 4.200-16.800L8.200 26.300l17.300-1.200z"/></g>
<g class="ink"><g stroke-width="4.2"><path d="M32 9l6.500 16.100 17.300 1.200-13.300 11.100 4.200 16.800L32 45l-14.700 9.200 4.200-16.800L8.200 26.300l17.300-1.200z"/></g></g>`,
  },

  share: {
    art: `<g class="spot" transform="translate(2 2)"><path d="M17 24.500c4 0 7.500 3.500 7.500 7.500s-3.500 7.500-7.500 7.500S9.500 36 9.500 32s3.500-7.500 7.500-7.500z"/></g>
<g class="ink"><g stroke-width="4.2"><path d="M17 24.500c4 0 7.500 3.500 7.500 7.500s-3.500 7.500-7.500 7.500S9.500 36 9.500 32s3.500-7.500 7.500-7.500z"/><path d="M46 7c4 0 7.500 3.500 7.500 7.500S50 22 46 22s-7.500-3.500-7.500-7.500S42 7 46 7zM46 42c4 0 7.500 3.500 7.500 7.500S50 57 46 57s-7.500-3.500-7.500-7.500S42 42 46 42z"/><path d="M24.500 27.500l14-8M24.500 36.500l14 8"/></g></g>`,
  },

  print: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M19 24V9h26v15"/><path d="M18 47.500h-6.500C9.500 47.500 8 46 8 44V28c0-2.500 1.500-4 4-4h40c2.500 0 4 1.500 4 4v16c0 2-1.500 3.500-3.500 3.500H46"/><path d="M18 38h28v18H18z"/><path d="M47.500 31h.01"/></g><path d="M24 45h16M24 50.500h9"/></g>`,
  },

  link: {
    art: `<g class="ink" transform="rotate(-45 32 32)"><g stroke-width="4.2"><path d="M35 23H12c-5 0-9 4-9 9s4 9 9 9h9"/><path d="M29 41h23c5 0 9-4 9-9s-4-9-9-9h-9"/></g><path class="solid" d="M32 18v28z"/></g>`,
  },

  copy: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M13 20h23c2 0 3 1 3 3v30c0 2-1 3-3 3H13c-2 0-3-1-3-3V23c0-2 1-3 3-3z"/><path d="M25 14v-3c0-2 1-3 3-3h23c2 0 3 1 3 3v30c0 2-1 3-3 3h-6"/></g><path d="M17.500 33h14M17.500 42h9"/></g>`,
  },

  calendar: {
    art: `<g class="spot" transform="translate(1.500 1.500)"><path d="M38 40h11v11H38z"/></g>
<g class="ink"><g stroke-width="4.2"><path d="M13 14h38c2.500 0 4 1.500 4 4v34c0 2.500-1.500 4-4 4H13c-2.500 0-4-1.500-4-4V18c0-2.500 1.500-4 4-4z"/><path d="M9 26h46"/><path d="M21 8v11M43 8v11"/><path d="M20 36h.01M32 36h.01M44 36h.01M20 46.500h.01M32 46.500h.01"/></g></g>`,
  },

  // A wicker shopping basket.
  basket: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M19 27c0-10 5-17 13-17s13 7 13 17"/><path d="M7 28h50"/><path d="M11 29l4 24c.400 2.500 2 4 4.500 4h25c2.500 0 4.100-1.500 4.500-4l4-24"/></g><path d="M23 36l1.500 14M32 36v14M41 36l-1.500 14"/></g>`,
  },

  check: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M9 34c5 4 9 8 14 14C31 34 42 22 55 12"/></g></g>`,
  },

  close: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M13 13c12 13 25 26 38 38M51 13C38 25 26 38 13 51"/></g></g>`,
  },

  back: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M54 32c-14-.800-28 .800-43 0M27 14C22 21 17 27 10 32c7 5 12 11 17 18"/></g></g>`,
  },

  forward: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M10 32c14-.800 28 .800 43 0M37 14c5 7 10 13 17 18-7 5-12 11-17 18"/></g></g>`,
  },

  up: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M32 54c-.800-14 .800-28 0-43M14 27c7-5 13-10 18-17 5 7 11 12 18 17"/></g></g>`,
  },

  down: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M32 10c-.800 14 .800 28 0 43M14 37c7 5 13 10 18 17 5-7 11-12 18-17"/></g></g>`,
  },

  clock: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M34 8c13 1 22 11 22 24S45 56 32 56 8 45 8 32C8 20 17 9 29 8"/><path d="M32 18v15l10 7"/></g></g>`,
  },

  // A plate with its fork and knife.
  servings: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M33.500 20.500c7 .500 11.500 6 11.500 13s-6 13-13 13-13-6-13-13c0-6.500 4.500-12 11-13"/><path d="M5 8v9c0 3.500 2 5.500 5 5.500s5-2 5-5.500V8M10 22.500V56"/><path d="M53 56V8c4 3 5.500 9 5.500 15 0 4-2 6.500-5.500 7"/></g><path d="M10 8v10"/><path d="M32 27.500c3.300 0 6 2.700 6 6s-2.700 6-6 6-6-2.700-6-6 2.700-6 6-6z"/></g>`,
  },

  flame: {
    art: `<g class="spot" transform="translate(1.500 1.500)"><path d="M32 34c1 4 6.500 7 6.500 12 0 4.500-3 7-6.500 7s-6.500-2.500-6.500-7c0-5 5.500-8 6.500-12z"/></g>
<g class="ink"><g stroke-width="4.2"><path d="M33 6c1 10 13 17 13 30 0 11-6 19-14 19s-14-8-14-19c0-6 3-10 6-13 1 4 2 7 5 9-1-9 1-18 4-26z"/></g></g>`,
  },

  'music-on': {
    art: `<g class="spot" transform="translate(2 2)"><path d="M26 46c0 3.500-3 6-7 6s-7-2.500-7-5.500 3-6 7-6 7 2 7 5.500zM53 40c0 3.500-3 6-7 6s-7-2.500-7-5.500 3-6 7-6 7 2 7 5.500z"/></g>
<g class="ink"><g stroke-width="4.2"><path d="M26 46V15l27-6v31"/><path d="M26 24.500l27-6"/><path d="M26 46c0 3.500-3 6-7 6s-7-2.500-7-5.500 3-6 7-6 7 2 7 5.500zM53 40c0 3.500-3 6-7 6s-7-2.500-7-5.500 3-6 7-6 7 2 7 5.500z"/></g></g>`,
  },

  'music-off': {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M26 46V15l27-6v31"/><path d="M26 24.500l27-6"/><path d="M26 46c0 3.500-3 6-7 6s-7-2.500-7-5.500 3-6 7-6 7 2 7 5.500zM53 40c0 3.500-3 6-7 6s-7-2.500-7-5.500 3-6 7-6 7 2 7 5.500z"/><path d="M8 8c16 15 32 31 48 48"/></g></g>`,
  },

  settings: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M28.300 7.300h7.400l1.200 6.300 4.600 1.900 5.400-3.600 5.200 5.200-3.600 5.400 1.900 4.600 6.300 1.200v7.400l-6.300 1.200-1.900 4.600 3.600 5.400-5.200 5.200-5.400-3.600-4.600 1.900-1.200 6.300h-7.400l-1.200-6.300-4.600-1.900-5.400 3.600-5.200-5.200 3.600-5.400-1.900-4.600-6.300-1.200v-7.400l6.300-1.200 1.900-4.600-3.600-5.400 5.200-5.200 5.400 3.600 4.600-1.900z"/><path d="M32 23.500c4.700 0 8.500 3.800 8.500 8.500s-3.800 8.500-8.500 8.500-8.500-3.800-8.500-8.500 3.800-8.500 8.500-8.500z"/></g></g>`,
  },

  // A kitchen funnel.
  filter: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M8 11h48L38 33v17l-12 7V33L8 11z"/></g><path d="M18 20.500h28"/></g>`,
  },

  sort: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M9 16c10-.500 20 .500 30 0M9 30c7-.500 15 .500 22 0M9 44c5-.500 9 .500 14 0"/><path d="M49 10c-.600 14 .600 28 0 42M41 44c3 2.500 6 5.500 8 9 2-3.500 5-6.500 8-9"/></g></g>`,
  },

  // A drawing pin.
  pin: {
    art: `<g class="spot" transform="translate(-1 5) rotate(30 32 32)"><path d="M25 7h14l2 15c5 0 9 2.500 10 7H13c1-4.500 5-7 10-7z"/></g>
<g class="ink" transform="translate(-3 3) rotate(30 32 32)"><g stroke-width="4.2"><path d="M21 7h22"/><path d="M25 7l-2 15M39 7l2 15"/><path d="M13 29c1-4.500 5-7 10-7h18c5 0 9 2.500 10 7z"/><path d="M32 29v27"/></g></g>`,
  },

  // A recipe card turning over.
  flip: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M13 26h38c2 0 3 1 3 3v24c0 2-1 3-3 3H13c-2 0-3-1-3-3V29c0-2 1-3 3-3z"/><path d="M13 18c9-9 27-10 38-2"/><path d="M52 6v11H41"/></g><path d="M17 36h30M17 45h18"/></g>`,
  },

  // A chef's hat.
  cook: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M19 40c-7-1-11-6-11-12 0-7 6-11 12-9 1-7 6-11 12-11s11 4 12 11c6-2 12 2 12 9 0 6-4 11-11 12"/><path d="M19 39v13c0 2 1 3 3 3h20c2 0 3-1 3-3V39"/><path d="M19 46.500h26"/></g><path d="M27 30v6M37 30v6"/></g>`,
  },

  // An egg timer.
  timer: {
    art: `<g class="spot" transform="translate(1.500 1.500)"><path d="M24 18h16c-1.500 4-5 6.500-8 10-3-3.500-6.500-6-8-10zM21 56c1-6 5-9 11-9s10 3 11 9z"/></g>
<g class="ink"><g stroke-width="4.2"><path d="M15 8h34M15 56h34"/><path d="M19 8c0 11 7 15 11 21.500 1 1.500 1 3.500 0 5C26 41 19 45 19 56M45 8c0 11-7 15-11 21.500-1 1.500-1 3.500 0 5C38 41 45 45 45 56"/></g><path d="M32 36v7"/></g>`,
  },

  import: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M32 7c-.600 10 .600 20 0 31M20 27c5 3.500 9 7.500 12 12 3-4.500 7-8.500 12-12"/><path d="M9 40v11c0 3 2 5 5 5h36c3 0 5-2 5-5V40"/></g></g>`,
  },

  export: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M32 40c-.600-10 .600-21 0-32M20 19c5-3.500 9-7.500 12-12 3 4.500 7 8.500 12 12"/><path d="M9 40v11c0 3 2 5 5 5h36c3 0 5-2 5-5V40"/></g></g>`,
  },

  camera: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M11 19h9l4-7h16l4 7h9c2.500 0 4 1.500 4 4v26c0 2.500-1.500 4-4 4H11c-2.500 0-4-1.500-4-4V23c0-2.500 1.500-4 4-4z"/><path d="M33 25c5.500.500 9 4.500 9 10s-4.500 10-10 10-10-4.500-10-10c0-5 3.500-9 8-10"/></g><path d="M27.500 34c.500-2.500 2-4 4.500-4.500"/><path d="M49.500 26h.01"/></g>`,
  },

  note: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M17 8h22l11 11v34c0 2-1 3-3 3H17c-2 0-3-1-3-3V11c0-2 1-3 3-3z"/><path d="M39 8v8c0 2 1 3 3 3h8"/></g><path d="M22 30h20M22 38h20M22 46h11"/></g>`,
  },

  drag: {
    art: `<g class="ink"><circle class="solid" cx="23" cy="15" r="4.400"/><circle class="solid" cx="41.500" cy="15.500" r="4.200"/><circle class="solid" cx="22.500" cy="32" r="4.200"/><circle class="solid" cx="41" cy="32" r="4.400"/><circle class="solid" cx="23" cy="49" r="4.300"/><circle class="solid" cx="41.500" cy="48.500" r="4.200"/></g>`,
  },

  globe: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M34 8c13 1 22 11 22 24S45 56 32 56 8 45 8 32C8 20 17 9 29 8"/><path d="M8 32h48"/></g><path d="M32 8c-9 7-13 15-13 24s4 17 13 24M32 8c9 7 13 15 13 24s-4 17-13 24"/><path d="M12.500 20h39M12.500 44h39"/></g>`,
  },

  home: {
    art: `<g class="spot" transform="translate(2 2)"><path d="M27 55V41c0-1 .500-2 2-2h6c1.500 0 2 1 2 2v14z"/></g>
<g class="ink"><g stroke-width="4.2"><path d="M7 31C16 24 24 17 32 9c8 8 16 15 25 22"/><path d="M14 27v25c0 2 1 3 3 3h30c2 0 3-1 3-3V27"/><path d="M44 19v-8h6v14"/></g><path d="M27 55V41c0-1 .500-2 2-2h6c1.500 0 2 1 2 2v14"/></g>`,
  },

  // The cookbook, with its ribbon.
  book: {
    art: `<g class="spot" transform="translate(2 2)"><path d="M33 8h10v20l-5-4.500-5 4.500z"/></g>
<g class="ink"><g stroke-width="4.2"><path d="M17 8h28c3 0 5 2 5 5v43H19c-3 0-5-2-5-5V11c0-2 1-3 3-3z"/><path d="M14 51c0-3 2-5 5-5h31"/></g><path d="M33 8v20l5-4.500 5 4.500V8"/></g>`,
  },

  tag: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M9 12c0-2 1-3 3-3h18c1.500 0 2.500.500 3.500 1.500l21 21c2 2 2 4 0 6L39.500 52.500c-2 2-4 2-6 0l-23-23C9.500 28.500 9 27.500 9 26z"/></g><path d="M24.500 21a3.800 3.800 0 1 0-7.600 0 3.800 3.800 0 1 0 7.600 0z"/></g>`,
  },

  download: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M32 7c-.600 11 .600 23 0 35M18 29c6 4 10 8 14 14 4-6 8-10 14-14"/><path d="M10 55c15-.800 29 .800 44 0"/></g></g>`,
  },

  eye: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M6 32c7-11 16-17 26-17s19 6 26 17c-7 11-16 17-26 17S13 43 6 32z"/></g><path d="M32 22.500c5.200 0 9.500 4.300 9.500 9.500s-4.300 9.500-9.500 9.500-9.500-4.300-9.500-9.500 4.300-9.500 9.500-9.500z"/><circle class="solid" cx="32" cy="32" r="4"/></g>`,
  },

  shuffle: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M8 18h9c7 0 11 5 15 14s8 14 15 14h8"/><path d="M48 38l8 8-8 8"/><path d="M8 46h9c4 0 7-2 9.500-5M37.500 23c2.500-3 5.500-5 9.500-5h8"/><path d="M48 10l8 8-8 8"/></g></g>`,
  },

  list: {
    art: `<g class="ink"><circle class="solid" cx="11" cy="16" r="3.600"/><circle class="solid" cx="11.500" cy="32" r="3.600"/><circle class="solid" cx="11" cy="48" r="3.600"/><g stroke-width="4.2"><path d="M23 16c10-.500 21 .500 31 0M23 32c10-.500 21 .500 31 0M23 48c10-.500 21 .500 31 0"/></g></g>`,
  },

  grid: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M12 9h13c2 0 3 1 3 3v13c0 2-1 3-3 3H12c-2 0-3-1-3-3V12c0-2 1-3 3-3zM39 9h13c2 0 3 1 3 3v13c0 2-1 3-3 3H39c-2 0-3-1-3-3V12c0-2 1-3 3-3zM12 36h13c2 0 3 1 3 3v13c0 2-1 3-3 3H12c-2 0-3-1-3-3V39c0-2 1-3 3-3zM39 36h13c2 0 3 1 3 3v13c0 2-1 3-3 3H39c-2 0-3-1-3-3V39c0-2 1-3 3-3z"/></g></g>`,
  },

  // Two grown-ups, one little one, and what holds them together.
  family: {
    art: `<g class="spot" transform="translate(1.500 1.500)"><path d="M32 18c-4.500-3.500-7-6-7-9.500 0-2.500 1.800-4 4-4 1.200 0 2.300.600 3 1.800.700-1.200 1.800-1.800 3-1.800 2.200 0 4 1.500 4 4 0 3.500-2.500 6-7 9.500z"/></g>
<g class="ink"><g stroke-width="4.2"><path d="M15.500 14c4 0 7.500 3.500 7.500 7.500S19.500 29 15.500 29 8 25.500 8 21.500s3.500-7.500 7.500-7.500zM48.500 14c4 0 7.500 3.500 7.500 7.500S52.500 29 48.500 29 41 25.500 41 21.500s3.500-7.500 7.500-7.500z"/><path d="M5 54c0-10 4-17 10.500-17 2 0 3.500.500 5 1.500M59 54c0-10-4-17-10.500-17-2 0-3.500.500-5 1.500"/><path d="M32 33.500c3.600 0 6.500 2.900 6.500 6.500s-2.900 6.500-6.500 6.500-6.500-2.900-6.500-6.500 2.900-6.500 6.500-6.500z"/><path d="M21.500 57.500c0-5 4.500-8 10.500-8s10.500 3 10.500 8"/></g></g>`,
  },

  sparkle: {
    art: `<g class="spot3" transform="translate(2 2)"><path d="M26 14c2 12 7 18 21 22-14 4-19 10-21 22-2-12-7-18-21-22 14-4 19-10 21-22z"/></g>
<g class="ink"><g stroke-width="4.2"><path d="M26 14c2 12 7 18 21 22-14 4-19 10-21 22-2-12-7-18-21-22 14-4 19-10 21-22z"/></g><path d="M49 6c1 5.500 3.500 8 9 9.500-5.500 1.500-8 4-9 9.500-1-5.500-3.500-8-9-9.500 5.500-1.500 8-4 9-9.500z"/></g>`,
  },

  info: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M34 8c13 1 22 11 22 24S45 56 32 56 8 45 8 32C8 20 17 9 29 8"/><path d="M32 29c.500 6-.500 11 0 17"/></g><circle class="solid" cx="32" cy="19.500" r="3"/></g>`,
  },

  undo: {
    art: `<g class="ink"><g stroke-width="4.2"><path d="M13 24h25c9 0 16 7 16 15.500S47 55 38 55H22"/><path d="M25 11L12 24l13 13"/></g></g>`,
  },
};
