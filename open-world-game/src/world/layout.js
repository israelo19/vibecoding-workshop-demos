// Marlow Bay — deterministic city layout (pure data, no three.js).
//
// Compass: north = -Z, south = +Z, east = +X, west = -X. Sea lies south and east (and wraps the island).
// The street network is an irregular grid of named streets with merged superblocks, plus the half-ellipse
// "Corniche Drive" sweeping round the western headland and the bridge road out to Lantern Point.
//
//   line indices: x-lines i = 0..10 (run north-south), z-lines j = 0..9 (run east-west)
//   cells (c, r): between x-lines c and c+1, z-lines r and r+1  → c = 0..9, r = 0..8

export const SIZE = 1400;
export const KERB = 0.15;
export const SEA_LEVEL = -0.6;
export const SIDEWALK = 3.6;

export const XL = [
  { p: -480, w: 12, name: 'Coral Way' },
  { p: -385, w: 12, name: 'Jacaranda Street' },
  { p: -290, w: 12, name: 'Lantern Street' },
  { p: -180, w: 20, name: 'Sunset Avenue' },
  { p: -95, w: 12, name: 'Tamarind Street' },
  { p: 0, w: 12, name: 'Pelican Street' },
  { p: 90, w: 20, name: 'Marlow Avenue' },
  { p: 175, w: 12, name: 'Mercer Street' },
  { p: 265, w: 12, name: 'Foundry Street' },
  { p: 360, w: 20, name: 'Harbour Way' },
  { p: 460, w: 12, name: 'Quay Road' },
];
export const ZL = [
  { p: -560, w: 12, name: 'Northshore Drive' },
  { p: -470, w: 12, name: 'Hibiscus Street' },
  { p: -385, w: 12, name: 'Almond Street' },
  { p: -290, w: 12, name: 'Parkside Street' },
  { p: -200, w: 20, name: 'Bay Avenue' },
  { p: -110, w: 12, name: 'Saffron Street' },
  { p: -25, w: 12, name: 'Cooper Street' },
  { p: 70, w: 20, name: 'Mercado Avenue' },
  { p: 160, w: 12, name: 'Gull Street' },
  { p: 250, w: 24, name: 'The Strand' },
];
export const NX = XL.length, NZ = ZL.length;
export const NC = NX - 1, NR = NZ - 1;

/** Everything inside the hull is either road (y = 0) or a kerbed block (y = KERB). */
export const HULL = { x0: -490, x1: 530, z0: -570, z1: 290 };

export const DISTRICTS = [
  { id: 'downtown', name: 'Downtown', blurb: 'Glass, deco and deadlines', color: '#2757C9' },
  { id: 'oldtown', name: 'Old Town', blurb: 'Painted shopfronts and the plaza', color: '#C9573A' },
  { id: 'strand', name: 'The Strand', blurb: 'Hotels, boardwalk and the pier', color: '#E3A53A' },
  { id: 'docks', name: 'The Docks', blurb: 'Cranes, crates and cargo', color: '#0B5F74' },
  { id: 'heights', name: 'Palm Heights', blurb: 'Quiet streets, tidy lawns', color: '#3FA45B' },
  { id: 'park', name: 'Greenfield Park', blurb: 'The green heart of the bay', color: '#1F7A55' },
  { id: 'point', name: 'Lantern Point', blurb: 'The lighthouse and the Corniche', color: '#6B3E75' },
];

const SUPERBLOCKS = [
  { c0: 3, c1: 4, r0: 1, r1: 3, tag: 'park' },
  { c0: 0, c1: 0, r0: 1, r1: 2 },
  { c0: 1, c1: 2, r0: 0, r1: 0 },
  { c0: 6, c1: 7, r0: 2, r1: 2, tag: 'civic' },
  { c0: 5, c1: 5, r0: 0, r1: 1 },
  { c0: 8, c1: 8, r0: 3, r1: 4 },
  { c0: 3, c1: 4, r0: 7, r1: 7 },
  { c0: 9, c1: 9, r0: 0, r1: 1 },
  { c0: 9, c1: 9, r0: 2, r1: 3 },
  { c0: 9, c1: 9, r0: 5, r1: 6 },
];

function cellDistrict(c, r) {
  if (c === 9) return 'docks';
  if (r === 8) return 'strand';
  if (c <= 2 && r <= 3) return 'heights';
  if (c >= 3 && c <= 4 && r >= 1 && r <= 3) return 'park';
  if (c >= 3 && c <= 4 && r === 0) return 'downtown';
  if (c >= 5 && r <= 4) return 'downtown';
  if (c === 8 && r >= 5) return 'docks';
  if (c >= 5 && r <= 6) return 'downtown';
  if (c >= 5 && r === 7) return 'strand';
  return 'oldtown';
}

// Special lots: points of interest that wave-2 systems (missions, shops) hang gameplay on.
// side = which street the entrance faces (n/s/e/w of its block); at = position along that side 0..1.
const POI_LOTS = [
  { cell: [1, 1], side: 's', at: 0.5, style: 'bungalow', kind: 'home', id: 'home', label: 'Home — 12 Almond Street', width: 15, depth: 12, floors: 1, setback: 7 },
  { cell: [2, 5], side: 's', at: 0.5, style: 'market-hall', kind: 'market', id: 'market', label: 'Mercado Hall', sign: 'MERCADO HALL', width: 46, depth: 30, floors: 2 },
  { cell: [1, 6], side: 's', at: 0.72, style: 'clothing-shop', kind: 'clothing-shop', id: 'clothing', label: 'Threadbare Outfitters', sign: 'THREADBARE', width: 20, depth: 16, floors: 2 },
  { cell: [4, 5], side: 's', at: 0.3, style: 'paint-shop', kind: 'paint-shop', id: 'paint', label: 'Fresh Coat Paint & Body', sign: 'FRESH COAT', width: 24, depth: 20, floors: 1, setback: 3 },
  { cell: [3, 4], side: 'n', at: 0.5, style: 'diner', kind: 'diner', id: 'diner', label: 'Pelican Diner', sign: 'PELICAN DINER', width: 24, depth: 16, floors: 1 },
  { cell: [5, 8], side: 's', at: 0.5, style: 'diner', kind: 'diner', id: 'mama-tide', label: "Mama Tide's Seafood", sign: "MAMA TIDE'S SEAFOOD", width: 26, depth: 16, floors: 1 },
  { cell: [5, 4], side: 'n', at: 0.5, style: 'police-station', kind: 'police-station', id: 'police', label: 'Harbour Patrol HQ', sign: 'HARBOUR PATROL', width: 36, depth: 26, floors: 3 },
  { cell: [5, 6], side: 's', at: 0.9, style: 'gas-station', kind: 'gas-station', id: 'gas', label: "Sunny's Fuel", sign: "SUNNY'S FUEL", width: 30, depth: 24, floors: 1, setback: 2 },
  { cell: [2, 3], side: 's', at: 0.9, style: 'gas-station', kind: 'gas-station', id: 'gas-heights', label: 'Palm Stop Fuel', sign: 'PALM STOP', width: 28, depth: 22, floors: 1, setback: 2 },
  { cell: [8, 6], side: 's', at: 0.3, style: 'garage', kind: 'garage', id: 'garage', label: "Dex's Garage", sign: "DEX'S GARAGE", width: 28, depth: 22, floors: 1, setback: 3 },
  { cell: [8, 7], side: 's', at: 0.5, style: 'taxi-depot', kind: 'taxi-depot', id: 'taxi', label: 'Okoro Cabs', sign: 'OKORO CABS', width: 40, depth: 26, floors: 1, setback: 3 },
  { cell: [7, 4], side: 'n', at: 0.5, style: 'parking-garage', kind: 'parking-garage', id: 'parking', label: 'Mercer Street Parking', sign: 'PARK', width: 40, depth: 34, floors: 4 },
];

export function buildLayout() {
  // ---------------------------------------------------------------- cells → blocks
  const cellBlock = [];
  for (let c = 0; c < NC; c++) cellBlock.push(new Array(NR).fill(-1));
  const blocks = [];
  const addGridBlock = (c0, c1, r0, r1, tag) => {
    const id = blocks.length;
    for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) cellBlock[c][r] = id;
    blocks.push({ id, c0, c1, r0, r1, tag: tag || null, grid: true });
  };
  for (const s of SUPERBLOCKS) addGridBlock(s.c0, s.c1, s.r0, s.r1, s.tag);
  for (let c = 0; c < NC; c++) for (let r = 0; r < NR; r++) if (cellBlock[c][r] < 0) addGridBlock(c, c, r, r);

  const sameBlock = (c1, r1, c2, r2) =>
    c1 >= 0 && c2 >= 0 && c1 < NC && c2 < NC && r1 >= 0 && r2 >= 0 && r1 < NR && r2 < NR && cellBlock[c1][r1] === cellBlock[c2][r2];
  /** segment of x-line i (north-south street) spanning row r */
  const xSeg = (i, r) => r >= 0 && r < NR && !sameBlock(i - 1, r, i, r);
  /** segment of z-line j (east-west street) spanning column c */
  const zSeg = (j, c) => c >= 0 && c < NC && !sameBlock(c, j - 1, c, j);

  for (const b of blocks) {
    const x0 = XL[b.c0].p + XL[b.c0].w / 2, x1 = XL[b.c1 + 1].p - XL[b.c1 + 1].w / 2;
    const z0 = ZL[b.r0].p + ZL[b.r0].w / 2, z1 = ZL[b.r1 + 1].p - ZL[b.r1 + 1].w / 2;
    b.x0 = x0; b.x1 = x1; b.z0 = z0; b.z1 = z1;
    b.x = (x0 + x1) / 2; b.z = (z0 + z1) / 2; b.w = x1 - x0; b.d = z1 - z0;
    b.district = cellDistrict(b.c0, b.r0);
    b.streets = { w: XL[b.c0], e: XL[b.c1 + 1], n: ZL[b.r0], s: ZL[b.r1 + 1] };
    b.kind = b.tag === 'park' ? 'park' : 'city';
    b.pois = [];
    b.name = null;
  }
  const plaza = blocks[cellBlock[2][6]];
  plaza.kind = 'plaza'; plaza.tag = 'plaza'; plaza.name = 'Plaza Mercado';
  blocks[cellBlock[3][1]].name = 'Greenfield Park';
  for (const p of POI_LOTS) blocks[cellBlock[p.cell[0]][p.cell[1]]].pois.push({ ...p });

  // Frame blocks: thin kerbed strips outside the outer streets, the boardwalk and the quay apron.
  const extra = (x0, x1, z0, z1, district, kind, name) => {
    const b = { id: blocks.length, grid: false, x0, x1, z0, z1, x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, district, kind, pois: [], name: name || null, tag: kind };
    blocks.push(b); return b;
  };
  extra(-490, -486, -570, -210, 'heights', 'strip');
  extra(-490, -486, -190, 238, 'oldtown', 'strip');
  extra(-490, -486, 262, 290, 'strand', 'strip');
  extra(-486, 466, -570, -566, 'downtown', 'strip');
  const boardwalk = extra(-474, 466, 262, 290, 'strand', 'boardwalk', 'The Boardwalk');
  const apron = extra(466, 530, -570, 290, 'docks', 'apron', 'Marlow Quay');

  // ---------------------------------------------------------------- nodes + segments
  const nodes = [];
  const nodeAt = [];
  for (let i = 0; i < NX; i++) {
    nodeAt.push([]);
    for (let j = 0; j < NZ; j++) {
      const n = { id: nodes.length, i, j, x: XL[i].p, z: ZL[j].p, hx: XL[i].w / 2, hz: ZL[j].w / 2, arms: { n: null, s: null, e: null, w: null } };
      nodes.push(n); nodeAt[i].push(n);
    }
  }
  const segments = [];
  const kindOf = (w) => (w >= 24 ? 'boulevard' : w >= 20 ? 'avenue' : 'street');
  const speedOf = (kind) => ({ street: 11, avenue: 15, boulevard: 14, curve: 18, bridge: 13 }[kind]);
  for (let i = 0; i < NX; i++) for (let r = 0; r < NR; r++) {
    if (!xSeg(i, r)) continue;
    const a = nodeAt[i][r], b = nodeAt[i][r + 1], kind = kindOf(XL[i].w);
    const s = { id: segments.length, axis: 'x', line: i, a: a.id, b: b.id, x0: a.x, z0: a.z, x1: b.x, z1: b.z, width: XL[i].w, lanes: kind === 'street' ? 1 : 2, name: XL[i].name, kind, speed: speedOf(kind) };
    segments.push(s); a.arms.s = s.id; b.arms.n = s.id;
  }
  for (let j = 0; j < NZ; j++) for (let c = 0; c < NC; c++) {
    if (!zSeg(j, c)) continue;
    const a = nodeAt[c][j], b = nodeAt[c + 1][j], kind = kindOf(ZL[j].w);
    const s = { id: segments.length, axis: 'z', line: j, a: a.id, b: b.id, x0: a.x, z0: a.z, x1: b.x, z1: b.z, width: ZL[j].w, lanes: kind === 'street' ? 1 : 2, name: ZL[j].name, kind, speed: speedOf(kind) };
    segments.push(s); a.arms.e = s.id; b.arms.w = s.id;
  }

  // Corniche Drive: half-ellipse from the west end of The Strand round to the west end of Bay Avenue.
  const strandW = nodeAt[0][9], bayW = nodeAt[0][4];
  const EL = { cx: -490, cz: 25, a: 150, b: 225 };
  const cornichePts = [[strandW.x - strandW.hx, strandW.z]];
  const NSTEP = 72;
  for (let k = 0; k <= NSTEP; k++) {
    const t = (k / NSTEP) * Math.PI;
    cornichePts.push([EL.cx - EL.a * Math.sin(t), EL.cz + EL.b * Math.cos(t)]);
  }
  cornichePts.push([bayW.x - bayW.hx, bayW.z]);
  const corniche = { id: segments.length, axis: 'curve', a: strandW.id, b: bayW.id, pts: cornichePts, width: 14, widthA: 24, widthB: 20, lanes: 1, name: 'Corniche Drive', kind: 'curve', speed: speedOf('curve') };
  segments.push(corniche); strandW.arms.w = corniche.id; bayW.arms.w = corniche.id;

  // Lantern Bridge road: south from the Strand's west end, over the water to the lighthouse island.
  const POINT = { x: -480, z: 512, r: 76, turnZ: 486, turnR: 15 };
  const BRIDGE = { x: -480, z0: 326, z1: 436, width: 10 };
  const pointNode = { id: nodes.length, i: -1, j: -1, x: POINT.x, z: POINT.turnZ, hx: 5, hz: 0, arms: { n: null, s: null, e: null, w: null }, deadEnd: true };
  nodes.push(pointNode);
  const bridgeSeg = { id: segments.length, axis: 'x', line: -1, a: strandW.id, b: pointNode.id, x0: strandW.x, z0: strandW.z, x1: pointNode.x, z1: pointNode.z, width: 10, lanes: 1, name: 'Lantern Bridge', kind: 'bridge', speed: speedOf('bridge'), quiet: true };
  segments.push(bridgeSeg); strandW.arms.s = bridgeSeg.id; pointNode.arms.n = bridgeSeg.id;

  for (const n of nodes) {
    n.armCount = ['n', 's', 'e', 'w'].filter((k) => n.arms[k] !== null).length;
    n.kind = n.deadEnd ? 'end' : n.armCount >= 4 ? '4way' : n.armCount === 3 ? 't' : n.armCount === 2 ? ((n.arms.n !== null && n.arms.s !== null) || (n.arms.e !== null && n.arms.w !== null) ? 'through' : 'corner') : 'end';
    const wide = (id) => id !== null && segments[id].width >= 20;
    n.major = (wide(n.arms.n) || wide(n.arms.s)) && (wide(n.arms.e) || wide(n.arms.w)) && n.armCount >= 3;
  }

  // ---------------------------------------------------------------- merged road runs (minimap + street lookup)
  const roads = [];
  for (let i = 0; i < NX; i++) {
    let r = 0;
    while (r < NR) {
      if (!xSeg(i, r)) { r++; continue; }
      let r1 = r; while (r1 + 1 < NR && xSeg(i, r1 + 1)) r1++;
      const z0 = ZL[r].p - ZL[r].w / 2, z1 = ZL[r1 + 1].p + ZL[r1 + 1].w / 2;
      roads.push({ x: XL[i].p, z: (z0 + z1) / 2, w: XL[i].w, d: z1 - z0, name: XL[i].name, axis: 'x', kind: kindOf(XL[i].w) });
      r = r1 + 1;
    }
  }
  for (let j = 0; j < NZ; j++) {
    let c = 0;
    while (c < NC) {
      if (!zSeg(j, c)) { c++; continue; }
      let c1 = c; while (c1 + 1 < NC && zSeg(j, c1 + 1)) c1++;
      const x0 = XL[c].p - XL[c].w / 2, x1 = XL[c1 + 1].p + XL[c1 + 1].w / 2;
      roads.push({ x: (x0 + x1) / 2, z: ZL[j].p, w: x1 - x0, d: ZL[j].w, name: ZL[j].name, axis: 'z', kind: kindOf(ZL[j].w) });
      c = c1 + 1;
    }
  }
  roads.push({ x: -488, z: -200, w: 4, d: 20, name: 'Bay Avenue', axis: 'z', kind: 'avenue' });
  roads.push({ x: -488, z: 250, w: 4, d: 24, name: 'The Strand', axis: 'z', kind: 'boulevard' });
  roads.push({ x: BRIDGE.x, z: (262 + POINT.turnZ) / 2, w: BRIDGE.width, d: POINT.turnZ - 262, name: 'Lantern Bridge', axis: 'x', kind: 'bridge' });
  roads.push({ x: POINT.x, z: POINT.turnZ, w: POINT.turnR * 2, d: POINT.turnR * 2, name: 'Lantern Point', axis: 'x', kind: 'bridge', disc: true });

  const intersections = nodes.filter((n) => !n.deadEnd && n.armCount >= 2).map((n) => ({ id: n.id, x: n.x, z: n.z, w: n.hx * 2, d: n.hz * 2, kind: n.kind, major: n.major, arms: { ...n.arms } }));

  // ---------------------------------------------------------------- lookups
  const colOf = (x) => { for (let c = 0; c < NC; c++) if (x < XL[c + 1].p) return c; return NC - 1; };
  const rowOf = (z) => { for (let r = 0; r < NR; r++) if (z < ZL[r + 1].p) return r; return NR - 1; };
  const inHull = (x, z) => x >= HULL.x0 && x <= HULL.x1 && z >= HULL.z0 && z <= HULL.z1;
  const extras = blocks.filter((b) => !b.grid);
  /** The kerbed block containing (x, z), or null when on a road / outside the hull. */
  function blockAt(x, z) {
    if (!inHull(x, z)) return null;
    if (x >= XL[0].p && x <= XL[NX - 1].p && z >= ZL[0].p && z <= ZL[NZ - 1].p) {
      const b = blocks[cellBlock[colOf(x)][rowOf(z)]];
      return x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 ? b : null;
    }
    for (const b of extras) if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return b;
    return null;
  }
  function districtAt(x, z) {
    if (inHull(x, z)) {
      if (x >= 466) return 'docks';
      if (z >= 262) return 'strand';
      return cellDistrict(colOf(Math.max(XL[0].p, Math.min(XL[NX - 1].p - 1, x))), rowOf(Math.max(ZL[0].p, Math.min(ZL[NZ - 1].p - 1, z))));
    }
    if (x < HULL.x0 && z > -260 && z < 300) return 'point';
    if (x < -380 && z > 290) return 'point';
    if (z > HULL.z1) return x > 470 ? 'docks' : 'strand';
    if (x > HULL.x1) return 'docks';
    if (z < HULL.z0) return x < -180 ? 'heights' : x < 360 ? 'downtown' : 'docks';
    return 'heights';
  }

  return {
    size: SIZE, XL, ZL, HULL, blocks, cellBlock, nodes, nodeAt, segments, roads, intersections, corniche, ellipse: EL,
    bridge: BRIDGE, point: POINT, pointNode, bridgeSeg, boardwalk, apron, plaza, park: blocks[cellBlock[3][1]],
    xSeg, zSeg, colOf, rowOf, inHull, blockAt, districtAt, cellDistrict,
  };
}
