// Marlow Bay icon set — "enamel pictogram" style: solid ink silhouettes on a 24 grid with
// cut-out details, the way a signwriter would stencil a symbol onto a shop plate.
// Markup classes:  (none) = solid in currentColor · k = cut-out fill · s = stroke in currentColor
//                  ks = cut-out stroke · kf = cut-out fill with an ink outline.

const I = {
  // ---- HUD ------------------------------------------------------------------------------------
  coin: '<circle cx="12" cy="12" r="9.6"/><circle class="ks" cx="12" cy="12" r="7.3" stroke-width="1.1"/><path class="ks" stroke-width="1.7" d="M14.4 9.8c-.5-.8-1.3-1.2-2.4-1.2-1.3 0-2.2.7-2.2 1.7 0 2.2 4.7 1 4.7 3.4 0 1-1 1.8-2.4 1.8-1.1 0-2-.4-2.6-1.3M12 7.2v9.6"/>',
  lamp: '<path d="M6.5 15.6v-4.3a5.5 5.5 0 0 1 11 0v4.3z"/><rect x="4" y="16.6" width="16" height="4.2" rx="1.6"/><path class="ks" stroke-width="1.6" d="M9.5 11.4a2.6 2.6 0 0 1 2-2.3"/><path class="s" d="M12 1.5v1.9M4.3 4.4l1.4 1.4M19.7 4.4l-1.4 1.4"/>',
  clock: '<circle cx="12" cy="12" r="9.6"/><path class="ks" stroke-width="2" d="M12 6.6V12l3.7 2.3"/>',
  timer: '<circle cx="12" cy="13.6" r="8.2"/><rect x="9.8" y="1.6" width="4.4" height="3.2" rx="1"/><path class="ks" stroke-width="2" d="M12 9v4.6"/><path class="s" d="M18.6 6.2l1.6-1.6"/>',
  sun: '<circle cx="12" cy="12" r="4.7"/><path class="s" d="M12 2.2v2.5M12 19.3v2.5M2.2 12h2.5M19.3 12h2.5M5.1 5.1l1.8 1.8M17.1 17.1l1.8 1.8M5.1 18.9l1.8-1.8M17.1 6.9l1.8-1.8"/>',
  moon: '<path d="M20.4 14.7A8.7 8.7 0 1 1 9.3 3.6a7 7 0 0 0 11.1 11.1z"/>',
  steer: '<circle class="s" stroke-width="2.6" cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="2.5"/><path class="s" stroke-width="2.4" d="M3.6 11h16.8M12 14.4v6"/>',
  shoeprint: '<path d="M9.2 2.5c2.4 0 4 2.3 4 5.6 0 2.600-.7 4.300-.7 6.100H6.900c0-1.800-1.300-3.700-1.300-6.300 0-3.200 1.400-5.400 3.600-5.400zM7 16h5.400v2.200a2.700 2.700 0 0 1-5.400 0z"/><path d="M17.400 9.500c1.700 0 2.900 1.600 2.900 3.900 0 1.800-.5 3-.5 4.300h-4c0-1.300-.9-2.600-.9-4.400 0-2.200 1-3.800 2.500-3.800zM15.900 19.100h3.900v1a1.950 1.950 0 0 1-3.900 0z"/>',

  // ---- map blips ----------------------------------------------------------------------------------
  mission: '<rect x="10.1" y="3.4" width="3.8" height="11.2" rx="1.9"/><circle cx="12" cy="18.7" r="2.2"/>',
  dest: '<path d="M12 2a7.6 7.6 0 0 0-7.6 7.6C4.4 15 12 22 12 22s7.6-7 7.6-12.4A7.6 7.6 0 0 0 12 2z"/><circle class="k" cx="12" cy="9.6" r="2.9"/>',
  pickup: '<path d="M12 2.5l8.7 4.300v10.400L12 21.500l-8.700-4.300V6.800z"/><path class="ks" stroke-width="1.6" d="M3.800 7.100L12 11.200l8.200-4.100M12 11.200v9.700"/>',
  police: '<path d="M6.5 15.6v-4.3a5.5 5.5 0 0 1 11 0v4.3z"/><rect x="4" y="16.6" width="16" height="4.2" rx="1.6"/><path class="s" d="M12 1.500v1.900M4.300 4.400l1.400 1.400M19.700 4.400l-1.400 1.400"/>',
  garage: '<path class="s" stroke-width="4.200" d="M5.600 18.400l7.800-7.800"/><circle cx="16.400" cy="7.600" r="4.900"/><rect class="k" x="14.700" y="1.400" width="3.400" height="6.600" rx=".5" transform="rotate(45 16.400 7.600)"/>',
  'paint-shop': '<rect x="3" y="3" width="14.500" height="6.600" rx="1.800"/><path class="s" d="M17.500 6.300h3v5.300H12v2.900"/><rect x="10.200" y="14" width="3.600" height="7.600" rx="1.400"/>',
  'clothing-shop': '<path d="M8.600 3.200L2.800 6.400l2.300 4.400 2.500-1.300v11.300h8.800V9.500l2.500 1.300 2.300-4.400-5.800-3.200a3.400 3.400 0 0 1-6.800 0z"/>',
  home: '<path d="M12 2.700l9.900 8.500h-2.700v9.600h-5.100v-6h-4.200v6H4.800v-9.600H2.100z"/>',
  race: '<rect x="3.600" y="2.600" width="2.400" height="19" rx="1.200"/><path d="M7 4h13.400v10H7z"/><path class="k" d="M10.350 4h3.350v3.330h-3.350zM17.050 4h3.350v3.330h-3.350zM7 7.330h3.350v3.340H7zM13.700 7.330h3.350v3.340H13.700zM10.350 10.670h3.350V14h-3.350zM17.050 10.670h3.350V14h-3.350z"/>',
  poi: '<path d="M12 2.200l2.500 7.300 7.300 2.500-7.300 2.500-2.500 7.300-2.500-7.300L2.200 12l7.300-2.500z"/>',
  player: '<path d="M12 2l8 19-8-4.600L4 21z"/>',

  // ---- landmarks ----------------------------------------------------------------------------------
  lighthouse: '<path d="M9.300 9.200h5.400l1.800 12.300h-9z"/><path d="M8.500 5.200h7v3h-7z"/><path d="M12 1.500l3.700 2.900H8.300z"/><path class="k" d="M8.800 13.200h6.400l.400 2.800H8.400z"/><path class="s" stroke-width="1.500" d="M17.600 6.600l3.900-1.300M17.600 6.800l3.900 1.500M6.400 6.600L2.500 5.300M6.400 6.800L2.500 8.300"/>',
  wheel: '<circle class="s" cx="12" cy="10.400" r="7.700"/><path class="s" stroke-width="1.300" d="M12 2.700v15.400M4.300 10.400h15.400M6.600 5l10.800 10.800M17.400 5L6.600 15.800"/><circle cx="12" cy="10.400" r="1.900"/><path class="s" d="M12 10.400L7.800 21.500M12 10.400l4.200 11.100M5.500 21.500h13"/>',
  anchor: '<circle class="s" cx="12" cy="4.900" r="2.400"/><path class="s" d="M12 7.300V21M8.200 11h7.600M4 14.200c.6 4 3.800 6.800 8 6.800s7.400-2.800 8-6.800"/>',
  tower: '<path class="s" d="M8.300 21.500L11 6.500h2l2.700 15M9.200 16.500h5.600M10.100 11.800h3.800"/><circle cx="12" cy="3.800" r="1.900"/><path class="s" stroke-width="1.500" d="M6.400 1.800a6.600 6.600 0 0 0 0 4.400M17.600 1.800a6.600 6.600 0 0 1 0 4.400"/>',
  bridge: '<path class="s" d="M2 16.500h20M6 21V7.500M18 21V7.500M6 8.200c2.600 5.600 9.400 5.600 12 0M2 12.800c1.600-.6 3-2 4-4.600M22 12.800c-1.600-.6-3-2-4-4.600"/>',
  landmark: '<path d="M4.500 19.500h15V22h-15zM6.500 8.800h11V11h-11zM7.800 11h2.400v8.500H7.800zM13.800 11h2.400v8.500h-2.400zM12 2.300l6.800 5.500H5.200z"/>',
  ship: '<path d="M2.800 14.200h18.400l-2.500 6.300H5.300z"/><path d="M7 9.600h8.400v3.500H7z"/><path d="M10 5h3.600v3.600H10z"/><path class="s" stroke-width="1.500" d="M17 13V7.500"/>',
  crane: '<path class="s" d="M7 21.500v-17l13 3.600M7 8.100h13M17.200 8.100v5.600"/><path d="M3.800 19.800h7V22h-7z"/><rect x="15.400" y="13.700" width="3.600" height="3.200" rx=".6"/>',
  clocktower: '<path d="M8 21.800V9.500h8v12.300z"/><path d="M12 1.800l5.200 6.700H6.800z"/><circle class="k" cx="12" cy="13.600" r="2.500"/><path class="s" stroke-width="1.100" d="M12 12.300v1.300l.9.600"/>',
  statue: '<circle cx="12" cy="6.800" r="4.300"/><circle class="k" cx="12" cy="6.800" r="1.700"/><path d="M9.700 11.800h4.600l1.500 6.200H8.200z"/><rect x="5.500" y="18.500" width="13" height="3.200" rx="1"/>',
  tree: '<circle cx="12" cy="9.300" r="7.300"/><rect x="10.500" y="14.500" width="3" height="7.500" rx="1"/><path d="M7 20.500h10v2H7z"/>',
  fuel: '<path d="M4 21V4.500a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2V21z"/><rect class="k" x="6.200" y="5" width="6.600" height="5" rx=".8"/><path class="s" d="M15 12h2a1.800 1.800 0 0 1 1.800 1.800v3.900a1.600 1.600 0 0 0 3.200 0V8.600L19.400 6"/><path d="M2.500 20.300h14v2.200h-14z"/>',
  market: '<path d="M3.200 3.500h17.600l1.700 6.300a2.900 2.900 0 0 1-5.300.9 2.900 2.900 0 0 1-5.200 0 2.900 2.900 0 0 1-5.200 0 2.900 2.900 0 0 1-5.300-.9z"/><path d="M4.300 13.800h15.400v7.700H4.300z"/><rect class="k" x="12.800" y="15.800" width="4.400" height="5.700"/>',
  diner: '<path d="M5.800 2.400v6.100a2.700 2.700 0 0 0 1.900 2.600v10.500h2.100V11.100a2.700 2.700 0 0 0 1.900-2.600V2.400h-1.500v5.700h-.7V2.400H8v5.700h-.7V2.400zM14.800 2.400c2.600 1 4 3.600 4 7.100v3.400h-1.900v8.700h-2.100z"/>',
  parking: '<rect x="2.800" y="2.800" width="18.400" height="18.400" rx="4.200"/><path class="k" fill-rule="evenodd" d="M8.800 6.300h4.600a3.900 3.900 0 0 1 0 7.800h-2.200v3.600H8.800zM11.200 8.500v3.400h2a1.700 1.700 0 0 0 0-3.400z"/>',
  parasol: '<path d="M12 2.800a9.600 9.600 0 0 1 9.600 8.700c-1.500-1-3.200-1-4.800 0-1.500-1-3.200-1-4.800 0-1.600-1-3.300-1-4.800 0-1.600-1-3.300-1-4.800 0A9.600 9.600 0 0 1 12 2.800z"/><path class="s" d="M12 11.500V21M7.500 21.500h9"/>',
  cocktail: '<path d="M3.800 3.800h16.400l-7 8.900V19h3.400v2.500H7.400V19h3.400v-6.300z"/><path class="ks" stroke-width="1.500" d="M7.800 6.800h8.400"/>',
  pier: '<path d="M2 9.500h20v3H2z"/><path d="M4.500 12.500h2.200V19H4.500zM10.900 12.500h2.200V19h-2.200zM17.300 12.500h2.200V19h-2.200z"/><path class="s" stroke-width="1.600" d="M2 21.200c1.700-1.300 3.300-1.300 5 0s3.300 1.300 5 0 3.300-1.300 5 0 3.300 1.300 5 0"/>',

  // ---- phone apps + job kinds -----------------------------------------------------------------------
  jobs: '<rect x="4.500" y="4" width="15" height="17.600" rx="2.200"/><rect class="kf" x="8.300" y="1.900" width="7.400" height="4.400" rx="1.400" stroke-width="1.600"/><path class="ks" stroke-width="1.700" d="M8 11h8M8 14.400h8M8 17.800h5"/>',
  stats: '<rect x="3.400" y="12.500" width="4.600" height="8.700" rx="1"/><rect x="9.700" y="7.500" width="4.600" height="13.700" rx="1"/><rect x="16" y="2.800" width="4.600" height="18.400" rx="1"/>',
  taxi: '<path d="M5.600 10.200l1.600-3.800A2 2 0 0 1 9 5.200h6a2 2 0 0 1 1.800 1.200l1.600 3.800a2.600 2.600 0 0 1 2.100 2.600v4.400h-2.200v1.500a1.300 1.300 0 0 1-1.300 1.300h-.4a1.300 1.300 0 0 1-1.300-1.300v-1.500H8.700v1.500a1.300 1.300 0 0 1-1.300 1.300H7a1.300 1.300 0 0 1-1.300-1.300v-1.500H3.500v-4.400a2.600 2.600 0 0 1 2.100-2.600z"/><path class="k" d="M7.900 9.900L9 7.200h6l1.100 2.700z"/><circle class="k" cx="7" cy="13.600" r="1.300"/><circle class="k" cx="17" cy="13.600" r="1.300"/><rect x="9.400" y="1.600" width="5.200" height="2.700" rx=".8"/>',
  car: '<path d="M5.600 10.200l1.600-3.800A2 2 0 0 1 9 5.200h6a2 2 0 0 1 1.800 1.200l1.600 3.800a2.600 2.600 0 0 1 2.100 2.600v4.400h-2.200v1.500a1.300 1.300 0 0 1-1.300 1.300h-.4a1.300 1.300 0 0 1-1.300-1.300v-1.500H8.700v1.500a1.300 1.300 0 0 1-1.300 1.300H7a1.300 1.300 0 0 1-1.300-1.300v-1.500H3.500v-4.400a2.600 2.600 0 0 1 2.100-2.600z"/><path class="k" d="M7.900 9.900L9 7.200h6l1.100 2.700z"/><circle class="k" cx="7" cy="13.600" r="1.300"/><circle class="k" cx="17" cy="13.600" r="1.300"/>',
  repo: '<path class="s" stroke-width="2.600" d="M12 2.500V10c3.300 0 5.400 2.300 5.400 5.200A5.300 5.300 0 0 1 12 20.500a5.300 5.300 0 0 1-5.400-5.300"/><path d="M3.700 13.400l2.900 4.900 2.900-4.900z"/><rect x="9.400" y="1.500" width="5.200" height="2.600" rx="1"/>',
  radio: '<rect x="2.800" y="8" width="18.400" height="12.600" rx="2.400"/><path class="s" d="M6.500 8l9-5.600"/><circle class="k" cx="8.600" cy="14.300" r="3"/><path class="ks" stroke-width="1.600" d="M14 12.200h4.400M14 16h4.400"/>',
  note: '<path d="M9 4.200L20 2v12.900a3.200 3.200 0 1 1-2.200-3V6.300l-6.600 1.300v9.500a3.200 3.200 0 1 1-2.200-3z"/>',
  map: '<path d="M2.800 5.600L9 3l6 2.600L21.200 3v15.400L15 21l-6-2.600L2.800 21z"/><path class="ks" stroke-width="1.500" d="M9 3.500v14.600M15 5.900v14.600"/>',
  signal: '<rect x="2.800" y="15" width="3.800" height="6.200" rx=".8"/><rect x="8.200" y="11" width="3.800" height="10.200" rx=".8"/><rect x="13.600" y="7" width="3.800" height="14.200" rx=".8"/><rect x="19" y="3" width="3.800" height="18.200" rx=".8" opacity=".35"/>',
  battery: '<rect x="1.800" y="7" width="18.400" height="10" rx="2.200"/><rect x="20.800" y="10" width="1.900" height="4" rx=".7"/><rect class="k" x="13.400" y="9" width="4.800" height="6" rx=".8"/>',

  // ---- menus + settings -----------------------------------------------------------------------------
  gear: '<path d="M10.300 2h3.400l.5 2.600 1.500.6 2.200-1.500 2.400 2.400-1.500 2.200.6 1.500 2.600.5v3.400l-2.600.5-.6 1.500 1.500 2.200-2.400 2.400-2.200-1.500-1.500.6-.5 2.600h-3.400l-.5-2.600-1.500-.6-2.200 1.500-2.400-2.400 1.500-2.200-.6-1.500L2 13.700v-3.400l2.600-.5.6-1.500-1.500-2.200 2.400-2.400 2.200 1.500 1.500-.6z"/><circle class="k" cx="12" cy="12" r="3.300"/>',
  volume: '<path d="M2.800 9.200h4l5.600-4.700v15L6.800 14.800h-4z"/><path class="s" d="M15.600 8.600a4.800 4.800 0 0 1 0 6.800M18.400 5.800a8.800 8.800 0 0 1 0 12.400"/>',
  sfx: '<path d="M12 1.600l2.300 5.700 5.500-2.800-2.800 5.500 5.700 2.300-5.700 2.300 2.800 5.500-5.500-2.800-2.300 5.700-2.300-5.700-5.500 2.800 2.800-5.500-5.700-2.300 5.700-2.300-2.800-5.500 5.500 2.800z"/>',
  quality: '<path d="M12 2.400l9.600 5-9.600 5-9.600-5z"/><path class="s" d="M3.200 12.200l8.800 4.600 8.800-4.600M3.200 16.500l8.800 4.600 8.800-4.600"/>',
  camera: '<rect x="2.400" y="6.500" width="19.200" height="13.600" rx="2.400"/><path d="M8 6.600l1.600-3h4.800l1.600 3z"/><circle class="k" cx="12" cy="13.200" r="3.900"/><circle cx="12" cy="13.200" r="1.700"/>',
  invert: '<path d="M7.500 2.400l4.700 6.200H9.100v7H5.900v-7H2.800zM16.500 21.600l-4.700-6.200h3.100v-7h3.200v7h3.100z"/>',
  keyboard: '<rect x="2" y="5.500" width="20" height="13" rx="2.400"/><path class="k" d="M5 8.500h2.400v2.200H5zM8.900 8.500h2.400v2.200H8.900zM12.800 8.500h2.400v2.200h-2.400zM16.700 8.500h2.400v2.200h-2.400zM5 12h2.400v2.200H5zM8.900 12h2.400v2.200H8.900zM12.800 12h2.400v2.200h-2.400zM16.700 12h2.400v2.200h-2.400zM7.500 15.300h9v1.500h-9z"/>',
  play: '<path d="M7.200 3.300a1 1 0 0 1 1.500-.8l12 8.600a1.100 1.100 0 0 1 0 1.800l-12 8.600a1 1 0 0 1-1.500-.8z"/>',
  ticket: '<path d="M2.400 6.200h19.200v3.600a2.200 2.200 0 0 0 0 4.400v3.600H2.400v-3.600a2.200 2.200 0 0 0 0-4.400z"/><path class="ks" stroke-width="1.600" stroke-dasharray="1.700 2" d="M14.800 7.300v9.600"/>',
  person: '<circle cx="12" cy="6.600" r="4.300"/><path d="M3.800 21.600c0-5.100 3.500-8.500 8.200-8.500s8.200 3.400 8.200 8.500z"/>',
  door: '<path d="M3.800 2.400h10.800v19.200H3.800z"/><circle class="k" cx="11.700" cy="12.200" r="1.300"/><path class="s" d="M17 12h5M19.600 9.200l2.600 2.800-2.600 2.800"/>',
  check: '<path class="s" stroke-width="3.200" d="M4.500 12.800l4.800 4.800L19.500 6.800"/>',
  chevR: '<path class="s" stroke-width="3.200" d="M9 5l7 7-7 7"/>',
  chevL: '<path class="s" stroke-width="3.200" d="M15 5l-7 7 7 7"/>',
  close: '<path class="s" stroke-width="3.200" d="M5.500 5.500l13 13M18.500 5.500l-13 13"/>',
  dice: '<rect x="2.800" y="2.800" width="18.400" height="18.400" rx="3.800"/><circle class="k" cx="8" cy="8" r="1.700"/><circle class="k" cx="16" cy="8" r="1.700"/><circle class="k" cx="12" cy="12" r="1.700"/><circle class="k" cx="8" cy="16" r="1.700"/><circle class="k" cx="16" cy="16" r="1.700"/>',
  info: '<circle cx="12" cy="12" r="9.600"/><rect class="k" x="10.600" y="10.400" width="2.800" height="7.300" rx="1.200"/><circle class="k" cx="12" cy="7.100" r="1.700"/>',
  warn: '<path d="M12 2.200l10.400 18.600H1.600z"/><rect class="k" x="10.700" y="8.800" width="2.600" height="6.300" rx="1.200"/><circle class="k" cx="12" cy="17.600" r="1.400"/>',
  mouse: '<rect x="6" y="2" width="12" height="20" rx="6"/><path class="ks" stroke-width="1.500" d="M12 2.500v7M6.300 9.500h11.400"/>',

  // ---- creator tabs ---------------------------------------------------------------------------------
  body: '<circle cx="12" cy="4.600" r="2.900"/><path d="M7.200 9.600a2.100 2.100 0 0 1 2.100-2.100h5.400a2.100 2.100 0 0 1 2.100 2.100v5.600h-1.700V22h-2.400v-6.200h-1.400V22H8.900v-6.800H7.200z"/>',
  hair: '<rect x="2.400" y="5.800" width="19.200" height="4.800" rx="1.700"/><path d="M4.400 10.500h1.900v7.700H4.400zM7.800 10.500h1.900v7.700H7.800zM11.200 10.500h1.900v7.700h-1.900zM14.600 10.500h1.900v7.700h-1.900zM18 10.500h1.700v7.700H18z"/>',
  face: '<circle cx="12" cy="12" r="9.600"/><circle class="k" cx="8.600" cy="10" r="1.500"/><circle class="k" cx="15.400" cy="10" r="1.500"/><path class="ks" stroke-width="1.800" d="M8 14.800c1.200 1.600 2.600 2.200 4 2.200s2.800-.6 4-2.200"/>',
  top: '<path d="M8.600 3.200L2.800 6.400l2.300 4.400 2.500-1.300v11.300h8.800V9.500l2.500 1.300 2.300-4.400-5.800-3.200a3.400 3.400 0 0 1-6.800 0z"/>',
  bottom: '<path d="M6 2.400h12l1.600 19.200h-5.800L12 9.400l-1.800 12.200H4.400z"/>',
  shoe: '<path d="M2.400 19.600V9.400h4.700l2.200 3.500 6.800 1.700c3.200.8 5.500 1.800 5.500 4v1z"/><path class="ks" stroke-width="1.300" d="M2.800 17.200h18.400"/>',
  extras: '<circle class="s" stroke-width="2.400" cx="6.800" cy="13.400" r="4"/><circle class="s" stroke-width="2.400" cx="17.200" cy="13.400" r="4"/><path class="s" d="M10.800 12.600c.8-.7 1.600-.7 2.400 0M2.900 12.200L1.800 8.600M21.100 12.200l1.100-3.600"/>',
  none: '<circle class="s" stroke-width="2.400" cx="12" cy="12" r="8.600"/><path class="s" stroke-width="2.400" d="M6 18L18 6"/>',
};

// aliases
I.delivery = I.pickup;
I.music = I.note;
I.resume = I.play;

export const ICON_NAMES = Object.keys(I);

export function hasIcon(name) {
  return Object.prototype.hasOwnProperty.call(I, name);
}

const SVG_OPEN = 'viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"';

/** Inline SVG markup for DOM use (styled by ui.css through currentColor and --mb-cut). */
export function icon(name, cls = '') {
  const body = I[name] || I.poi;
  return `<svg class="mb-ic ${cls}" ${SVG_OPEN}>${body}</svg>`;
}

function inlineClasses(markup, main, cut) {
  return markup
    .replace(/class="ks"/g, `fill="none" stroke="${cut}"`)
    .replace(/class="kf"/g, `fill="${cut}" stroke="${main}"`)
    .replace(/class="k"/g, `fill="${cut}"`)
    .replace(/class="s"/g, `fill="none" stroke="${main}"`);
}

/** The inner markup of an icon with explicit colours (for standalone / canvas sprite SVGs). */
export function iconBody(name, main = '#111C36', cut = '#F6EFE2') {
  return inlineClasses(I[name] || I.poi, main, cut);
}

// ---------------------------------------------------------------------------------------------------
// Map blips. One badge per kind: an enamel disc (or diamond / shield) with an ink rim and a glyph.

const INK = '#111C36';
const WHITE = '#F6EFE2';

export const BLIP_STYLE = {
  mission: { label: 'Gig giver', fill: '#F7C531', glyph: INK, cut: '#F7C531', shape: 'diamond', icon: 'mission', edge: true },
  dest: { label: 'Destination', fill: '#EF6F57', glyph: WHITE, cut: '#EF6F57', shape: 'disc', icon: 'dest', edge: true },
  pickup: { label: 'Pick-up', fill: '#19A7A8', glyph: WHITE, cut: '#19A7A8', shape: 'disc', icon: 'pickup', edge: true },
  police: { label: 'Harbour Patrol', fill: '#2757C9', glyph: WHITE, cut: '#2757C9', shape: 'shield', icon: 'police', edge: false },
  garage: { label: 'Garage', fill: '#3B4048', glyph: WHITE, cut: '#3B4048', shape: 'disc', icon: 'garage', edge: false },
  'paint-shop': { label: 'Paint shop', fill: '#6B3E75', glyph: WHITE, cut: '#6B3E75', shape: 'disc', icon: 'paint-shop', edge: false },
  'clothing-shop': { label: 'Clothing', fill: '#1F7A55', glyph: WHITE, cut: '#1F7A55', shape: 'disc', icon: 'clothing-shop', edge: false },
  home: { label: 'Home', fill: '#C9573A', glyph: WHITE, cut: '#C9573A', shape: 'disc', icon: 'home', edge: true },
  race: { label: 'Street race', fill: '#F6EFE2', glyph: INK, cut: '#F6EFE2', shape: 'disc', icon: 'race', edge: true },
  poi: { label: 'Point of interest', fill: '#F6EFE2', glyph: '#2757C9', cut: '#F6EFE2', shape: 'disc', icon: 'poi', edge: false },
};

export const BLIP_KINDS = Object.keys(BLIP_STYLE);

const LANDMARK_ICON = {
  'ferris-wheel': 'wheel', lighthouse: 'lighthouse', pier: 'pier', bridge: 'bridge', 'radio-tower': 'tower',
  'clock-tower': 'clocktower', 'harbor-crane': 'crane', 'cargo-ship': 'ship', 'water-tower': 'tower',
  'plaza-statue': 'statue', 'lifeguard-tower': 'anchor', bandstand: 'landmark',
  park: 'tree', 'gas-station': 'fuel', market: 'market', 'market-hall': 'market', diner: 'diner',
  'police-station': 'police', 'parking-garage': 'parking', 'taxi-depot': 'taxi', 'beach-bar': 'cocktail',
  beach: 'parasol', hotel: 'landmark', home: 'home', garage: 'garage', 'paint-shop': 'paint-shop', 'clothing-shop': 'clothing-shop',
};
export function landmarkIcon(kind) {
  const k = String(kind || '');
  if (LANDMARK_ICON[k]) return LANDMARK_ICON[k];
  if (hasIcon(k)) return k;
  if (/tower|mast/.test(k)) return 'tower';
  if (/ship|boat|ferry|dock|harbo/.test(k)) return 'anchor';
  if (/park|garden|green/.test(k)) return 'tree';
  if (/bar|cafe|diner|food|restaurant/.test(k)) return 'diner';
  if (/shop|store|market/.test(k)) return 'market';
  return 'landmark';
}

function badgeShape(shape, fill) {
  const rim = `stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"`;
  if (shape === 'diamond') return `<rect x="6.200" y="6.200" width="19.600" height="19.600" rx="4" transform="rotate(45 16 16)" fill="${fill}" ${rim}/>`;
  if (shape === 'shield') return `<path d="M16 2.800l11 3.600v8.200c0 6.600-4.600 11.400-11 14.600C9.600 26 5 21.200 5 14.600V6.400z" fill="${fill}" ${rim}/>`;
  return `<circle cx="16" cy="16" r="12.400" fill="${fill}" ${rim}/>`;
}

/** Inner markup (32 grid) of a blip badge. */
export function blipBody(kind) {
  const st = BLIP_STYLE[kind] || BLIP_STYLE.poi;
  const g = st.shape === 'shield' ? 'translate(8.200 7) scale(.65)' : st.shape === 'diamond' ? 'translate(7.600 7.600) scale(.7)' : 'translate(7.360 7.360) scale(.72)';
  return `${badgeShape(st.shape, st.fill)}<g transform="${g}" fill="${st.glyph}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${iconBody(st.icon, st.glyph, st.cut)}</g>`;
}

/** Inline blip badge for DOM (legend, phone). */
export function blipIcon(kind, cls = '') {
  return `<svg class="mb-blip ${cls}" viewBox="0 0 32 32" aria-hidden="true" focusable="false">${blipBody(kind)}</svg>`;
}

/** Standalone SVG document string, for rasterising to a canvas sprite. */
export function standaloneSVG(inner, box = 32, px = 64) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${box} ${box}">${inner}</svg>`;
}

export function landmarkBody(kind) {
  // small whitewash plate with an ink glyph
  return `<rect x="3.500" y="3.500" width="25" height="25" rx="7" fill="${WHITE}" stroke="${INK}" stroke-width="2.400"/><g transform="translate(6.400 6.400) scale(.8)" fill="${INK}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${iconBody(landmarkIcon(kind), INK, WHITE)}</g>`;
}

export function playerBody(fill = '#EF6F57') {
  return `<path d="M16 3.500l9.500 23.500-9.500-5.600-9.500 5.600z" fill="${fill}" stroke="${INK}" stroke-width="2.800" stroke-linejoin="round"/>`;
}

// ---------------------------------------------------------------------------------------------------
// Job kinds (phone job board)

export const JOB_STYLE = {
  delivery: { label: 'Delivery', icon: 'pickup', color: '#19A7A8', ink: WHITE },
  taxi: { label: 'Taxi fare', icon: 'taxi', color: '#F7C531', ink: INK },
  race: { label: 'Street race', icon: 'race', color: '#EF6F57', ink: INK },
  repo: { label: 'Repo job', icon: 'repo', color: '#6B3E75', ink: WHITE },
  default: { label: 'Odd job', icon: 'ticket', color: '#2757C9', ink: WHITE },
};
export function jobStyle(kind) {
  const k = String(kind || '').toLowerCase();
  if (JOB_STYLE[k]) return JOB_STYLE[k];
  if (/deliver|courier|parcel|package/.test(k)) return JOB_STYLE.delivery;
  if (/taxi|fare|cab|passenger/.test(k)) return JOB_STYLE.taxi;
  if (/race|sprint|circuit/.test(k)) return JOB_STYLE.race;
  if (/repo|tow|recover/.test(k)) return JOB_STYLE.repo;
  return JOB_STYLE.default;
}

// ---------------------------------------------------------------------------------------------------
// Character-creator pictograms (32 grid). Chosen by matching words in the option's name, so the
// creator adapts to whatever option names the character module ships.

const HEAD = '<circle class="kf" cx="16" cy="18.500" r="7.600"/>';
const CAPHAIR = '<path d="M8 17.500c-.6-6 2.800-10.500 8-10.500s8.600 4.500 8 10.500c-1.800-2.600-4.500-3.900-8-3.900s-6.200 1.300-8 3.900z"/>';
const FACE = '<circle class="kf" cx="16" cy="15" r="10.500"/><circle cx="12.200" cy="12.600" r="1.300"/><circle cx="19.800" cy="12.600" r="1.300"/>';
const TEE = '<path d="M11.500 5L4 9l2.800 5.400L10 12.900V27h12V12.900l3.200 1.500L28 9l-7.500-4a4.500 4.500 0 0 1-9 0z"/>';
const LONGSLEEVE = '<path d="M11 5.500L5.200 8.800 3.400 24h4.400L9 15.500V27h14V15.500L24.200 24h4.400L26.800 8.800 21 5.500c-.5 2.500-2.500 4-5 4s-4.500-1.500-5-4z"/>';
const TROUSERS = '<path d="M8.500 4h15l2 24h-7.600L16 12.500 14.100 28H6.500z"/>';
const SNEAKER = '<path d="M3 24.500V11.500h6l2.600 4.300 8.400 2c4.500 1 8 2.300 8 5.200v1.500z"/><path class="ks" stroke-width="1.500" d="M3.500 21.800h24.200M12.500 17.200l1.500-2M15.500 18l1.500-2"/>';
const GLASSES_R = '<circle class="s" stroke-width="2.600" cx="9.500" cy="16" r="5.200"/><circle class="s" stroke-width="2.600" cx="22.500" cy="16" r="5.200"/><path class="s" d="M14.700 15.200c.9-.8 1.700-.8 2.600 0M4.400 14.600L3 10.500M27.600 14.600L29 10.500"/>';

const P = {
  none: '<circle class="s" stroke-width="2.600" cx="16" cy="16" r="10.500"/><path class="s" stroke-width="2.600" d="M8.600 23.400L23.400 8.600"/>',
  generic: '<path d="M16 3.500l3.300 9.200 9.200 3.300-9.200 3.300-3.300 9.200-3.300-9.200L3.500 16l9.200-3.300z"/>',

  // hair
  'hair-short': '',
  'hair-buzz': '<path d="M8.300 17c0-5.400 3.200-9 7.700-9s7.700 3.600 7.700 9c-2-1.600-4.600-2.400-7.700-2.400S10.300 15.400 8.300 17z" opacity=".55"/>' ,
  'hair-afro': '<circle cx="16" cy="11.500" r="7.400"/><circle cx="9" cy="14.500" r="5"/><circle cx="23" cy="14.500" r="5"/><circle cx="10.800" cy="8.500" r="4.300"/><circle cx="21.200" cy="8.500" r="4.300"/>',
  'hair-curly': '<circle cx="10" cy="11.500" r="3.600"/><circle cx="14" cy="8.800" r="3.600"/><circle cx="18.500" cy="8.800" r="3.600"/><circle cx="22.300" cy="11.500" r="3.600"/><circle cx="8.300" cy="15.500" r="3"/><circle cx="23.700" cy="15.500" r="3"/><circle cx="16" cy="11.500" r="4"/>',
  'hair-long': '<path d="M6.500 29V15.500c0-5.800 4-9.500 9.500-9.500s9.500 3.700 9.500 9.500V29H21V17H11v12z"/>',
  'hair-bob': '<path d="M6.800 22.500v-7c0-5.800 3.800-9.500 9.200-9.500s9.200 3.700 9.200 9.500v7a2.300 2.300 0 0 1-4.600 0V17h-9.200v5.500a2.300 2.300 0 0 1-4.600 0z"/>',
  'hair-pony': '<path d="M22.500 10.500c4.300.3 6.300 3.600 6 8.600-.2 2.900-1.300 5.300-3.200 7 .6-4.200-.4-8.300-3-11z"/>',
  'hair-bun': '<circle cx="16" cy="5.300" r="3.700"/>',
  'hair-braids': '<path class="s" stroke-width="2.800" stroke-dasharray="2.800 1.700" d="M7.400 16.500V28M24.600 16.500V28M10.800 25v4M21.200 25v4"/>',
  'hair-mohawk': '<path d="M12.300 13.500c-.8-5.700.8-9.800 3.700-11 2.900 1.200 4.500 5.300 3.700 11-2.300-1-5.100-1-7.400 0z"/>',
  'hair-wavy': '<path d="M7 21c-1.300-8 2.500-14.500 9-14.500s10.300 6.500 9 14.500c-1.300-1.800-1.700-3.800-1.500-5.600-2.200.8-4.500-.2-5.600-1.900-1.100 1.800-3.300 2.800-5.600 2.100-1.100 1.100-2.500 1.400-3.800 1 .2 1.500-.3 3-1.500 4.400z"/>',
  'hair-flattop': '<path d="M9 17V6.500h14V17c-2-1.800-4.400-2.600-7-2.600S11 15.200 9 17z"/>',
  'hair-side': '<path d="M8 17.500c-.6-6 2.800-10.500 8-10.500s8.600 4.500 8 10.500c-1.200-2.400-3-3.600-5.500-3.900-3.400 1.800-7.300 1.500-10.500 3.900z"/>',
  'hair-fade': '<path d="M10.500 13.200c1-3.700 3.100-5.700 5.500-5.700s4.500 2 5.500 5.700c-1.700-.9-3.500-1.300-5.500-1.300s-3.800.4-5.500 1.300z"/><path class="s" stroke-width="1.700" stroke-dasharray=".100 2.700" d="M9.300 18.500c-.5-2.200-.1-4 1-5.500M22.700 18.500c.5-2.200.1-4-1-5.500"/>',
  'hair-puffs': '<circle cx="8.300" cy="9.300" r="5.200"/><circle cx="23.700" cy="9.300" r="5.200"/>',
  'hair-locs': '<path class="s" stroke-width="3.300" d="M7.500 15v13M11.200 22.500v6.500M20.800 22.500v6.500M24.500 15v13"/>',
  'hair-cornrows': CAPHAIR + '<path class="ks" stroke-width="1.300" d="M12 8.400c-1.200 1.800-1.800 3.900-1.900 6.200M16 7.300v6.300M20 8.400c1.200 1.800 1.800 3.900 1.900 6.200M14 7.600c-.5 1.900-.7 3.900-.7 6.100M18 7.600c.5 1.900.7 3.900.7 6.100"/>',
  'hair-quiff': '<path d="M8.300 16.500C6.800 10 10.500 4.300 17 3.800c4-.3 7.200 1.800 8.200 5.200-1.500-.8-3-.9-4.400-.4 2 1.700 3.100 4.200 3.100 7.600-2.100-2.600-4.800-3.900-8.200-3.900-2.900 0-5.400 1.400-7.400 4.200z"/>',
  'hair-wrap': '<path d="M7.700 17.800c-.9-6.700 2.900-11.300 8.300-11.300s9.200 4.600 8.300 11.300c-2.200-2.100-5-3.100-8.300-3.100s-6.100 1-8.300 3.100z"/><path d="M14.300 7.800c-2.700-3-1.800-5.800.9-5.800 1 0 1.800.6 2.100 1.500.8-1 2.100-1.300 3.100-.8 2.100 1 1.600 4-2.100 5.200z"/><path class="ks" stroke-width="1.400" d="M9.800 12.600c3.900-2.400 8.500-2.400 12.400 0"/>',
  'hair-bald': '<path class="ks" stroke-width="1.600" d="M12 14.500c.8-1.600 2-2.500 3.500-2.800"/>',

  // facial hair
  'fh-moustache': '<path d="M16 19.200c-1.700-1.600-4.400-1.600-6.100.4.700 2 3.800 2.700 6.100.7 2.300 2 5.400 1.300 6.100-.7-1.700-2-4.400-2-6.100-.4z"/>',
  'fh-beard': '<path d="M6.200 15.500c.4 6.200 4.300 10.300 9.800 10.300s9.400-4.100 9.800-10.300c-2.600 1.800-5.800 2.600-9.800 2.600s-7.200-.8-9.800-2.600z"/><path class="ks" stroke-width="1.600" d="M13.200 20.800c1.800.9 3.800.9 5.600 0"/>',
  'fh-goatee': '<path d="M12.400 19.800h7.200l-1 5.400h-5.200z"/><path class="ks" stroke-width="1.500" d="M13.800 21.300h4.400"/>',
  'fh-stubble': '<g opacity=".8"><circle cx="9.500" cy="19.500" r=".9"/><circle cx="12" cy="21.800" r=".9"/><circle cx="14.700" cy="23" r=".9"/><circle cx="17.300" cy="23" r=".9"/><circle cx="20" cy="21.800" r=".9"/><circle cx="22.500" cy="19.500" r=".9"/><circle cx="12.300" cy="19.200" r=".9"/><circle cx="19.700" cy="19.200" r=".9"/><circle cx="16" cy="20.600" r=".9"/></g>',
  'fh-chops': '<path d="M5.800 12.500h3v7.200l3 2.300-1.200 2.200-4.800-3.600zM26.200 12.500h-3v7.200l-3 2.300 1.200 2.200 4.800-3.600z"/>',
  'fh-chinstrap': '<path class="s" stroke-width="2.800" d="M7.100 17.800a9.200 9.200 0 0 0 17.800 0"/>',
  'fh-clean': '<path class="s" stroke-width="1.800" d="M12.500 19.500c1.100 1.200 2.200 1.700 3.500 1.700s2.400-.5 3.500-1.700"/>',

  // tops
  'top-tee': TEE,
  'top-tank': '<path d="M10.500 4.500h3a2.500 2.500 0 0 0 5 0h3V11c0 1.500.8 2.500 1.500 3.500V27H9V14.500c.7-1 1.500-2 1.500-3.500z"/>',
  'top-shirt': TEE + '<path class="ks" stroke-width="1.600" d="M16 10.500V27M12.300 6.200l3.700 4.300 3.700-4.300"/>',
  'top-hoodie': LONGSLEEVE + '<path class="ks" stroke-width="1.600" d="M12 20.500h8v4.500M14.600 10v4.500M17.400 10v4.500"/>',
  'top-jacket': LONGSLEEVE + '<path class="ks" stroke-width="1.600" d="M16 13.500V27M11.800 6.800L16 13.500l4.200-6.700"/>',
  'top-sweater': LONGSLEEVE + '<path class="ks" stroke-width="1.600" d="M9.200 23.800h13.600M12.500 7.200c1 1.400 2.200 2 3.500 2s2.500-.6 3.500-2"/>',
  'top-dress': '<path d="M11.500 4h2a2.500 2.500 0 0 0 5 0h2l1.500 8-2 2.500L26 28H6l6-13.500L10 12z"/>',
  'top-crop': '<path d="M11.500 5L4 9l2.800 5.400L10 12.900V20.500h12v-7.600l3.200 1.500L28 9l-7.500-4a4.500 4.500 0 0 1-9 0z"/><path class="s" stroke-width="1.600" stroke-dasharray=".100 3" d="M10.500 24.500h11"/>',
  'top-vest': '<path d="M10.500 4.500h3L16 9.500l2.500-5h3V11c0 1.500.8 2.500 1.500 3.500V27H9V14.500c.7-1 1.500-2 1.500-3.500z"/><path class="ks" stroke-width="1.600" d="M16 9.500V27"/><circle class="k" cx="18.600" cy="15.500" r="1"/><circle class="k" cx="18.600" cy="19.500" r="1"/>',
  'top-stripe': TEE + '<path class="ks" stroke-width="1.700" d="M10.200 15h11.600M10.200 19h11.600M10.200 23h11.600"/>',

  // bottoms
  'bottom-trousers': TROUSERS,
  'bottom-shorts': '<path d="M7.500 7h17l2 14h-8.600L16 13.500 14.100 21H5.500z"/>',
  'bottom-skirt': '<path d="M10 6h12l5.500 19h-23z"/><path class="ks" stroke-width="1.600" d="M9.600 9.500h12.800"/>',
  'bottom-cargo': TROUSERS + '<path class="ks" stroke-width="1.500" d="M8.600 15.500h3.600v4.300H8.300M23.400 15.500h-3.600v4.300h3.900"/>',
  'bottom-joggers': '<path d="M8.500 4h15l1.300 19.500h-6.300L16 12.500l-2.500 11H7.200z"/><path d="M6.800 25h6.900v3H6.800zM18.300 25h6.900v3h-6.900z"/><path class="ks" stroke-width="1.500" d="M14.500 7v3.500M17.500 7v3.500"/>',
  'bottom-wide': '<path d="M9 4h14l5.500 24h-11L16 13l-1.500 15h-11z"/><path class="ks" stroke-width="1.500" d="M9.500 7.500h13"/>',
  'bottom-jeans': TROUSERS + '<path class="ks" stroke-width="1.500" d="M8.400 7.500h15.200M10.500 7.500c0 2-1 3-2.300 3.200M21.500 7.500c0 2 1 3 2.300 3.200"/>',

  // shoes
  'shoe-sneaker': SNEAKER,
  'shoe-boot': '<path d="M8.500 4H17v12.500l7.500 2.600c2.600.9 4 2.300 4 4.400v2H8.500z"/><path class="ks" stroke-width="1.500" d="M9 22.800h19M9 8h7.500"/>',
  'shoe-sandal': '<rect x="3" y="21.500" width="26" height="4" rx="2"/><path class="s" stroke-width="2.600" d="M8.500 21.500c.8-5 3.800-8.500 7.500-8.500M16 13c3.300.8 6.400 4 8 8.500"/>',
  'shoe-loafer': '<path d="M3 25V14h5.500c1.300 2.800 3.400 4.300 6.500 4.800l8 1.300c3.600.6 6 1.800 6 3.800V25z"/><path class="ks" stroke-width="1.500" d="M3.500 22.300h25M9.500 16.500c1.500 1.800 3.300 2.800 5.500 3.200"/>',
  'shoe-hitop': '<path d="M3 24.500V6.500h7.500v8.800l8.500 2.500c4.800 1.400 9 2.500 9 5.200v1.500z"/><path class="ks" stroke-width="1.500" d="M3.500 21.800h24.200M3.500 10h6.500M3.500 13.200h6.500"/>',

  // hats
  'hat-cap': '<path d="M5.500 19.500a10 10 0 0 1 20 0z"/><path d="M5 19.500h20.500c3 0 5 1.300 5.500 3.500H5z"/><circle cx="15.500" cy="8.800" r="1.400"/>',
  'hat-beanie': '<path d="M7 20c0-8 3.500-12.500 9-12.500S25 12 25 20z"/><rect x="5.500" y="19" width="21" height="6" rx="2.200"/><circle cx="16" cy="5.200" r="2.600"/><path class="ks" stroke-width="1.400" d="M10 20.200v3.600M14 20.200v3.600M18 20.200v3.600M22 20.200v3.600"/>',
  'hat-brim': '<path d="M9.500 19.500c0-7.500 1.600-11.500 6.500-11.500s6.500 4 6.500 11.500z"/><ellipse cx="16" cy="21.300" rx="14" ry="3.700"/><path class="ks" stroke-width="1.800" d="M9.900 17h12.200"/>',
  'hat-fedora': '<path d="M9.300 19.500L11 9.300c1.800-1.700 3.400-1.700 5-.1 1.600-1.600 3.200-1.600 5 .1l1.700 10.200z"/><ellipse cx="16" cy="21.300" rx="13.200" ry="3.500"/><path class="ks" stroke-width="1.800" d="M10 16.800h12"/>',
  'hat-bucket': '<path d="M9.200 8.500h13.600l2.400 9.700 3.300 5.800h-25l3.300-5.800z"/><path class="ks" stroke-width="1.600" d="M7 18h18"/>',
  'hat-band': HEAD + '<path d="M8.200 13.800h15.600v3.600H8.200z"/><path d="M23.500 15l5 -2.500v3zM23.500 16l4.500 4-2 .8z"/>',
  'hat-helmet': '<path d="M5 20.500C5 12.500 9.500 7 16 7s11 5.500 11 13.500v2H5z"/><path class="k" d="M14 14.500h13v5H14z"/>',

  // glasses
  'glasses-round': GLASSES_R,
  'glasses-square': '<rect class="s" stroke-width="2.600" x="4" y="11" width="10.200" height="9" rx="2.200"/><rect class="s" stroke-width="2.600" x="17.800" y="11" width="10.200" height="9" rx="2.200"/><path class="s" d="M14.200 14.500h3.600M4 13.500L2.600 10M28 13.500l1.400-3.500"/>',
  'glasses-shades': '<path d="M3 11.500h11.500v3.500a5.200 5.200 0 0 1-5.200 5.200h-1.100A5.200 5.200 0 0 1 3 15zM17.500 11.500H29V15a5.200 5.200 0 0 1-5.200 5.200h-1.100a5.200 5.200 0 0 1-5.200-5.200z"/><path class="s" stroke-width="2.200" d="M14 13h4"/>',

  'glasses-wrap': '<path d="M3 12.300c8-2.100 18-2.100 26 0v3.200c0 3-2.500 5-5.500 5-2.500 0-4.500-1.300-5.500-3.500h-4c-1 2.200-3 3.500-5.500 3.500-3 0-5.500-2-5.500-5z"/><path class="ks" stroke-width="1.400" d="M7 14.700c1.500-.6 3-.8 4.600-.8"/>',

  // extras
  'x-backpack': '<rect x="8" y="7.500" width="16" height="20" rx="4.600"/><path class="s" stroke-width="2.400" d="M12 7.500c0-3 1.600-4.700 4-4.700s4 1.700 4 4.700"/><rect class="k" x="11.500" y="16.500" width="9" height="6.500" rx="1.600"/>',
  'x-watch': '<rect x="12" y="2.500" width="8" height="27" rx="2.200"/><circle cx="16" cy="16" r="7.700"/><circle class="k" cx="16" cy="16" r="5.100"/><path class="s" stroke-width="1.700" d="M16 13v3l2.100 1.500"/>',
  'x-necklace': '<path class="s" stroke-width="2.200" d="M7 5.500c0 9.500 4 14.500 9 14.500s9-5 9-14.500"/><path d="M16 18.500l3.400 4.800-3.400 4.800-3.400-4.800z"/>',
  'x-earring': '<circle class="s" stroke-width="2.600" cx="16" cy="19" r="6.500"/><circle cx="16" cy="8" r="3"/>',
  'x-headphones': '<path class="s" stroke-width="2.800" d="M6.500 20v-3.500a9.500 9.500 0 0 1 19 0V20"/><rect x="3.800" y="17.500" width="6.400" height="10.500" rx="2.600"/><rect x="21.800" y="17.500" width="6.400" height="10.500" rx="2.600"/>',
  'x-bag': '<rect x="5" y="12" width="22" height="15.500" rx="3.200"/><path class="s" stroke-width="2.400" d="M10.500 12c0-4.600 2-7 5.500-7s5.500 2.400 5.500 7"/><rect class="k" x="13.500" y="16.500" width="5" height="3.400" rx="1"/>',
  'x-scarf': '<path d="M7 7.500c2.500 1.800 5.500 2.700 9 2.700s6.500-.9 9-2.700v6c-2.500 1.800-5.500 2.700-9 2.700s-6.500-.9-9-2.700z"/><path d="M17.500 15.500h6V27l-3-2-3 2z"/>',
  'x-bracelet': '<ellipse class="s" stroke-width="3.400" cx="16" cy="16" rx="10" ry="6.500"/><circle cx="16" cy="22.500" r="2.600"/>',
  'x-glove': '<path d="M9 14V6.500a1.800 1.800 0 0 1 3.600 0V5a1.800 1.800 0 0 1 3.600 0v1a1.800 1.800 0 0 1 3.600 0v2a1.700 1.700 0 0 1 3.400 0v10.500c0 5-3 8.500-7.600 8.500-3.600 0-5.600-1.700-7.200-4.600L5 16.500a1.800 1.800 0 0 1 3-1.900z"/>',
  'x-tattoo': '<path d="M16 26.500S5.500 20 5.500 12.500A5.500 5.500 0 0 1 16 10a5.500 5.500 0 0 1 10.500 2.500C26.500 20 16 26.500 16 26.500z"/><path class="ks" stroke-width="1.600" d="M8 17.500h16"/>',
};

const RULES = {
  hair: [
    [/none|bald|shav/, 'hair-bald'], [/fade|taper/, 'hair-fade'], [/buzz|stubble/, 'hair-buzz'],
    [/puff|bunch|pigtail/, 'hair-puffs'], [/afro|coil|fro\b/, 'hair-afro'], [/cornrow|rows/, 'hair-cornrows'],
    [/loc|dread/, 'hair-locs'], [/braid|twist|plait/, 'hair-braids'], [/wrap|turban|scarf/, 'hair-wrap'],
    [/curl|perm|ringlet/, 'hair-curly'], [/pony|tail/, 'hair-pony'], [/bun|knot|chignon/, 'hair-bun'],
    [/quiff|pomp|slick|swept/, 'hair-quiff'], [/hawk|spike|punk/, 'hair-mohawk'],
    [/bob|lob|pixie|bowl/, 'hair-bob'], [/long|straight|flow|mane|shoulder/, 'hair-long'],
    [/wav|shag|surf|mess|mullet|tousl/, 'hair-wavy'], [/flat|hi-?top|high-?top|box/, 'hair-flattop'],
    [/side|part|comb|undercut/, 'hair-side'], [/short|crop|classic|neat|crew|caesar/, 'hair-short'],
  ],
  facialHair: [
    [/none|clean|shav|bare/, 'fh-clean'], [/moustache|mustache|stache|handlebar|walrus/, 'fh-moustache'],
    [/strap|jaw|line/, 'fh-chinstrap'], [/goatee|chin|soul|van ?dyke/, 'fh-goatee'], [/stubble|shadow|scruff/, 'fh-stubble'],
    [/chop|sideburn|mutton/, 'fh-chops'], [/beard|full|bush|garibaldi/, 'fh-beard'],
  ],
  top: [
    [/none|bare|shirtless/, 'none'], [/crop|midriff/, 'top-crop'], [/vest|waistcoat|gilet/, 'top-vest'], [/tank|singlet|sleeveless/, 'top-tank'], [/hood/, 'top-hoodie'],
    [/jacket|bomber|blazer|coat|denim|leather|parka|wind/, 'top-jacket'], [/sweat|jumper|knit|long|pullover|crew/, 'top-sweater'],
    [/dress|gown|sundress/, 'top-dress'], [/strip|sailor|breton|jersey/, 'top-stripe'],
    [/shirt|button|hawai|aloha|polo|camp|flannel|blouse|oxford/, 'top-shirt'], [/tee|t-?shirt|basic|plain/, 'top-tee'],
  ],
  bottom: [
    [/short|trunk|bermuda|board/, 'bottom-shorts'], [/skirt|kilt|sarong/, 'bottom-skirt'], [/cargo|utility|work/, 'bottom-cargo'],
    [/jean|denim/, 'bottom-jeans'], [/jog|sweat|track/, 'bottom-joggers'], [/wide|flare|baggy|palazzo|culotte/, 'bottom-wide'], [/./, 'bottom-trousers'],
  ],
  shoes: [
    [/none|bare/, 'none'], [/boot|chelsea|work/, 'shoe-boot'], [/sandal|flip|slide|thong|espadrille/, 'shoe-sandal'],
    [/loaf|dress|oxford|brogue|slip|moccasin|deck|boat|flat/, 'shoe-loafer'], [/hi-?top|high-?top|basket/, 'shoe-hitop'],
    [/./, 'shoe-sneaker'],
  ],
  hat: [
    [/none|bare|off/, 'none'], [/beanie|knit|wool|tuque/, 'hat-beanie'], [/bucket|fisher/, 'hat-bucket'],
    [/fedora|trilby|panama|cowboy/, 'hat-fedora'], [/sun|straw|brim|boater|wide/, 'hat-brim'], [/band|bandana|headband|sweat|wrap|scarf/, 'hat-band'],
    [/helmet|hard/, 'hat-helmet'], [/./, 'hat-cap'],
  ],
  glasses: [
    [/none|off|bare/, 'none'], [/wrap|visor|sport|goggle/, 'glasses-wrap'], [/shade|sun|aviator|dark|tint/, 'glasses-shades'],
    [/square|rect|wayf|horn|thick|block/, 'glasses-square'], [/./, 'glasses-round'],
  ],
  extra: [
    [/none|nothing|off|bare/, 'none'], [/backpack|rucksack|pack/, 'x-backpack'], [/watch/, 'x-watch'],
    [/necklace|chain|pendant|medal|locket/, 'x-necklace'], [/ear|stud|hoop/, 'x-earring'], [/headphone|earphone|headset/, 'x-headphones'],
    [/bag|satchel|tote|fanny|bum|purse|sling|messenger|cross/, 'x-bag'], [/scarf|necker|bandana|tie/, 'x-scarf'],
    [/bracelet|wrist|bangle|band/, 'x-bracelet'], [/glove|mitt/, 'x-glove'], [/tattoo|ink/, 'x-tattoo'],
  ],
};

function categoryOf(key) {
  const k = String(key);
  if (/facial|beard/i.test(k)) return 'facialHair';
  if (/hair/i.test(k)) return 'hair';
  if (/glass|eyewear/i.test(k)) return 'glasses';
  if (/hat|head/i.test(k)) return 'hat';
  if (/top|shirt|torso|jacket/i.test(k)) return 'top';
  if (/bottom|pants|leg|trouser/i.test(k)) return 'bottom';
  if (/shoe|feet|foot/i.test(k)) return 'shoes';
  if (/build|body|shape|frame/i.test(k)) return 'build';
  if (/extra|accessor|gear/i.test(k)) return 'extra';
  return 'other';
}

function buildFigure(name) {
  const n = String(name).toLowerCase();
  let w = 1, hgt = 1, sh = 1;
  if (/slim|thin|lean|slender|skinny|light|lanky/.test(n)) { w = 0.78; sh = 0.86; }
  if (/athlet|fit|muscul|broad|strong|sport|buff/.test(n)) { w = 1.02; sh = 1.28; }
  if (/heavy|stock|large|big|round|plus|solid|burly|chunk/.test(n)) { w = 1.36; sh = 1.22; }
  if (/curv|hourglass|pear/.test(n)) { w = 1.3; sh = 0.92; }
  if (/tall|lanky/.test(n)) hgt = 1.1;
  if (/short|petite|small|compact/.test(n)) hgt = 0.86;
  const cx = 16;
  const top = 29 - 25 * hgt; // head top
  const headR = 3.300;
  const sY = top + headR * 2 + 1.200; // shoulder line
  const hipY = sY + 9.500 * hgt;
  const sw = 5.400 * sh, ww = 4.300 * w, lw = 4.600 * w;
  const f = (v) => v.toFixed(2);
  return (
    `<circle cx="${cx}" cy="${f(top + headR)}" r="${headR}"/>` +
    `<path d="M${f(cx - sw)} ${f(sY + 1.500)}a1.500 1.500 0 0 1 1.500-1.500h${f(sw * 2 - 3)}a1.500 1.500 0 0 1 1.500 1.500L${f(cx + ww)} ${f(hipY)}H${f(cx - ww)}z"/>` +
    `<path d="M${f(cx - lw)} ${f(hipY + 0.800)}h${f(lw * 2)}L${f(cx + lw - 0.600)} 29h-${f(lw - 1.400)}L${cx} ${f(hipY + 4)} ${f(cx - 0.800)} 29h-${f(lw - 1.400)}z"/>`
  );
}

/** Pictogram markup for a creator option tile. `key` is the appearance key, `name` the option name. */
export function pictogram(key, name) {
  const cat = categoryOf(key);
  const n = String(name ?? '').toLowerCase();
  let body = null;
  if (cat === 'build') body = buildFigure(n);
  else {
    const rules = RULES[cat];
    let id = null;
    if (rules) for (const [re, pid] of rules) if (re.test(n)) { id = pid; break; }
    if (!id && /^(none|off|nothing|no)$/.test(n)) id = 'none';
    if (id && id.startsWith('hair-')) {
      // hair is layered behind and/or over a head disc
      const FRINGE = '<path d="M9.400 15.500c1.700-2.400 4-3.500 6.600-3.500s4.900 1.100 6.600 3.500c-2-.9-4.200-1.300-6.600-1.300s-4.600.4-6.600 1.300z"/>';
      if (id === 'hair-bald') body = HEAD + P[id];
      else if (id === 'hair-short') body = HEAD + CAPHAIR;
      else if (/long|bob|afro|curly/.test(id)) body = P[id] + HEAD + FRINGE;
      else if (/pony|bun|braids|locs|puffs/.test(id)) body = P[id] + HEAD + CAPHAIR;
      else body = HEAD + P[id];
    } else if (id && id.startsWith('fh-')) body = FACE + P[id];
    else if (id) body = P[id];
    else if (cat === 'hair') body = HEAD + CAPHAIR;
    else if (cat === 'facialHair') body = FACE + P['fh-clean'];
    else body = P.generic;
  }
  return `<svg class="mb-ic mb-picto" viewBox="0 0 32 32" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
}

export const PICTO_IDS = Object.keys(P);
export function pictoById(id) {
  return `<svg class="mb-ic mb-picto" viewBox="0 0 32 32" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${P[id] || P.generic}</svg>`;
}
