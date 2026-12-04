// Cutting Room icon set — one 24-unit grid, one 1.6 stroke, round caps and joins.
// Solid shapes (transport glyphs) are filled with the same rounded stroke so weights match.

const S = (d) => d; // stroked
const P = {
  // ── transport ─────────────────────────────────────────────
  play: '<path class="solid" d="M8.2 5.6v12.8L18.6 12z"/>',
  pause: '<rect class="solid" x="6.6" y="5.6" width="3.4" height="12.8" rx=".8"/><rect class="solid" x="14" y="5.6" width="3.4" height="12.8" rx=".8"/>',
  stop: '<rect class="solid" x="6.5" y="6.5" width="11" height="11" rx="1.6"/>',
  'frame-back': '<path d="M15.5 7l-5.5 5 5.500 5"/><path d="M7 7v10"/>',
  'frame-fwd': '<path d="M8.500 7l5.500 5-5.500 5"/><path d="M17 7v10"/>',
  'cut-prev': '<path class="solid" d="M18.500 6.500v11L10 12z"/><path d="M6 6v12"/>',
  'cut-next': '<path class="solid" d="M5.500 6.500v11L14 12z"/><path d="M18 6v12"/>',
  loop: '<path d="M16.500 3.500l3 3-3 3"/><path d="M4.500 11.500v-1a4 4 0 0 1 4-4h11"/><path d="M7.500 20.500l-3-3 3-3"/><path d="M19.500 12.500v1a4 4 0 0 1-4 4h-11"/>',
  fullscreen: '<path d="M4.500 9.500v-5h5M19.500 9.500v-5h-5M4.500 14.500v5h5M19.500 14.500v5h-5"/>',
  'fullscreen-exit': '<path d="M9.500 4.500v5h-5M14.500 4.500v5h5M9.500 19.500v-5h-5M14.500 19.500v-5h5"/>',

  // ── history ───────────────────────────────────────────────
  undo: '<path d="M8.500 5.500l-4 4 4 4"/><path d="M4.500 9.500H14a5.500 5.500 0 0 1 0 11h-3.500"/>',
  redo: '<path d="M15.500 5.500l4 4-4 4"/><path d="M19.500 9.500H10a5.500 5.500 0 0 0 0 11h3.500"/>',
  revert: '<path d="M4.500 5v5h5"/><path d="M5.200 14.500a7.500 7.500 0 1 0 1.300-7.300L4.500 10"/><circle class="solid" cx="12" cy="12.500" r="1.200"/>',

  // ── the bench: cutting tools ──────────────────────────────
  razor: '<path d="M3.500 8.500h2l1.200-2.500h10.600l1.200 2.500h2v7h-2l-1.200 2.500H6.700l-1.200-2.500h-2z"/><path d="M9.500 12h5"/><circle class="solid" cx="7.300" cy="12" r=".7"/><circle class="solid" cx="16.700" cy="12" r=".7"/>',
  splice: '<path d="M2.500 7.500h7.500v9H2.500"/><path d="M21.500 7.500H14v9h7.500"/><path d="M8 19.500l5-15h3l-5 15z"/>',
  trim: '<path d="M8.500 5H5v14h3.500"/><path d="M10.500 12H20"/><path d="M16.500 8.500L20 12l-3.500 3.500"/>',
  trash: '<path d="M4.500 7h15"/><path d="M9.500 7V4.500h5V7"/><path d="M6.500 7l.8 12.500h9.400L17.500 7"/><path d="M10.200 10.500V16M13.800 10.500V16"/>',
  duplicate: '<rect x="8.500" y="8.500" width="11" height="11" rx="1.600"/><path d="M15.500 8.500V6.100a1.600 1.600 0 0 0-1.600-1.600H6.100a1.600 1.600 0 0 0-1.600 1.600v7.800a1.600 1.600 0 0 0 1.600 1.600h2.400"/>',
  move: '<path d="M8 8.500L4.500 12 8 15.500M16 8.500l3.500 3.500-3.500 3.500"/><path d="M4.500 12h15"/>',
  insert: '<rect x="3.500" y="6" width="17" height="12" rx="1.600"/><path d="M12 9.300v5.400M9.300 12h5.400"/>',
  magnet: '<path d="M5.500 4.500h4V12a2.500 2.500 0 0 0 5 0V4.500h4V12a6.500 6.500 0 0 1-13 0z"/><path d="M5.500 8h4M14.500 8h4"/>',

  // ── clip properties ───────────────────────────────────────
  speed: '<path d="M4.600 17a8 8 0 1 1 14.800 0"/><path d="M12 14l4-5.500"/><circle class="solid" cx="12" cy="14" r="1.300"/>',
  look: '<circle cx="12" cy="9" r="4.700"/><circle cx="8.300" cy="14.700" r="4.700"/><circle cx="15.700" cy="14.700" r="4.700"/>',
  adjust: '<path d="M4.500 6.500h6.300M15.200 6.500h4.300M4.500 12h2.300M11.200 12h8.300M4.500 17.500h8.300M17.200 17.500h2.300"/><circle cx="13" cy="6.500" r="2.200"/><circle cx="9" cy="12" r="2.200"/><circle cx="15" cy="17.500" r="2.200"/>',
  fit: '<rect x="3.500" y="5.500" width="17" height="13" rx="1.600"/><path d="M8.500 9.800L6.300 12l2.200 2.200M15.500 9.800l2.200 2.200-2.200 2.200"/>',
  'push-in': '<rect x="3.500" y="5.500" width="17" height="13" rx="1.600"/><rect x="8.500" y="9.300" width="7" height="5.400" rx=".8"/><path d="M4 6l4.500 3.300M20 6l-4.500 3.300M4 18l4.500-3.300M20 18l-4.500-3.300"/>',
  transition: '<path d="M3.500 6.500h8v11h-8z"/><path d="M11.500 6.500h9v11h-9"/><path d="M11.500 17.500l9-11"/>',
  text: '<path d="M5 7.500v-2h14v2"/><path d="M12 5.500v13"/><path d="M9.300 18.500h5.400"/>',
  music: '<path d="M9 17.500V6.300l10-2.300v11.500"/><circle cx="6.600" cy="17.500" r="2.400"/><circle cx="16.600" cy="15.500" r="2.400"/>',
  volume: '<path d="M4 9.500v5h3.500l4.500 4V5.500l-4.500 4z"/><path d="M15.500 9.200a4 4 0 0 1 0 5.600"/><path d="M18.200 6.800a7.500 7.500 0 0 1 0 10.400"/>',
  mute: '<path d="M4 9.500v5h3.500l4.500 4V5.500l-4.500 4z"/><path d="M15.500 9.500l5 5M20.500 9.500l-5 5"/>',
  wave: '<path d="M3.500 12h1.500M7.500 8.500v7M10.500 5.500v13M13.500 9v6M16.500 7v10M19.500 10.500v3"/>',
  fade: '<path d="M3.500 18.500C9 18.500 9 5.500 14.500 5.500h6"/><path d="M3.500 18.500h17"/>',
  duck: '<path d="M3.500 7.500h4.500c2 0 2 8 4 8s2-8 4-8h4.500"/><path d="M3.500 19h17"/>',

  // ── things ────────────────────────────────────────────────
  film: '<rect x="4" y="3.500" width="16" height="17" rx="1.600"/><path d="M8 3.500v17M16 3.500v17M4 8h4M4 12h4M4 16h4M16 8h4M16 12h4M16 16h4"/>',
  reel: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="1.300"/><circle cx="12" cy="6.900" r="1.700"/><circle cx="7.600" cy="14.550" r="1.700"/><circle cx="16.400" cy="14.550" r="1.700"/>',
  clap: '<path d="M4 10.500h16v8a1.600 1.600 0 0 1-1.600 1.600H5.600A1.600 1.600 0 0 1 4 18.500z"/><path d="M4 10.500l-.800-3.100 15.600-3.700.800 3.100z"/><path d="M8.300 6.200l1.900 3.100M13 5.100l1.900 3.100"/>',
  image: '<rect x="3.500" y="5" width="17" height="14" rx="1.600"/><circle cx="8.500" cy="9.800" r="1.500"/><path d="M4 16.500l4.500-4 3.500 3 3-2.500 5 4.500"/>',
  flask: '<path d="M9.500 3.500h5"/><path d="M10.300 3.500v6L5 18.300a1.500 1.500 0 0 0 1.300 2.200h11.400a1.500 1.500 0 0 0 1.300-2.200L13.700 9.500v-6"/><path d="M7.500 15h9"/>',
  eye: '<path d="M2.500 12s3.500-6.500 9.500-6.500 9.500 6.500 9.500 6.500-3.500 6.500-9.500 6.500S2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>',
  export: '<path d="M12 15V4"/><path d="M8 8l4-4 4 4"/><path d="M4.500 13.500v4.900a1.600 1.600 0 0 0 1.600 1.600h11.800a1.600 1.600 0 0 0 1.600-1.600v-4.900"/>',
  download: '<path d="M12 4v11"/><path d="M8 11l4 4 4-4"/><path d="M4.500 15.500v2.900a1.600 1.600 0 0 0 1.600 1.600h11.800a1.600 1.600 0 0 0 1.600-1.600v-2.900"/>',
  'drop-in': '<path d="M12 3.500v9.500"/><path d="M8.300 9.500L12 13l3.700-3.500"/><path d="M3.500 13.500l2.200-6h2.800M20.500 13.500l-2.200-6h-2.800"/><path d="M3.500 13.500v5a1.600 1.600 0 0 0 1.600 1.600h13.800a1.600 1.600 0 0 0 1.600-1.600v-5h-5.200a3.300 3.300 0 0 1-6.600 0z"/>',
  clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.300V12l3.200 2"/>',
  marker: '<path d="M6.500 4.500h11v9L12 19.500l-5.500-6z"/>',
  layers: '<path d="M12 4l8.500 4.500L12 13 3.500 8.500z"/><path d="M3.500 12.500L12 17l8.500-4.500"/><path d="M3.500 16L12 20.500l8.500-4.500"/>',
  keyboard: '<rect x="2.500" y="6" width="19" height="12" rx="1.800"/><path d="M6 9.800h.01M9 9.800h.01M12 9.800h.01M15 9.800h.01M18 9.800h.01M6 12.500h.01M18 12.500h.01M8.500 15h7"/>',
  pencil: '<path d="M4.500 19.500l1-4.500L16.300 4.200a1.700 1.700 0 0 1 2.400 0l1.100 1.100a1.700 1.700 0 0 1 0 2.400L9 18.500z"/><path d="M14.500 6l3.500 3.500"/>',
  tool: '<path d="M14.200 6.300a4 4 0 0 0-5.300 5.300L4 16.500 7.500 20l4.900-4.900a4 4 0 0 0 5.300-5.300L15 12.500 11.500 9z"/>',
  list: '<path d="M8.500 6.500h11M8.500 12h11M8.500 17.500h11"/><path d="M4.500 6.500h.01M4.500 12h.01M4.500 17.500h.01"/>',
  ratio: '<rect x="3.500" y="6" width="17" height="12" rx="1.600"/><path d="M7 12.500V9.500h3M17 11.500v3h-3"/>',

  // ── transitions (picker glyphs) ───────────────────────────
  'tr-cut': '<rect x="3.500" y="6" width="17" height="12" rx="1.600"/><path d="M12 3.500v17"/>',
  'tr-fade': '<rect x="3.500" y="6" width="17" height="12" rx="1.600"/><path class="solid" d="M9.500 6.500h5v11h-5z"/>',
  'tr-dissolve': '<rect x="3.500" y="6" width="11" height="12" rx="1.600"/><rect x="9.500" y="6" width="11" height="12" rx="1.600"/>',
  'tr-wipe-left': '<rect x="3.500" y="6" width="17" height="12" rx="1.600"/><path d="M14.500 6v12"/><path d="M11.500 12H6.500M8.500 9.800L6.300 12l2.200 2.200"/>',
  'tr-wipe-right': '<rect x="3.500" y="6" width="17" height="12" rx="1.600"/><path d="M9.500 6v12"/><path d="M12.500 12h5M15.500 9.800l2.200 2.200-2.200 2.200"/>',
  'tr-slide-up': '<rect x="3.500" y="6" width="17" height="12" rx="1.600"/><path d="M3.500 14.500h17"/><path d="M12 12V8.300M9.800 10.300L12 8.100l2.200 2.200"/>',
  'tr-slide-left': '<rect x="3.500" y="6" width="17" height="12" rx="1.600"/><path d="M17.500 9v6"/><path d="M14.500 12H7M9.200 9.800L7 12l2.200 2.200"/>',
  'tr-zoom-in': '<rect x="3.500" y="6" width="17" height="12" rx="1.600"/><path d="M10 10.700L7 8.700M14 10.700l3-2M10 13.300l-3 2M14 13.300l3 2"/>',
  'tr-flash': '<rect x="3.500" y="6" width="17" height="12" rx="1.600"/><path d="M12 8.500v7M8.500 12h7M9.600 9.600l4.800 4.800M14.400 9.600l-4.800 4.800"/>',

  // ── ui ────────────────────────────────────────────────────
  plus: '<path d="M12 5.500v13M5.500 12h13"/>',
  minus: '<path d="M5.500 12h13"/>',
  close: '<path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  alert: '<path d="M12 4.500L21 19.500H3z"/><path d="M12 10v4.500"/><path d="M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="8.500"/><path d="M12 11v5.500"/><path d="M12 7.800h.01"/>',
  help: '<circle cx="12" cy="12" r="8.500"/><path d="M9.500 9.700a2.600 2.600 0 1 1 3.700 2.400c-.8.400-1.200.9-1.200 1.900"/><path d="M12 16.800h.01"/>',
  send: '<path d="M12 19V5.500"/><path d="M6.500 11L12 5.500l5.500 5.500"/>',
  'chev-down': '<path d="M6.500 9.500l5.500 5.500 5.500-5.500"/>',
  'chev-right': '<path d="M9.500 6.500L15 12l-5.500 5.500"/>',
  'zoom-in': '<circle cx="10.500" cy="10.500" r="6"/><path d="M15 15l5 5"/><path d="M10.500 8v5M8 10.500h5"/>',
  'zoom-out': '<circle cx="10.500" cy="10.500" r="6"/><path d="M15 15l5 5"/><path d="M8 10.500h5"/>',
  'fit-width': '<path d="M4 5v14M20 5v14"/><path d="M7.500 12h9"/><path d="M10 9.500L7.500 12l2.500 2.500M14 9.500l2.500 2.500-2.500 2.500"/>',
  grip: '<path d="M9 6.500h.01M9 12h.01M9 17.500h.01M15 6.500h.01M15 12h.01M15 17.500h.01"/>',
  dot: '<circle class="solid" cx="12" cy="12" r="2.500"/>',
  new: '<path d="M13.500 3.500h-7A1.600 1.600 0 0 0 4.900 5.100v13.800a1.600 1.600 0 0 0 1.600 1.600h11a1.600 1.600 0 0 0 1.600-1.600V9z"/><path d="M13.500 3.500V9h5.600"/><path d="M12 12v5M9.500 14.500h5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1"/><path d="M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>',
  power: '<path d="M12 3.500v8"/><path d="M7 6.500a7.500 7.500 0 1 0 10 0"/>',
};

/** Returns SVG markup for an icon. `size` is the rendered pixel size. */
export function icon(name, size = 16, cls = '') {
  const body = P[name] || P.dot;
  return `<svg class="ic ic-${name} ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

export function hasIcon(name) { return name in P; }
export const ICON_NAMES = Object.keys(P);

/** Animated two-spoke reel used as the agent's identity. */
export function reelMark(size = 22) {
  return `<svg class="reelmark" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <g class="reelmark-spin">
      <circle cx="12" cy="12" r="9"/>
      <circle cx="12" cy="6.700" r="1.900"/>
      <circle cx="7.400" cy="14.650" r="1.900"/>
      <circle cx="16.600" cy="14.650" r="1.900"/>
    </g>
    <circle class="solid" cx="12" cy="12" r="1.500"/>
  </svg>`;
}

/** Pick an icon for an agent tool call from its name. */
export function toolIcon(name = '', label = '') {
  const n = String(name).toLowerCase().replace(/^mcp__[^_]+__/, '');
  const has = (...keys) => keys.some((k) => n.includes(k));
  if (n === 'update_clip' && label) {
    // one tool, many jobs: let the human-readable label choose the picture
    const l = label.toLowerCase();
    if (/dissolve|fade|wipe|slide|flash|transition|cut in|zoom in$|: cut/.test(l)) return 'transition';
    if (/look|grade|warm|cool|vivid|film|mono|noir|golden|teal|faded|bright|contrast|satur/.test(l)) return 'look';
    if (/speed|slow|fast|×|x\b/.test(l)) return 'speed';
    if (/mute|volume|sound|quiet|loud/.test(l)) return 'volume';
    if (/zoom|push|pull/.test(l)) return 'push-in';
    if (/fit|fill|frame|contain|cover/.test(l)) return 'fit';
  }
  if (has('contact', 'frame', 'watch', 'look_at', 'view', 'see', 'inspect', 'analy', 'scene', 'preview_time', 'peek')) return 'eye';
  if (has('split', 'razor', 'cut_at')) return 'razor';
  if (has('trim')) return 'trim';
  if (has('remove', 'delete', 'clear')) return 'trash';
  if (has('move', 'reorder')) return 'move';
  if (has('duplicate')) return 'duplicate';
  if (has('transition')) return 'transition';
  if (has('text', 'title', 'caption')) return 'text';
  if (has('audio', 'music', 'sound', 'volume')) return 'music';
  if (has('render', 'export')) return 'export';
  if (has('look', 'grade', 'adjust', 'color', 'colour')) return 'look';
  if (has('speed')) return 'speed';
  if (has('set_timeline', 'assemble', 'build', 'rough')) return 'clap';
  if (has('add_clip', 'insert', 'append')) return 'insert';
  if (has('update_clip')) return 'adjust';
  if (has('setting', 'aspect')) return 'ratio';
  if (has('name')) return 'pencil';
  if (has('note')) return 'pencil';
  if (has('list', 'get_', 'read', 'project', 'timeline', 'media')) return 'list';
  if (has('ask')) return 'help';
  return 'tool';
}
