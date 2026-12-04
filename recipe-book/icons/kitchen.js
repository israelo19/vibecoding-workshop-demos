// Passed Down — kitchen things (RB-KITCHEN-UI).
// Well-loved, slightly old-fashioned kitchen kit, drawn in the house style:
// a loose ink line over flat colour shapes printed a little out of register.
// spot = enamel / warm bodies, spot2 = lids, steel and secondary parts, spot3 = wood and brass.
//
// Notes for whoever edits these:
// - Tilted utensils are drawn upright and turned with rotate(); their colour groups put the
//   off-register translate() first so the misprint always falls to the lower right.
// - A <g class="paper"> under a second colour keeps it clean where it would otherwise overprint
//   (butter in the pan, cookies on the tray); overprints that remain are meant (gingham, sauce on
//   the spoon, bamboo bands, lacquer tips).
// - An invisible zero-area <path class="solid" d="M… z"/> in a small ink group only stretches that
//   group's bounding box, because the renderer's line filter clips 12% outside it.

export const KITCHEN = {
  // Enamel stock pot: belly, domed lid, loop handles, a chip out of the rim.
  pot: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M14 30h36c1 5 1 11 0 16-1 6-5 10-10 10H24c-5 0-9-4-10-10-1-5-1-11 0-16z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M12 28c1-6 9-10 20-10s19 4 20 10z"/></g>
<g class="paper"><path d="M41.500 30l1-4.500 3.500-1.500 3.500 2 .500 4z"/></g>
<g class="ink"><path d="M14 30c-1 5-1 11 0 16 1 6 5 10 10 10h16c5 0 9-4 10-10 1-5 1-11 0-16"/><path d="M10 29h44"/><path d="M12 28c1-6 9-10 20-10s19 4 20 10"/><path d="M28 18c-2-3 0-6 4-6s6 3 4 6"/><path d="M14 35c-4-1-8 0-8 3s4 5 8 4M50 35c4-1 8 0 8 3s-4 5-8 4"/><path class="thin" d="M15 36c6 1 11 1 17 1s11 0 17-1"/><path class="thin" d="M21 42v7M21 53v.500"/><path class="thin" d="M23 4c-2 2 2 4 0 7M41 4c-2 2 2 4 0 7"/></g>`,
  },

  saucepan: {
    art: `<g class="spot2" transform="translate(2.5 2.5)"><path d="M7 30h31v13c0 6-4 10-10 10H17c-6 0-10-4-10-10z"/></g>
<g class="spot3" transform="translate(2 2.5)"><path d="M39 31h15c3 0 4.500 1.500 4.500 3.800s-1.500 3.700-4.500 3.700H39z"/></g>
<g class="ink"><path d="M7 30v13c0 6 4 10 10 10h11c6 0 10-4 10-10V30"/><path d="M4 29c2-1 4 0 6 .500h31"/><path d="M39 31h15c3 0 4.500 1.500 4.500 3.800s-1.500 3.700-4.500 3.700H39"/><circle class="solid" cx="54.500" cy="34.800" r="1.200"/><path class="thin" d="M13 36v7M13 47v.500"/><path class="thin" d="M17 14c-2 3 2 5 0 8M27 11c-2 3 2 5 0 8"/></g>`,
  },

  // Cast-iron skillet, a pat of butter just going in.
  'frying-pan': {
    art: `<g class="spot2" transform="translate(2.5 2.5)"><path d="M5 37c0-5.500 9-10 20-10 9 0 16 3 19 7l10-7.500c2-1 4-1 5 1s0 4-1.500 5L45 39.500c-1 7-9 12.500-20 12.500S5 46 5 37z"/></g>
<g class="paper"><path d="M19 35l9-1.500 1.500 5.500-9 1.500z"/></g>
<g class="spot3" transform="translate(1.5 1.5)"><path d="M20 35.500l7-1 1 4-7 1z"/></g>
<g class="ink"><path d="M5 37c0-5.500 9-10 20-10s20 4.500 20 10-9 10-20 10S5 42.500 5 37z"/><path d="M5 38c0 3 1 6 3 8 4 4 10 6 17 6s13-2 17-6c2-2 3-5 3-8"/><path d="M43.500 33l10.500-6.500c2-1 4-1 5 1s0 4-1.500 5L45 39.500"/><circle class="solid" cx="55.500" cy="29.500" r="1.200"/><path class="thin" d="M11 38c1-4 7-7 14-7s13 3 14 7"/><path class="thin" d="M20 35.500l7-1 1 4-7 1z"/><path class="thin" d="M16 20l-1.500-4M25 18v-4.500M34 20l1.500-4"/></g>`,
  },


  // Wok mid-toss, long wooden handle.
  wok: {
    art: `<g class="spot2" transform="translate(2.5 2.5)"><path d="M6 35h38c-1 12-8 20-19 20S7 47 6 35zM21 15c2-5 7-7 12-6-1 5-6 8-12 6z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M44 34l11-9c2-1 4-1 5 1s0 4-2 5l-12 7z"/></g>
<g class="spot" transform="translate(1.5 1.5)"><path d="M10.500 23c0-2 1.500-3.500 3.500-3.500s3.500 1.500 3.500 3.500-1.500 3.500-3.500 3.500-3.500-1.500-3.500-3.500zM34 20l6 1.500-3.500 5z"/></g>
<g class="ink"><path d="M6 35c1 12 8 20 19 20s18-8 19-20"/><path d="M4 34.500h42"/><path d="M45 33l10-8c2-1 4-1 5 1s0 4-2 5l-12 7"/><path d="M6 37c-3 0-3 5 1 5"/><path class="thin" d="M10.500 23c0-2 1.500-3.500 3.500-3.500s3.500 1.500 3.500 3.500-1.500 3.500-3.500 3.500-3.500-1.500-3.500-3.500zM34 20l6 1.500-3.500 5z"/><path class="thin" d="M21 15c2-5 7-7 12-6-1 5-6 8-12 6zM21 15c3-1 6-2.500 8.500-4.500"/><path class="thin" d="M13 41c1 4 3 7 6 9"/></g>`,
  },

  // Heavy enamel dutch oven with a brass knob.
  'dutch-oven': {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M11 35h42v10c0 6-4 10-10 10H21c-6 0-10-4-10-10zM10 32c1-7 9-11 22-11s21 4 22 11z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M27 21c-2-3 1-6 5-6s7 3 5 6z"/></g>
<g class="ink"><path d="M11 35v10c0 6 4 10 10 10h22c6 0 10-4 10-10V35"/><path d="M8 33.500h48"/><path d="M10 32c1-7 9-11 22-11s21 4 22 11"/><path d="M27 21c-2-3 1-6 5-6s7 3 5 6"/><path d="M11 39H7c-1.500 0-2 1-2 2.500S5.500 44 7 44h4M53 39h4c1.500 0 2 1 2 2.500S58.500 44 57 44h-4"/><path class="thin" d="M17 28c4-2 9-3 15-3"/><path class="thin" d="M17 41v6M17 51v.500"/></g>`,
  },

  // Baking sheet, hot from the oven.
  'baking-tray': {
    art: `<g class="spot2" transform="translate(2.5 2.5)"><path d="M13 26h38c2 0 3 1 3.500 3l4 21c.500 3-1 5-4 5H9.500c-3 0-4.500-2-4-5l4-21c.500-2 1.500-3 3.500-3z"/></g>
<g class="paper" transform="translate(1.5 1.500)"><path d="M20.500 35a4.500 3 0 1 0 9 0 4.500 3 0 1 0-9 0zM34.500 35a4.500 3 0 1 0 9 0 4.500 3 0 1 0-9 0zM14.500 46a5.500 3.500 0 1 0 11 0 5.500 3.500 0 1 0-11 0zM26.500 46.500a5.500 3.500 0 1 0 11 0 5.500 3.500 0 1 0-11 0zM38.500 46a5.500 3.500 0 1 0 11 0 5.500 3.500 0 1 0-11 0z"/></g>
<g class="spot3" transform="translate(1.5 1.5)"><path d="M21 35a4 2.600 0 1 0 8 0 4 2.600 0 1 0-8 0zM35 35a4 2.600 0 1 0 8 0 4 2.600 0 1 0-8 0zM15 46a5 3.200 0 1 0 10 0 5 3.200 0 1 0-10 0zM27 46.500a5 3.200 0 1 0 10 0 5 3.200 0 1 0-10 0zM39 46a5 3.200 0 1 0 10 0 5 3.200 0 1 0-10 0z"/></g>
<g class="ink"><path d="M13 26h38c2 0 3 1 3.500 3l4 21c.500 3-1 5-4 5H9.500c-3 0-4.500-2-4-5l4-21c.500-2 1.500-3 3.500-3z"/><path class="thin" d="M21 35a4 2.600 0 1 0 8 0 4 2.600 0 1 0-8 0zM35 35a4 2.600 0 1 0 8 0 4 2.600 0 1 0-8 0zM15 46a5 3.200 0 1 0 10 0 5 3.200 0 1 0-10 0zM27 46.500a5 3.200 0 1 0 10 0 5 3.200 0 1 0-10 0zM39 46a5 3.200 0 1 0 10 0 5 3.200 0 1 0-10 0z"/><path class="thin" d="M24 11c-2 3 2 5 0 8M32 9c-2 3 2 5 0 8M40 11c-2 3 2 5 0 8"/></g>`,
  },

  // Stoneware baking dish, bubbling and browned on top.
  'casserole-dish': {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M10 34c2 4 11 7 22 7s20-3 22-7v8c0 7-8 11-22 11s-22-4-22-11z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M13 32c0-4 8-7 19-7s19 3 19 7-8 7-19 7-19-3-19-7z"/></g>
<g class="ink"><path d="M10 32c0-5 10-9 22-9s22 4 22 9-10 9-22 9-22-4-22-9z"/><path d="M10 33v9c0 7 8 11 22 11s22-4 22-11v-9"/><path d="M10 36H8c-2 0-3 1-3 2.500S6 41 8 41h2M54 36h2c2 0 3 1 3 2.500S58 41 56 41h-2"/><path d="M20 31h.01M27 28.500h.01M33 34h.01M39 29.500h.01M45 33h.01M24 35.500h.01"/><path class="thin" d="M24 9c-2 3 2 5 0 8M32 7c-2 3 2 5 0 8M40 9c-2 3 2 5 0 8"/></g>`,
  },

  // Daisy-edged mixing bowl with the whisk left in it.
  'mixing-bowl': {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M7 32h50c-1 13-10 22-25 22S8 45 7 32z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M44 19l8-12c1-2 4-3 5.500-1.500S59 9 58 11l-9.500 10.500z"/></g>
<g class="paper"><path d="M17 35.500a2 2 0 1 0 4 0 2 2 0 1 0-4 0zM17 40.500a2 2 0 1 0 4 0 2 2 0 1 0-4 0zM14.500 38a2 2 0 1 0 4 0 2 2 0 1 0-4 0zM19.500 38a2 2 0 1 0 4 0 2 2 0 1 0-4 0zM30 36.500a2 2 0 1 0 4 0 2 2 0 1 0-4 0zM30 41.500a2 2 0 1 0 4 0 2 2 0 1 0-4 0zM27.500 39a2 2 0 1 0 4 0 2 2 0 1 0-4 0zM32.500 39a2 2 0 1 0 4 0 2 2 0 1 0-4 0zM43 35.500a2 2 0 1 0 4 0 2 2 0 1 0-4 0zM43 40.500a2 2 0 1 0 4 0 2 2 0 1 0-4 0zM40.500 38a2 2 0 1 0 4 0 2 2 0 1 0-4 0zM45.500 38a2 2 0 1 0 4 0 2 2 0 1 0-4 0z"/></g>
<g class="ink"><path d="M7 32c1 13 10 22 25 22s24-9 25-22"/><path d="M5 31.500h54"/><path d="M25 54v2c0 1 1 2 2 2h10c1 0 2-1 2-2v-2"/><path d="M44 19l8-12c1-2 4-3 5.500-1.500S59 9 58 11l-9.500 10.500"/><path class="thin" d="M43.500 18.500l5.500 3.500"/><path class="thin" d="M45 20c-7 1-13 5-15 11M45 20c-3 3-6 7-7 11M46 21c1 3 1 7 0 10M47 20c3 3 5 7 5 11"/><path class="thin" d="M11 45c7 1 13 2 21 2s14-1 21-2"/></g>`,
  },

  whisk: {
    art: `<g class="spot3" transform="translate(2 2)"><path d="M39 23L53 9c1.500-1.500 4-1.500 5.500 0s1.500 3.500 0 5L43 27z"/></g>
<g class="ink"><path d="M39 23L53 9c1.500-1.500 4-1.500 5.500 0s1.500 3.500 0 5L43 27"/><path d="M37.500 22l6.500 6.500"/><path class="thin" d="M38.500 24c-11 1-24 10-28 21-2 6 2 10 7 8 11-4 21-17 24-27"/><path class="thin" d="M39.500 25c-8 3-17 11-20 19-1 3 1 5 4 4 7-4 14-12 17-22"/><path class="thin" d="M40 25.500L15 50"/></g>`,
  },

  // The family spoon: oval bowl, sauce-stained tip, a hole for the hook.
  'wooden-spoon': {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M33.500 26.500c-3-5-1-11 4-15.500C43 6 51 5 55 9s3 12-2.500 17.500c-4.500 4.500-10 6-15 4L13 57c-2 2-4 2-5.500.500S6 54 8 52z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M44 7.500c4-2 8-1.500 11 1.500 4 4 3 11-1.500 16.500-1-3-2.500-7-5-10.500s-3-5-4.500-7.500z"/></g>
<g class="ink"><path d="M33.500 26.500c-3-5-1-11 4-15.500C43 6 51 5 55 9s3 12-2.500 17.500c-4.500 4.500-10 6-15 4"/><path d="M33.500 26.500L8 52c-2 2-2 4-.500 5.500s3.500 1.500 5.500-.500L37.500 30.500"/><path class="thin" d="M39 14c2-2.500 5-3.500 8-3"/><circle class="solid" cx="11.500" cy="54" r="1.200"/></g>`,
  },

  // Slotted turner with a painted handle.
  spatula: {
    art: `<g class="spot2" transform="translate(2.5 2.5) rotate(-40 32 32)"><path d="M21 8c0-1.500 1-2 2-2h18c1 0 2 .500 2 2l-2 20c0 2-1 3-3 3H26c-2 0-3-1-3-3z"/></g>
<g class="spot" transform="translate(2 2) rotate(-40 32 32)"><path d="M28.500 38h7v19c0 2-1.500 3.500-3.500 3.500s-3.500-1.500-3.500-3.500z"/></g>
<g class="ink" transform="rotate(-40 32 32)"><path d="M21 8c0-1.500 1-2 2-2h18c1 0 2 .500 2 2l-2 20c0 2-1 3-3 3H26c-2 0-3-1-3-3z"/><path d="M29.500 31l.500 7M34.500 31l-.500 7"/><path d="M28.500 38h7v19c0 2-1.500 3.500-3.500 3.500s-3.500-1.500-3.500-3.500z"/><path class="thin" d="M27 11v14M32 11v14M37 11v14"/><circle class="solid" cx="32" cy="56" r="1.200"/></g>`,
  },

  // Soup ladle with a hooked handle.
  ladle: {
    art: `<g class="spot2" transform="translate(2.5 2.5)"><path d="M7 41c2 3 7 5 14 5s12-2 14-5c0 8-6 15-14 15S7 49 7 41zM33.500 37L46.500 12c1.500-3.500 5-5.500 8-5 3.500.500 5 4 4.500 7l-.500 4h-4l.500-4c0-1-.500-2-1.500-2s-2 .800-2.500 2L37.500 39.500z"/></g>
<g class="spot" transform="translate(2 2)"><path d="M10 40c0-2 5-4 11-4s11 2 11 4-5 4-11 4-11-2-11-4z"/></g>
<g class="ink"><path d="M7 40c0-3 6-5.500 14-5.500s14 2.500 14 5.500-6 5.500-14 5.500S7 43 7 40z"/><path d="M7 41c0 8 6 15 14 15s14-7 14-15"/><path d="M33.500 37L46.500 12c1.500-3.500 5-5.500 8-5 3.500.500 5 4 4.500 7l-.500 4h-4l.500-4c0-1-.500-2-1.500-2s-2 .800-2.500 2L37.500 39.500"/><path class="thin" d="M12 48c1 2 3 4 5 5"/></g>`,
  },

  // Chef's knife, riveted wooden handle.
  knife: {
    art: `<g class="spot2" transform="translate(2.5 2.5) rotate(45 32 32)"><path d="M40 24H12c-6 0-11 2-15 6 6 6 16 10 28 10h15z"/></g>
<g class="spot3" transform="translate(2 2) rotate(45 32 32)"><path d="M40 26.500h22c3 0 5 2 5 5s-2 5-5 5H40z"/></g>
<g class="ink" transform="rotate(45 32 32)"><path d="M40 24H12c-6 0-11 2-15 6 6 6 16 10 28 10h15z"/><path d="M40 26.500h22c3 0 5 2 5 5s-2 5-5 5H40"/><path class="thin" d="M7 30.500c6 2.500 12 3.500 19 3.500h10"/><path d="M48 31.500h.01M57 31.500h.01"/></g>`,
  },

  // Paddle board with tomato slices and a leaf.
  'cutting-board': {
    art: `<g class="spot3" transform="translate(2.5 2.5) rotate(-15 32 32)"><path d="M19 20h8V10c0-2.500 2-4.500 5-4.500s5 2 5 4.500v10h8c3 0 5 2 5 5v24c0 3-2 5-5 5H19c-3 0-5-2-5-5V25c0-3 2-5 5-5z"/></g>
<g class="spot" transform="translate(2 2) rotate(-15 32 32)"><path d="M20 35a5.500 5.500 0 1 0 11 0 5.500 5.500 0 1 0-11 0zM30 45a5.500 5.500 0 1 0 11 0 5.500 5.500 0 1 0-11 0z"/></g>
<g class="spot2" transform="translate(2 2) rotate(-15 32 32)"><path d="M35 33c0-5 3-7 8-7 0 5-3 7-8 7z"/></g>
<g class="ink" transform="rotate(-15 32 32)"><path d="M27 20h-8c-3 0-5 2-5 5v24c0 3 2 5 5 5h26c3 0 5-2 5-5V25c0-3-2-5-5-5h-8"/><path d="M27 21V10c0-2.500 2-4.500 5-4.500s5 2 5 4.500v11"/><path d="M32 11.500h.01"/><path class="thin" d="M20 35a5.500 5.500 0 1 0 11 0 5.500 5.500 0 1 0-11 0zM30 45a5.500 5.500 0 1 0 11 0 5.500 5.500 0 1 0-11 0z"/><path class="thin" d="M35 33c0-5 3-7 8-7 0 5-3 7-8 7zM35 33l5-4"/><path class="thin" d="M45 38v8M19 26v4"/></g>`,
  },

  // Rolling pin with painted handles and a puff of flour.
  'rolling-pin': {
    art: `<g class="spot3" transform="translate(2.5 2.5) rotate(-40 32 32)"><path d="M16 23.500h32c2 0 3 4 3 8.500s-1 8.500-3 8.500H16c-2 0-3-4-3-8.500s1-8.500 3-8.500z"/></g>
<g class="spot" transform="translate(2 2) rotate(-40 32 32)"><path d="M13 29H5c-3 0-5 1-5 3s2 3 5 3h8zM51 29h8c3 0 5 1 5 3s-2 3-5 3h-8z"/></g>
<g class="ink" transform="rotate(-40 32 32)"><path d="M16 23.500h32c2 0 3 4 3 8.500s-1 8.500-3 8.500H16c-2 0-3-4-3-8.500s1-8.500 3-8.500z"/><path d="M13 29H5c-3 0-5 1-5 3s2 3 5 3h8M51 29h8c3 0 5 1 5 3s-2 3-5 3h-8"/><path class="thin" d="M19 28h13M36 28h3"/></g>
<g class="ink"><path class="thin" d="M45 47h.01M51 42h.01M52 52h.01M43 55h.01"/><path class="solid" d="M38 38l18 18z"/></g>`,
  },

  // Box grater and the end of the cheese.
  grater: {
    art: `<g class="spot2" transform="translate(2.5 2.5)"><path d="M15 20h20l5 37H10z"/></g>
<g class="spot" transform="translate(2 2)"><path d="M17 20v-6c0-5 3-8 8-8s8 3 8 8v6h-4v-5.500c0-2.500-1.500-4-4-4s-4 1.500-4 4V20z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M47 49l12 4v5H47z"/></g>
<g class="ink"><path d="M15 20h20l5 37H10z"/><path d="M35 20l5 3 5 30-5 4"/><path d="M17 20v-6c0-5 3-8 8-8s8 3 8 8v6M21 20v-5.500c0-2.500 1.500-4 4-4s4 1.500 4 4V20"/><path class="thin" d="M18 29l3-1.500M24 29l3-1.500M30 29l3-1.500M20 36l3-1.500M26 36l3-1.500M32 36l3-1.500M16 43l3-1.500M22 43l3-1.500M28 43l3-1.500M34 43l3-1.500M18 50l3-1.500M24 50l3-1.500M30 50l3-1.500"/><path d="M47 49l12 4v5H47z"/><path class="thin" d="M51 55h.01"/></g>`,
  },

  // Enamel colander full of rinsed greens.
  colander: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M14 25c0-5 4-8 8-6 2-5 8-5 10-1 3-4 9-3 10 2 4-1 8 1 8 5z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M9 27h46c-1 12-9 21-23 21S10 39 9 27z"/></g>
<g class="ink"><path d="M9 27c1 12 9 21 23 21s22-9 23-21"/><path d="M6 26.500h52"/><path d="M14 25c0-5 4-8 8-6 2-5 8-5 10-1 3-4 9-3 10 2 4-1 8 1 8 5"/><path d="M23 47l-2 7h22l-2-7"/><path d="M9 30c-4 0-5 5 0 6M55 30c4 0 5 5 0 6"/><path d="M17 33h.01M25 33h.01M33 33h.01M41 33h.01M48 33h.01M21 39h.01M29 39h.01M37 39h.01M44 39h.01M32 44h.01"/></g>`,
  },

  // Stone mortar, wooden pestle, a few peppercorns making a break for it.
  'mortar-pestle': {
    art: `<g class="spot2" transform="translate(2.5 2.5)"><path d="M9 29h44c-1 3-2 8-3 13-2 8-7 13-15 13h-8c-8 0-13-5-15-13-1-5-2-10-3-13z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M33 28L47 8c2-2 5-3 7-1s2 5 1 7L42 28z"/></g>
<g class="ink"><path d="M9 29c1 3 2 8 3 13 2 8 7 13 15 13h8c8 0 13-5 15-13 1-5 2-10 3-13"/><path d="M6 28.500h50"/><path d="M22 55c-1 1-2 2-2 3h22c0-1-1-2-2-3"/><path d="M33 28L47 8c2-2 5-3 7-1s2 5 1 7L42 28"/><path class="thin" d="M13 37c5 2 12 3 18 3s13-1 18-3"/><path d="M19 17h.01M26 11h.01M13 22h.01"/></g>`,
  },

  // Glass measuring jug, half full.
  'measuring-cup': {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M14.500 32h29l-1.500 18c0 3-2 5-5 5H21c-3 0-5-2-5-5z"/></g>
<g class="ink"><path d="M13 14l3 36c0 3 2 5 5 5h16c3 0 5-2 5-5l3-36"/><path d="M8 11c1 2 3 3 6 3h32"/><path d="M45 19h5c5 0 8 3 8 8 0 6-4 10-10 11l-4.500 1M44.500 25h4c2 0 3.500 1 3.500 3 0 3-2 5-5 5.500l-3 .500"/><path class="thin" d="M15 32c4 1.500 8-1 13 0s9 1.500 13 0l2.500-.500"/><path class="thin" d="M19 20h6M19 26h4M20 38h6M20 44h4"/></g>`,
  },

  // Three measuring spoons on their ring.
  'measuring-spoons': {
    art: `<g class="spot2" transform="translate(2 2) rotate(38 32 10)"><path d="M28.200 9c0-2 1.600-3.500 3.800-3.500s3.800 1.500 3.800 3.500v26.500c2.600 1.400 4.200 4 4.200 7 0 4.400-3.600 8-8 8s-8-3.600-8-8c0-3 1.600-5.600 4.200-7z"/></g>
<g class="ink" transform="rotate(38 32 10)"><path class="thin" d="M28.200 35.500V9c0-2 1.600-3.500 3.800-3.500s3.800 1.500 3.800 3.500v26.500"/><path d="M28.200 35.500c-2.600 1.400-4.200 4-4.200 7 0 4.400 3.600 8 8 8s8-3.600 8-8c0-3-1.600-5.600-4.200-7"/><path class="thin" d="M27.500 42c.500-2.200 2.200-3.500 4.500-3.500"/><path class="solid" d="M22 20h20z"/></g>
<g class="spot3" transform="translate(2 2) rotate(-38 32 10)"><path d="M28.500 9c0-2 1.500-3.500 3.500-3.500s3.500 1.500 3.500 3.500v22.500c2 1.200 3 3.200 3 5.500 0 3.600-2.900 6.500-6.500 6.500s-6.500-2.900-6.500-6.500c0-2.300 1-4.300 3-5.500z"/></g>
<g class="ink" transform="rotate(-38 32 10)"><path class="thin" d="M28.500 31.500V9c0-2 1.500-3.500 3.500-3.500s3.500 1.500 3.500 3.500v22.500"/><path d="M28.500 31.500c-2 1.200-3 3.200-3 5.500 0 3.600 2.900 6.500 6.500 6.500s6.500-2.900 6.500-6.500c0-2.300-1-4.300-3-5.500"/><path class="thin" d="M28.500 36.500c.400-1.700 1.700-2.700 3.500-2.700"/><path class="solid" d="M22 20h20z"/></g>
<g class="paper"><path d="M26.500 8c0-2.500 2.500-4.500 5.500-4.500s5.500 2 5.500 4.500v26h-11z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M28 9c0-2 1.700-3.500 4-3.500s4 1.500 4 3.500v29.400c3.500 1.500 5.500 4.800 5.500 8.600 0 5.200-4.300 9.500-9.500 9.500s-9.500-4.300-9.500-9.500c0-3.800 2-7.100 5.500-8.600z"/></g>
<g class="ink"><path class="thin" d="M28 38.400V9c0-2 1.700-3.500 4-3.500s4 1.500 4 3.500v29.400"/><path d="M28 38.400c-3.500 1.500-5.500 4.800-5.500 8.600 0 5.200 4.300 9.500 9.500 9.500s9.500-4.300 9.500-9.500c0-3.800-2-7.100-5.500-8.600"/><path class="thin" d="M26.500 46c.500-3 2.700-4.500 5.500-4.500"/><path d="M32 10.500h.01"/></g>`,
  },



  // Stovetop kettle: big bail handle, one honest dent.
  kettle: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M15 54c-3-8-2-18 5-23 4-3 9-4 14-4s10 1 14 4c7 5 8 15 5 23z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M18 31C15 16 23 7 34 7s19 9 16 24l-5-2c2-10-3-17-11-17s-13 7-11 17z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M27 27c1-3 4-5 7-5s6 2 7 5z"/></g>
<g class="ink"><path d="M15 54c-3-8-2-18 5-23 4-3 9-4 14-4s10 1 14 4c7 5 8 15 5 23"/><path d="M12 54.500h44"/><path d="M27 27c1-3 4-5 7-5s6 2 7 5"/><path d="M32 22c0-2.500 4-2.500 4 0"/><path d="M18 31C15 16 23 7 34 7s19 9 16 24M23 29c-2-10 3-17 11-17s13 7 11 17"/><path d="M14 45c-4-2-6-7-7-13l5-1c1 4 2 7 4 9"/><path class="thin" d="M42 38l3 3-2 4"/><path class="thin" d="M21 37c1-2 2-3 4-4"/><path class="thin" d="M8 26c-2-3 2-5 0-8"/></g>`,
  },

  // Mint-enamel range with a loaf in the window.
  oven: {
    art: `<g class="spot2" transform="translate(2.5 2.5)"><path d="M10 23h44v29c0 2-1 3-3 3H13c-2 0-3-1-3-3z"/></g>
<g class="paper" transform="translate(1.5 1.5)"><path d="M19 32h26v13H19z"/></g>
<g class="spot3" transform="translate(1.5 1.5)"><path d="M20 33h24v11H20z"/></g>
<g class="spot" transform="translate(1.5 1.5)"><path d="M15 16.500a3 3 0 1 0 6 0 3 3 0 1 0-6 0zM24 16.500a3 3 0 1 0 6 0 3 3 0 1 0-6 0zM34 16.500a3 3 0 1 0 6 0 3 3 0 1 0-6 0zM43 16.500a3 3 0 1 0 6 0 3 3 0 1 0-6 0z"/></g>
<g class="ink"><path d="M13 10h38c2 0 3 1 3 3v39c0 2-1 3-3 3H13c-2 0-3-1-3-3V13c0-2 1-3 3-3z"/><path d="M10 23h44"/><path d="M21 33h22c1 0 1 .500 1 1v9c0 .500 0 1-1 1H21c-1 0-1-.500-1-1v-9c0-.500 0-1 1-1z"/><path d="M19 28.500h26"/><path d="M15 55v3.500M49 55v3.500"/><path d="M18 16.500h.01M27 16.500h.01M37 16.500h.01M46 16.500h.01"/><path class="thin" d="M26 44c0-4 3-6.500 6-6.500s6 2.500 6 6.500"/><path class="thin" d="M11 50h42"/></g>`,
  },

  // Gas ring, lit.
  'stove-flame': {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M32 8c1 8 8 12 8 20 2-2 3-5 3-8 5 5 9 12 7 19-1 4-4 6-8 6H22c-4 0-7-2-8-6-2-7 2-14 7-19 0 3 1 6 3 8 0-8 7-12 8-20z"/></g>
<g class="paper" transform="translate(1.500 1.500)"><path d="M32 26c1 5 6 8 6 13 0 4-2 6-6 6s-6-2-6-6c0-5 5-8 6-13z"/></g>
<g class="spot3" transform="translate(1.500 1.500)"><path d="M32 27c1 5 5 7 5 12 0 4-2 6-5 6s-5-2-5-6c0-5 4-7 5-12z"/></g>
<g class="ink"><path d="M32 8c1 8 8 12 8 20 2-2 3-5 3-8 5 5 9 12 7 19-1 3-3 5-6 6M20 45c-3-1-5-3-6-6-2-7 2-14 7-19 0 3 1 6 3 8 0-8 7-12 8-20"/><path class="thin" d="M32 27c1 5 5 7 5 12 0 4-2 6-5 6s-5-2-5-6c0-5 4-7 5-12z"/><path d="M10 46.500h44"/><path d="M15 47c0 5 3 8 8 8h18c5 0 8-3 8-8"/><path class="thin" d="M24 51h16"/></g>`,
  },

  // Kettle barbecue, smoking away.
  grill: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M11 30c0-10 9-17 21-17s21 7 21 17zM12 34h40c-1 7-9 12-20 12s-19-5-20-12z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M27 13c0-4 2-5 5-5s5 1 5 5z"/></g>
<g class="ink"><path d="M11 30c0-10 9-17 21-17s21 7 21 17"/><path d="M8 31.500h48"/><path d="M12 34c1 7 9 12 20 12s19-5 20-12"/><path d="M27 13c0-4 2-5 5-5s5 1 5 5"/><path d="M21 44l-6 14M43 44l6 14M32 46v9"/><path class="thin" d="M18 53h28"/><path class="thin" d="M18 26c1-4 4-7 8-8"/><path class="thin" d="M50 12c-2-2 2-4 0-7M56 17c-2-2 2-4 0-7"/></g>`,
  },

  // Blender, mid-smoothie.
  blender: {
    art: `<g class="spot2" transform="translate(2.5 2.5)"><path d="M19 44h26l4 12c0 1-1 2-2 2H17c-1 0-2-1-2-2zM21 14v-3c0-2 1-3 3-3h16c2 0 3 1 3 3v3z"/></g>
<g class="spot" transform="translate(2 2)"><path d="M18.500 25h27L44 44H20z"/></g>
<g class="paper"><path d="M28.500 51a3.500 3.500 0 1 0 7 0 3.500 3.500 0 1 0-7 0z"/><circle cx="26" cy="33" r="1.600"/><circle cx="38" cy="36" r="1.600"/><circle cx="31" cy="40" r="1.300"/></g>
<g class="ink"><path d="M17 14l3 30h24l3-30"/><path d="M15 14h34"/><path d="M21 14v-3c0-2 1-3 3-3h16c2 0 3 1 3 3v3"/><path d="M28 8V6c0-1 1-1.500 2-1.500h4c1 0 2 .500 2 1.500v2"/><path d="M47 17h4c4 0 6 3 6 7v5c0 5-3 8-8 9l-3.500.500M46.500 23h3.500c1.500 0 2 1 2 2.500v3c0 2.500-1.500 4-4 4.500l-2 .500"/><path d="M19 44l-4 12c0 1 1 2 2 2h30c1 0 2-1 2-2l-4-12"/><path class="thin" d="M18.500 25c4 1.500 9-1 14 0s9 1.500 13 0"/><path class="thin" d="M28.500 51a3.500 3.500 0 1 0 7 0 3.500 3.500 0 1 0-7 0z"/><path class="thin" d="M32 51l1.500-2"/></g>`,
  },

  // Wind-up kitchen timer, ringing.
  'kitchen-timer': {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M32 12c11.600 0 21 9.400 21 21s-9.400 21-21 21-21-9.400-21-21 9.400-21 21-21z"/></g>
<g class="paper" transform="translate(1 1)"><path d="M32 17.500c8.600 0 15.500 6.900 15.500 15.500S40.600 48.500 32 48.500 16.500 41.600 16.500 33 23.400 17.500 32 17.500z"/></g>
<g class="spot3" transform="translate(1.500 1.500) rotate(30 32 33)"><path d="M28 28c0-2.500 1.500-4 4-4s4 1.500 4 4v10c0 2.500-1.500 4-4 4s-4-1.500-4-4z"/></g>
<g class="ink"><path d="M33 12c11.500.500 20 9.500 20 21s-9.500 21-21 21-21-9.500-21-21c0-10.500 7.500-19.500 18-21"/><path class="thin" d="M32 17.500c8.600 0 15.500 6.900 15.500 15.500S40.600 48.500 32 48.500 16.500 41.600 16.500 33c0-8 5.500-14.500 12.500-15.500"/><path class="thin" d="M41.500 23.500l-2 2M45.500 33h-3M41.500 42.500l-2-2M32 46.500v-3M22.500 42.500l2-2M18.500 33h3M22.500 23.500l2 2"/><path class="solid" d="M29.500 19h5L32 23z"/><path d="M21 52.500l-3 5M43 52.500l3 5"/><path class="thin" d="M10 13c-2.500 2-4 4.500-5 7.500M54 13c2.500 2 4 4.500 5 7.500M13 8.500c-1.500 1-2.500 2-3.500 3.500M51 8.500c1.500 1 2.500 2 3.500 3.500"/></g>
<g class="ink" transform="rotate(30 32 33)"><path d="M28 28c0-2.500 1.500-4 4-4s4 1.500 4 4v10c0 2.500-1.500 4-4 4s-4-1.500-4-4z"/><path class="solid" d="M22 33h20z"/></g>`,
  },


  // Balance scale: brass scoop of flour on one side, iron weights on the other.
  'kitchen-scale': {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M28 52l2-15h4l2 15h10l4 6H14l4-6z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M5 24h22c0 6-4 10-11 10S5 30 5 24z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M42 22h12v8H42zM45 17h6v5h-6z"/></g>
<g class="ink"><path d="M18 52h28l4 6H14z"/><path d="M28 52l2-14M36 52l-2-14"/><path d="M10 39l44-5"/><path d="M16 38v-4M48 34.500V30"/><path d="M5 24c0 6 4 10 11 10s11-4 11-10"/><path d="M3.500 24h25"/><path d="M10 24c1-4 3-7 6-7s5 3 6 7"/><path d="M40 30h16"/><path d="M42 30v-8h12v8M45 22v-5h6v5"/><circle class="solid" cx="32" cy="36.500" r="2"/></g>`,
  },

  // Bib apron with a patch pocket.
  apron: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M24 13h16c0 7 4 12 12 14l2 27c-7 2-14 3-22 3s-15-1-22-3l2-27c8-2 12-7 12-14z"/></g>
<g class="paper" transform="translate(1.500 1.500)"><path d="M23.500 35.500h17v9.500c0 3.500-3.500 5.500-8.500 5.500s-8.500-2-8.500-5.500z"/></g>
<g class="spot2" transform="translate(1.500 1.500)"><path d="M24 36h16v9c0 3-3 5-8 5s-8-2-8-5z"/></g>
<g class="ink"><path d="M24 13h16c0 7 4 12 12 14l2 27c-7 2-14 3-22 3s-15-1-22-3l2-27c8-2 12-7 12-14z"/><path d="M24 13c0-6 3-9 8-9s8 3 8 9"/><path d="M12 28c-4 0-6 2-7 6M52 28c4 0 6 2 7 6"/><path d="M24 36h16v9c0 3-3 5-8 5s-8-2-8-5z"/><path class="thin" d="M24.500 40h15"/><path class="thin" d="M25 18h14"/><path class="thin" d="M12 50c7 1.500 13 2 20 2s13-.500 20-2"/></g>`,
  },

  // Quilted oven mitt.
  'oven-mitt': {
    art: `<g class="spot" transform="translate(2.5 2.5) rotate(8 32 32)"><path d="M44 46V20c0-8-4-13-10-13s-10 5-10 13v6c-3-4-8-6-11-4s-3 6 0 9l7 7v8z"/></g>
<g class="spot2" transform="translate(2 2) rotate(8 32 32)"><path d="M19 46h26v8c0 2-1 3-3 3H22c-2 0-3-1-3-3z"/></g>
<g class="ink" transform="rotate(8 32 32)"><path d="M44 46V20c0-8-4-13-10-13s-10 5-10 13v6c-3-4-8-6-11-4s-3 6 0 9l7 7v8"/><path d="M19 46h26v8c0 2-1 3-3 3H22c-2 0-3-1-3-3z"/><path class="thin" d="M28 14l13 13M25 23l16 16M26 36l8 8M40 14L27 27M43 23L27 39M42 36l-8 8"/><path class="thin" d="M45 49c4 0 4 5 0 5"/></g>`,
  },

  // Gingham tea towel on the rail.
  'tea-towel': {
    art: `<g class="spot" transform="translate(2 2)"><path d="M20 11h5v40h-5zM29.500 11h5v41h-5zM39 11h5v41h-5z"/></g>
<g class="spot" transform="translate(2 2)"><path d="M15.500 17h33v5h-33zM15.500 26.500h33v5h-33zM15.500 36h33v5h-33zM15.500 45.500h33v5h-33z"/></g>
<g class="ink"><path d="M5 11h54"/><path d="M5 8.500v5M59 8.500v5"/><path d="M16 11l-1 42c5 2 10-1 17 0s11 2 17 0l-1-42"/></g>`,
  },

  // Sprung tongs with scalloped, dipped ends.
  tongs: {
    art: `<g class="spot2" transform="translate(3.500 -.500) rotate(35 32 32)"><path d="M27 7c0-3 2-4 5-4s5 1 5 4l10 35h-7.500L32 15l-7.500 27H17z"/></g>
<g class="spot" transform="translate(3 -1) rotate(35 32 32)"><path d="M16.500 42h8.500c1.500 4 1.500 9 1 13-.500 2.500-3 2.500-3.500 0-.500 2.500-3 2.500-3.500 0-.500 2.500-3 2.500-3.500 0-.500-4 0-9 1-13zM39 42h8.500c1 4 1.500 9 1 13-.500 2.500-3 2.500-3.500 0-.500 2.500-3 2.500-3.500 0-.500 2.500-3 2.500-3.500 0-.500-4-.500-9 1-13z"/></g>
<g class="ink" transform="translate(1 -3) rotate(35 32 32)"><path d="M27 7c0-3 2-4 5-4s5 1 5 4l10 35c1 4 1.500 9 1 13-.500 2.500-3 2.500-3.500 0-.500 2.500-3 2.500-3.500 0-.500 2.500-3 2.500-3.500 0-.500-4-.500-9 1-13L32 15l-7 27c1.500 4 1.500 9 1 13-.500 2.500-3 2.500-3.500 0-.500 2.500-3 2.500-3.500 0-.500 2.500-3 2.500-3.500 0-.500-4 0-9 1-13z"/><path class="thin" d="M17 42h7.500M39.500 42H47"/><path d="M32 8.500h.01"/></g>`,
  },


  // Flour sieve, sifting.
  sieve: {
    art: `<g class="spot2" transform="translate(2.5 2.5)"><path d="M6 22c0-4 8-7 18-7s18 3 18 7c-1 12-8 19-18 19S7 34 6 22z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M42 20l13-3c2-.500 4 .500 4.500 2.500s-.500 4-2.500 4.500L42 25z"/></g>
<g class="ink"><path d="M6 22c0-4 8-7 18-7s18 3 18 7-8 7-18 7S6 26 6 22z"/><path d="M6 23c1 11 8 18 18 18s17-7 18-18"/><path d="M42 20l13-3c2-.500 4 .500 4.500 2.500s-.500 4-2.500 4.500L42 25"/><path class="thin" d="M15 29c1 5 3 8 6 11M24 30v11M33 29c-1 5-3 8-6 11M9 32c4 2 9 3 15 3s11-1 15-3M13 38c3 1 7 2 11 2s8-1 11-2"/><path class="thin" d="M17 45.500h.01M26 47h.01M32 44.500h.01M21 50h.01M29.500 51h.01M13 49h.01M36 49.500h.01"/><path d="M11 59.500c3-4 7-5.500 13-5.500s10 1.500 13 5.500z"/></g>`,
  },

  // Bamboo steamer, two tiers and a lid.
  steamer: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M10 27c2-7 10-11 22-11s20 4 22 11v24c0 1-1 2-2 2H12c-1 0-2-1-2-2z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M10 27.500h44V31H10zM10 40h44v3.500H10z"/></g>
<g class="ink"><path d="M10 27c2-7 10-11 22-11s20 4 22 11"/><path d="M8 27.500h48"/><path d="M10 28v23c0 1 1 2 2 2h40c1 0 2-1 2-2V28"/><path d="M10 40h44"/><path d="M28 16c0-3.500 8-3.500 8 0"/><path class="thin" d="M11 31.500h42M11 43.500h42"/><path class="thin" d="M20 25c2-3 6-5 11-5.500M44 25c-2-3-6-5-11-5.500"/><path class="thin" d="M21 32v8M43 44v9"/><path class="thin" d="M20 5c-2 2 2 4 0 7M44 5c-2 2 2 4 0 7"/></g>`,
  },

  // Lacquer-tipped chopsticks on their rest.
  chopsticks: {
    art: `<g class="spot2" transform="translate(2 2) rotate(45 22 43)"><path d="M12 38.500h20c2.500 0 4.500 2 4.500 4.500s-2 4.500-4.500 4.500H12c-2.500 0-4.500-2-4.500-4.500s2-4.500 4.500-4.500z"/></g>
<g class="ink" transform="rotate(45 22 43)"><path d="M12 38.500h20c2.500 0 4.500 2 4.500 4.500s-2 4.500-4.500 4.500H12c-2.500 0-4.500-2-4.500-4.500s2-4.500 4.500-4.500z"/><path class="solid" d="M22 34v18z"/></g>
<g class="paper"><path d="M47 5c2-2 7 3 5.500 5.500L10.500 53c-2 2-4.500-1-3-3zM54.500 14c2-2 6.500 3 5 5.500L14.500 57c-2 1.500-4-1.500-2.500-3z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M47.800 5.900c1.500-1.500 5.900 2.700 4.400 4.200l-42 42c-1.200 1.200-3.500-1-2.300-2.200zM55 14.700c1.500-1.300 5.500 3.300 4 4.600l-45 36.900c-1.200 1-3.200-1.400-2-2.400z"/></g>
<g class="spot" transform="translate(2 2)"><path d="M47.800 5.900c1.500-1.500 5.900 2.700 4.400 4.200l-8.600 8.500-3.800-3.800zM55 14.700c1.500-1.300 5.500 3.300 4 4.600l-9.300 7.500-3.600-4z"/></g>
<g class="ink"><path class="thin" d="M47.800 5.900c1.500-1.500 5.900 2.700 4.400 4.200l-42 42c-1.200 1.200-3.500-1-2.300-2.200z"/><path class="thin" d="M55 14.700c1.500-1.300 5.500 3.300 4 4.600l-45 36.900c-1.200 1-3.200-1.400-2-2.400z"/><path class="thin" d="M39.800 14.800l3.800 3.800M46.100 22.800l3.600 4"/></g>`,
  },

  // Fork, knife and spoon with painted handles.
  cutlery: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M9 7h10v11c0 4-2 6-5 6s-5-2-5-6zM30 7c5 1 7.500 8 7.500 15v6c0 2-1 3-3 3H30zM50 6c3.500 0 6 4 6 9s-2.500 9-6 9-6-4-6-9 2.500-9 6-9z"/></g>
<g class="spot" transform="translate(2 2)"><path d="M11.500 31h5l1 23c0 2-1.500 3.500-3.500 3.500S10.500 56 10.500 54zM29.500 31h5l1 23c0 2-1.500 3.500-3.500 3.500s-3.500-1.500-3.500-3.500zM47.500 31h5l1 23c0 2-1.500 3.500-3.500 3.500s-3.500-1.500-3.500-3.500z"/></g>
<g class="ink"><path d="M9 7v11c0 4 2 6 5 6s5-2 5-6V7M14 7v10M14 24v7"/><path d="M11.500 31h5l1 23c0 2-1.500 3.500-3.500 3.500S10.500 56 10.500 54z"/><path d="M30 31V7c5 1 7.500 8 7.500 15v6c0 2-1 3-3 3"/><path d="M29.500 31h5l1 23c0 2-1.500 3.500-3.500 3.500s-3.500-1.500-3.500-3.500z"/><path d="M50 6c3.500 0 6 4 6 9s-2.500 9-6 9-6-4-6-9 2.500-9 6-9zM50 24v7"/><path d="M47.500 31h5l1 23c0 2-1.500 3.500-3.500 3.500s-3.500-1.500-3.500-3.500z"/></g>`,
  },

  // Sunday-best plate with a dotted rim.
  plate: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M32 8c13.300 0 24 10.700 24 24S45.300 56 32 56 8 45.300 8 32 18.700 8 32 8zM32 16c-8.800 0-16 7.200-16 16s7.200 16 16 16 16-7.200 16-16-7.200-16-16-16z"/></g>
<g class="paper" transform="translate(2.5 2.5)"><path d="M30.2 12a1.8 1.8 0 1 0 3.6 0 1.8 1.8 0 1 0-3.6 0zM44.3 17.9a1.8 1.8 0 1 0 3.6 0 1.8 1.8 0 1 0-3.6 0zM50.2 32a1.8 1.8 0 1 0 3.6 0 1.8 1.8 0 1 0-3.6 0zM44.3 46.1a1.8 1.8 0 1 0 3.6 0 1.8 1.8 0 1 0-3.6 0zM30.2 52a1.8 1.8 0 1 0 3.6 0 1.8 1.8 0 1 0-3.6 0zM16.1 46.1a1.8 1.8 0 1 0 3.6 0 1.8 1.8 0 1 0-3.6 0zM10.2 32a1.8 1.8 0 1 0 3.6 0 1.8 1.8 0 1 0-3.6 0zM16.1 17.9a1.8 1.8 0 1 0 3.6 0 1.8 1.8 0 1 0-3.6 0z"/></g>
<g class="ink"><path d="M33 8c13 .500 23 11 23 24S45 56 32 56 8 45 8 32c0-12 9-23 21-24"/><path class="thin" d="M32 16c8.800 0 16 7.200 16 16s-7.200 16-16 16-16-7.200-16-16c0-8 6-15 13-16"/><path class="thin" d="M23 31c1-4 4-7 8-8"/></g>`,
  },
};
