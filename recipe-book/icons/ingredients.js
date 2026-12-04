// Passed Down — ingredient spot illustrations (RB-INGREDIENTS).
// One hand, one press: a loose ink line over flat colour shapes printed slightly out of register.
// Ink roles: spot = the thing's warm/main colour, spot2 = leaves, stems, lids and greens,
// spot3 = pale/yellow things and small accents. Paper is left showing for anything white.
// `words` are lower-case match words (whole phrases; the matcher also tries +s / +es).
// `aisle` is one of: produce, meat, seafood, dairy, pantry, spices, bakery, drinks.

export const INGREDIENTS = {
  tomato: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M32 20c-12-3-22 5-22 17 0 12 9 20 22 20s22-8 22-20c0-12-10-20-22-17z"/></g>
<g class="spot2" transform="translate(2 1.5)"><path d="M32 21c-4-5-9-6-13-5 4 2 7 5 8 9 2-2 3-3 5-4zm0 0c4-5 9-6 13-5-4 2-7 5-8 9-2-2-3-3-5-4z"/></g>
<g class="ink"><path d="M27 21c-9-1-17 6-17 16 0 12 9 20 22 20s22-8 22-20c0-10-8-17-17-16"/><path d="M32 21c-4-5-9-6-13-5 4 2 6 4 7 8M32 21c4-5 9-6 13-5-4 2-6 4-7 8M32 21c-2 3-2 5-1 8M32 21c2 3 2 5 1 8"/><path d="M32 21c0-4 1-7 4-10"/><path class="thin" d="M17 36c1-4 3-7 6-9"/></g>`,
    words: ['tomato', 'tomatoes', 'roma', 'plum tomato', 'cherry tomato', 'vine tomato', 'tomate', 'jitomate', 'kamatis', 'pomodoro', 'tomatillo', 'tomatillos'],
    aisle: 'produce',
  },
  onion: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M32 17c-3 5-8 7-12 9-7 4-11 9-11 16 0 9 9 13 23 13s23-4 23-13c0-7-4-12-11-16-4-2-9-4-12-9z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M44 26c7 4 11 9 11 16 0 8-7 12-17 13 6-4 9-9 9-15 0-5-1-10-3-14z"/></g>
<g class="ink"><path d="M29 16c-1 5-4 8-9 10-7 4-11 9-11 16 0 9 9 13 23 13s23-4 23-13c0-7-4-12-11-16-5-2-8-5-9-10"/><path d="M29 16c0-3-1-6-3-8M35 16c0-3 1-6 3-8M32 15c0-3 0-5 1-8"/><path class="thin" d="M31 22c-8 7-11 18-8 31M34 22c7 7 10 18 8 30"/><path d="M28 56c0 1-1 2-2 3M32 56v3M36 56c0 1 1 2 2 3"/></g>`,
    words: ['onion', 'onions', 'red onion', 'white onion', 'yellow onion', 'brown onion', 'shallot', 'pearl onion', 'cebolla', 'sibuyas', 'pyaz', 'alubosa', 'cipolla', 'onion powder'],
    aisle: 'produce',
  },
  garlic: {
    art: `<g class="spot3" transform="translate(2 2)"><path d="M33 22c7 3 12 9 12 16 0 8-5 13-12 14-3 1-6 1-9 0 7-2 11-7 11-14 0-6-1-11-2-16z"/><path d="M52 36c-5 4-8 10-7 15 1 4 5 6 9 4 5-2 5-9-2-19z"/></g>
<g class="ink"><path d="M25 8c1 5 0 9-2 12-8 3-14 9-14 18 0 8 5 13 12 14 2 1 4 1 6 0 2 1 4 1 6 0 7-1 12-6 12-14 0-9-6-15-14-18-2-3-3-7-2-12"/><path d="M25 8c1-1 3-1 4 0"/><path class="thin" d="M26 22c-5 8-6 19-3 29M28 22c5 8 6 19 3 29"/><path d="M52 36c-5 4-8 10-7 15 1 4 5 6 9 4 5-2 5-9-2-19z"/><path class="thin" d="M51 43c-2 3-2 6-1 8"/></g>`,
    words: ['garlic', 'garlic clove', 'garlic cloves', 'clove garlic', 'cloves garlic', 'clove of garlic', 'cloves of garlic', 'garlic powder', 'garlic paste', 'minced garlic', 'ajo', 'bawang', 'lahsun', 'aglio'],
    aisle: 'produce',
  },
  ginger: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M9 50c-3-3-3-8 1-11 2-2 5-3 8-2-2-5-3-11-1-15 2-4 8-4 10 0 1 3 1 7 0 10 4-3 8-6 11-10 2-4 6-7 10-6 5 1 7 6 5 10-1 3-4 6-7 7 4 2 8 5 10 9 2 4-1 8-5 8-4 0-8-3-12-6-5 5-11 8-18 9-5 1-9 0-12-3z"/></g>
<g class="ink"><path d="M9 50c-3-3-3-8 1-11 2-2 5-3 8-2-2-5-3-11-1-15 2-4 8-4 10 0 1 3 1 7 0 10 4-3 8-6 11-10 2-4 6-7 10-6 5 1 7 6 5 10-1 3-4 6-7 7 4 2 8 5 10 9 2 4-1 8-5 8-4 0-8-3-12-6-5 5-11 8-18 9-5 1-9 0-12-3z"/><path class="thin" d="M18 28c3-1 6-1 9 0M42 19c2 2 4 5 5 8M50 39c-1 3-2 5-4 7M18 37c2 1 4 2 5 4M27 32c-1 2-2 4-2 6M39 44c-1-2-1-3 0-5M46 33c-2 0-4 1-5 2M14 42c1 3 1 6 0 9"/></g>`,
    words: ['ginger', 'ginger root', 'fresh ginger', 'ground ginger', 'ginger paste', 'ginger powder', 'galangal', 'adrak', 'luya', 'jengibre', 'atale'],
    aisle: 'produce',
  },
  chili: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M13 22c0 10 6 20 17 25 8 4 17 5 25 5-7-2-13-6-17-12-4-6-7-12-10-18-3-4-12-4-15 0z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M12 22c2-4 6-6 10-5 3 0 5 2 6 4-3-1-5 0-7 2-3-2-6-2-9-1z"/></g>
<g class="ink"><path d="M13 23c0 10 6 19 17 24 8 4 17 5 25 5-7-2-13-6-17-12-4-6-7-12-10-18"/><path d="M12 22c2-4 6-6 10-5 3 0 5 2 6 4-3-1-5 0-7 2-3-2-6-2-9-1z"/><path d="M21 17c0-4-2-7-5-9"/><path class="thin" d="M18 29c1 6 5 11 11 15"/></g>`,
    words: ['chili', 'chile', 'chilli', 'chilies', 'chillies', 'chiles', 'jalapeno', 'jalapeño', 'serrano', 'pepper flakes', 'chili flakes', 'chilli flakes', 'red pepper flakes', 'cayenne', 'cayenne pepper', 'chili pepper', 'chilli pepper', 'chile pepper', 'hot pepper', 'red chili', 'green chili', 'red chilli', 'green chilli', 'bird eye', 'birds eye', 'thai chili', 'piri piri', 'peri peri', 'guajillo', 'ancho', 'ancho chile', 'ancho pepper', 'chipotle', 'poblano', 'poblano pepper', 'chile de arbol', 'dried chili', 'dried chile', 'dried chilli', 'gochugaru', 'shombo', 'siling labuyo', 'sili', 'mirchi', 'aji', 'pepperoncini', 'peperoncino'],
    aisle: 'produce',
  },
  'scotch-bonnet': {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M21 23c7-3 15-3 22 0 8 3 12 10 10 18-1 6-4 9-8 11-2 4-6 5-13 5s-11-1-13-5c-4-2-7-5-8-11-2-8 2-15 10-18z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M23 23c2-4 5-6 9-6s7 2 9 6c-3-1-6 0-9 2-3-2-6-3-9-2z"/></g>
<g class="ink"><path d="M23 23c-8 2-13 9-12 17 1 6 3 9 8 11 2 4 6 6 13 6s11-2 13-6c5-2 7-5 8-11 1-8-4-15-12-17"/><path d="M23 23c2-4 5-6 9-6s7 2 9 6c-3-1-6 0-9 2-3-2-6-3-9-2z"/><path d="M32 17c0-4-1-7-4-9"/><path class="thin" d="M22 31c-2 5-2 11 0 17M32 30c-1 7-1 14 0 21M42 31c2 5 2 11 0 17"/></g>`,
    words: ['scotch bonnet', 'scotch-bonnet', 'scotch bonnet pepper', 'habanero', 'habanero pepper', 'ata rodo', 'rodo', 'bonnet pepper', 'scotchie', 'kpakpo shito', 'aji dulce', 'country pepper', 'fresh pepper'],
    aisle: 'produce',
  },
  'bell-pepper': {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M32 21c-4-4-12-4-16 1-5 5-5 14-3 22 2 7 5 12 9 12 2 0 4-1 5-2 1 2 3 3 5 3s4-1 5-3c1 1 3 2 5 2 4 0 7-5 9-12 2-8 2-17-3-22-4-5-12-5-16-1z"/></g>
<g class="spot2" transform="translate(2 1.5)"><path d="M29 22c0-4 0-7-2-10l6-3c1 4 2 8 2 13z"/></g>
<g class="ink"><path d="M29 21c-4-3-10-3-13 1-5 5-5 14-3 22 2 7 5 12 9 12 2 0 4-1 5-2 1 2 3 3 5 3s4-1 5-3c1 1 3 2 5 2 4 0 7-5 9-12 2-8 2-17-3-22-3-4-9-4-13-1"/><path d="M29 22c0-4 0-7-2-10l6-3c1 4 2 8 2 13"/><path class="thin" d="M27 53c-3-8-4-18-1-27M37 53c3-8 4-18 1-27"/><path class="thin" d="M17 33c0-4 1-7 3-9"/></g>`,
    words: ['bell pepper', 'bell peppers', 'capsicum', 'sweet pepper', 'red pepper', 'green pepper', 'yellow pepper', 'orange pepper', 'red bell pepper', 'green bell pepper', 'tatashe', 'pimiento', 'chile dulce', 'romano pepper', 'pimenton dulce', 'peperone', 'pimentao'],
    aisle: 'produce',
  },
  carrot: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M36 18c4-3 10-2 12 3 2 4 0 8-4 11L14 54c-2 2-5 0-4-3l20-28c2-2 4-4 6-5z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M42 20c-4-3-6-8-4-14 4 3 6 8 4 14zM44 20c0-5 3-10 8-12 0 5-3 10-8 12zM46 22c3-4 7-6 12-5-2 4-6 7-12 5z"/></g>
<g class="ink"><path d="M36 18c4-3 10-2 12 3 2 4 0 8-4 11L14 54c-2 2-5 0-4-3l20-28c2-2 4-4 6-5z"/><path d="M42 20c-4-3-6-8-4-14 4 3 6 8 4 14zM44 20c0-5 3-10 8-12 0 5-3 10-8 12zM46 22c3-4 7-6 12-5-2 4-6 7-12 5z"/><path class="thin" d="M27 28l4 3M20 38l3 3M37 37l-3-3M27 46l-3-3"/></g>`,
    words: ['carrot', 'carrots', 'baby carrot', 'zanahoria', 'gajar', 'carota', 'cenoura', 'parsnip'],
    aisle: 'produce',
  },
  potato: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M9 37c-2-8 4-16 14-18 4-1 7 1 11 1 3 0 6-2 10-1 8 1 13 7 12 15-1 9-10 16-23 17-12 1-22-5-24-14z"/></g>
<g class="ink"><path d="M9 37c-2-8 4-16 14-18 4-1 7 1 11 1 3 0 6-2 10-1 8 1 13 7 12 15-1 9-10 16-23 17-12 1-22-5-24-14z"/><path class="thin" d="M18 28c2 0 3 1 4 2M41 25c1 1 2 2 2 4M24 43c1-1 3-1 4 0M46 38c-1 1-2 2-4 2M33 32c1 0 2 1 2 2"/><path d="M15 38v0.5M36 45v0.5M48 30v0.5"/></g>`,
    words: ['potato', 'potatoes', 'irish potato', 'spud', 'russet', 'yukon gold', 'new potato', 'baby potato', 'papas', 'aloo', 'patata', 'patatas', 'batata inglesa'],
    aisle: 'produce',
  },
  'sweet-potato': {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M7 17c5-3 14-2 24 4 10 5 19 13 24 22 2 4 3 8 1 9-3 2-9 0-17-4C28 43 17 35 11 27c-3-4-6-8-4-10z"/></g>
<g class="ink"><path d="M7 17c5-3 14-2 24 4 10 5 19 13 24 22 2 4 3 8 1 9-3 2-9 0-17-4C28 43 17 35 11 27c-3-4-6-8-4-10z"/><path d="M56 52c2 1 3 2 3 4M7 17c-1-1-2-3-2-5"/><path class="thin" d="M19 22c2 1 4 3 5 5M33 29c2 1 4 3 5 5M27 38c2 1 3 2 4 4M43 43c2 1 3 3 4 5"/></g>`,
    words: ['sweet potato', 'sweet potatoes', 'sweet-potato', 'kumara', 'camote', 'kamote', 'boniato', 'batata', 'batata doce'],
    aisle: 'produce',
  },
  yam: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M47 20c-11 0-22 2-32 5-5 2-8 8-7 15 1 7 5 11 11 12 9 2 19 3 28 2-5 0-8-8-8-17s3-17 8-17z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M47 20c-11 0-22 2-32 5-5 2-8 8-7 15 1 7 5 11 11 12 9 2 19 3 28 2-5 0-8-8-8-17s3-17 8-17z"/></g>
<g class="ink"><path d="M47 20c-11 0-22 2-32 5-5 2-8 8-7 15 1 7 5 11 11 12 9 2 19 3 28 2"/><path d="M47 20c5 0 9 8 9 17s-4 17-9 17-8-8-8-17 3-17 8-17z"/><path class="thin" d="M16 31l4-1M25 28h3M13 41l3 1M22 38h4M31 33h3M20 47l4 1M30 44h4M31 50h3"/><path class="thin" d="M47 31c1 2 2 4 2 7M46 44v0.5M50 43v0.5"/></g>`,
    words: ['yam', 'yams', 'puna yam', 'white yam', 'yellow yam', 'water yam', 'pounded yam', 'cocoyam', 'taro', 'eddo', 'dasheen', 'ube', 'gabi', 'yautia', 'malanga', 'elubo'],
    aisle: 'produce',
  },
  cassava: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M25 17c5 3 10 6 14 11 7 6 13 14 18 23-8-2-15-5-22-9-6-3-12-6-17-10l3-3-2-3 4-3-2-3z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M25 17c5 3 10 6 14 11 7 6 13 14 18 23-8-2-15-5-22-9-6-3-12-6-17-10l3-3-2-3 4-3-2-3z"/></g>
<g class="ink"><path d="M13 13c9 2 18 8 26 15 7 6 13 14 18 23-8-2-15-5-22-9-8-3-15-8-21-14"/><path d="M13 13c-4 1-6 5-5 9s4 7 7 6 5-5 4-9-3-7-6-6z"/><path d="M25 17l-3 3 2 3-4 3 2 3-3 3"/><path class="thin" d="M12 18c-1 2 0 5 2 6"/><path d="M57 51c1 1 2 2 2 4"/></g>`,
    words: ['cassava', 'yuca', 'yucca', 'manioc', 'garri', 'gari', 'tapioca', 'kamoteng kahoy', 'mandioca', 'aipim', 'macaxeira', 'fufu', 'bammy', 'lafun', 'polvilho'],
    aisle: 'produce',
  },
  plantain: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M7 13l6-4c2 9 8 18 17 24 8 5 16 7 25 7l1 6c-11 5-23 4-34-3C12 36 7 24 7 13z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M7 13c-1-3-2-5-2-7l5-2c1 2 2 4 3 5 1 4 2 7 4 10l-6 4c-2-3-3-7-4-10z"/></g>
<g class="ink"><path d="M7 13l6-4c2 9 8 18 17 24 8 5 16 7 25 7l1 6c-11 5-23 4-34-3C12 36 7 24 7 13z"/><path d="M7 13c-1-3-2-5-2-7l5-2c1 2 2 4 3 5"/><path class="solid" d="M55 40l4 2-3 4z"/><path class="thin" d="M11 13c3 10 9 19 18 25 7 4 15 6 25 5"/><path d="M15 27l1 2M24 39l2 1M36 44h2M22 30v0.5M46 41l2-0.5M31 37v0.5"/></g>`,
    words: ['plantain', 'plantains', 'ripe plantain', 'green plantain', 'platano', 'platanos', 'dodo', 'maduro', 'maduros', 'tostones', 'saba', 'boli', 'kelewele', 'cooking banana', 'matoke', 'banana da terra'],
    aisle: 'produce',
  },
  banana: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M38 11l1-5 9-1 2 5c3 11 1 23-7 31-8 8-20 12-33 10l-2-4c5 0 9-1 13-2-5-2-9-4-13-6l-1-5c5 1 10 0 15-2 8-4 14-12 16-21z"/></g>
<g class="ink"><path d="M50 10c3 11 1 23-7 31-8 8-20 12-33 10l-2-4c9 1 18-2 25-9 6-6 8-16 7-27"/><path d="M38 11c-2 9-8 17-16 21-5 2-10 3-15 2l1 5c5 2 10 4 14 6"/><path d="M38 11l1-5 9-1 2 5"/><path class="thin" d="M46 13c2 10 0 20-7 27-7 7-17 10-27 8M35 17c-3 7-8 13-15 16"/></g>`,
    words: ['banana', 'bananas', 'saging', 'guineo', 'banano', 'kela'],
    aisle: 'produce',
  },
  corn: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M32 6c-7 0-11 8-11 20 0 8 2 15 5 20h12c3-5 5-12 5-20 0-12-4-20-11-20z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M26 46c-4-2-8-6-10-12-2-5-6-8-10-8 0 8 3 16 9 22 4 4 10 7 17 8 7-1 13-4 17-8 6-6 9-14 9-22-4 0-8 3-10 8-2 6-6 10-10 12z"/></g>
<g class="ink"><path d="M26 45c-3-5-5-11-5-19 0-12 4-20 11-20s11 8 11 20c0 8-2 14-5 19"/><path d="M26 46c-4-2-8-6-10-12-2-5-6-8-10-8 0 8 3 16 9 22 4 4 10 7 17 8M38 46c4-2 8-6 10-12 2-5 6-8 10-8 0 8-3 16-9 22-4 4-10 7-17 8"/><path d="M30 56v3h4v-3"/><path class="thin" d="M28 9c-2 6-3 14-2 22 0 5 1 10 3 14M36 9c2 6 3 14 2 22 0 5-1 10-3 14"/><path class="thin" d="M24 14c5 2 11 2 16 0M22 21c6 2 14 2 20 0M21 28c7 2 15 2 22 0M22 35c6 2 14 2 20 0M24 41c5 1 11 1 16 0"/><path class="thin" d="M11 33c2 6 6 11 12 15M53 33c-2 6-6 11-12 15"/></g>`,
    words: ['corn', 'maize', 'sweetcorn', 'sweet corn', 'corn on the cob', 'corn cob', 'corn kernels', 'baby corn', 'elote', 'elotes', 'mais', 'choclo', 'hominy', 'popcorn', 'agbado', 'milho', 'corn husk', 'corn husks'],
    aisle: 'produce',
  },
  okra: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M37 11c2-3 6-4 9-2s5 5 3 9c-2 6-6 11-10 15-4 5-8 9-12 12-5 4-9 8-14 11 0-6 3-12 6-17 3-5 6-10 9-14 3-5 6-10 9-14z"/><path d="M46 37c3 2 6 4 9 6-1 4-2 7-4 10-3 1-7 1-11 0-1-3-3-6-3-10 3-2 6-4 9-6z"/></g>
<g class="paper"><path d="M46 41c2 1 4 2 5 4 0 2-1 4-2 6-2 0-5 0-7-1-1-2-1-4-1-6 1-1 3-2 5-3z"/></g>
<g class="ink"><path d="M38 12l10 6c-2 6-6 11-10 15-4 5-8 9-12 12-5 4-9 8-14 11 0-6 3-12 6-17 3-5 6-10 9-14 3-5 7-9 11-13z"/><path d="M37 11c2-3 6-4 9-2s5 5 3 9M46 9c1-2 3-4 6-4"/><path class="thin" d="M41 16c-4 8-10 16-17 24-3 4-6 8-9 12M45 19c-3 7-8 14-14 20"/><path d="M46 37c3 2 6 4 9 6-1 4-2 7-4 10-3 1-7 1-11 0-1-3-3-6-3-10 3-2 6-4 9-6z"/><path d="M48.5 42v0.5M50 46.5v0.5M46 49.5v0.5M42 46.5v0.5M43.5 42v0.5"/></g>`,
    words: ['okra', 'okro', 'lady finger', 'lady fingers', 'ladies finger', 'ladies fingers', 'bhindi', 'quiabo', 'bamia', 'bamya'],
    aisle: 'produce',
  },
  eggplant: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M40 17c6 3 9 10 7 19-2 10-9 19-19 22-8 2-16-3-17-11-1-9 5-17 13-23 5-4 10-8 16-7z"/><path d="M33 19c2-5 6-8 11-7l1-1c1-3 3-5 6-6l3 4c-2 1-4 2-5 4 2 2 2 4 2 7-3-1-5 0-6 3-2-2-5-2-7 0-1-3-3-4-5-4z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M40 17c6 3 9 10 7 19-2 10-9 19-19 22-8 2-16-3-17-11-1-9 5-17 13-23 5-4 10-8 16-7z"/></g>
<g class="paper"><path d="M17 43c1-6 5-11 10-14-3 4-6 9-7 15-1 2-3 1-3-1z"/></g>
<g class="ink"><path d="M46 22c2 4 2 9 1 14-2 10-9 19-19 22-8 2-16-3-17-11-1-9 5-17 13-23 3-3 6-5 9-6"/><path d="M33 19c2-5 6-8 11-7 4 1 7 4 7 8-3-1-5 0-6 3-2-2-5-2-7 0-1-3-3-4-5-4z"/><path d="M45 12c1-3 3-5 6-6l3 4c-2 1-4 2-5 4"/></g>`,
    words: ['eggplant', 'eggplants', 'aubergine', 'garden egg', 'garden eggs', 'brinjal', 'baingan', 'talong', 'berenjena', 'melanzane', 'melanzana', 'berinjela'],
    aisle: 'produce',
  },
  cabbage: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M32 10c-13 0-23 9-23 23 0 13 10 23 23 23s23-10 23-23c0-14-10-23-23-23z"/></g>
<g class="paper"><path d="M21 14c2 8 6 13 11 16 5-3 9-8 11-16-3-3-7-4-11-4s-8 1-11 4z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M21 14c2 8 6 13 11 16 5-3 9-8 11-16-3-3-7-4-11-4s-8 1-11 4z"/></g>
<g class="ink"><path d="M32 10c-13 0-23 9-23 23 0 13 10 23 23 23s23-10 23-23c0-14-10-23-23-23z"/><path d="M12 24c9 1 16 7 18 16 1 5 2 10 2 16M52 24c-9 1-16 7-18 16"/><path d="M21 14c2 8 6 13 11 16 5-3 9-8 11-16"/><path class="thin" d="M32 31v9M18 32c3 2 5 5 7 9M46 32c-3 2-5 5-7 9"/></g>`,
    words: ['cabbage', 'cabbages', 'napa cabbage', 'napa', 'chinese cabbage', 'red cabbage', 'white cabbage', 'savoy', 'coleslaw', 'slaw', 'brussels sprout', 'brussels sprouts', 'brussel sprouts', 'sauerkraut', 'kimchi', 'repollo', 'curtido', 'baechu'],
    aisle: 'produce',
  },
  'leafy-greens': {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M32 5c-7 6-9 16-6 27 1 4 3 7 6 9 3-2 5-5 6-9 3-11 1-21-6-27z"/><path d="M11 11c-3 9-1 19 6 26 3 3 6 5 10 6l3-12c-4-9-10-16-19-20zM53 11c3 9 1 19-6 26-3 3-6 5-10 6l-3-12c4-9 10-16 19-20z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M26 43c4 1 8 1 12 0l1 5c-5 1-9 1-14 0z"/></g>
<g class="ink"><path d="M32 5c-7 6-9 16-6 27 1 4 3 7 6 9 3-2 5-5 6-9 3-11 1-21-6-27z"/><path d="M25 26c-3-7-8-12-14-15-3 9-1 19 6 26 3 3 6 5 10 6M39 26c3-7 8-12 14-15 3 9 1 19-6 26-3 3-6 5-10 6"/><path d="M26 43c4 1 8 1 12 0l1 5c-5 1-9 1-14 0z"/><path d="M27 49l-3 9M32 49v10M37 49l3 9"/><path class="thin" d="M32 12v27M15 18c3 8 7 15 12 22M49 18c-3 8-7 15-12 22"/></g>`,
    words: ['leafy greens', 'greens', 'spinach', 'kale', 'collards', 'collard', 'collard greens', 'ugu', 'callaloo', 'efo', 'efo tete', 'bitterleaf', 'bitter leaf', 'ewedu', 'waterleaf', 'water leaf', 'kontomire', 'chard', 'swiss chard', 'gomen', 'mustard greens', 'amaranth', 'sukuma', 'water spinach', 'morning glory', 'kangkong', 'malunggay', 'moringa', 'cassava leaves', 'cassava leaf', 'pumpkin leaves', 'pumpkin leaf', 'taro leaves', 'saag', 'palak', 'methi', 'couve', 'espinaca', 'espinacas', 'chipilin', 'soko', 'turnip greens', 'beet greens', 'grape leaves', 'vine leaves', 'jute leaves', 'molokhia', 'rau muong', 'horta', 'cavolo nero', 'fenugreek leaves', 'spinaci', 'loroco', 'seaweed', 'nori', 'kombu', 'wakame', 'kelp'],
    aisle: 'produce',
  },
  lettuce: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M18 53c-5-1-9-5-8-10-4-3-5-9-1-13-2-5 1-10 6-11 1-5 6-8 11-6 3-4 9-4 12 0 5-2 10 1 11 6 5 1 8 6 6 11 4 4 3 10-1 13 1 5-3 9-8 10-3 3-9 4-14 4s-11-1-14-4z"/></g>
<g class="ink"><path d="M18 53c-5-1-9-5-8-10-4-3-5-9-1-13-2-5 1-10 6-11 1-5 6-8 11-6 3-4 9-4 12 0 5-2 10 1 11 6 5 1 8 6 6 11 4 4 3 10-1 13 1 5-3 9-8 10-3 3-9 4-14 4s-11-1-14-4z"/><path d="M19 46c-4-3-4-9-1-12 0-5 4-8 8-7 2-4 8-4 11-1 4-1 8 2 8 7 3 3 3 9-1 12"/><path d="M26 49c-3-2-3-6-1-8 0-3 3-5 6-4 2-2 5-1 6 1 3 0 5 3 4 6 1 2 0 4-2 5"/><path class="thin" d="M32 56v-6M26 55l-2-4M38 55l2-4"/></g>`,
    words: ['lettuce', 'romaine', 'iceberg', 'salad leaves', 'salad greens', 'salad', 'mixed leaves', 'arugula', 'rocket', 'endive', 'watercress', 'lechuga', 'butterhead', 'little gem', 'radicchio', 'mesclun', 'lattuga', 'alface'],
    aisle: 'produce',
  },
  cucumber: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M9 36c12-8 24-17 36-25 4-3 9-2 11 2 2 4 1 8-3 10-12 8-23 17-35 25-4 3-9 2-11-2-2-4-1-8 2-10z"/><path d="M40 39c5 0 9 4 9 9s-4 9-9 9-9-4-9-9 4-9 9-9zM46 40c1-3 3-5 6-5 4 0 6 3 6 7s-3 7-6 7h-3z"/></g>
<g class="paper"><path d="M40 43c3 0 5 2 5 5s-2 5-5 5-5-2-5-5 2-5 5-5z"/></g>
<g class="ink"><path d="M9 36c12-8 24-17 36-25 4-3 9-2 11 2 2 4 1 8-3 10-12 8-23 17-35 25-4 3-9 2-11-2-2-4-1-8 2-10z"/><path class="thin" d="M14 40c11-8 22-16 33-23"/><path d="M24 38v0.5M33 31v0.5M42 26v0.5M20 45v0.5"/><path d="M40 39c5 0 9 4 9 9s-4 9-9 9-9-4-9-9 4-9 9-9z"/><path d="M46 40c1-3 3-5 6-5 4 0 6 3 6 7s-3 7-6 7c-1 0-2 0-3-1"/><path class="thin" d="M40 48v-4M40 48l-3 3M40 48l3 3"/></g>`,
    words: ['cucumber', 'cucumbers', 'cuke', 'gherkin', 'pickle', 'pickles', 'dill pickle', 'cornichon', 'pepino', 'kheera', 'pipino', 'cetriolo'],
    aisle: 'produce',
  },
  mushroom: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M6 33c0-13 9-21 20-21s20 8 20 21c0 3-2 4-5 4H11c-3 0-5-1-5-4z"/><path d="M41 48c0-5 3-9 8-9s8 4 8 9c0 2-1 2-3 2H44c-2 0-3 0-3-2z"/></g>
<g class="ink"><path d="M6 33c0-13 9-21 20-21s20 8 20 21c0 3-2 4-5 4H11c-3 0-5-1-5-4z"/><path d="M20 37c1 6 0 12-2 17 0 2 3 4 8 4s8-2 8-4c-2-5-3-11-2-17"/><path d="M41 48c0-5 3-9 8-9s8 4 8 9c0 2-1 2-3 2H44c-2 0-3 0-3-2z"/><path d="M46 50c0 3 0 5-1 7 1 1 2 2 4 2s3-1 4-2c-1-2-1-4-1-7"/><path class="thin" d="M12 27c1-5 5-9 10-11M44 46c1-2 2-3 4-4"/><path class="thin" d="M15 37l1-3M26 37v-3M37 37l-1-3"/></g>`,
    words: ['mushroom', 'mushrooms', 'shiitake', 'portobello', 'cremini', 'button mushroom', 'oyster mushroom', 'king oyster', 'enoki', 'porcini', 'champignon', 'chanterelle', 'wood ear', 'fungus', 'funghi', 'hongos', 'shimeji', 'truffle', 'cogumelo'],
    aisle: 'produce',
  },
  pumpkin: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M32 22c-5-2-10-1-13 1-6 0-11 6-11 15s5 16 11 17c4 2 9 3 13 2 4 1 9 0 13-2 6-1 11-8 11-17s-5-15-11-15c-3-2-8-3-13-1z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M26 23c-3-1-5-1-7 0-6 0-11 6-11 15s5 16 11 17c2 1 5 2 7 2-5-10-5-24 0-34zM38 23c3-1 5-1 7 0 6 0 11 6 11 15s-5 16-11 17c-2 1-5 2-7 2 5-10 5-24 0-34z"/></g>
<g class="spot2" transform="translate(2 1.5)"><path d="M29 23c0-4-1-7-3-10l7-3c1 4 2 8 2 13z"/></g>
<g class="ink"><path d="M29 22c-4-1-8 0-10 1-6 0-11 6-11 15s5 16 11 17c4 2 9 3 13 2 4 1 9 0 13-2 6-1 11-8 11-17s-5-15-11-15c-3-1-6-2-10-1"/><path d="M29 23c0-4-1-7-3-10l7-3c1 4 2 8 2 13"/><path class="thin" d="M26 23c-5 9-5 23 0 33M38 23c5 9 5 23 0 33M19 23c-4 9-4 23 0 32M45 23c4 9 4 23 0 32"/><path class="thin" d="M35 14c4-3 9-2 9 2s-5 3-4 0"/></g>`,
    words: ['pumpkin', 'pumpkins', 'squash', 'butternut', 'butternut squash', 'kabocha', 'calabaza', 'acorn squash', 'winter squash', 'ayote', 'kalabasa', 'kaddu', 'abobora', 'zucca', 'pumpkin puree'],
    aisle: 'produce',
  },
  zucchini: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M20 14c11 9 23 18 34 28 4 4 4 9 1 12-3 3-9 3-13 0-10-10-21-20-30-31z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M12 23l-3-4c-1-2 0-4 1-5l-3-4 4-3 3 3c1-1 3-1 4 0l2 4z"/></g>
<g class="ink"><path d="M20 14c11 9 23 18 34 28 4 4 4 9 1 12-3 3-9 3-13 0-10-10-21-20-30-31"/><path d="M12 23l-3-4c-1-2 0-4 1-5l3-3c1-1 3-2 5-1l2 4z"/><path d="M10 14l-3-4 4-3 3 3"/><path class="thin" d="M19 21c9 8 18 16 27 25M26 20c8 7 16 14 24 22"/><path d="M27 35v0.5M36 37v0.5M41 47v0.5"/></g>`,
    words: ['zucchini', 'zucchinis', 'courgette', 'courgettes', 'summer squash', 'marrow', 'calabacita', 'calabacin', 'chayote', 'guisquil', 'sayote', 'pipian', 'bottle gourd', 'lauki', 'upo', 'zucchine', 'abobrinha', 'bitter melon', 'bitter gourd', 'ampalaya', 'karela'],
    aisle: 'produce',
  },
  peas: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M5 36c8-12 20-18 32-17 9 1 16 5 21 11-6 10-16 16-28 16-10 0-19-4-25-10z"/></g>
<g class="paper"><path d="M11 35c7-7 16-10 25-10 7 0 13 2 17 6-6 5-12 8-20 8-8 1-16-1-22-4z"/></g>
<g class="spot2" transform="translate(1.5 1.5)"><path d="M15 33c0-3 2-5 5-5s5 2 5 5-2 5-5 5-5-2-5-5zM25 32c0-3 2-5 5-5s5 2 5 5-2 5-5 5-5-2-5-5zM35 31c0-3 2-5 5-5s5 2 5 5-2 5-5 5-5-2-5-5zM44.5 31c0-2.5 2-4.5 4.5-4.5s4.5 2 4.5 4.5-2 4.5-4.5 4.5-4.5-2-4.5-4.5z"/></g>
<g class="spot3" transform="translate(1.5 1.5)"><path d="M15 33c0-3 2-5 5-5s5 2 5 5-2 5-5 5-5-2-5-5zM25 32c0-3 2-5 5-5s5 2 5 5-2 5-5 5-5-2-5-5zM35 31c0-3 2-5 5-5s5 2 5 5-2 5-5 5-5-2-5-5zM44.5 31c0-2.5 2-4.5 4.5-4.5s4.5 2 4.5 4.5-2 4.5-4.5 4.5-4.5-2-4.5-4.5z"/></g>
<g class="ink"><path d="M5 36c8-12 20-18 32-17 9 1 16 5 21 11-6 10-16 16-28 16-10 0-19-4-25-10z"/><path d="M15 33c0-3 2-5 5-5s5 2 5 5-2 5-5 5-5-2-5-5zM25 32c0-3 2-5 5-5s5 2 5 5-2 5-5 5-5-2-5-5zM35 31c0-3 2-5 5-5s5 2 5 5-2 5-5 5-5-2-5-5zM44.5 31c0-2.5 2-4.5 4.5-4.5s4.5 2 4.5 4.5-2 4.5-4.5 4.5-4.5-2-4.5-4.5z"/><path d="M5 36c0-2 0-4 1-6M58 30c1-2 0-4-1-5"/></g>`,
    words: ['peas', 'pea', 'green peas', 'garden peas', 'frozen peas', 'snow pea', 'sugar snap', 'sugar snap peas', 'mangetout', 'petits pois', 'matar', 'chicharos', 'guisantes', 'arvejas', 'piselli', 'ervilha', 'edamame'],
    aisle: 'produce',
  },
  'green-beans': {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M8 23c12-8 30-13 46-11 3 0 4 3 2 5-14 0-30 4-42 12-3 2-7-3-6-6zM7 38c14-6 32-8 48-4 3 1 3 4 1 5-15-2-31-1-44 5-3 1-7-4-5-6zM10 52c14-1 30 0 44-6 3-1 5 2 3 4-13 8-31 9-45 8-3 0-5-5-2-6z"/></g>
<g class="ink"><path d="M8 23c12-8 30-13 46-11 3 0 4 3 2 5-14 0-30 4-42 12-3 2-7-3-6-6z"/><path d="M7 38c14-6 32-8 48-4 3 1 3 4 1 5-15-2-31-1-44 5-3 1-7-4-5-6z"/><path d="M10 52c14-1 30 0 44-6 3-1 5 2 3 4-13 8-31 9-45 8-3 0-5-5-2-6z"/><path d="M56 13c2-1 3-2 3-4M57 35c1 0 2-1 3-2M8 23c-1 0-3-1-3-3M7 38l-3-1M10 52l-3 1"/><path class="thin" d="M16 22c9-4 19-6 30-7M15 38c10-3 21-4 32-3M17 54c10 0 21-1 31-4"/></g>`,
    words: ['green beans', 'green bean', 'string bean', 'french bean', 'runner bean', 'haricots verts', 'haricot vert', 'long bean', 'yardlong bean', 'snap bean', 'fine beans', 'sitaw', 'ejote', 'ejotes', 'fagiolini', 'vagem', 'fasolakia'],
    aisle: 'produce',
  },
  broccoli: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M13 36c-5-1-7-6-6-10 1-4 4-6 8-6 0-6 5-10 11-9 3-5 10-5 13 0 6-1 11 3 11 9 4 0 7 2 7 6 1 4-2 9-6 10-3 3-8 3-11 0-3 3-8 3-11 0-4 3-11 3-16 0z"/></g>
<g class="spot3" transform="translate(2.5 2.5)"><path d="M25 38c1 5 2 9 2 13 0 4-1 6-1 8h12c0-2-1-4-1-8 0-4 1-8 3-13z"/></g>
<g class="ink"><path d="M13 36c-5-1-7-6-6-10 1-4 4-6 8-6 0-6 5-10 11-9 3-5 10-5 13 0 6-1 11 3 11 9 4 0 7 2 7 6 1 4-2 9-6 10-3 3-8 3-11 0-3 3-8 3-11 0-4 3-11 3-16 0z"/><path d="M25 39c1 4 2 8 2 12 0 4-1 6-1 8h12c0-2-1-4-1-8 0-4 1-8 3-12"/><path class="thin" d="M32 42v8M18 27c2-2 5-2 7 0M33 20c2-2 5-2 7 0M42 28c2-2 5-2 7 0M27 31c1-1 3-1 4 0"/></g>`,
    words: ['broccoli', 'broccolini', 'cauliflower', 'calabrese', 'romanesco', 'chinese broccoli', 'gai lan', 'brocoli', 'gobi', 'broccoli rabe', 'rapini', 'tenderstem', 'coliflor', 'cavolfiore'],
    aisle: 'produce',
  },
  avocado: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M32 7c-6 0-9 5-11 12-2 6-8 11-9 20-1 11 8 19 20 19s21-8 20-19c-1-9-7-14-9-20-2-7-5-12-11-12z"/></g>
<g class="paper"><path d="M32 12c-4 0-6 4-7 9-2 6-8 10-9 18-1 8 7 15 16 15s17-7 16-15c-1-8-7-12-9-18-1-5-3-9-7-9z"/></g>
<g class="spot3" transform="translate(1.5 1.5)"><path d="M32 12c-4 0-6 4-7 9-2 6-8 10-9 18-1 8 7 15 16 15s17-7 16-15c-1-8-7-12-9-18-1-5-3-9-7-9z"/></g>
<g class="spot" transform="translate(2 2)"><path d="M32 32c5 0 8 3 8 8s-3 8-8 8-8-3-8-8 3-8 8-8z"/></g>
<g class="ink"><path d="M32 7c-6 0-9 5-11 12-2 6-8 11-9 20-1 11 8 19 20 19s21-8 20-19c-1-9-7-14-9-20-2-7-5-12-11-12z"/><path class="thin" d="M32 12c-4 0-6 4-7 9-2 6-8 10-9 18-1 8 7 15 16 15s17-7 16-15c-1-8-7-12-9-18-1-5-3-9-7-9z"/><path d="M32 32c5 0 8 3 8 8s-3 8-8 8-8-3-8-8 3-8 8-8z"/><path class="thin" d="M28 39c1-2 2-3 4-3"/></g>`,
    words: ['avocado', 'avocados', 'avocadoes', 'avocado pear', 'guacamole', 'aguacate', 'abacate', 'palta'],
    aisle: 'produce',
  },
  lemon: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M7 41c1-4 4-6 7-7 3-9 12-15 22-15 7 0 13 3 17 7 3 0 5 1 6 4 0 3-2 5-4 6-3 9-12 15-22 15-7 0-13-3-17-7-4 1-8 0-9-3z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M54 23c-1-7-6-12-13-13 0 7 5 12 13 13z"/></g>
<g class="ink"><path d="M7 41c1-4 4-6 7-7 3-9 12-15 22-15 7 0 13 3 17 7 3 0 5 1 6 4 0 3-2 5-4 6-3 9-12 15-22 15-7 0-13-3-17-7-4 1-8 0-9-3z"/><path d="M54 23c-1-7-6-12-13-13 0 7 5 12 13 13z"/><path class="thin" d="M52 21c-3-4-6-7-10-10M17 38c2-6 7-10 13-12"/><path d="M27 43v0.5M36 46v0.5M43 39v0.5M36 34v0.5"/></g>`,
    words: ['lemon', 'lemons', 'lemon juice', 'lemon zest', 'lemon peel', 'preserved lemon', 'meyer lemon', 'citron', 'yuzu', 'nimbu'],
    aisle: 'produce',
  },
  lime: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M24 11c10 0 17 7 17 17s-7 17-17 17S7 38 7 28s7-17 17-17z"/><path d="M42 29c8 0 14 6 14 14s-6 14-14 14-14-6-14-14 6-14 14-14z"/></g>
<g class="paper"><path d="M42 32c6 0 11 5 11 11s-5 11-11 11-11-5-11-11 5-11 11-11z"/></g>
<g class="spot3" transform="translate(1.5 1.5)"><path d="M42 32c6 0 11 5 11 11s-5 11-11 11-11-5-11-11 5-11 11-11z"/></g>
<g class="ink"><path d="M41 29c0-10-7-18-17-18S7 18 7 28s7 17 17 17c1 0 3 0 4-1"/><path d="M42 29c8 0 14 6 14 14s-6 14-14 14-14-6-14-14 6-14 14-14z"/><path class="thin" d="M42 32c6 0 11 5 11 11s-5 11-11 11-11-5-11-11 5-11 11-11z"/><path class="thin" d="M42 34v18M34 38.5l16 9M34 47.5l16-9"/><path class="thin" d="M12 26c1-5 4-8 8-10"/><path d="M23 12c0-1 1-2 2-2"/></g>`,
    words: ['lime', 'limes', 'lime juice', 'lime zest', 'lime wedge', 'key lime', 'calamansi', 'kalamansi', 'limon', 'limones', 'limao', 'dayap'],
    aisle: 'produce',
  },
  orange: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M30 15c12 0 21 9 21 21s-9 21-21 21S9 48 9 36s9-21 21-21z"/></g>
<g class="spot" transform="translate(1 1)"><path d="M33 20c11 0 19 8 19 19s-8 19-19 19-19-8-19-19 8-19 19-19z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M31 14c3-6 9-9 16-8-2 6-8 10-16 8z"/></g>
<g class="ink"><path d="M30 15c12 0 21 9 21 21s-9 21-21 21S9 48 9 36s9-21 21-21z"/><path d="M31 14c3-6 9-9 16-8-2 6-8 10-16 8z"/><path class="thin" d="M33 13c4-3 8-5 12-6M27 19c2 1 4 1 6 0"/><path d="M21 31v0.5M29 42v0.5M39 34v0.5M35 50v0.5M19 44v0.5M44 45v0.5"/></g>`,
    words: ['orange', 'oranges', 'orange juice', 'orange zest', 'orange peel', 'tangerine', 'mandarin', 'clementine', 'satsuma', 'grapefruit', 'citrus', 'naranja', 'naranja agria', 'sour orange', 'seville orange', 'blood orange', 'pomelo', 'laranja', 'dalandan', 'arancia', 'kumquat'],
    aisle: 'produce',
  },
  apple: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M32 22c-4-4-11-5-16-1-6 5-7 14-4 23 3 8 8 13 13 13 3 0 5-1 7-1s4 1 7 1c5 0 10-5 13-13 3-9 2-18-4-23-5-4-12-3-16 1z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M36 14c3-5 9-7 15-5-2 5-8 8-15 5z"/></g>
<g class="ink"><path d="M32 22c-4-4-11-5-16-1-6 5-7 14-4 23 3 8 8 13 13 13 3 0 5-1 7-1s4 1 7 1c5 0 10-5 13-13 3-9 2-18-4-23-5-4-12-3-16 1z"/><path d="M32 23c0-5 1-10 4-14"/><path d="M36 14c3-5 9-7 15-5-2 5-8 8-15 5z"/><path class="thin" d="M17 35c0-4 2-8 5-10"/></g>`,
    words: ['apple', 'apples', 'applesauce', 'apple sauce', 'granny smith', 'pear', 'pears', 'asian pear', 'quince', 'peach', 'peaches', 'nectarine', 'apricot', 'plum', 'plums', 'manzana', 'mela', 'maca'],
    aisle: 'produce',
  },
  mango: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M22 13c10-4 22 1 27 11 3 6 4 12 6 18 1 4 1 8-2 10-4 3-10 4-16 4-13 0-25-8-26-21-1-10 4-19 11-22z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M22 13c8-3 17-1 23 5-8-2-16 0-22 6-5 5-8 12-8 19-3-4-5-9-4-14 0-7 4-13 11-16z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M28 8c4-4 10-4 15-1-4 4-10 5-15 1z"/></g>
<g class="ink"><path d="M22 13c10-4 22 1 27 11 3 6 4 12 6 18 1 4 1 8-2 10-4 3-10 4-16 4-13 0-25-8-26-21-1-10 4-19 11-22z"/><path d="M25 12c0-2 1-4 3-5"/><path d="M28 8c4-4 10-4 15-1-4 4-10 5-15 1z"/><path class="thin" d="M17 38c1 5 4 9 8 12"/><path d="M32 42v0.5M42 46v0.5M26 33v0.5"/></g>`,
    words: ['mango', 'mangoes', 'mangos', 'green mango', 'papaya', 'pawpaw', 'paw paw', 'guava', 'guayaba', 'amchur', 'manga', 'mangga', 'aam', 'passion fruit', 'maracuja'],
    aisle: 'produce',
  },
  pineapple: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M32 23c-9 0-15 8-15 19s6 17 15 17 15-6 15-17-6-19-15-19z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M32 23c-3-6-3-12 0-18 3 6 3 12 0 18zM30 23c-5-3-8-8-9-14 6 2 9 7 9 14zM34 23c5-3 8-8 9-14-6 2-9 7-9 14zM27 24c-6 0-11-3-14-8 6-1 11 2 14 8zM37 24c6 0 11-3 14-8-6-1-11 2-14 8z"/></g>
<g class="ink"><path d="M32 23c-9 0-15 8-15 19s6 17 15 17 15-6 15-17-6-19-15-19z"/><path d="M32 23c-3-6-3-12 0-18 3 6 3 12 0 18zM30 23c-5-3-8-8-9-14 6 2 9 7 9 14zM34 23c5-3 8-8 9-14-6 2-9 7-9 14zM27 24c-6 0-11-3-14-8 6-1 11 2 14 8zM37 24c6 0 11-3 14-8-6-1-11 2-14 8z"/><path class="thin" d="M21 31l20 25M18 41l13 17M29 24l17 21M43 31L23 56M46 41L33 58M35 24L18 45"/></g>`,
    words: ['pineapple', 'pineapples', 'pineapple juice', 'pineapple chunks', 'pina', 'ananas', 'abacaxi', 'pinya'],
    aisle: 'produce',
  },
  coconut: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M22 10c9 0 16 7 16 16s-7 16-16 16S6 35 6 26s7-16 16-16z"/><path d="M23 40c0-6 8-10 17-10s17 4 17 10c0 10-7 18-17 18s-17-8-17-18z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M22 10c9 0 16 7 16 16s-7 16-16 16S6 35 6 26s7-16 16-16z"/><path d="M23 40c0-6 8-10 17-10s17 4 17 10c0 10-7 18-17 18s-17-8-17-18z"/></g>
<g class="paper"><path d="M25 40c0-5 7-8 15-8s15 3 15 8-7 8-15 8-15-3-15-8z"/><path d="M24 17c0-1 1-2 2-2s2 1 2 2-1 2-2 2-2-1-2-2zM30 21c0-1 1-2 2-2s2 1 2 2-1 2-2 2-2-1-2-2zM23 24c0-1 1-2 2-2s2 1 2 2-1 2-2 2-2-1-2-2z"/></g>
<g class="ink"><path d="M23 40c0-6 8-10 17-10s17 4 17 10-8 10-17 10-17-4-17-10z"/><path d="M23 40c0 10 7 18 17 18s17-8 17-18"/><path d="M37 30c1-10-5-20-15-20S6 17 6 26s7 16 16 16h1"/><path class="thin" d="M30 41c2 3 6 4 10 4s8-1 10-4"/><path class="thin" d="M9 13l-2-2M6 21l-2-1M15 9l-1-3M8 33l-2 2"/></g>`,
    words: ['coconut', 'coconuts', 'fresh coconut', 'desiccated coconut', 'shredded coconut', 'grated coconut', 'coconut flakes', 'coconut water', 'copra', 'coco', 'coco rallado', 'buko', 'niyog', 'nariyal'],
    aisle: 'produce',
  },
  strawberry: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M32 18c-8-4-18 0-20 9-2 10 6 22 20 31 14-9 22-21 20-31-2-9-12-13-20-9z"/></g>
<g class="spot2" transform="translate(2 1.5)"><path d="M32 20c-4-5-9-7-14-5 3 2 6 4 8 7 2-1 4-2 6-2zm0 0c4-5 9-7 14-5-3 2-6 4-8 7-2-1-4-2-6-2zM32 20c-2-3-2-7 0-10 2 3 2 7 0 10z"/></g>
<g class="ink"><path d="M25 18c-6-1-12 3-13 9-2 10 6 22 20 31 14-9 22-21 20-31-1-6-7-10-13-9"/><path d="M32 20c-4-5-9-7-14-5 3 2 6 4 8 7M32 20c4-5 9-7 14-5-3 2-6 4-8 7M32 20c-2-3-2-7 0-10 2 3 2 7 0 10z"/><path d="M21 30v1M30 28v1M40 30v1M25 38v1M34 37v1M43 38v1M30 46v1M38 46v1"/></g>`,
    words: ['strawberry', 'strawberries', 'berry', 'berries', 'mixed berries', 'raspberry', 'raspberries', 'blackberry', 'blackberries', 'cranberry', 'cranberries', 'cherry', 'cherries', 'fresa', 'fresas', 'fragola', 'morango'],
    aisle: 'produce',
  },
  grapes: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M14 26c0-4 3-7 6-7h24c3 0 6 3 6 7 0 3-2 6-5 6-1 5-4 8-7 9-1 4-3 6-6 6s-5-2-6-6c-3-1-6-4-7-9-3 0-5-3-5-6z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M35 17c2-6 8-10 15-9 1 4 0 8-3 11-4 2-9 1-12-2z"/></g>
<g class="ink"><path d="M14 26c0-3.5 2.5-6 6-6s6 2.5 6 6-2.5 6-6 6-6-2.5-6-6zM26 26c0-3.5 2.5-6 6-6s6 2.5 6 6-2.5 6-6 6-6-2.5-6-6zM38 26c0-3.5 2.5-6 6-6s6 2.5 6 6-2.5 6-6 6-6-2.5-6-6zM20 36.5c0-3.5 2.5-6 6-6s6 2.5 6 6-2.5 6-6 6-6-2.5-6-6zM32 36.5c0-3.5 2.5-6 6-6s6 2.5 6 6-2.5 6-6 6-6-2.5-6-6zM26 47c0-3.5 2.5-6 6-6s6 2.5 6 6-2.5 6-6 6-6-2.5-6-6z"/><path d="M32 20c0-4-1-8-3-12M24 9c3-1 7-1 10 0"/><path d="M35 17c2-6 8-10 15-9 1 4 0 8-3 11-4 2-9 1-12-2z"/><path class="thin" d="M37 16c3-3 7-5 11-6"/></g>`,
    words: ['grapes', 'grape', 'raisin', 'raisins', 'sultana', 'sultanas', 'currant', 'currants', 'blueberry', 'blueberries', 'uva', 'uvas', 'pasas', 'kishmish'],
    aisle: 'produce',
  },
  pomegranate: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M25 13c10 0 17 7 17 17s-7 17-17 17S8 40 8 30s7-17 17-17z"/><path d="M42 30c8 0 14 6 14 14s-6 14-14 14-14-6-14-14 6-14 14-14z"/><path d="M20 14l-2-7 5 3 2-6 3 6 5-3-2 7z"/></g>
<g class="paper"><path d="M42 33c6 0 11 5 11 11s-5 11-11 11-11-5-11-11 5-11 11-11z"/></g>
<g class="spot" transform="translate(1.5 1.5)"><circle cx="42" cy="44" r="2.6"/><circle cx="48.5" cy="44" r="2.4"/><circle cx="45.3" cy="49.6" r="2.4"/><circle cx="38.7" cy="49.6" r="2.4"/><circle cx="35.5" cy="44" r="2.4"/><circle cx="38.7" cy="38.4" r="2.4"/><circle cx="45.3" cy="38.4" r="2.4"/></g>
<g class="ink"><path d="M42 30c0-10-7-17-17-17S8 20 8 30s7 17 17 17c1 0 2 0 3-0.5"/><path d="M42 30c8 0 14 6 14 14s-6 14-14 14-14-6-14-14 6-14 14-14z"/><path class="thin" d="M42 33c6 0 11 5 11 11s-5 11-11 11-11-5-11-11 5-11 11-11z"/><path d="M20 14l-2-7 5 3 2-6 3 6 5-3-2 7"/><path class="thin" d="M13 28c1-5 4-8 8-10"/></g>`,
    words: ['pomegranate', 'pomegranates', 'pomegranate seeds', 'pomegranate molasses', 'pomegranate juice', 'anar', 'granada', 'arils', 'grenadine', 'rumman', 'melograno'],
    aisle: 'produce',
  },
  olive: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M24 24c8-1 15 6 15 16 0 9-6 17-14 17s-14-7-14-16c0-9 5-16 13-17z"/><path d="M37 29c1-5 5-9 10-9 6 1 10 7 9 15-1 7-6 12-12 12-2 0-4-1-5-3z"/><path d="M12 13c2-5 7-8 13-8-2 5-7 8-13 8zM40 10c4-4 10-5 16-3-4 4-10 5-16 3z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M37 29c1-5 5-9 10-9 6 1 10 7 9 15-1 7-6 12-12 12-2 0-4-1-5-3z"/></g>
<g class="paper"><path d="M22 28c2-2 6-2 8 0s1 5-2 6-6 0-7-2 0-3 1-4z"/></g>
<g class="spot" transform="translate(1.5 1.5)"><path d="M22 28c2-2 6-2 8 0s1 5-2 6-6 0-7-2 0-3 1-4z"/></g>
<g class="ink"><path d="M24 24c8-1 15 6 15 16 0 9-6 17-14 17s-14-7-14-16c0-9 5-16 13-17z"/><path d="M37 29c1-5 5-9 10-9 6 1 10 7 9 15-1 7-6 12-12 12-2 0-4-1-5-3"/><path class="thin" d="M22 28c2-2 6-2 8 0s1 5-2 6-6 0-7-2 0-3 1-4z"/><path d="M9 14c14-4 28-5 45-4M26 12c-1 4-1 8-2 12M46 10c0 3 1 7 1 10"/><path d="M12 13c2-5 7-8 13-8-2 5-7 8-13 8zM40 10c4-4 10-5 16-3-4 4-10 5-16 3z"/><path class="thin" d="M15 44c0 4 2 7 5 9M51 26c2 3 2 7 1 10"/></g>`,
    words: ['olive', 'olives', 'kalamata', 'black olives', 'green olives', 'caper', 'capers', 'aceituna', 'aceitunas', 'tapenade', 'castelvetrano', 'azeitona', 'elies'],
    aisle: 'pantry',
  },
  scallion: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M26 31c2-9 5-17 10-24 1 8-1 16-5 23zM31 30c7-7 14-13 23-18-5 9-11 17-19 24zM35 36c7-3 15-5 23-4-6 5-14 8-22 9z"/><path d="M26 31l9 9-6 6-8-8z"/></g>
<g class="ink"><path d="M26 31c2-9 5-17 10-24 1 8-1 16-5 23M31 30c7-7 14-13 23-18-5 9-11 17-19 24M35 36c7-3 15-5 23-4-6 5-14 8-22 9"/><path d="M26 31L13 44c-3 1-5 3-5 6-1 4 2 8 6 8 3 0 6-2 7-5l15-12"/><path class="thin" d="M12 51l14-14M22 36l7 7"/><path d="M9 56l-3 3M13 58l-1 2.5M17 57l1 2.5"/></g>`,
    words: ['scallion', 'scallions', 'spring onion', 'spring onions', 'green onion', 'green onions', 'leek', 'leeks', 'chive', 'chives', 'garlic chives', 'salad onion', 'welsh onion', 'negi', 'escallion', 'cebollin', 'cebollines', 'cebolleta', 'cebollita', 'cebolinha', 'hanh la', 'dahon ng sibuyas', 'ramps', 'cipollotti'],
    aisle: 'produce',
  },
  beet: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M32 21c-11 0-18 7-18 16 0 8 6 13 13 15 2 1 4 3 5 6 1-3 3-5 5-6 7-2 13-7 13-15 0-9-7-16-18-16z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M23 14c-5 1-10-1-12-5 3-4 9-4 13-1 2 2 1 5-1 6zM41 14c5 1 10-1 12-5-3-4-9-4-13-1-2 2-1 5 1 6zM32 15c-4-1-6-4-4-8 2-3 6-3 8 0 2 4 0 7-4 8z"/></g>
<g class="ink"><path d="M32 21c-11 0-18 7-18 16 0 8 6 13 13 15 2 1 4 3 5 6 1-3 3-5 5-6 7-2 13-7 13-15 0-9-7-16-18-16z"/><path d="M30 21c-2-3-4-6-7-8M34 21c2-3 4-6 7-8M32 21v-6"/><path d="M23 14c-5 1-10-1-12-5 3-4 9-4 13-1 2 2 1 5-1 6zM41 14c5 1 10-1 12-5-3-4-9-4-13-1-2 2-1 5 1 6zM32 15c-4-1-6-4-4-8 2-3 6-3 8 0 2 4 0 7-4 8z"/><path class="thin" d="M20 34c2-4 6-7 11-7M25 45c3 2 6 3 10 3"/></g>`,
    words: ['beet', 'beets', 'beetroot', 'beetroots', 'remolacha', 'betabel', 'chukandar', 'barbabietola', 'beterraba'],
    aisle: 'produce',
  },
  radish: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M36 16c6 1 11 6 11 12 0 6-4 11-9 16-2 2-4 3-6 5-5-2-9-6-11-11 1-3 1-5 2-8 3-6 7-12 13-14z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M33 12c-5 0-9-3-9-7 5-1 9 1 10 5 0 1 0 2-1 2zM37 13c-4-2-4-7 0-9 4 2 4 7 0 9zM42 12c1-5 5-8 10-7 0 5-4 8-9 8z"/></g>
<g class="ink"><path d="M36 16c6 1 11 6 11 12 0 6-4 11-9 16-5 5-11 10-17 11-3 0-5-2-5-5 0-6 3-13 7-20 3-6 7-12 13-14z"/><path d="M17 54c-2 2-5 4-8 5"/><path d="M36 16c-1-2-2-3-3-4M37 16v-3M38 16c1-2 2-3 4-4"/><path d="M33 12c-5 0-9-3-9-7 5-1 9 1 10 5 0 1 0 2-1 2zM37 13c-4-2-4-7 0-9 4 2 4 7 0 9zM42 12c1-5 5-8 10-7 0 5-4 8-9 8z"/><path class="thin" d="M21 38c2 5 6 9 11 11M30 24c2-2 4-3 7-3"/></g>`,
    words: ['radish', 'radishes', 'daikon', 'mooli', 'white radish', 'turnip', 'turnips', 'horseradish', 'labanos', 'rabano', 'rabanos', 'rutabaga', 'swede', 'kohlrabi', 'jicama'],
    aisle: 'produce',
  },
  'bok-choy': {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M32 34c-7-5-11-12-10-20 1-5 5-8 10-8s9 3 10 8c1 8-3 15-10 20z"/><path d="M23 32c-8 0-14-5-16-12-1-5 2-9 7-9 3 0 6 1 8 4l4 12zM41 32c8 0 14-5 16-12 1-5-2-9-7-9-3 0-6 1-8 4l-4 12z"/></g>
<g class="ink"><path d="M23 32c-3 4-6 8-7 13-1 6 2 10 7 13 6 2 12 2 18 0 5-3 8-7 7-13-1-5-4-9-7-13"/><path d="M32 34c-7-5-11-12-10-20 1-5 5-8 10-8s9 3 10 8c1 8-3 15-10 20z"/><path d="M23 32c-8 0-14-5-16-12-1-5 2-9 7-9 3 0 6 1 8 4M41 32c8 0 14-5 16-12 1-5-2-9-7-9-3 0-6 1-8 4"/><path class="thin" d="M28 35c-3 7-4 15-2 23M36 35c3 7 4 15 2 23"/><path class="thin" d="M32 13v15M13 17c3 5 6 9 9 12M51 17c-3 5-6 9-9 12"/></g>`,
    words: ['bok choy', 'bok-choy', 'bok choi', 'baby bok choy', 'pak choi', 'pak choy', 'pechay', 'petsay', 'choy sum', 'choi sum', 'gai choy', 'yu choy', 'chinese greens', 'tatsoi', 'cai xanh', 'celery', 'celery stalk', 'celery stick', 'apio'],
    aisle: 'produce',
  },
  'bean-sprouts': {
    art: `<g class="spot3" transform="translate(2 2)"><path d="M32 15c-4.9-1-7.2-4.6-6.2-9.5c4.9 1.1 7.2 4.6 6.2 9.5zM32 15c1-4.9 4.6-7.2 9.5-6.2c-1.1 4.9-4.6 7.2-9.5 6.2zM47 30c-4.3-2.5-5.4-6.6-2.9-10.9c4.3 2.5 5.4 6.6 2.9 10.9zM47 30c2.5-4.3 6.6-5.4 10.9-2.9c-2.5 4.3-6.6 5.4-10.9 2.9zM16 42c-2.5 4.3-6.6 5.4-10.9 2.9c2.5-4.3 6.6-5.4 10.9-2.9zM16 42c-4.3-2.5-5.4-6.6-2.9-10.9c4.3 2.5 5.4 6.6 2.9 10.9z"/></g>
<g class="ink"><path d="M10 57c2-10 10-14 14-22 4-7 2-14 8-20"/><path d="M24 58c8-4 10-13 15-18 3-4 7-6 8-10"/><path d="M51 55c-8-2-14-8-21-9-5-1-10 0-14-4"/><path d="M32 15c-4.9-1-7.2-4.6-6.2-9.5c4.9 1.1 7.2 4.6 6.2 9.5zM32 15c1-4.9 4.6-7.2 9.5-6.2c-1.1 4.9-4.6 7.2-9.5 6.2zM47 30c-4.3-2.5-5.4-6.6-2.9-10.9c4.3 2.5 5.4 6.6 2.9 10.9zM47 30c2.5-4.3 6.6-5.4 10.9-2.9c-2.5 4.3-6.6 5.4-10.9 2.9zM16 42c-2.5 4.3-6.6 5.4-10.9 2.9c2.5-4.3 6.6-5.4 10.9-2.9zM16 42c-4.3-2.5-5.4-6.6-2.9-10.9c4.3 2.5 5.4 6.6 2.9 10.9z"/><path class="thin" d="M10 57l-3 2M24 58l-3 2M51 55l3 2"/></g>`,
    words: ['bean sprouts', 'bean sprout', 'beansprouts', 'beansprout', 'mung bean sprouts', 'mung sprouts', 'soybean sprouts', 'sprouts', 'togue', 'kongnamul', 'sukju', 'moyashi', 'alfalfa sprouts', 'sprouted beans'],
    aisle: 'produce',
  },
  lemongrass: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M6 45c-1-2 0-4 2-5l20-19 20 20-22 17c-2 2-5 2-7-1-1-1-1-3 0-4-2 2-5 1-7-2-1-1 0-3 1-4-2 2-5 1-7-2z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M22 27L42 7l5 4 3 1 5 5-2 5 5 4-18 18z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M24 22l20 20-3 3-20-20z"/></g>
<g class="ink"><path d="M6 45c-1-2 0-4 2-5L42 7l5 4 3 1 5 5-2 5 5 4-32 32c-2 2-5 2-7-1-1-1-1-3 0-4-2 2-5 1-7-2-1-1 0-3 1-4-2 2-5 1-7-2z"/><path d="M13 47L47 11M19 53l34-31"/><path d="M24 22l20 20-3 3-20-20z"/><path class="thin" d="M11 41c1 1 2 3 2 4M17 47c1 1 2 3 2 4M24 53c1 1 2 2 2 4"/></g>`,
    words: ['lemongrass', 'lemon grass', 'lemongrass stalk', 'tanglad', 'sereh', 'fever grass', 'citronella', 'pandan', 'pandan leaf', 'pandan leaves', 'screwpine', 'takrai', 'zacate limon', 'zacate de limon', 'capim santo'],
    aisle: 'produce',
  },
  basil: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M31 46c-4-10-12-16-24-12 2 9 9 15 18 15 3 0 5-1 6-3zM33 46c4-10 12-16 24-12-2 9-9 15-18 15-3 0-5-1-6-3zM31 30c-3-8-9-12-18-10 2 7 7 11 14 11 2 0 3 0 4-1zM33 30c3-8 9-12 18-10-2 7-7 11-14 11-2 0-3 0-4-1zM32 20c-4-3-5-9-2-14 1-1 3-1 4 0 3 5 2 11-2 14z"/></g>
<g class="ink"><path d="M31 46c-4-10-12-16-24-12 2 9 9 15 18 15 3 0 5-1 6-3zM33 46c4-10 12-16 24-12-2 9-9 15-18 15-3 0-5-1-6-3z"/><path d="M31 30c-3-8-9-12-18-10 2 7 7 11 14 11 2 0 3 0 4-1zM33 30c3-8 9-12 18-10-2 7-7 11-14 11-2 0-3 0-4-1z"/><path d="M32 20c-4-3-5-9-2-14 1-1 3-1 4 0 3 5 2 11-2 14z"/><path d="M32 20c0 13 0 27 1 39"/><path class="thin" d="M29 44c-5-4-11-7-18-8M35 44c5-4 11-7 18-8M29 29c-3-3-7-6-12-7M35 29c3-3 7-6 12-7M32 17v-8"/></g>`,
    words: ['basil', 'basil leaves', 'thai basil', 'holy basil', 'sweet basil', 'scent leaf', 'scent leaves', 'efirin', 'nchanwu', 'tulsi', 'pesto', 'albahaca', 'basilico', 'manjericao', 'besobela', 'rau que'],
    aisle: 'produce',
  },
  cilantro: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M32 26c-3-1-6 0-8-2c-3-2-4-5-3-8c1-2 2-3 4-3c0-4 3-6 7-6c4 0 7 2 7 6c2 0 3 1 4 3c1 3 0 6-3 8c-2 2-5 1-8 2zM22.5 39c-2.6 1.7-3.7 4.7-6.5 5.1c-3.4 1.1-6.4 0-8.2-2.6c-0.9-2-1.1-3.4 0.1-5c-3.1-2.5-2.8-6-0.4-9.2c2.5-3.1 5.9-4.3 9.1-1.8c1.2-1.6 2.6-1.8 4.8-1.3c3 1 4.7 3.7 4.4 7.3c0.4 2.8-2.2 4.5-3.3 7.5zM41.5 39c-1.1-3-3.7-4.7-3.3-7.5c-0.3-3.6 1.4-6.3 4.4-7.3c2.2-0.5 3.6-0.3 4.8 1.3c3.2-2.5 6.6-1.3 9.1 1.8c2.4 3.2 2.7 6.7-0.4 9.2c1.2 1.6 1 3 0.1 5c-1.8 2.6-4.8 3.7-8.2 2.6c-2.8-0.4-3.9-3.4-6.5-5.1z"/></g>
<g class="ink"><path d="M32 26c-3-1-6 0-8-2c-3-2-4-5-3-8c1-2 2-3 4-3c0-4 3-6 7-6c4 0 7 2 7 6c2 0 3 1 4 3c1 3 0 6-3 8c-2 2-5 1-8 2zM22.5 39c-2.6 1.7-3.7 4.7-6.5 5.1c-3.4 1.1-6.4 0-8.2-2.6c-0.9-2-1.1-3.4 0.1-5c-3.1-2.5-2.8-6-0.4-9.2c2.5-3.1 5.9-4.3 9.1-1.8c1.2-1.6 2.6-1.8 4.8-1.3c3 1 4.7 3.7 4.4 7.3c0.4 2.8-2.2 4.5-3.3 7.5zM41.5 39c-1.1-3-3.7-4.7-3.3-7.5c-0.3-3.6 1.4-6.3 4.4-7.3c2.2-0.5 3.6-0.3 4.8 1.3c3.2-2.5 6.6-1.3 9.1 1.8c2.4 3.2 2.7 6.7-0.4 9.2c1.2 1.6 1 3 0.1 5c-1.8 2.6-4.8 3.7-8.2 2.6c-2.8-0.4-3.9-3.4-6.5-5.1z"/><path d="M32 26c0 11 0 22-1 33M22.5 39c3 3 6 6 9 10M41.5 39c-3 3-6 6-9 10"/><path class="thin" d="M32 25l0-12M32 22c-2-2-5-3-7-5M32 22c2-2 5-3 7-5M21.7 38.4l-9.4-7.4M19.3 36.5c-2.8 0.4-5.4 2.1-8.2 2.5M19.3 36.5c-0.3-2.8 0.8-5.7 0.4-8.6M42.3 38.4l9.4-7.4M44.7 36.5c0.3-2.8-0.8-5.7-0.4-8.6M44.7 36.5c2.8 0.4 5.4 2.1 8.2 2.5"/></g>`,
    words: ['cilantro', 'cilantro leaves', 'coriander', 'coriander leaves', 'coriander leaf', 'fresh coriander', 'dhania', 'hara dhania', 'chinese parsley', 'culantro', 'recao', 'shado beni', 'wansoy', 'kothmir', 'coentro', 'rau mui', 'kuzbara'],
    aisle: 'produce',
  },
  parsley: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M33 27l-2.6-3.4l-5 0.3l1.5-3.8l-3.5-3.5l4.2-1.5l-0.3-5.1l4.7 2.7l1.7-4.8l1.4 4.2l2.5-3.6l0.3 5.1l5.2-1.3l-1.6 4.8l3.6 2.5l-4.3 2.4l0.4 4.1l-4.8-1.7zM22 37l-4.2 0.7l-2 4.7l-2.7-3.1l-4.8 1.5l0.7-4.4l-4.7-2l4.5-3l-3.5-3.7l4.4 0.7l-2.1-3.9l4.7 2l1.2-5.2l3.5 3.7l3.9-2.2l0.2 5l3.9 1.5l-3.7 3.5zM41 40l1-4.1l-3.5-3.7l3.9-1.3l0.4-5l3.8 2.3l3.7-3.5l1 5.3l4.8-1.8l-2.4 3.9l4.5-0.5l-3.7 3.5l4.3 3.2l-4.8 1.8l0.5 4.5l-4.7-1.8l-2.9 2.9l-1.8-4.7z"/></g>
<g class="ink"><path d="M33 27l-2.6-3.4l-5 0.3l1.5-3.8l-3.5-3.5l4.2-1.5l-0.3-5.1l4.7 2.7l1.7-4.8l1.4 4.2l2.5-3.6l0.3 5.1l5.2-1.3l-1.6 4.8l3.6 2.5l-4.3 2.4l0.4 4.1l-4.8-1.7zM22 37l-4.2 0.7l-2 4.7l-2.7-3.1l-4.8 1.5l0.7-4.4l-4.7-2l4.5-3l-3.5-3.7l4.4 0.7l-2.1-3.9l4.7 2l1.2-5.2l3.5 3.7l3.9-2.2l0.2 5l3.9 1.5l-3.7 3.5zM41 40l1-4.1l-3.5-3.7l3.9-1.3l0.4-5l3.8 2.3l3.7-3.5l1 5.3l4.8-1.8l-2.4 3.9l4.5-0.5l-3.7 3.5l4.3 3.2l-4.8 1.8l0.5 4.5l-4.7-1.8l-2.9 2.9l-1.8-4.7z"/><path d="M33 27c0 11-1 21-3 32M22 37c3 4 6 8 9 13M41 40c-4 3-7 7-10 11"/><path class="thin" d="M33.1 26l1.6-10.9M33.6 23l-4.6-3.6M33.6 23l5.3-2.2M21.2 36.4l-9-6.3M18.7 34.7l-5.3 2.4M18.7 34.7l0.4-5.8M41.8 39.5l9.4-5.9M44.4 37.9l-0.1-5.8M44.4 37.9l5.2 2.6"/></g>`,
    words: ['parsley', 'parsley leaves', 'flat-leaf parsley', 'flat leaf parsley', 'curly parsley', 'italian parsley', 'chervil', 'perejil', 'prezzemolo', 'salsinha', 'baqdunis', 'maidanos', 'lovage', 'celery leaves', 'kinchay', 'epazote'],
    aisle: 'produce',
  },
  mint: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M32 49l-5.3 3.5l-1.6-1.5l-4.1 2.8l-2.6-1.9l-3.4 1l-2.3-2.8l-1.6-7.9l5.9-5.4l3.5-1l2.3 2.8l3.1 0l1.6 4.7l2.2-0.3zM32 49l2.3-6l2.2 0.3l1.6-4.7l3.1 0l2.3-2.8l3.5 1l5.9 5.4l-1.6 7.9l-2.3 2.8l-3.4-1l-2.6 1.9l-4.1-2.8l-1.6 1.5zM32 35l-6 2.3l-1.2-1.8l-4.6 1.9l-2.1-2.3l-3.6 0.2l-1.6-3.2l0-8.1l7-4.1l3.6-0.2l1.6 3.2l3.1 0.7l0.6 4.9l2.2 0.2zM32 35l1-6.3l2.2-0.2l0.6-4.9l3.1-0.7l1.6-3.2l3.6 0.2l7 4.1l0 8.1l-1.6 3.2l-3.6-0.2l-2.1 2.3l-4.6-1.9l-1.2 1.8zM32 21c-4-3-5-8 0-13c5 5 4 10 0 13zM32 22c-4.8 1.6-9.4-0.5-10.6-7.5c6.9-1.2 10.4 2.5 10.6 7.5zM32 22c0.2-5 3.7-8.7 10.6-7.5c-1.2 7-5.8 9.1-10.6 7.5z"/></g>
<g class="ink"><path d="M32 49l-5.3 3.5l-1.6-1.5l-4.1 2.8l-2.6-1.9l-3.4 1l-2.3-2.8l-1.6-7.9l5.9-5.4l3.5-1l2.3 2.8l3.1 0l1.6 4.7l2.2-0.3zM32 49l2.3-6l2.2 0.3l1.6-4.7l3.1 0l2.3-2.8l3.5 1l5.9 5.4l-1.6 7.9l-2.3 2.8l-3.4-1l-2.6 1.9l-4.1-2.8l-1.6 1.5zM32 35l-6 2.3l-1.2-1.8l-4.6 1.9l-2.1-2.3l-3.6 0.2l-1.6-3.2l0-8.1l7-4.1l3.6-0.2l1.6 3.2l3.1 0.7l0.6 4.9l2.2 0.2zM32 35l1-6.3l2.2-0.2l0.6-4.9l3.1-0.7l1.6-3.2l3.6 0.2l7 4.1l0 8.1l-1.6 3.2l-3.6-0.2l-2.1 2.3l-4.6-1.9l-1.2 1.8zM32 21c-4-3-5-8 0-13c5 5 4 10 0 13zM32 22c-4.8 1.6-9.4-0.5-10.6-7.5c6.9-1.2 10.4 2.5 10.6 7.5zM32 22c0.2-5 3.7-8.7 10.6-7.5c-1.2 7-5.8 9.1-10.6 7.5z"/><path d="M32 22c0 13 0 26 1 38"/><path class="thin" d="M31 48.7l-16.1-5.3M26.3 47.1l-4.1 2.9M26.3 47.1l-1.6-4.7M21.5 45.6l-4.1 2.9M21.5 45.6l-1.6-4.7M33 48.7l16.1-5.3M37.7 47.1l1.6-4.7M37.7 47.1l4.1 2.9M42.5 45.6l1.6-4.7M42.5 45.6l4.1 2.9M31.1 34.5l-14.7-8.5M26.8 32l-4.6 2M26.8 32l-0.6-5M22.5 29.5l-4.6 2M22.5 29.5l-0.6-5M32.9 34.5l14.7-8.5M37.2 32l0.6-5M37.2 32l4.6 2M41.5 29.5l0.6-5M41.5 29.5l4.6 2"/></g>`,
    words: ['mint', 'mint leaves', 'fresh mint', 'dried mint', 'spearmint', 'peppermint', 'nanaa', 'pudina', 'hierbabuena', 'yerba buena', 'menta', 'hortela', 'perilla', 'shiso', 'kkaennip', 'rau hung', 'lemon balm'],
    aisle: 'produce',
  },
  thyme: {
    art: `<g class="spot2" transform="translate(1.5 1.5)"><path d="M16 50c0-2 1-3 3-3s3 1 3 3-1 3-3 3-3-1-3-3zM10 46c0-2 1-3 3-3s3 1 3 3-1 3-3 3-3-1-3-3zM19 41c0-2 1-3 3-3s3 1 3 3-1 3-3 3-3-1-3-3zM12 36c0-2 1-3 3-3s3 1 3 3-1 3-3 3-3-1-3-3zM22 32c0-2 1-3 3-3s3 1 3 3-1 3-3 3-3-1-3-3zM15 27c0-2 1-3 3-3s3 1 3 3-1 3-3 3-3-1-3-3zM24 23c0-2 1-3 3-3s3 1 3 3-1 3-3 3-3-1-3-3zM18 18c0-2 1-3 3-3s3 1 3 3-1 3-3 3-3-1-3-3zM26 14c0-2 1-3 3-3s3 1 3 3-1 3-3 3-3-1-3-3zM21 9c0-2 1-3 3-3s3 1 3 3-1 3-3 3-3-1-3-3zM39 51c0-2 1-3 3-3s3 1 3 3-1 3-3 3-3-1-3-3zM32 46c0-2 1-3 3-3s3 1 3 3-1 3-3 3-3-1-3-3zM43 42c0-2 1-3 3-3s3 1 3 3-1 3-3 3-3-1-3-3zM36 37c0-2 1-3 3-3s3 1 3 3-1 3-3 3-3-1-3-3zM46 33c0-2 1-3 3-3s3 1 3 3-1 3-3 3-3-1-3-3zM39 28c0-2 1-3 3-3s3 1 3 3-1 3-3 3-3-1-3-3zM49 24c0-2 1-3 3-3s3 1 3 3-1 3-3 3-3-1-3-3zM43 19c0-2 1-3 3-3s3 1 3 3-1 3-3 3-3-1-3-3zM50 14c0-2 1-3 3-3s3 1 3 3-1 3-3 3-3-1-3-3z"/></g>
<g class="ink"><path d="M17 59c0-12 3-24 7-35 2-6 4-12 5-18"/><path d="M39 59c2-11 5-21 9-31 2-5 4-10 5-16"/><path class="thin" d="M17 50l2 0M17 46l-3 0M19 41l3 0M19 36l-4 0M22 32l3 0M22 27l-4 0M25 23l2 0M25 18l-4 0M27 14l2 0M27 9l-3 0M40 51h2M40 46l-5 0M43 42h3M43 37l-4 0M46 33h3M46 28l-4 0M49 24h3M49 19l-3 0M51 14h2"/></g>`,
    words: ['thyme', 'fresh thyme', 'dried thyme', 'thyme sprig', 'lemon thyme', 'oregano', 'mexican oregano', 'marjoram', 'tomillo', 'timo', 'origano', 'rigani', 'tosign'],
    aisle: 'produce',
  },
  rosemary: {
    art: `<g class="spot2" transform="translate(1.5 1.5)"><path d="M31 53L27.6 48.3 22 46.7 25.4 51.4zM31 53L36.6 51.4 40 46.7 34.4 48.3zM31.3 47.4L27.9 42.7 22.3 41.1 25.7 45.8zM31.3 47.4L36.9 45.8 40.3 41.1 34.7 42.7zM31.6 41.8L28.2 37.1 22.6 35.5 26 40.2zM31.6 41.8L37.2 40.2 40.6 35.5 35 37.1zM31.9 36.2L28.5 31.5 22.9 29.9 26.3 34.6zM31.9 36.2L37.5 34.6 40.9 29.9 35.3 31.5zM32.2 30.6L28.8 25.9 23.2 24.3 26.6 29zM32.2 30.6L37.8 29 41.2 24.3 35.6 25.9zM32.5 25L29.9 20.9 25.1 19.9 27.7 24zM32.5 25L37.3 24 39.9 19.9 35.1 20.9zM32.8 19.4L31 15.8 27.1 15.4 28.8 19zM32.8 19.4L36.8 19 38.5 15.4 34.6 15.8zM33.1 13.8L32.1 10.8 29 11 30 13.9zM33.1 13.8L36.2 13.9 37.2 11 34.1 10.8zM33.3 10L35.3 7.3 33.5 4.5 31.5 7.2z"/></g>
<g class="ink"><path d="M31 59c1-16 2-33 2.3-49"/><path class="thin" d="M31 53L22 46.7M31 53L40 46.7M31.3 47.4L22.3 41.1M31.3 47.4L40.3 41.1M31.6 41.8L22.6 35.5M31.6 41.8L40.6 35.5M31.9 36.2L22.9 29.9M31.9 36.2L40.9 29.9M32.2 30.6L23.2 24.3M32.2 30.6L41.2 24.3M32.5 25L25.1 19.9M32.5 25L39.9 19.9M32.8 19.4L27.1 15.4M32.8 19.4L38.5 15.4M33.1 13.8L29 11M33.1 13.8L37.2 11M33.3 10L33.5 4.5"/></g>`,
    words: ['rosemary', 'fresh rosemary', 'dried rosemary', 'rosemary sprig', 'romero', 'rosmarino', 'alecrim', 'dendrolivano', 'tarragon'],
    aisle: 'produce',
  },
  'bay-leaf': {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M30 56c-10-8-17-20-18-34 0-6 0-11 2-16 8 6 14 16 16 28 1 8 1 15 0 22z"/><path d="M34 56c0-8 1-16 4-24 4-11 10-19 18-24 1 6 0 12-2 18-4 13-11 23-20 30z"/></g>
<g class="spot3" transform="translate(2.5 2.5)"><path d="M34 56c0-8 1-16 4-24 4-11 10-19 18-24 1 6 0 12-2 18-4 13-11 23-20 30z"/></g>
<g class="ink"><path d="M30 56c-10-8-17-20-18-34 0-6 0-11 2-16 8 6 14 16 16 28 1 8 1 15 0 22z"/><path d="M34 56c0-8 1-16 4-24 4-11 10-19 18-24 1 6 0 12-2 18-4 13-11 23-20 30z"/><path d="M30 56l1 4M34 56l-1 4"/><path class="thin" d="M29 53c-3-15-8-30-14-44M35 53c4-15 11-29 20-42"/><path class="thin" d="M25 38l-7-4M21 26l-6-4M27 31l2-6M24 19l1-5M39 40l8-2M44 28l7-3M41 34l-1-6M47 23l-1-5"/></g>`,
    words: ['bay leaf', 'bay leaves', 'bay-leaf', 'laurel', 'hoja de laurel', 'curry leaf', 'curry leaves', 'kari patta', 'lime leaf', 'lime leaves', 'kaffir lime leaf', 'kaffir lime leaves', 'makrut', 'tej patta', 'sage', 'banana leaf', 'banana leaves', 'avocado leaf', 'avocado leaves', 'hoja santa', 'alloro', 'louro', 'dafni', 'utazi'],
    aisle: 'produce',
  },
  dill: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M25.2 47.3Q20.6 38.4 10.5 39Q15.2 48 25.2 47.3zM25.9 36.7Q21.3 27.1 10.6 26.8Q15.3 36.4 25.9 36.7zM28.1 26.1Q26 16.2 16.2 14.2Q18.2 24 28.1 26.1zM35.7 49.3Q46.5 50.3 52.6 41.3Q41.8 40.3 35.7 49.3zM36.7 38.7Q47.8 38.6 53.5 29Q42.3 29.1 36.7 38.7zM36.2 28.1Q46.3 26.2 48.9 16.3Q38.8 18.2 36.2 28.1zM33.5 18.7Q39.7 13.6 35 7Q28.8 12.1 33.5 18.7z"/></g>
<g class="ink"><path d="M30 59c0-13 1-25 3-37"/><path class="thin" d="M30 50L14 41M22 45.5l-5.3 1.3M22 45.5l-1.7 -5.2M14 41l-5.3 1.3M14 41l-1.7 -5.2M14 41l-3.5 -2M31 40L14 29M22.5 34.5l-5.4 1M22.5 34.5l-1.3 -5.3M14 29l-5.4 1M14 29l-1.3 -5.3M14 29l-3.4 -2.2M32 30L19 17M25.5 23.5l-5.5 -0.2M25.5 23.5l-0.2 -5.5M19 17l-5.5 -0.2M19 17l-0.2 -5.5M19 17l-2.8 -2.8M30 52L49 43M39.5 47.5l2 -5.1M39.5 47.5l5.2 1.7M49 43l2 -5.1M49 43l5.2 1.7M49 43l3.6 -1.7M31 42L50 31M40.5 36.5l1.6 -5.3M40.5 36.5l5.4 1.2M50 31l1.6 -5.3M50 31l5.4 1.2M50 31l3.5 -2M32 32L46 19M39 25.5l0.4 -5.5M39 25.5l5.5 0M46 19l0.4 -5.5M46 19l5.5 0M46 19l2.9 -2.7M33 22L34.5 11M33.8 16.5l-3.2 -4.5M33.8 16.5l4.3 -3.5M34.5 11l-3.2 -4.5M34.5 11l4.3 -3.5M34.5 11l0.5 -4"/></g>`,
    words: ['dill', 'dill weed', 'fresh dill', 'dill fronds', 'dill seed', 'fennel', 'fennel fronds', 'fennel bulb', 'finocchio', 'eneldo', 'aneto', 'anithos', 'thi la', 'shibbit'],
    aisle: 'produce',
  },
  chicken: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M40 8c9 1 16 9 16 18 0 9-7 16-16 17-4 0-8 1-11 3l-5 4-6-6 4-5c2-3 3-7 3-11 0-11 7-20 15-20z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M50 12c4 3 6 8 6 14 0 9-7 16-16 17-4 0-8 1-11 3 3-4 7-6 12-8 7-3 11-9 11-17 0-3-1-6-2-9z"/></g>
<g class="ink"><path d="M40 8c9 1 16 9 16 18 0 9-7 16-16 17-4 0-8 1-11 3l-5 4-6-6 4-5c2-3 3-7 3-11 0-11 7-20 15-20z"/><path d="M18 44l-5 4c-2-2-5-1-6 1s0 5 3 5c-1 3 1 5 3 5s4-1 4-4l7-5"/><path class="thin" d="M31 21c2-4 5-7 9-8"/><path d="M45 29v0.5M37 34v0.5M46 21v0.5"/></g>`,
    words: ['chicken', 'chickens', 'whole chicken', 'hen', 'cornish hen', 'drumstick', 'drumsticks', 'chicken thigh', 'chicken thighs', 'chicken breast', 'chicken breasts', 'chicken wing', 'chicken wings', 'chicken leg', 'chicken legs', 'wings', 'poultry', 'turkey', 'duck', 'goose', 'quail', 'guinea fowl', 'fowl', 'pollo', 'gallina', 'manok', 'murgh', 'doro', 'frango', 'kotopoulo'],
    aisle: 'meat',
  },
  beef: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M10 30c0-10 8-18 20-18 6 0 10 2 15 2 7 0 11 5 11 12 0 6-3 10-8 13-3 2-5 5-6 9-2 6-8 10-16 9-10-1-16-10-16-27z"/></g>
<g class="paper"><path d="M10 30c0-10 8-18 20-18 6 0 10 2 15 2l-1 5c-3 0-6-1-9-1 1 6 1 12-1 17-1 3-6 3-6 0 1-6 1-12 0-18-8 1-13 7-13 15 0 5 1 9 2 13l-4 2c-2-5-3-10-3-17z"/></g>
<g class="ink"><path d="M10 30c0-10 8-18 20-18 6 0 10 2 15 2 7 0 11 5 11 12 0 6-3 10-8 13-3 2-5 5-6 9-2 6-8 10-16 9-10-1-16-10-16-27z"/><path class="thin" d="M44 19c-3 0-6-1-9-1 1 6 1 12-1 17-1 3-6 3-6 0 1-6 1-12 0-18-8 1-13 7-13 15 0 5 1 9 2 13"/><path class="thin" d="M21 34c1 2 1 5 0 7M41 26c2-1 5 0 7 1M40 34c2 0 3 1 4 3M27 47c2 0 3 1 4 3"/></g>`,
    words: ['beef', 'steak', 'steaks', 'brisket', 'oxtail', 'oxtails', 'short rib', 'short ribs', 'chuck', 'sirloin', 'ribeye', 'flank', 'skirt steak', 'tenderloin', 'veal', 'beef shank', 'roast beef', 'corned beef', 'stewing beef', 'stew meat', 'cow foot', 'cow skin', 'ponmo', 'kpomo', 'shaki', 'tripe', 'liver', 'offal', 'assorted meat', 'meat', 'suya', 'carne', 'carne asada', 'carne de res', 'res', 'bulgogi', 'galbi', 'kalbi', 'baka', 'bistek', 'bulalo', 'manzo', 'tibs', 'picanha', 'thit bo', 'bife', 'beef bones', 'marrow bones'],
    aisle: 'meat',
  },
  pork: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M6 18c6-6 11-6 17 0s11 6 17 0 11-6 17 0v12c-6-6-11-6-17 0s-11 6-17 0-11-6-17 0z"/><path d="M6 40c6 6 11 6 17 0s11-6 17 0 11 6 17 0v12c-6 6-11 6-17 0s-11-6-17 0-11 6-17 0z"/></g>
<g class="paper"><path d="M6 22c6-6 11-6 17 0s11 6 17 0 11-6 17 0v4c-6-6-11-6-17 0s-11 6-17 0-11-6-17 0z"/><path d="M6 44c6 6 11 6 17 0s11-6 17 0 11 6 17 0v4c-6 6-11 6-17 0s-11-6-17 0-11 6-17 0z"/></g>
<g class="ink"><path d="M6 18c6-6 11-6 17 0s11 6 17 0 11-6 17 0v12c-6-6-11-6-17 0s-11 6-17 0-11-6-17 0z"/><path d="M6 40c6 6 11 6 17 0s11-6 17 0 11 6 17 0v12c-6 6-11 6-17 0s-11-6-17 0-11 6-17 0z"/><path class="thin" d="M6 22c6-6 11-6 17 0s11 6 17 0 11-6 17 0M6 26c6-6 11-6 17 0s11 6 17 0 11-6 17 0M6 44c6 6 11 6 17 0s11-6 17 0 11 6 17 0M6 48c6 6 11 6 17 0s11-6 17 0 11 6 17 0"/></g>`,
    words: ['pork', 'pork chop', 'pork chops', 'pork belly', 'pork shoulder', 'pork loin', 'pork ribs', 'pulled pork', 'salt pork', 'bacon', 'ham', 'ham hock', 'gammon', 'spare rib', 'spare ribs', 'ribs', 'baby back ribs', 'pancetta', 'prosciutto', 'guanciale', 'lardons', 'speck', 'chicharron', 'chicharrones', 'carnitas', 'lechon', 'cerdo', 'puerco', 'liempo', 'tocino', 'char siu', 'trotter', 'trotters', 'pig feet', 'pig tail', 'pigtail', 'baboy', 'maiale', 'porco', 'pernil', 'samgyeopsal', 'thit heo', 'hirino', 'lard', 'manteca'],
    aisle: 'meat',
  },
  lamb: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M10 44c-3-9 2-19 11-24 7-4 14-5 20-8l7 9c-3 5-5 11-9 17-6 9-16 13-24 11-2-1-4-2-5-5z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M36 57c2-5 7-8 12-10 4-1 8-3 10-6 1 5-2 10-7 13-5 3-10 4-15 3z"/></g>
<g class="ink"><path d="M10 44c-3-9 2-19 11-24 7-4 14-5 20-8l7 9c-3 5-5 11-9 17-6 9-16 13-24 11-2-1-4-2-5-5z"/><path d="M43 13l6-5c0-3 4-4 6-2 3-1 5 3 3 5 1 3-2 5-5 4l-6 5"/><path class="thin" d="M17 29l13 14M24 23l12 13M32 19l9 9M34 18L17 37M40 24L22 46M26 22L13 36"/><path class="thin" d="M36 57c6-3 13-7 20-14M43 53l-1-4M48 50l-1-4M53 46l-1-4M44 54l5 1M50 50l5 0"/></g>`,
    words: ['lamb', 'mutton', 'goat', 'goat meat', 'chevon', 'lamb chop', 'lamb chops', 'lamb shank', 'lamb shanks', 'lamb shoulder', 'lamb ribs', 'leg of lamb', 'rack of lamb', 'cabrito', 'chivo', 'curry goat', 'cordero', 'cordeiro', 'kambing', 'agnello', 'arni', 'kharouf', 'gosht', 'ogufe'],
    aisle: 'meat',
  },
  'ground-meat': {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M6 46c17-1 35-1 52 0l-4 10c-15 1-29 1-44 0z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M11 46c-3-6-1-13 5-16 1-7 8-11 14-8 5-5 14-3 16 4 6 1 10 8 7 15-1 2-1 4-3 5z"/></g>
<g class="ink"><path d="M11 46c-3-6-1-13 5-16 1-7 8-11 14-8 5-5 14-3 16 4 6 1 10 8 7 15-1 2-1 4-3 5"/><path d="M6 46c17-1 35-1 52 0l-4 10c-15 1-29 1-44 0z"/><path class="thin" d="M18 37c3-3 6 2 9-1s5-3 8 0M25 29c3-2 5 2 8 0s5-2 7 1M35 39c3-2 5 2 8 0s4-2 6 0M15 43c3-2 5 1 8-1"/></g>`,
    words: ['ground meat', 'ground beef', 'ground pork', 'ground turkey', 'ground lamb', 'ground chicken', 'ground veal', 'mince', 'minced meat', 'minced beef', 'minced pork', 'minced lamb', 'minced chicken', 'beef mince', 'pork mince', 'lamb mince', 'keema', 'kheema', 'qeema', 'giniling', 'hamburger', 'hamburger meat', 'burger patty', 'meatball', 'meatballs', 'carne molida', 'carne picada', 'carne moida', 'macinato', 'kima', 'kafta', 'kofta'],
    aisle: 'meat',
  },
  sausage: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M7.7 10.5c2.5-3.1 6.4-3.2 9.5-0.8l5.6 4.3c3.1 2.5 3.9 6.3 1.5 9.5c-2.5 3.1-6.4 3.2-9.5 0.8l-5.6-4.3c-3.1-2.5-3.9-6.3-1.5-9.5zM24.4 23.7c2.8-2.9 6.7-2.6 9.6 0.2l5 4.9c2.9 2.7 3.3 6.6 0.6 9.5c-2.8 2.9-6.7 2.6-9.6-0.2l-5-4.9c-2.9-2.7-3.3-6.6-0.6-9.5zM39.7 38.5c2.5-3.1 6.4-3.2 9.5-0.8l5.6 4.3c3.1 2.5 3.9 6.3 1.5 9.5c-2.5 3.1-6.4 3.2-9.5 0.8l-5.6-4.3c-3.1-2.5-3.9-6.3-1.5-9.5z"/></g>
<g class="ink"><path d="M7.7 10.5c2.5-3.1 6.4-3.2 9.5-0.8l5.6 4.3c3.1 2.5 3.9 6.3 1.5 9.5c-2.5 3.1-6.4 3.2-9.5 0.8l-5.6-4.3c-3.1-2.5-3.9-6.3-1.5-9.5zM24.4 23.7c2.8-2.9 6.7-2.6 9.6 0.2l5 4.9c2.9 2.7 3.3 6.6 0.6 9.5c-2.8 2.9-6.7 2.6-9.6-0.2l-5-4.9c-2.9-2.7-3.3-6.6-0.6-9.5zM39.7 38.5c2.5-3.1 6.4-3.2 9.5-0.8l5.6 4.3c3.1 2.5 3.9 6.3 1.5 9.5c-2.5 3.1-6.4 3.2-9.5 0.8l-5.6-4.3c-3.1-2.5-3.9-6.3-1.5-9.5z"/><path class="thin" d="M13.1 10.9l5.5 4.4M29.8 24.7l5 4.8M45.1 38.9l5.5 4.4"/><path d="M7 9l-2-3M57 53l2 3M23 25l2-2M40 39l2-2"/></g>`,
    words: ['sausage', 'sausages', 'sausage meat', 'smoked sausage', 'italian sausage', 'blood sausage', 'vienna sausage', 'chorizo', 'bratwurst', 'kielbasa', 'hot dog', 'hot dogs', 'frankfurter', 'franks', 'wiener', 'andouille', 'longganisa', 'longanisa', 'longaniza', 'salami', 'pepperoni', 'mortadella', 'merguez', 'lap cheong', 'salchicha', 'salchichas', 'banger', 'bangers', 'sujuk', 'soujouk', 'makanek', 'loukaniko', 'linguica', 'calabresa', 'salsiccia', 'morcilla'],
    aisle: 'meat',
  },
  fish: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M6 33c6-9 15-13 24-13 7 0 12 3 16 9v8c-4 6-9 9-16 9-9 0-18-4-24-13z"/></g>
<g class="paper"><path d="M9 36c6 6 13 9 21 9 6 0 11-2 15-7-5 2-10 3-16 2-8 0-14-2-20-4z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M46 29c4-3 8-7 12-9-1 4-2 8-2 13s1 9 2 13c-4-2-8-6-12-9zM22 21c2-5 6-8 11-9-1 4 0 7 3 10zM26 46c1 4 3 6 7 7 0-3 0-5 1-7z"/></g>
<g class="ink"><path d="M6 33c6-9 15-13 24-13 7 0 12 3 16 9 4-3 8-7 12-9-1 4-2 8-2 13s1 9 2 13c-4-2-8-6-12-9-4 6-9 9-16 9-9 0-18-4-24-13z"/><path d="M22 21c2-5 6-8 11-9-1 4 0 7 3 10M26 46c1 4 3 6 7 7 0-3 0-5 1-7"/><path d="M21 25c3 4 3 11 0 16"/><path d="M14.5 29.5v0.5"/><path class="thin" d="M29 28c2 2 2 5 0 7M36 27c2 2 2 5 0 7M32 34c2 2 2 4 0 6M51 30l4-3M51 36l4 3"/></g>`,
    words: ['fish', 'fish fillet', 'fish fillets', 'white fish', 'whitefish', 'tilapia', 'salmon', 'cod', 'mackerel', 'snapper', 'red snapper', 'catfish', 'tuna', 'sardine', 'sardines', 'anchovy', 'anchovies', 'bass', 'sea bass', 'bream', 'sea bream', 'trout', 'haddock', 'halibut', 'pollock', 'hake', 'carp', 'flounder', 'swordfish', 'mahi mahi', 'kingfish', 'herring', 'eel', 'croaker', 'titus', 'pompano', 'mojarra', 'bangus', 'milkfish', 'galunggong', 'tinapa', 'saltfish', 'salt fish', 'stockfish', 'stock fish', 'dried fish', 'smoked fish', 'bacalao', 'bacalhau', 'baccala', 'bonito', 'bonito flakes', 'pescado', 'isda', 'pesce', 'peixe', 'psari', 'samak', 'machli', 'eja'],
    aisle: 'seafood',
  },
  shrimp: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M46 12c-12-5-27 0-33 12-5 10-2 22 7 27 6 3 13 2 18-2l-2-7c-4 2-8 2-11 0-5-3-6-9-3-14 3-6 10-9 17-7 5 0 11-1 16-2-2-3-5-6-9-7z"/><path d="M36 42c5-1 10 0 14 3-3 2-5 5-5 9-3-2-5-4-7-5z"/></g>
<g class="ink"><path d="M46 12c-12-5-27 0-33 12-5 10-2 22 7 27 6 3 13 2 18-2l-2-7c-4 2-8 2-11 0-5-3-6-9-3-14 3-6 10-9 17-7 5 0 11-1 16-2-2-3-5-6-9-7z"/><path d="M36 42c5-1 10 0 14 3-3 2-5 5-5 9-3-2-5-4-7-5"/><path class="thin" d="M33 10c1 4 0 7-2 10M22 14c2 3 3 6 2 10M13 25c3 0 6 2 8 5M12 39c3-1 6-2 9-5M21 51c1-3 2-6 3-9M41 46l6 3"/><path class="thin" d="M52 15c3-3 5-7 4-11M48 12c0-3-1-6-4-8"/><path class="thin" d="M31 24l1 4M27 28l3 3M26 35l4 0"/><path d="M47 16.5v0.5"/></g>`,
    words: ['shrimp', 'shrimps', 'prawn', 'prawns', 'king prawn', 'tiger prawn', 'crayfish', 'ground crayfish', 'crawfish', 'dried shrimp', 'dried shrimps', 'dried prawns', 'shrimp paste', 'bagoong', 'belacan', 'camaron', 'camarones', 'camarao', 'langoustine', 'scampi', 'hipon', 'gamberi', 'gamberetti', 'garides', 'jheenga', 'saeu', 'ebi'],
    aisle: 'seafood',
  },
  crab: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M14 36c0-8 8-13 18-13s18 5 18 13-8 13-18 13-18-5-18-13z"/><path d="M8 19c-3-3-3-8 0-11s8-3 11 0l-5 5h7c0 4-3 8-7 8-2 0-4-1-6-2zM56 19c3-3 3-8 0-11s-8-3-11 0l5 5h-7c0 4 3 8 7 8 2 0 4-1 6-2z"/></g>
<g class="ink"><path d="M14 36c0-8 8-13 18-13s18 5 18 13-8 13-18 13-18-5-18-13z"/><path d="M8 19c-3-3-3-8 0-11s8-3 11 0l-5 5h7c0 4-3 8-7 8-2 0-4-1-6-2zM56 19c3-3 3-8 0-11s-8-3-11 0l5 5h-7c0 4 3 8 7 8 2 0 4-1 6-2z"/><path d="M14 21c1 3 3 6 5 8M50 21c-1 3-3 6-5 8"/><path d="M15 38c-4 0-7 2-9 5M16 43c-4 1-6 4-7 8M20 47c-3 2-4 5-4 9M49 38c4 0 6 2 8 5M48 43c4 1 6 4 7 8M44 47c3 2 4 5 4 9"/><path d="M27 24v-4M37 24v-4M27 18.5v0.5M37 18.5v0.5"/><path class="thin" d="M26 39c4 2 8 2 12 0M21 32c1-1 2-2 4-2M39 30c2 0 3 1 4 2"/></g>`,
    words: ['crab', 'crabs', 'crabmeat', 'crab meat', 'lobster', 'clam', 'clams', 'mussel', 'mussels', 'oyster', 'oysters', 'scallop', 'scallops', 'squid', 'calamari', 'calamares', 'octopus', 'pulpo', 'cuttlefish', 'conch', 'cockles', 'shellfish', 'seafood', 'periwinkle', 'periwinkles', 'snail', 'snails', 'cangrejo', 'jaiba', 'alimasag', 'alimango', 'pusit', 'granchio', 'caranguejo', 'kani'],
    aisle: 'seafood',
  },
  egg: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M33 16c3 5 5 11 5 17 0 10-6 17-14 17-3 0-6-1-8-3 7 0 13-7 13-16 0-6-1-12-4-17 3 0 6 0 8 2z"/><path d="M40 42c0-4 3-7 6-7s6 3 6 7z"/></g>
<g class="ink"><path d="M24 12c8 0 14 10 14 21 0 10-6 17-14 17S10 43 10 33c0-11 6-21 14-21z"/><path d="M34 44l4-4 4 4 4-5 4 5 4-4 4 4c0 8-5 14-12 14s-12-6-12-14z"/><path d="M40 41c0-4 3-6 6-6s6 2 6 6"/><path class="thin" d="M15 31c0-5 2-10 5-13M39 49c1 2 2 4 5 5"/></g>`,
    words: ['egg', 'eggs', 'egg yolk', 'egg yolks', 'egg white', 'egg whites', 'yolk', 'yolks', 'egg wash', 'beaten egg', 'boiled egg', 'boiled eggs', 'hard-boiled egg', 'hard-boiled eggs', 'duck egg', 'duck eggs', 'quail egg', 'quail eggs', 'salted egg', 'huevo', 'huevos', 'itlog', 'anda', 'uovo', 'uova', 'ovo', 'ovos', 'tamago', 'trung', 'enkulal', 'eyin'],
    aisle: 'dairy',
  },
  tofu: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M28 28l20-8v18l-20 9zM47 50l8-3v8l-8 3z"/></g>
<g class="spot2" transform="translate(1.5 1.5)"><path d="M19 19c0-1.5 1-2.5 2.5-2.5s2.5 1 2.5 2.5-1 2.5-2.5 2.5-2.5-1-2.5-2.5zM27 22.5c0-1.5 1-2.5 2.5-2.5s2.5 1 2.5 2.5-1 2.5-2.5 2.5-2.5-1-2.5-2.5zM30 16.5c0-1.5 1-2.5 2.5-2.5s2.5 1 2.5 2.5-1 2.5-2.5 2.5-2.5-1-2.5-2.5zM37 20.5c0-1.5 1-2.5 2.5-2.5s2.5 1 2.5 2.5-1 2.5-2.5 2.5-2.5-1-2.5-2.5z"/></g>
<g class="ink"><path d="M8 20c7-3 13-5 20-7 7 2 13 4 20 7 0 6 0 12 0 18-7 3-13 6-20 9-7-3-13-6-20-9 0-6 0-12 0-18z"/><path d="M8 20c7 3 13 5 20 8 7-3 13-5 20-8M28 28v19"/><path d="M39 47l8-3 8 3v8l-8 3-8-3z"/><path class="thin" d="M39 47l8 3 8-3M47 50v8"/><path class="thin" d="M13 28v9"/></g>`,
    words: ['tofu', 'firm tofu', 'silken tofu', 'fried tofu', 'tofu puffs', 'bean curd', 'beancurd', 'soy curd', 'tempeh', 'seitan', 'tokwa', 'dubu', 'dau hu', 'dau phu', 'doufu'],
    aisle: 'produce',
  },
  beans: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M10.9 22.2c-1.7-3.6 0.7-8 5.2-10.1c4.6-2.1 10.4-1.5 12.1 2.1c1.2 2.7 0.3 5.4-2.5 6.6c-1.8 0.9-3.1 0.4-4.9 1.2c-1.8 0.9-2.3 2.2-4.1 3.1c-2.7 1.2-4.5-0.2-5.8-2.9zM34.6 13.6c1.4-3.8 6.2-5.2 10.9-3.5c4.7 1.7 8.3 6.2 7 10c-1.1 2.8-3.6 4-6.5 3c-1.8-0.7-2.4-2-4.3-2.7c-1.9-0.7-3.2-0.1-5-0.8c-2.9-1-3.1-3.2-2.1-6zM22.1 34.4c-0.6-4 3-7.5 7.9-8.2c5-0.7 10.4 1.6 10.9 5.5c0.4 3-1.3 5.3-4.2 5.7c-2 0.3-3.2-0.6-5.1-0.3c-2 0.3-2.9 1.4-4.8 1.7c-3 0.4-4.3-1.4-4.7-4.4zM7.8 41.3c2.3-3.3 7.3-3.5 11.4-0.6c4.1 2.9 6.5 8.2 4.2 11.5c-1.7 2.4-4.5 2.9-7 1.2c-1.6-1.2-1.9-2.5-3.5-3.7c-1.7-1.1-3-0.9-4.7-2c-2.4-1.8-2.1-4-0.4-6.4zM37.3 53c-2-3.5 0-8.1 4.3-10.6c4.4-2.5 10.2-2.4 12.2 1.1c1.5 2.6 0.8 5.3-1.8 6.8c-1.8 1-3.1 0.7-4.9 1.7c-1.7 1-2.1 2.3-3.8 3.3c-2.6 1.5-4.5 0.3-6-2.3z"/></g>
<g class="ink"><path d="M10.9 22.2c-1.7-3.6 0.7-8 5.2-10.1c4.6-2.1 10.4-1.5 12.1 2.1c1.2 2.7 0.3 5.4-2.5 6.6c-1.8 0.9-3.1 0.4-4.9 1.2c-1.8 0.9-2.3 2.2-4.1 3.1c-2.7 1.2-4.5-0.2-5.8-2.9zM34.6 13.6c1.4-3.8 6.2-5.2 10.9-3.5c4.7 1.7 8.3 6.2 7 10c-1.1 2.8-3.6 4-6.5 3c-1.8-0.7-2.4-2-4.3-2.7c-1.9-0.7-3.2-0.1-5-0.8c-2.9-1-3.1-3.2-2.1-6zM22.1 34.4c-0.6-4 3-7.5 7.9-8.2c5-0.7 10.4 1.6 10.9 5.5c0.4 3-1.3 5.3-4.2 5.7c-2 0.3-3.2-0.6-5.1-0.3c-2 0.3-2.9 1.4-4.8 1.7c-3 0.4-4.3-1.4-4.7-4.4zM7.8 41.3c2.3-3.3 7.3-3.5 11.4-0.6c4.1 2.9 6.5 8.2 4.2 11.5c-1.7 2.4-4.5 2.9-7 1.2c-1.6-1.2-1.9-2.5-3.5-3.7c-1.7-1.1-3-0.9-4.7-2c-2.4-1.8-2.1-4-0.4-6.4zM37.3 53c-2-3.5 0-8.1 4.3-10.6c4.4-2.5 10.2-2.4 12.2 1.1c1.5 2.6 0.8 5.3-1.8 6.8c-1.8 1-3.1 0.7-4.9 1.7c-1.7 1-2.1 2.3-3.8 3.3c-2.6 1.5-4.5 0.3-6-2.3z"/><path class="thin" d="M19.2 21.1c0.5-1.3 2.3-2.2 3.7-1.7M41.3 18.7c1.2-0.6 3.1 0.1 3.7 1.3M30.4 35.8c0.8-1.2 2.8-1.5 3.9-0.6M12.9 47.9c1.4-0.2 3.1 0.9 3.3 2.3M45.5 51.2c0.4-1.4 2.1-2.4 3.5-2"/><path class="thin" d="M13.7 18.7c0.1-2.2 1.5-4 3.3-4.8M39 13.1c1.7-1.6 3.9-1.8 5.8-1.1M25.8 31.9c0.7-2.2 2.5-3.4 4.5-3.7M12.2 41.9c2-1 4.2-0.7 5.8 0.4M39.8 49.3c-0.1-2.3 1.1-4.1 2.8-5.1"/></g>`,
    words: ['beans', 'bean', 'dried beans', 'black bean', 'kidney bean', 'pinto bean', 'red bean', 'white bean', 'navy bean', 'haricot bean', 'cannellini', 'borlotti', 'butter bean', 'lima bean', 'baked beans', 'refried beans', 'black-eyed pea', 'black eyed pea', 'black-eyed bean', 'black eyed bean', 'cowpea', 'honey bean', 'oloyin', 'ewa', 'mung bean', 'adzuki', 'azuki', 'fava', 'fava bean', 'broad bean', 'soybean', 'soybeans', 'soya bean', 'gungo', 'gungo peas', 'pigeon pea', 'red peas', 'frijol', 'frijoles', 'frijoles rojos', 'habichuelas', 'feijao', 'fagioli', 'rajma', 'monggo', 'gigantes', 'ful'],
    aisle: 'pantry',
  },
  lentils: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M9 37c1 10 9 17 19 18h8c10-1 18-8 19-18z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M12 37c1-10 9-18 20-18s19 8 20 18z"/><path d="M6 55c0-2 2-3 4-3s4 1 4 3-2 3-4 3-4-1-4-3zM50 55c0-2 2-3 4-3s4 1 4 3-2 3-4 3-4-1-4-3z"/></g>
<g class="ink"><path d="M9 37c1 10 9 17 19 18h8c10-1 18-8 19-18z"/><path d="M12 36c1-9 9-17 20-17s19 8 20 17"/><path d="M26 55l-1 3h14l-1-3"/><path class="thin" d="M21 30c0-1.5 1.5-2.5 3.5-2.5s3.5 1 3.5 2.5-1.5 2.5-3.5 2.5-3.5-1-3.5-2.5zM32 26c0-1.5 1.5-2.5 3.5-2.5s3.5 1 3.5 2.5-1.5 2.5-3.5 2.5-3.5-1-3.5-2.5zM37 33c0-1.5 1.5-2.5 3.5-2.5s3.5 1 3.5 2.5-1.5 2.5-3.5 2.5-3.5-1-3.5-2.5zM27 34.5c1 1 3 1 5 0M17 34c1 0.5 2 0.5 3 0"/><path class="thin" d="M6 55c0-2 2-3 4-3s4 1 4 3-2 3-4 3-4-1-4-3zM50 55c0-2 2-3 4-3s4 1 4 3-2 3-4 3-4-1-4-3z"/><path class="thin" d="M15 43c2 4 6 7 10 8"/></g>`,
    words: ['lentils', 'lentil', 'red lentil', 'green lentil', 'brown lentil', 'puy lentil', 'dal', 'dhal', 'daal', 'masoor', 'masoor dal', 'toor', 'toor dal', 'moong dal', 'urad', 'urad dal', 'chana dal', 'arhar', 'split pea', 'yellow split pea', 'lentejas', 'lenticchie', 'lentilhas', 'misir', 'mesir', 'adas'],
    aisle: 'pantry',
  },
  chickpeas: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M11 19c0-4 3-7 6-7c1 0 2 0 3 1l3-2l-1 4c2 1 2 3 2 5c0 4-3 6-6 6c-3 0-7-3-7-7zM35 11.3c2.6-3.1 6.8-3.5 9.1-1.5c0.8 0.6 1.5 1.2 1.6 2.7l3.6 0.4l-3.3 2.4c0.9 2-0.4 3.6-1.7 5.1c-2.6 3.1-6.1 2.7-8.4 0.7c-2.3-1.9-3.5-6.8-0.9-9.8zM24.4 37.4c-2-3.5-0.9-7.6 1.7-9.1c0.9-0.5 1.8-1 3.1-0.6l1.6-3.3l1.2 4c2.2-0.1 3.2 1.6 4.2 3.3c2 3.5 0.4 6.7-2.2 8.2c-2.6 1.5-7.6 0.9-9.6-2.5zM11.8 38.3c3.9-0.7 7.4 1.7 7.9 4.7c0.2 1 0.4 1.9-0.4 3.1l2.5 2.6l-4.2-0.3c-0.6 2.2-2.6 2.5-4.5 2.9c-4 0.7-6.5-2-7-4.9c-0.5-3 1.8-7.4 5.7-8.1zM41 40.2c1-3.9 4.7-6 7.6-5.3c1 0.3 1.9 0.6 2.6 1.8l3.4-1.2l-2 3.6c1.7 1.5 1.2 3.5 0.7 5.4c-1.1 3.8-4.5 5-7.4 4.2c-2.9-0.7-6-4.7-4.9-8.5zM29.4 56.6c-3.5-2-4.6-6.1-3.1-8.7c0.5-0.9 1-1.8 2.4-2.1l-0.3-3.6l3 2.8c1.9-1.2 3.6-0.2 5.3 0.8c3.5 2 3.7 5.6 2.2 8.2c-1.5 2.6-6.1 4.6-9.5 2.6z"/></g>
<g class="ink"><path d="M11 19c0-4 3-7 6-7c1 0 2 0 3 1l3-2l-1 4c2 1 2 3 2 5c0 4-3 6-6 6c-3 0-7-3-7-7zM35 11.3c2.6-3.1 6.8-3.5 9.1-1.5c0.8 0.6 1.5 1.2 1.6 2.7l3.6 0.4l-3.3 2.4c0.9 2-0.4 3.6-1.7 5.1c-2.6 3.1-6.1 2.7-8.4 0.7c-2.3-1.9-3.5-6.8-0.9-9.8zM24.4 37.4c-2-3.5-0.9-7.6 1.7-9.1c0.9-0.5 1.8-1 3.1-0.6l1.6-3.3l1.2 4c2.2-0.1 3.2 1.6 4.2 3.3c2 3.5 0.4 6.7-2.2 8.2c-2.6 1.5-7.6 0.9-9.6-2.5zM11.8 38.3c3.9-0.7 7.4 1.7 7.9 4.7c0.2 1 0.4 1.9-0.4 3.1l2.5 2.6l-4.2-0.3c-0.6 2.2-2.6 2.5-4.5 2.9c-4 0.7-6.5-2-7-4.9c-0.5-3 1.8-7.4 5.7-8.1zM41 40.2c1-3.9 4.7-6 7.6-5.3c1 0.3 1.9 0.6 2.6 1.8l3.4-1.2l-2 3.6c1.7 1.5 1.2 3.5 0.7 5.4c-1.1 3.8-4.5 5-7.4 4.2c-2.9-0.7-6-4.7-4.9-8.5zM29.4 56.6c-3.5-2-4.6-6.1-3.1-8.7c0.5-0.9 1-1.8 2.4-2.1l-0.3-3.6l3 2.8c1.9-1.2 3.6-0.2 5.3 0.8c3.5 2 3.7 5.6 2.2 8.2c-1.5 2.6-6.1 4.6-9.5 2.6z"/><path class="thin" d="M17 15c-2 3-2 6 0 9M42.2 12.1c-3.5 1-5.4 3.3-5.8 6.9M27.6 30.9c-0.2 3.6 1.3 6.2 4.5 7.8M16.8 43.5c-3.3-1.5-6.3-0.9-8.9 1.6M47.8 37.8c-2.7 2.4-3.5 5.3-2.3 8.7M28.9 49.4c1.6 3.2 4.2 4.7 7.8 4.5"/></g>`,
    words: ['chickpeas', 'chickpea', 'chick pea', 'garbanzo', 'garbanzos', 'garbanzo bean', 'chana', 'channa', 'kabuli chana', 'kala chana', 'chole', 'bengal gram', 'hummus', 'houmous', 'ceci', 'shimbra', 'shiro', 'grao de bico', 'revithia'],
    aisle: 'pantry',
  },
  peanuts: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M13 14.8c4.4-2.4 8.9-0.3 10.8 3.3c1.4 2.6 0.6 5.3 1.5 7.1c0.9 1.7 4.5 2.1 6.4 5.6c2.3 4.5 0.2 9-4.2 11.3c-4.4 2.4-9.3 1.6-11.7-2.8c-1.9-3.5-0.2-6.7-1.1-8.5c-0.9-1.7-3.6-2.6-5-5.2c-1.9-3.6-1.2-8.5 3.3-10.8zM48.6 13.1c4.7 1.9 5.9 6.7 4.4 10.4c-1.1 2.8-3.7 3.9-4.4 5.7c-0.8 1.9 1.2 4.9-0.3 8.6c-1.8 4.6-6.7 5.9-11.3 4c-4.6-1.8-7.2-6.1-5.3-10.8c1.5-3.7 5-4.4 5.7-6.2c0.8-1.9-0.3-4.5 0.8-7.3c1.5-3.7 5.8-6.3 10.4-4.4z"/></g>
<g class="spot" transform="translate(2 2)"><path d="M25 54c0-3 3-4 6-4s5 2 5 4-3 4-6 4-5-2-5-4zM40 52c1-2 4-3 7-2s4 3 3 5-4 3-6 2-5-3-4-5z"/></g>
<g class="ink"><path d="M13 14.8c4.4-2.4 8.9-0.3 10.8 3.3c1.4 2.6 0.6 5.3 1.5 7.1c0.9 1.7 4.5 2.1 6.4 5.6c2.3 4.5 0.2 9-4.2 11.3c-4.4 2.4-9.3 1.6-11.7-2.8c-1.9-3.5-0.2-6.7-1.1-8.5c-0.9-1.7-3.6-2.6-5-5.2c-1.9-3.6-1.2-8.5 3.3-10.8zM48.6 13.1c4.7 1.9 5.9 6.7 4.4 10.4c-1.1 2.8-3.7 3.9-4.4 5.7c-0.8 1.9 1.2 4.9-0.3 8.6c-1.8 4.6-6.7 5.9-11.3 4c-4.6-1.8-7.2-6.1-5.3-10.8c1.5-3.7 5-4.4 5.7-6.2c0.8-1.9-0.3-4.5 0.8-7.3c1.5-3.7 5.8-6.3 10.4-4.4z"/><path class="thin" d="M11.4 22.4l10.7 1.1M19.7 16.8l-5.1 9.5M17 35.2l13 1M27.2 28.7l-6 12.2M41.7 16.8l6.1 8.9M51.4 19.6l-10.6 2.2M35.6 29.4l7.5 10.6M47.1 33l-13.2 3.3"/><path d="M25 54c0-3 3-4 6-4s5 2 5 4-3 4-6 4-5-2-5-4zM40 52c1-2 4-3 7-2s4 3 3 5-4 3-6 2-5-3-4-5z"/></g>`,
    words: ['peanuts', 'peanut', 'roasted peanuts', 'groundnut', 'groundnuts', 'ground nut', 'ground nuts', 'peanut butter', 'groundnut paste', 'monkey nuts', 'cacahuate', 'cacahuates', 'mani', 'nkate', 'amendoim', 'arachidi', 'dau phong', 'moongphali', 'kuli kuli'],
    aisle: 'pantry',
  },
  nuts: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M22 10c8 0 14 6 14 14s-6 15-14 15S8 32 8 24s6-14 14-14z"/><path d="M24 48c0-5 4-8 9-8s9 3 9 8-4 10-9 10-9-5-9-10z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M48 12c5 5 9 12 8 20-1 5-5 8-9 8s-8-4-8-9c0-8 4-14 9-19z"/><path d="M24 47c0-4 4-7 9-7s9 3 9 7c-6-2-12-2-18 0z"/></g>
<g class="ink"><path d="M22 10c8 0 14 6 14 14s-6 15-14 15S8 32 8 24s6-14 14-14z"/><path d="M22 10c-2 9-2 19 0 29"/><path class="thin" d="M14 17c2 2 2 5 0 7M15 29c2-1 4 0 5 2M29 17c-2 2-2 5 0 7M29 29c-2-1-4 0-5 2"/><path d="M48 12c5 5 9 12 8 20-1 5-5 8-9 8s-8-4-8-9c0-8 4-14 9-19z"/><path class="thin" d="M48 19c-1 6-1 12 0 17M43 27c0 4 0 6 1 9M53 27c0 4 0 6-1 9"/><path d="M24 48c0-5 4-8 9-8s9 3 9 8-4 10-9 10-9-5-9-10z"/><path class="thin" d="M25 46c5-2 11-2 16 0"/></g>`,
    words: ['nuts', 'nut', 'mixed nuts', 'almond', 'almonds', 'ground almonds', 'flaked almonds', 'almond meal', 'walnut', 'walnuts', 'cashew', 'cashews', 'pecan', 'pecans', 'hazelnut', 'hazelnuts', 'pistachio', 'pistachios', 'pine nut', 'pine nuts', 'pignoli', 'macadamia', 'brazil nut', 'chestnut', 'chestnuts', 'candlenut', 'tiger nut', 'tiger nuts', 'kola nut', 'ogbono', 'nuez', 'nueces', 'almendras', 'badam', 'kaju', 'kasoy', 'pili nuts', 'castanha', 'noci', 'mandorle', 'marzipan'],
    aisle: 'pantry',
  },
  sesame: {
    art: `<g class="spot3" transform="translate(2 2)"><path d="M18.5 10.6c1.5 3.9 1.5 6.2 0.3 8.9c-1.3 2.7-3.5 2.8-5.3 1.9c-1.8-0.8-3.2-2.6-2-5.3c1.3-2.7 3-4.1 7-5.5zM32.6 7.1c4.1 0.7 6.1 1.8 7.8 4.2c1.7 2.5 0.7 4.5-1 5.6c-1.6 1.2-3.8 1.5-5.5-1c-1.8-2.4-2.1-4.6-1.3-8.8zM30 33.5c-3.3 2.8-5.4 3.6-8.3 3.3c-3-0.3-3.9-2.3-3.7-4.3c0.2-2 1.4-3.9 4.4-3.7c2.9 0.3 4.9 1.5 7.6 4.7zM40.4 30.2c3.7 2.1 5.2 3.8 6 6.7c0.8 2.9-0.9 4.4-2.8 4.9c-2 0.5-4.2 0.1-4.9-2.8c-0.8-2.9-0.4-5.1 1.7-8.8zM32.1 47.4c1.7 3.8 2 6 1 8.8c-1.1 2.9-3.3 3.1-5.2 2.4c-1.8-0.6-3.4-2.3-2.3-5.1c1-2.8 2.6-4.3 6.5-6.1zM44.6 47.5c3.9-1.5 6.2-1.5 8.9-0.3c2.7 1.3 2.8 3.5 1.9 5.3c-0.8 1.8-2.6 3.2-5.3 2c-2.7-1.3-4.1-3-5.5-7z"/></g>
<g class="ink"><path class="thin" d="M18.5 10.6c1.5 3.9 1.5 6.2 0.3 8.9c-1.3 2.7-3.5 2.8-5.3 1.9c-1.8-0.8-3.2-2.6-2-5.3c1.3-2.7 3-4.1 7-5.5zM32.6 7.1c4.1 0.7 6.1 1.8 7.8 4.2c1.7 2.5 0.7 4.5-1 5.6c-1.6 1.2-3.8 1.5-5.5-1c-1.8-2.4-2.1-4.6-1.3-8.8zM30 33.5c-3.3 2.8-5.4 3.6-8.3 3.3c-3-0.3-3.9-2.3-3.7-4.3c0.2-2 1.4-3.9 4.4-3.7c2.9 0.3 4.9 1.5 7.6 4.7zM40.4 30.2c3.7 2.1 5.2 3.8 6 6.7c0.8 2.9-0.9 4.4-2.8 4.9c-2 0.5-4.2 0.1-4.9-2.8c-0.8-2.9-0.4-5.1 1.7-8.8zM32.1 47.4c1.7 3.8 2 6 1 8.8c-1.1 2.9-3.3 3.1-5.2 2.4c-1.8-0.6-3.4-2.3-2.3-5.1c1-2.8 2.6-4.3 6.5-6.1zM44.6 47.5c3.9-1.5 6.2-1.5 8.9-0.3c2.7 1.3 2.8 3.5 1.9 5.3c-0.8 1.8-2.6 3.2-5.3 2c-2.7-1.3-4.1-3-5.5-7z"/><path class="solid" d="M56.6 17.1c-0.4 4.3-1.3 6.3-3.6 8.2c-2.3 2-4.3 1.1-5.6-0.4c-1.3-1.6-1.8-3.8 0.5-5.7c2.3-1.9 4.5-2.4 8.7-2.1zM7.4 42.1c4.2-0.3 6.4 0.2 8.7 2.1c2.3 1.9 1.8 4.1 0.5 5.7c-1.3 1.5-3.3 2.4-5.6 0.4c-2.3-1.9-3.2-3.9-3.6-8.2z"/></g>`,
    words: ['sesame', 'sesame seed', 'sesame seeds', 'benne', 'beniseed', 'tahini', 'tahina', 'ajonjoli', 'gingelly', 'linga', 'goma', 'egusi', 'melon seed', 'melon seeds', 'pumpkin seed', 'pumpkin seeds', 'pepita', 'pepitas', 'alguashte', 'sunflower seed', 'sunflower seeds', 'poppy seed', 'poppy seeds', 'chia', 'chia seeds', 'flax', 'flaxseed', 'linseed', 'hemp seeds'],
    aisle: 'pantry',
  },
  rice: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M13 30c-3 6-5 14-5 21 0 4 3 7 7 7h34c4 0 7-3 7-7 0-7-2-15-5-21-12 6-26 6-38 0z"/><path d="M11 29c0-5 9-8 21-8s21 3 21 8c-13 6-29 6-42 0z"/></g>
<g class="paper"><path d="M15 28c0-3 8-5 17-5s17 2 17 5c-10 4-24 4-34 0z"/></g>
<g class="ink"><path d="M13 31c-3 6-5 13-5 20 0 4 3 7 7 7h34c4 0 7-3 7-7 0-7-2-14-5-20"/><path d="M11 29c0-5 9-8 21-8s21 3 21 8-9 8-21 8-21-3-21-8z"/><path d="M17 26c3-8 8-12 15-12s12 4 15 12"/><path d="M9 56l-4 4M55 56l4 4"/><path class="thin" d="M16 41c-1 5-1 9 1 13M39 51l5-1M41 55l4-1"/><path class="thin" d="M23 23c1-1.5 3-1.5 4 0M30 18c1-1.5 3-1.5 4 0M37 23c1-1.5 3-1.5 4 0M29 27c1-1.5 3-1.5 4 0"/></g>`,
    words: ['rice', 'white rice', 'brown rice', 'basmati', 'jasmine rice', 'long-grain rice', 'long grain rice', 'short-grain rice', 'short grain rice', 'parboiled rice', 'broken rice', 'cooked rice', 'steamed rice', 'jollof rice', 'sticky rice', 'glutinous rice', 'sushi rice', 'arborio', 'risotto rice', 'wild rice', 'ofada', 'arroz', 'bigas', 'kanin', 'malagkit', 'chawal', 'riso', 'ryzi', 'rice cake', 'rice cakes', 'tteok', 'poha'],
    aisle: 'pantry',
  },
  flour: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M17 15l3-6c9-1 18-1 26 0l2 5c-10-1-21-1-31 1zM14 46c12 2 24 2 36 0v10c-12 2-24 2-36 0z"/></g>
<g class="spot3" transform="translate(2.5 2.5)"><path d="M32 20c6 0 10 5 10 11s-4 11-10 11-10-5-10-11 4-11 10-11z"/></g>
<g class="ink"><path d="M17 15c10-2 21-2 31-1 1 14 2 28 2 42-12 2-24 2-36 0 0-14 1-27 3-41z"/><path d="M17 15l3-6c9-1 18-1 26 0l2 5"/><path class="thin" d="M14 46c12 2 24 2 36 0"/><path class="thin" d="M32 40V25M32 33c-3 0-5-2-6-5 3 0 5 2 6 5zM32 33c3 0 5-2 6-5-3 0-5 2-6 5zM32 27c-2-1-3-3-3-5 2 1 3 3 3 5zM32 27c2-1 3-3 3-5-2 1-3 3-3 5z"/></g>`,
    words: ['flour', 'all-purpose flour', 'all purpose flour', 'plain flour', 'self-raising flour', 'self-rising flour', 'bread flour', 'cake flour', 'pastry flour', 'wheat flour', 'whole wheat flour', 'wholemeal flour', 'rye flour', 'rice flour', 'glutinous rice flour', 'chickpea flour', 'gram flour', 'besan', 'almond flour', 'plantain flour', 'teff', 'teff flour', 'maida', 'atta', 'harina', 'harina de trigo', 'farina', 'farinha', 'farinha de trigo', 'arina', 'alevri', 'cornstarch', 'corn starch', 'cornflour', 'corn flour', 'starch', 'potato starch', 'tapioca starch', 'tapioca flour', 'arrowroot', 'semolina', 'semovita', 'sooji', 'rava', 'wheat', 'buckwheat', 'matzo meal', 'pancake mix'],
    aisle: 'pantry',
  },
  sugar: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M6 30c1 11 8 18 21 18s20-7 21-18z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M36 22l12-14c1-2 4-1 4 1l-12 16zM51 51l7-3v8l-7 3z"/></g>
<g class="ink"><path d="M6 30c1 11 8 18 21 18s20-7 21-18z"/><path d="M20 48l-1 5h16l-1-5"/><path d="M10 29c2-8 8-13 17-13s15 5 17 13"/><path d="M36 22l12-14c1-2 4-1 4 1L40 25"/><path d="M44 48l7-3 7 3v8l-7 3-7-3z"/><path class="thin" d="M44 48l7 3 7-3M51 51v8"/><path d="M19 25v0.5M26 21v0.5M33 26v0.5M25 27v0.5"/><path class="thin" d="M12 36c1 4 4 7 8 9"/></g>`,
    words: ['sugar', 'brown sugar', 'white sugar', 'granulated sugar', 'caster sugar', 'castor sugar', 'icing sugar', 'powdered sugar', 'confectioners sugar', 'cane sugar', 'palm sugar', 'coconut sugar', 'rock sugar', 'sugar cube', 'demerara', 'muscovado', 'turbinado', 'jaggery', 'piloncillo', 'panela', 'panocha', 'rapadura', 'dulce de atado', 'azucar', 'asukal', 'zucchero', 'acucar', 'sweetener', 'stevia'],
    aisle: 'pantry',
  },
  salt: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M20 26c0-8 5-13 12-13s12 5 12 13z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M32 39c4 0 7 3 7 7s-3 7-7 7-7-3-7-7 3-7 7-7z"/></g>
<g class="ink"><path d="M22 27c-2 9-3 18-3 27 0 2 2 4 4 4h18c2 0 4-2 4-4 0-9-1-18-3-27"/><path d="M20 26c0-8 5-13 12-13s12 5 12 13z"/><path class="thin" d="M21 33c7 2 15 2 22 0"/><path class="thin" d="M32 39c4 0 7 3 7 7s-3 7-7 7-7-3-7-7 3-7 7-7z"/><path d="M27 20v0.5M32 17.5v0.5M37 20v0.5M29.5 23v0.5M34.5 23v0.5"/><path d="M10 52v0.5M13 57v0.5M7 58v0.5M52 54v0.5M56 58v0.5M50 59v0.5"/></g>`,
    words: ['salt', 'sea salt', 'kosher salt', 'table salt', 'rock salt', 'fine salt', 'coarse salt', 'flaky salt', 'pink salt', 'himalayan salt', 'black salt', 'kala namak', 'seasoning salt', 'seasoned salt', 'garlic salt', 'celery salt', 'salt and pepper', 'pinch of salt', 'pinch salt', 'dash of salt', 'fleur de sel', 'msg', 'vetsin', 'sal', 'asin', 'namak', 'iyo', 'muoi'],
    aisle: 'spices',
  },
  pepper: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M30 6c3 0 5 2 5 5 0 2-1 3-2 4 4 1 7 4 7 8 0 3-2 5-3 8-1 2 0 4 2 7 2 4 4 8 4 13 0 3-1 5-3 7H20c-2-2-3-4-3-7 0-5 2-9 4-13 2-3 3-5 2-7-1-3-3-5-3-8 0-4 3-7 7-8-1-1-2-2-2-4 0-3 2-5 5-5z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M30 6c3 0 5 2 5 5 0 2-1 3-2 4h-6c-1-1-2-2-2-4 0-3 2-5 5-5zM17 51c8 2 18 2 26 0 0 3-1 5-3 7H20c-2-2-3-4-3-7zM23 31c5 1 9 1 14 0-1 2 0 4 1 6-5 1-11 1-16 0 1-2 2-4 1-6z"/></g>
<g class="ink"><path d="M30 6c3 0 5 2 5 5 0 2-1 3-2 4 4 1 7 4 7 8 0 3-2 5-3 8-1 2 0 4 2 7 2 4 4 8 4 13 0 3-1 5-3 7H20c-2-2-3-4-3-7 0-5 2-9 4-13 2-3 3-5 2-7-1-3-3-5-3-8 0-4 3-7 7-8-1-1-2-2-2-4 0-3 2-5 5-5z"/><path class="thin" d="M23 31c5 1 9 1 14 0M22 37c5 1 11 1 16 0M17 51c8 2 18 2 26 0M27 15c2 1 4 1 6 0"/><circle class="solid" cx="51" cy="49" r="2.5"/><circle class="solid" cx="56" cy="56" r="2.5"/><circle class="solid" cx="49" cy="57" r="2.3"/><circle class="solid" cx="55" cy="43" r="2"/></g>`,
    words: ['pepper', 'black pepper', 'white pepper', 'ground pepper', 'ground black pepper', 'cracked pepper', 'peppercorn', 'peppercorns', 'pink peppercorns', 'green peppercorns', 'sichuan pepper', 'szechuan pepper', 'sichuan peppercorn', 'sichuan peppercorns', 'long pepper', 'cubeb', 'uziza', 'uziza seeds', 'alligator pepper', 'grains of paradise', 'grains of selim', 'negro pepper', 'pimienta', 'pimienta negra', 'paminta', 'kali mirch', 'pepe nero', 'pimenta do reino'],
    aisle: 'spices',
  },
  oil: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M20 31c0-3 1-5 3-7h18c2 2 3 4 3 7v24c0 2-1 3-3 3H23c-2 0-3-1-3-3z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M27 6c3-1 7-1 10 0v5c-3 1-7 1-10 0z"/></g>
<g class="paper"><path d="M25 35c5-1 9-1 14 0v16c-5 1-9 1-14 0z"/></g>
<g class="spot3" transform="translate(1.5 1.5)"><path d="M32 37c2 3 4 5 4 8s-2 4-4 4-4-1-4-4 2-5 4-8z"/></g>
<g class="ink"><path d="M28 11v8c-5 2-8 6-8 12v24c0 2 1 3 3 3h18c2 0 3-1 3-3V31c0-6-3-10-8-12v-8"/><path d="M27 6c3-1 7-1 10 0v5c-3 1-7 1-10 0z"/><path class="thin" d="M25 35c5-1 9-1 14 0v16c-5 1-9 1-14 0z"/><path class="thin" d="M32 37c2 3 4 5 4 8s-2 4-4 4-4-1-4-4 2-5 4-8z"/><path class="thin" d="M22 25c6 1 14 1 20 0"/></g>`,
    words: ['oil', 'vegetable oil', 'cooking oil', 'frying oil', 'oil for frying', 'neutral oil', 'sunflower oil', 'canola oil', 'rapeseed oil', 'corn oil', 'peanut oil', 'groundnut oil', 'soybean oil', 'soya oil', 'palm oil', 'red palm oil', 'red oil', 'coconut oil', 'sesame oil', 'toasted sesame oil', 'mustard oil', 'avocado oil', 'grapeseed oil', 'rice bran oil', 'chili oil', 'chilli oil', 'annatto oil', 'achiote oil', 'aceite', 'mantika', 'olio', 'oleo', 'dende', 'azeite de dende', 'epo pupa', 'zomi', 'dau an'],
    aisle: 'pantry',
  },
  'olive-oil': {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M26 22c-7 4-12 11-12 20 0 9 6 16 16 16h4c10 0 16-7 16-16 0-9-5-16-12-20z"/></g>
<g class="paper"><path d="M22 34c7-1 13-1 20 0v15c-7 1-13 1-20 0z"/></g>
<g class="spot2" transform="translate(1.5 1.5)"><path d="M30 41c-3 0-5-2-5-4 3-1 5 1 5 4zM34 41c1-3 4-4 7-3-1 3-4 4-7 3z"/></g>
<g class="ink"><path d="M27 8l-5 3 4 3v8c-7 4-12 11-12 20 0 9 6 16 16 16h4c10 0 16-7 16-16 0-9-5-16-12-20v-9l1-3z"/><path d="M38 16c7-1 12 2 12 7 0 3-1 5-3 7"/><path class="thin" d="M22 34c7-1 13-1 20 0v15c-7 1-13 1-20 0z"/><path class="thin" d="M26 47c4-2 8-5 11-9M30 41c-3 0-5-2-5-4 3-1 5 1 5 4zM34 41c1-3 4-4 7-3-1 3-4 4-7 3zM26 14h12"/></g>`,
    words: ['olive oil', 'olive-oil', 'extra virgin olive oil', 'extra-virgin olive oil', 'virgin olive oil', 'light olive oil', 'evoo', 'aceite de oliva', 'olio d oliva', 'olio di oliva', 'olio extravergine', 'azeite', 'elaiolado', 'zeit zeitoun'],
    aisle: 'pantry',
  },
  butter: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M27 32l7-8h19v16l-7 8H27zM38 54l9-3 8 3-9 3z"/></g>
<g class="ink"><path d="M8 32h38v16H8z"/><path d="M8 32l7-8h38l-7 8M53 24v16l-7 8"/><path d="M34 24l-7 8 2 3-2 2 2 3-2 3 2 3"/><path class="thin" d="M13 32l7-8M19 32l7-8M38 32v16M38 32l7-8"/><path d="M38 54l9-3 8 3-9 3zM38 54v3l9 3 8-3v-3"/></g>`,
    words: ['butter', 'unsalted butter', 'salted butter', 'melted butter', 'browned butter', 'stick of butter', 'butter stick', 'ghee', 'clarified butter', 'margarine', 'shortening', 'mantequilla', 'mantikilya', 'burro', 'manteiga', 'makhan', 'niter kibbeh', 'niter kibe', 'voutiro', 'samneh', 'smen', 'beurre'],
    aisle: 'dairy',
  },
  milk: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M18 26l4-12V9h20v5l4 12z"/></g>
<g class="spot3" transform="translate(2.5 2.5)"><path d="M18 52h28v3c0 2-1 3-3 3H21c-2 0-3-1-3-3z"/></g>
<g class="ink"><path d="M18 26l4-12h20l4 12v29c0 2-1 3-3 3H21c-2 0-3-1-3-3z"/><path d="M22 14V9h20v5M18 26h28"/><path class="thin" d="M22 14l10 11 10-11M27 9v5M32 9v5M37 9v5M18 52h28"/><path class="solid" d="M18 30c5-1 10 1 11 5s-2 7-6 7c-2 0-4 0-5-1zM46 41c-5 0-9 2-9 6s4 5 9 5z"/></g>`,
    words: ['milk', 'whole milk', 'skim milk', 'full cream milk', 'buttermilk', 'evaporated milk', 'condensed milk', 'sweetened condensed milk', 'tinned milk', 'milk powder', 'powdered milk', 'dry milk', 'almond milk', 'oat milk', 'soy milk', 'soya milk', 'goat milk', 'half and half', 'half-and-half', 'leche', 'leche evaporada', 'leche condensada', 'gatas', 'leite', 'doodh'],
    aisle: 'dairy',
  },
  cream: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M17 24c-3 5-5 10-5 16 0 9 6 17 14 17h6c8 0 14-8 14-17 0-6-2-11-5-16-8 3-16 3-24 0z"/></g>
<g class="ink"><path d="M17 24c-3 5-5 10-5 16 0 9 6 17 14 17h6c8 0 14-8 14-17 0-6-2-11-5-16"/><path d="M11 17c1-4 9-6 19-6s16 2 16 6-7 8-16 8c-8 0-14-2-17-5-1-1-2-2-2-3z"/><path d="M44 28c6-2 12 1 12 7s-5 10-11 11"/><path class="thin" d="M17 18c3-2 8-3 13-3s9 1 12 3"/><path d="M12 20c-1 3-1 7 0 10 1 2 4 1 4-1 0-2-1-4-1-6"/><path class="thin" d="M17 40c0 6 3 10 7 13"/></g>`,
    words: ['cream', 'heavy cream', 'heavy whipping cream', 'double cream', 'single cream', 'whipping cream', 'whipped cream', 'fresh cream', 'thick cream', 'cooking cream', 'all-purpose cream', 'table cream', 'sour cream', 'clotted cream', 'creme fraiche', 'ice cream', 'crema', 'media crema', 'nata', 'malai', 'panna', 'creme de leite', 'kaymak', 'ashta'],
    aisle: 'dairy',
  },
  cheese: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M8 36L46 14c6 2 10 8 10 14v20L8 52z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M46 14c6 2 10 8 10 14v20l-4 1V29c0-5-3-10-8-13z"/></g>
<g class="paper"><path d="M20 42c0-2.5 2-4.5 4.5-4.5s4.5 2 4.5 4.5-2 4.5-4.5 4.5-4.5-2-4.5-4.5zM36 38c0-2 1.5-3.5 3.5-3.5s3.5 1.5 3.5 3.5-1.5 3.5-3.5 3.5-3.5-1.5-3.5-3.5zM39 46c0-1.5 1.5-3 3-3s3 1.5 3 3-1.5 3-3 3-3-1.5-3-3zM11 45c0-1.5 1-2.5 2.5-2.5s2.5 1 2.5 2.5-1 2.5-2.5 2.5-2.5-1-2.5-2.5zM36 24c0-1.5 2-2.5 4-2.5s4 1 4 2.5-2 2.5-4 2.5-4-1-4-2.5z"/></g>
<g class="ink"><path d="M8 36L46 14c6 2 10 8 10 14v20L8 52z"/><path d="M8 36l48-8"/><path class="thin" d="M20 42c0-2.5 2-4.5 4.5-4.5s4.5 2 4.5 4.5-2 4.5-4.5 4.5-4.5-2-4.5-4.5zM36 38c0-2 1.5-3.5 3.5-3.5s3.5 1.5 3.5 3.5-1.5 3.5-3.5 3.5-3.5-1.5-3.5-3.5zM39 46c0-1.5 1.5-3 3-3s3 1.5 3 3-1.5 3-3 3-3-1.5-3-3zM11 45c0-1.5 1-2.5 2.5-2.5s2.5 1 2.5 2.5-1 2.5-2.5 2.5-2.5-1-2.5-2.5zM36 24c0-1.5 2-2.5 4-2.5s4 1 4 2.5-2 2.5-4 2.5-4-1-4-2.5z"/></g>`,
    words: ['cheese', 'grated cheese', 'cheddar', 'mozzarella', 'parmesan', 'parmigiano', 'pecorino', 'feta', 'paneer', 'ricotta', 'cotija', 'halloumi', 'cream cheese', 'cottage cheese', 'goat cheese', 'blue cheese', 'swiss cheese', 'american cheese', 'gouda', 'edam', 'gruyere', 'emmental', 'brie', 'mascarpone', 'provolone', 'manchego', 'monterey jack', 'queso', 'queso fresco', 'queso duro', 'queso de bola', 'quesillo', 'oaxaca cheese', 'keso', 'kesong puti', 'formaggio', 'queijo', 'requeijao', 'tyri', 'kefalotyri', 'kasseri', 'ayib', 'wara', 'wagashi', 'jibneh', 'akkawi', 'nabulsi'],
    aisle: 'dairy',
  },
  yogurt: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M18 31c9 2 19 2 28 0l-2 15c-8 2-16 2-24 0z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M14 20c1-6 6-10 13-10-2 3-3 6-3 10z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M38 20l9-14c1-2 4-1 4 1l-8 13z"/></g>
<g class="paper"><path d="M27 38c0-3 2-5 5-5s5 2 5 5-2 5-5 5-5-2-5-5z"/></g>
<g class="ink"><path d="M16 23l4 33c0 2 2 3 4 3h16c2 0 4-1 4-3l4-33"/><path d="M14 20c12-1 24-1 36 0v3c-12 1-24 1-36 0z"/><path d="M14 20c1-6 6-10 13-10-2 3-3 6-3 10"/><path d="M38 20l9-14c1-2 4-1 4 1l-8 13"/><path class="thin" d="M18 31c9 2 19 2 28 0M20 46c8 2 16 2 24 0"/><path class="thin" d="M27 38c0-3 2-5 5-5s5 2 5 5-2 5-5 5-5-2-5-5z"/></g>`,
    words: ['yogurt', 'yoghurt', 'yoghourt', 'greek yogurt', 'greek yoghurt', 'plain yogurt', 'natural yogurt', 'curd', 'curds', 'dahi', 'labneh', 'labne', 'laban', 'kefir', 'skyr', 'lassi', 'raita', 'yogur', 'ergo', 'iogurte', 'yiaourti', 'sua chua', 'nono'],
    aisle: 'dairy',
  },
  honey: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M18 22c-4 4-6 10-6 17 0 10 6 19 16 19h8c10 0 16-9 16-19 0-7-2-13-6-17z"/><path d="M30 17L45 4l3 3-13 12z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M12 42c13 3 27 3 40 0-1 9-7 16-16 16h-8c-9 0-15-7-16-16z"/></g>
<g class="paper"><path d="M32 29l7 4v8l-7 4-7-4v-8z"/></g>
<g class="ink"><path d="M18 22c-4 4-6 10-6 17 0 10 6 19 16 19h8c10 0 16-9 16-19 0-7-2-13-6-17"/><path d="M17 17c10-1 20-1 30 0v5c-10 1-20 1-30 0z"/><path d="M33 17L46 5c1-2 4 0 3 2L37 18"/><path class="thin" d="M32 29l7 4v8l-7 4-7-4v-8z"/><path d="M40 22c0 4 2 7 1 10-1 2-3 2-4 0-1-3 0-6 0-10"/></g>`,
    words: ['honey', 'honeycomb', 'syrup', 'maple syrup', 'agave', 'agave syrup', 'golden syrup', 'corn syrup', 'simple syrup', 'date syrup', 'rice syrup', 'malt syrup', 'molasses', 'treacle', 'caramel', 'miel', 'pulot', 'miele', 'meli', 'shahad', 'asal', 'mat ong', 'silan', 'dibs', 'jocheong', 'mulyeot'],
    aisle: 'pantry',
  },
  vinegar: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M27 26c-8 2-13 8-13 15 0 8 7 13 18 13s18-5 18-13c0-7-5-13-13-15z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M29 10V5c2-1 4-1 6 0v5z"/></g>
<g class="paper"><path d="M23 34c6-1 12-1 18 0v12c-6 1-12 1-18 0z"/></g>
<g class="ink"><path d="M28 10v15c-8 2-14 8-14 16 0 8 7 13 18 13s18-5 18-13c0-8-6-14-14-16V10"/><path d="M26 10c4-1 8-1 12 0M29 10V5c2-1 4-1 6 0v5"/><path d="M24 54l-1 4h18l-1-4"/><path class="thin" d="M23 34c6-1 12-1 18 0v12c-6 1-12 1-18 0zM27 38h10M27 42h7"/></g>`,
    words: ['vinegar', 'white vinegar', 'distilled vinegar', 'apple cider vinegar', 'cider vinegar', 'rice vinegar', 'rice wine vinegar', 'red wine vinegar', 'white wine vinegar', 'sherry vinegar', 'balsamic', 'balsamic vinegar', 'malt vinegar', 'black vinegar', 'cane vinegar', 'coconut vinegar', 'palm vinegar', 'sukang', 'suka', 'vinagre', 'aceto', 'sirka', 'xidi', 'verjuice'],
    aisle: 'pantry',
  },
  'soy-sauce': {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M23 26c-2 5-5 10-7 16-2 8 0 16 6 16h20c6 0 8-8 6-16-2-6-5-11-7-16z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M23 26c-2 5-5 10-7 16-2 8 0 16 6 16h20c6 0 8-8 6-16-2-6-5-11-7-16z"/><path d="M20 12c8-2 16-2 24 0l-2 10H22z"/></g>
<g class="paper"><path d="M21 38c7-1 15-1 22 0v11c-7 1-15 1-22 0z"/></g>
<g class="ink"><path d="M24 22c-1 6-6 12-8 20-2 8 0 16 6 16h20c6 0 8-8 6-16-2-8-7-14-8-20"/><path d="M20 12c8-2 16-2 24 0l-2 10H22z"/><path d="M20 14l-4 2 5 3M44 14l4 2-5 3"/><path class="thin" d="M21 38c7-1 15-1 22 0v11c-7 1-15 1-22 0zM26 42h12M26 46h8"/></g>`,
    words: ['soy sauce', 'soy-sauce', 'soya sauce', 'soy', 'light soy', 'dark soy', 'light soy sauce', 'dark soy sauce', 'sweet soy sauce', 'shoyu', 'tamari', 'toyo', 'kecap', 'kecap manis', 'ganjang', 'jiangyou', 'salsa de soya', 'salsa de soja', 'molho de soja', 'sillao', 'nuoc tuong', 'xi dau', 'liquid aminos', 'coconut aminos', 'ponzu', 'teriyaki', 'teriyaki sauce'],
    aisle: 'pantry',
  },
  'sauce-bottle': {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M29 14v6c0 4-7 6-7 12v23c0 2 1 3 3 3h14c2 0 3-1 3-3V32c0-6-7-8-7-12v-6z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M28 6c3-1 5-1 8 0v6c-3 1-5 1-8 0z"/></g>
<g class="paper"><path d="M32 33l8 10-8 10-8-10z"/></g>
<g class="spot" transform="translate(1.5 1.5)"><path d="M32 38c2 2 3 4 3 6s-1 3-3 3-3-1-3-3 1-4 3-6z"/></g>
<g class="ink"><path d="M29 12v8c0 4-7 6-7 12v23c0 2 1 3 3 3h14c2 0 3-1 3-3V32c0-6-7-8-7-12v-8"/><path d="M28 6c3-1 5-1 8 0v6c-3 1-5 1-8 0z"/><path class="thin" d="M32 33l8 10-8 10-8-10z"/></g>`,
    words: ['sauce', 'hot sauce', 'pepper sauce', 'chili sauce', 'chilli sauce', 'sweet chili sauce', 'fish sauce', 'oyster sauce', 'hoisin', 'hoisin sauce', 'worcestershire', 'worcestershire sauce', 'ketchup', 'catsup', 'tomato ketchup', 'banana ketchup', 'sriracha', 'bbq sauce', 'barbecue sauce', 'jerk sauce', 'jerk marinade', 'marinade', 'browning', 'browning sauce', 'liquid smoke', 'salsa inglesa', 'patis', 'nuoc mam', 'nam pla', 'chamoy', 'enchilada sauce', 'adobo sauce', 'lechon sauce', 'xo sauce', 'black bean sauce', 'plum sauce', 'tonkatsu sauce', 'dressing', 'salad dressing'],
    aisle: 'pantry',
  },
  'tomato-paste': {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M14 20v30c0 4 8 6 18 6s18-2 18-6V20c0 4-8 6-18 6s-18-2-18-6z"/></g>
<g class="paper"><path d="M14 28c0 4 8 6 18 6s18-2 18-6v18c0 4-8 6-18 6s-18-2-18-6z"/></g>
<g class="spot" transform="translate(1.5 1.5)"><path d="M32 37c4 0 7 2 7 6s-3 6-7 6-7-2-7-6 3-6 7-6z"/></g>
<g class="spot2" transform="translate(1.5 1)"><path d="M32 37l-4-2 2 3zM32 37l4-2-2 3zM31 37l1-4 1 4z"/></g>
<g class="ink"><path d="M14 20c0-4 8-6 18-6s18 2 18 6-8 6-18 6-18-2-18-6z"/><path d="M14 20v30c0 4 8 6 18 6s18-2 18-6V20"/><path class="thin" d="M14 28c0 4 8 6 18 6s18-2 18-6M14 46c0 4 8 6 18 6s18-2 18-6"/><path class="thin" d="M32 37c4 0 7 2 7 6s-3 6-7 6-7-2-7-6 3-6 7-6zM32 37l-3-2M32 37l3-2M32 37v-3"/></g>`,
    words: ['tomato paste', 'tomato-paste', 'tomato puree', 'tomato sauce', 'tomato concentrate', 'tomato pulp', 'passata', 'marinara', 'canned tomato', 'canned tomatoes', 'tinned tomato', 'tinned tomatoes', 'crushed tomato', 'crushed tomatoes', 'stewed tomatoes', 'tin tomato', 'tin tomatoes', 'tomato tin', 'pasta de tomate', 'salsa de tomate', 'concentrato', 'pelati', 'extrato de tomate'],
    aisle: 'pantry',
  },
  stock: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M16 40L6 45l26 13 26-13-10-5-16 8z"/></g>
<g class="spot3" transform="translate(2.5 2.5)"><path d="M32 14l16 8v18l-16 8-16-8V22z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M32 30l16-8v18l-16 8z"/></g>
<g class="ink"><path d="M32 14l16 8v18l-16 8-16-8V22z"/><path d="M16 22l16 8 16-8M32 30v18"/><path d="M16 40L6 45l26 13 26-13-10-5"/><path class="thin" d="M32 48v10M12 42l4 4M52 42l-4 4M27 20l5 2 5-2"/></g>`,
    words: ['stock', 'broth', 'bouillon', 'stock cube', 'stock cubes', 'stock powder', 'bouillon cube', 'bouillon cubes', 'bouillon powder', 'seasoning cube', 'seasoning cubes', 'maggi', 'maggi cube', 'chicken stock', 'chicken broth', 'chicken bouillon', 'chicken cube', 'chicken cubes', 'chicken powder', 'beef stock', 'beef broth', 'beef bouillon', 'beef cube', 'vegetable stock', 'vegetable broth', 'veg stock', 'fish stock', 'fish broth', 'shrimp stock', 'shrimp cube', 'pork stock', 'pork broth', 'lamb stock', 'meat stock', 'mushroom stock', 'anchovy stock', 'anchovy broth', 'bone broth', 'dashi', 'consomme', 'consome', 'caldo', 'caldo de pollo', 'caldo de res', 'cubito', 'cubitos', 'brodo', 'kaldo', 'yuksu'],
    aisle: 'pantry',
  },
  'coconut-milk': {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M10 12v40c0 3 6 5 13 5s13-2 13-5V12c0 3-6 5-13 5s-13-2-13-5z"/></g>
<g class="paper"><path d="M10 22c0 3 6 5 13 5s13-2 13-5v20c0 3-6 5-13 5s-13-2-13-5z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M32 45c0-5 6-8 13-8s13 3 13 8c0 8-5 14-13 14s-13-6-13-14z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M32 45c0-5 6-8 13-8s13 3 13 8c0 8-5 14-13 14s-13-6-13-14z"/></g>
<g class="paper"><path d="M34 45c0-4 5-6 11-6s11 2 11 6-5 6-11 6-11-2-11-6z"/><path d="M23 30c2 3 4 5 4 8s-2 4-4 4-4-1-4-4 2-5 4-8z"/></g>
<g class="ink"><path d="M10 12c0-3 6-5 13-5s13 2 13 5-6 5-13 5-13-2-13-5z"/><path d="M10 12v40c0 3 6 5 13 5 3 0 6 0 8-1M36 12v25"/><path class="thin" d="M10 22c0 3 6 5 13 5s13-2 13-5M10 42c0 3 6 5 13 5 2 0 5 0 7-1"/><path class="thin" d="M23 30c2 3 4 5 4 8s-2 4-4 4-4-1-4-4 2-5 4-8z"/><path d="M32 45c0-5 6-8 13-8s13 3 13 8-6 8-13 8-13-3-13-8z"/><path d="M32 45c0 8 5 14 13 14s13-6 13-14"/><path class="thin" d="M38 46c2 2 4 3 7 3s5-1 7-3"/></g>`,
    words: ['coconut milk', 'coconut-milk', 'thick coconut milk', 'thin coconut milk', 'canned coconut milk', 'coconut milk powder', 'coconut cream', 'creamed coconut', 'cream of coconut', 'gata', 'kakang gata', 'santan', 'leche de coco', 'leite de coco', 'nuoc cot dua'],
    aisle: 'pantry',
  },
  noodles: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M9 10h46c2 0 3 2 3 4v35c0 2-1 4-3 4H9c-2 0-3-2-3-4V14c0-2 1-4 3-4z"/></g>
<g class="ink"><path d="M8 14c4-3 8-3 12 0s8 3 12 0 8-3 12 0 8 3 12 0M56 21c-4 3-8 3-12 0s-8-3-12 0-8 3-12 0-8-3-12 0M8 28c4-3 8-3 12 0s8 3 12 0 8-3 12 0 8 3 12 0M56 35c-4 3-8 3-12 0s-8-3-12 0-8 3-12 0-8-3-12 0M8 42c4-3 8-3 12 0s8 3 12 0 8-3 12 0 8 3 12 0M56 49c-4 3-8 3-12 0s-8-3-12 0-8 3-12 0-8-3-12 0M56 14c3 2 3 5 0 7M8 21c-3 2-3 5 0 7M56 28c3 2 3 5 0 7M8 35c-3 2-3 5 0 7M56 42c3 2 3 5 0 7"/></g>`,
    words: ['noodles', 'noodle', 'instant noodles', 'ramen', 'udon', 'soba', 'somen', 'yakisoba', 'rice noodle', 'rice noodles', 'rice vermicelli', 'rice stick', 'rice sticks', 'egg noodle', 'egg noodles', 'vermicelli', 'glass noodle', 'glass noodles', 'cellophane noodles', 'mung bean noodles', 'bean thread', 'bean threads', 'sweet potato noodles', 'dangmyeon', 'japchae', 'somyeon', 'shirataki', 'pancit', 'bihon', 'sotanghon', 'misua', 'lo mein', 'chow mein', 'pho', 'pho noodles', 'banh pho', 'ho fun', 'mien', 'sevai', 'seviyan'],
    aisle: 'pantry',
  },
  pasta: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M20 18L8 10v20l12-8 12 8V10zM40 12l12-4-6 28-12 4zM14 48c2-5 7-5 9 0 2-5 7-5 9 0 2-5 7-5 9 0 2-5 7-5 9 0l-5 5c-2 5-7 5-9 0-2 5-7 5-9 0-2 5-7 5-9 0z"/></g>
<g class="ink"><path d="M20 18L8 10v20l12-8 12 8V10z"/><path class="thin" d="M18 17v6M22 17v6"/><path d="M40 12l12-4-6 28-12 4z"/><path class="thin" d="M44 13l-6 25M48 11l-6 26"/><path d="M14 48c2-5 7-5 9 0 2-5 7-5 9 0 2-5 7-5 9 0 2-5 7-5 9 0M18 53c2 5 7 5 9 0 2 5 7 5 9 0 2 5 7 5 9 0"/><path d="M14 48l4 5M23 48l4 5M32 48l4 5M41 48l4 5M50 48l-5 5"/></g>`,
    words: ['pasta', 'fresh pasta', 'egg pasta', 'pasta shells', 'spaghetti', 'spaghettini', 'penne', 'macaroni', 'elbow macaroni', 'fusilli', 'rotini', 'farfalle', 'rigatoni', 'linguine', 'fettuccine', 'tagliatelle', 'pappardelle', 'lasagna', 'lasagne', 'lasagna sheets', 'orzo', 'ziti', 'ravioli', 'tortellini', 'gnocchi', 'angel hair', 'capellini', 'bucatini', 'orecchiette', 'conchiglie', 'ditalini', 'cannelloni', 'manicotti', 'cavatappi', 'fideo', 'fideos', 'macarrones', 'macarrao', 'espagueti', 'tallarines', 'kritharaki', 'makaronia'],
    aisle: 'pantry',
  },
  bread: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M8 40c0-12 10-22 24-22s24 10 24 22c0 5-3 8-8 8H16c-5 0-8-3-8-8z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M8 40c0-12 10-22 24-22s24 10 24 22c-5-9-13-14-24-14S13 31 8 40z"/></g>
<g class="ink"><path d="M8 40c0-12 10-22 24-22s24 10 24 22c0 5-3 8-8 8H16c-5 0-8-3-8-8z"/><path d="M19 27c3 3 4 7 4 11M30 23c3 4 4 8 4 13M41 25c3 3 4 7 4 11"/><path class="thin" d="M13 43c0 2 2 3 4 3"/></g>`,
    words: ['bread', 'white bread', 'stale bread', 'day-old bread', 'crusty bread', 'french bread', 'italian bread', 'sandwich bread', 'bread slices', 'slices of bread', 'loaf', 'baguette', 'toast', 'bun', 'buns', 'burger buns', 'hamburger buns', 'hot dog buns', 'slider buns', 'bread roll', 'bread rolls', 'dinner roll', 'dinner rolls', 'breadcrumbs', 'bread crumbs', 'panko', 'croutons', 'crouton', 'sourdough', 'brioche', 'ciabatta', 'focaccia', 'challah', 'bagel', 'english muffin', 'cornbread', 'agege bread', 'hard dough bread', 'hardo bread', 'pan de sal', 'pandesal', 'pan frances', 'pan dulce', 'bolillo', 'telera', 'banh mi', 'dabo', 'pane', 'pao', 'psomi', 'rusk', 'cracker', 'crackers', 'biscuit', 'biscuits'],
    aisle: 'bakery',
  },
  tortilla: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M8 32c0-6 11-10 24-10s24 4 24 10v8c0 6-11 10-24 10S8 46 8 40z"/></g>
<g class="spot" transform="translate(2 2)"><path d="M18 30c2-1 4-1 5 0s0 3-2 3-4-1-3-3zM30 26c2-1 4 0 4 1s-2 2-4 2-2-2 0-3zM40 32c2-1 5-1 5 1s-2 3-4 3-3-2-1-4zM27 35c1-1 3-1 4 0s0 2-2 2-3-1-2-2z"/></g>
<g class="ink"><path d="M8 32c0-6 11-10 24-10s24 4 24 10-11 10-24 10S8 38 8 32z"/><path d="M8 32v8c0 6 11 10 24 10s24-4 24-10v-8"/><path class="thin" d="M8 36c0 6 11 10 24 10s24-4 24-10"/><path d="M47 28v0.5M14 33v0.5M36 38v0.5"/></g>`,
    words: ['tortilla', 'tortillas', 'corn tortilla', 'corn tortillas', 'flour tortilla', 'flour tortillas', 'tortilla chips', 'totopos', 'taco shell', 'taco shells', 'tostada', 'tostadas', 'wrap', 'wraps', 'pita', 'pitta', 'pita bread', 'naan', 'roti', 'chapati', 'chapatti', 'paratha', 'puri', 'flatbread', 'flatbreads', 'lavash', 'markook', 'khubz', 'injera', 'arepa', 'crepe', 'crepes', 'rice paper', 'banh trang', 'lumpia wrapper', 'lumpia wrappers', 'spring roll wrapper', 'spring roll wrappers', 'wonton wrapper', 'wonton wrappers', 'dumpling wrapper', 'dumpling wrappers', 'gyoza wrappers', 'phyllo', 'phyllo dough', 'filo', 'filo pastry', 'yufka'],
    aisle: 'bakery',
  },
  cornmeal: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M14.5 23.9c-1.2-4.9 4.1-8.3 13.8-10.7c8.7-2.2 16.3-1 19.2 2.4c-1 4.4-7.1 9-15.8 11.2c-9.7 2.4-16 1.9-17.2-2.9z"/><path d="M8 58c5-1 8-6 12-12 3-5 7-9 12-9s9 4 12 9c4 6 7 11 12 12z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M15.9 21.4c-4.6-1.9-8.5-0.9-10.9 1.7c3.7 2.2 7.8 2.2 11.4 0.3zM16.9 25.3c-3.6 2-5.8 5.6-6.1 8.8c3.9-1 7.3-3.9 8.3-8.3z"/></g>
<g class="ink"><path d="M14.5 23.9c-1.2-4.9 4.1-8.3 13.8-10.7c8.7-2.2 16.3-1 19.2 2.4c-1 4.4-7.1 9-15.8 11.2c-9.7 2.4-16 1.9-17.2-2.9zM15.9 21.4c-4.6-1.9-8.5-0.9-10.9 1.7c3.7 2.2 7.8 2.2 11.4 0.3zM16.9 25.3c-3.6 2-5.8 5.6-6.1 8.8c3.9-1 7.3-3.9 8.3-8.3z"/><path class="thin" d="M20.8 16.1l2.9 11.7M27.3 13.4l3.4 13.6M34.4 12.7l2.9 11.7M40.4 12.2l2.5 9.7M16.4 23.4l30.1-7.5"/><path d="M8 58c5-1 8-6 12-12 3-5 7-9 12-9s9 4 12 9c4 6 7 11 12 12z"/><path d="M27 48v0.5M33 43v0.5M38 50v0.5M31 54v0.5M22 54v0.5M44 55v0.5"/></g>`,
    words: ['cornmeal', 'corn meal', 'yellow cornmeal', 'white cornmeal', 'masa', 'masa harina', 'corn masa', 'corn dough', 'nixtamal', 'masarepa', 'harina de maiz', 'polenta', 'grits', 'maize flour', 'maize meal', 'mealie meal', 'ogi', 'akamu', 'pap', 'tuwo', 'kenkey', 'banku', 'ugali', 'fuba'],
    aisle: 'pantry',
  },
  oats: {
    art: `<g class="spot3" transform="translate(2 2)"><path d="M18 33c3 3 3 7 0 10-3-3-3-7 0-10zM29 25c3 3 3 7 0 10-3-3-3-7 0-10zM39 20c3 3 3 7 0 10-3-3-3-7 0-10zM48 17c3 3 3 7 0 10-3-3-3-7 0-10zM55 12c3 3 3 7 0 10-3-3-3-7 0-10z"/><path d="M33 52c0-2 3-4 6-4s6 2 6 4-3 4-6 4-6-2-6-4zM44 54c0-2 3-3 6-3s6 1 6 3-3 4-6 4-6-2-6-4z"/></g>
<g class="ink"><path d="M12 59c2-16 8-30 20-40 5-4 10-6 17-7"/><path d="M18 33c3 3 3 7 0 10-3-3-3-7 0-10zM29 25c3 3 3 7 0 10-3-3-3-7 0-10zM39 20c3 3 3 7 0 10-3-3-3-7 0-10zM48 17c3 3 3 7 0 10-3-3-3-7 0-10zM55 12c3 3 3 7 0 10-3-3-3-7 0-10z"/><path class="thin" d="M24 29c-3 0-5 2-6 4M31 20c-1 1-2 3-2 5M38 15c1 2 1 3 1 5M45 13c2 1 3 2 3 4M49 12c2-1 4-1 6 0"/><path class="thin" d="M33 52c0-2 3-4 6-4s6 2 6 4-3 4-6 4-6-2-6-4zM44 54c0-2 3-3 6-3s6 1 6 3-3 4-6 4-6-2-6-4zM38 47c1-2 4-3 7-2s4 2 4 4"/></g>`,
    words: ['oats', 'oat', 'rolled oats', 'porridge oats', 'quick oats', 'instant oats', 'jumbo oats', 'steel-cut oats', 'steel cut oats', 'old-fashioned oats', 'oatmeal', 'porridge', 'granola', 'muesli', 'oat bran', 'bran', 'wheat germ', 'cereal', 'cornflakes', 'corn flakes', 'avena', 'aveia'],
    aisle: 'pantry',
  },
  'baking-powder': {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M12 26v28c0 3 6 5 14 5s14-2 14-5V26c0 3-6 5-14 5s-14-2-14-5z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M44 58c-3-1-3-7 0-13s8-10 11-9 3 7 0 13-8 10-11 9z"/></g>
<g class="paper"><path d="M26 34l8 9-8 9-8-9z"/></g>
<g class="ink"><path d="M12 26c0-3 6-5 14-5s14 2 14 5-6 5-14 5-14-2-14-5z"/><path d="M12 26v28c0 3 6 5 14 5s14-2 14-5V26"/><path d="M15 25c2-6 6-10 11-10s9 4 11 10"/><path d="M44 58c-3-1-3-7 0-13s8-10 11-9 3 7 0 13-8 10-11 9z"/><path class="thin" d="M46 54c-1-1-1-5 1-9s5-6 6-5"/><path class="thin" d="M26 34l8 9-8 9-8-9zM23 43h6"/><path d="M22 21v0.5M27 18v0.5M31 22v0.5"/></g>`,
    words: ['baking powder', 'baking-powder', 'baking soda', 'bicarbonate of soda', 'bicarbonate', 'bicarb', 'bicarb soda', 'bread soda', 'cream of tartar', 'raising agent', 'leavening', 'polvo de hornear', 'polvo para hornear', 'bicarbonato', 'lievito in polvere', 'fermento em po', 'gelatin', 'gelatine', 'agar', 'agar agar', 'pectin', 'potash', 'kaun', 'akanwu', 'lye water', 'kansui'],
    aisle: 'pantry',
  },
  yeast: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M14 20l4 2 4-3 4 3 4-3 4 3 4-3 4 3 2-2v36H14z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M14 30h28v14H14z"/></g>
<g class="paper"><path d="M28 31c3 0 6 3 6 6s-3 6-6 6-6-3-6-6 3-6 6-6z"/></g>
<g class="ink"><path d="M14 20l4 2 4-3 4 3 4-3 4 3 4-3 4 3 2-2v36H14z"/><path class="thin" d="M14 30h28M14 44h28M14 52h28"/><path class="thin" d="M28 31c3 0 6 3 6 6s-3 6-6 6-6-3-6-6 3-6 6-6z"/><path d="M48 12c0-2 2-4 4-4s4 2 4 4-2 4-4 4-4-2-4-4z"/><path class="thin" d="M40 9c0-1.5 1-3 3-3s3 1.5 3 3-1 3-3 3-3-1.5-3-3zM50 24c0-1.5 1-2.5 2.5-2.5s2.5 1 2.5 2.5-1 2.5-2.5 2.5-2.5-1-2.5-2.5z"/><path d="M49 46v0.5M53 51v0.5M48 54v0.5M54 57v0.5M50 59v0.5"/></g>`,
    words: ['yeast', 'dry yeast', 'dried yeast', 'instant yeast', 'active dry yeast', 'fresh yeast', 'bakers yeast', 'easy-bake yeast', 'fast-action yeast', 'rapid rise yeast', 'nutritional yeast', 'sourdough starter', 'levadura', 'lievito', 'fermento', 'lebadura', 'khamira', 'ersho', 'nuruk'],
    aisle: 'pantry',
  },
  vanilla: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M8 54c12-6 24-16 34-28 4-5 8-10 11-16 2 1 2 3 1 5-3 6-7 12-12 17-9 11-20 19-32 25-2 0-3-2-2-3zM17 54c12-3 23-9 32-19 3-3 5-7 7-11 2 1 2 3 1 5-2 4-5 8-8 11-9 9-19 15-31 17-2 0-2-2-1-3z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M8 54c12-6 24-16 34-28 4-5 8-10 11-16 2 1 2 3 1 5-3 6-7 12-12 17-9 11-20 19-32 25-2 0-3-2-2-3zM17 54c12-3 23-9 32-19 3-3 5-7 7-11 2 1 2 3 1 5-2 4-5 8-8 11-9 9-19 15-31 17-2 0-2-2-1-3z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M20 10c3 0 5 3 4 7 3-2 7-1 8 2s-1 6-5 6c3 2 3 6 0 8s-6 0-7-4c-1 4-4 6-7 4s-3-6 0-8c-4 0-6-3-5-6s5-4 8-2c-1-4 1-7 4-7z"/></g>
<g class="ink"><path d="M8 54c12-6 24-16 34-28 4-5 8-10 11-16 2 1 2 3 1 5-3 6-7 12-12 17-9 11-20 19-32 25-2 0-3-2-2-3z"/><path d="M17 54c12-3 23-9 32-19 3-3 5-7 7-11 2 1 2 3 1 5-2 4-5 8-8 11-9 9-19 15-31 17-2 0-2-2-1-3z"/><path d="M20 10c3 0 5 3 4 7 3-2 7-1 8 2s-1 6-5 6c3 2 3 6 0 8s-6 0-7-4c-1 4-4 6-7 4s-3-6 0-8c-4 0-6-3-5-6s5-4 8-2c-1-4 1-7 4-7z"/><path d="M20 21.5v1"/><path class="thin" d="M20 13v4M27 20l-3 1M24 30l-2-3M15 30l2-3M12 20l4 1"/></g>`,
    words: ['vanilla', 'vanilla extract', 'vanilla essence', 'vanilla bean', 'vanilla pod', 'vanilla paste', 'vanilla sugar', 'vanilla flavor', 'vanillin', 'vainilla', 'vaniglia', 'baunilha', 'extract', 'essence', 'almond extract', 'flavoring', 'flavouring', 'rose water', 'rosewater', 'orange blossom water', 'orange flower water', 'pandan extract', 'banana essence', 'kewra', 'mazaher'],
    aisle: 'spices',
  },
  chocolate: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M17 10h12.5v8H17zM32.5 10H45v8H32.5zM17 21h12.5v8H17zM32.5 21H45v8H32.5zM17 32h12.5v8H17zM32.5 32H45v8H32.5z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M17 10h12.5v8H17zM32.5 10H45v8H32.5zM17 21h12.5v8H17zM32.5 21H45v8H32.5zM17 32h12.5v8H17zM32.5 32H45v8H32.5z"/></g>
<g class="paper"><path d="M11 38l3-3 3 3 3-3 3 3 3-3 3 3 3-3 3 3 3-3 3 3 3-3 3 3 2-2v22H11z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M11 38l3-3 3 3 3-3 3 3 3-3 3 3 3-3 3 3 3-3 3 3 3-3 3 3 2-2v8H11z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M11 44h40v14H11z"/></g>
<g class="paper"><path d="M19 47h24v8H19z"/></g>
<g class="ink"><path d="M14 36V8h34v28"/><path d="M11 38l3-3 3 3 3-3 3 3 3-3 3 3 3-3 3 3 3-3 3 3 3-3 3 3 2-2v22H11z"/><path class="thin" d="M11 44h40M19 47h24v8H19zM23 51h16"/></g>`,
    words: ['chocolate', 'dark chocolate', 'milk chocolate', 'white chocolate', 'bittersweet chocolate', 'semisweet chocolate', 'baking chocolate', 'mexican chocolate', 'chocolate de mesa', 'chocolate bar', 'chocolate chips', 'chocolate chunks', 'chocolate syrup', 'chocolate sprinkles', 'sprinkles', 'hot chocolate', 'drinking chocolate', 'cocoa', 'cocoa powder', 'cocoa butter', 'cocoa nibs', 'cacao', 'cacao nibs', 'couverture', 'carob', 'tablea', 'tsokolate', 'cioccolato', 'achocolatado'],
    aisle: 'pantry',
  },
  cinnamon: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M7 43L41 9c3-2 7 0 7 4 0 1 0 2-1 3l2 1c3-2 7 0 7 4 0 1 0 2-1 3L21 58c-2 1-5 0-6-2s-1-4 0-5l-2-1c-2 1-5 0-6-2s-1-4 0-5z"/><path d="M42 58c2-1 4-4 6-6 1-2 2-3 4-3s3 1 4 3c1 2 2 4 3 6z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M22 25l17 17-3 3-17-17z"/></g>
<g class="ink"><path d="M7 43L41 9c3-2 7 0 7 4 0 1 0 2-1 3L13 50c-2 1-5 0-6-2s-1-4 0-5z"/><path d="M49 17c3-2 7 0 7 4 0 1 0 2-1 3L21 58c-2 1-5 0-6-2s-1-4 0-5"/><path class="thin" d="M10 46L44 12c2-1 3 1 2 2M18 54l34-34c2-1 3 1 2 2"/><path d="M22 25l17 17-3 3-17-17z"/><path d="M42 58c2-1 4-4 6-6 1-2 2-3 4-3s3 1 4 3c1 2 2 4 3 6z"/><path d="M50 54v0.5M54 56v0.5"/></g>`,
    words: ['cinnamon', 'cinnamon stick', 'cinnamon sticks', 'cinnamon bark', 'cinnamon powder', 'ground cinnamon', 'cassia', 'cassia bark', 'canela', 'cannella', 'dalchini', 'kanela', 'kanella', 'kirfa', 'kerefa'],
    aisle: 'spices',
  },
  nutmeg: {
    art: `<g class="spot" transform="translate(2 2)"><path d="M14.8 18.3l-3.7-7.1c-1-1.7 0.3-3.6 2.1-4.5c1.8-0.9 4-1 4.9 0.8l3.8 7z"/><path d="M52 37c3 2 4 5 4 9 0 7-4 12-10 12-2 0-4-1-5-2 6 0 10-5 10-11 0-3 0-6 1-8z"/></g>
<g class="spot3" transform="translate(2.5 2.5)"><path d="M46 34c6 0 10 5 10 12s-4 12-10 12-10-5-10-12 4-12 10-12z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M20.1 15.5l4.4-2.4c0.9-0.5 2.3 0 2.8 0.8l9.3 17.7c0.5 0.9 0.1 2.2-0.8 2.7l-4.4 2.4z"/></g>
<g class="ink"><path d="M12.2 19.7l12.3-6.6c0.9-0.5 2.3 0 2.8 0.8l9.3 17.7c0.5 0.9 0.1 2.2-0.8 2.7l-12.3 6.6c-0.9 0.5-2.3 0-2.8-0.8l-9.3-17.7c-0.5-0.9-0.1-2.2 0.8-2.7zM14.8 18.3l-3.7-7.1c-1-1.7 0.3-3.6 2.1-4.5c1.8-0.9 4-1 4.9 0.8l3.8 7M16.3 23.2l2.6-1.4M22.5 19.9l2.6-1.4M19.1 28.5l2.7-1.4M25.3 25.2l2.6-1.4M21.9 33.8l2.7-1.4M28.1 30.5l2.7-1.4"/><path d="M46 34c6 0 10 5 10 12s-4 12-10 12-10-5-10-12 4-12 10-12z"/><path class="thin" d="M40 43c2-1 3 1 5 0M47 39c2-1 3 1 5 0M41 50c2 1 3-1 5 0M48 47c2 1 3-1 5 0"/><path d="M19 50v0.5M26 53v0.5M14 55v0.5M22 58v0.5M30 58v0.5"/></g>`,
    words: ['nutmeg', 'whole nutmeg', 'ground nutmeg', 'grated nutmeg', 'mace', 'nuez moscada', 'noce moscata', 'noz moscada', 'jaiphal', 'javitri', 'ehuru', 'calabash nutmeg', 'ariwo', 'moschokarydo'],
    aisle: 'spices',
  },
  cumin: {
    art: `<g class="spot3" transform="translate(2 2)"><path d="M8.6 20.2c0.4-6.4 8.6-12.2 14.8-10.4c-0.4 6.4-8.6 12.2-14.8 10.4zM31.3 9.7c5.2-3.8 14.8-1.2 17.4 4.6c-5.2 3.8-14.8 1.2-17.4-4.6zM10.9 27.5c6.1 2.1 9.5 11.5 6.2 17c-6.1-2.1-9.5-11.5-6.2-17zM25.5 33.1c2.1-6.1 11.5-9.5 17-6.2c-2.1 6.1-11.5 9.5-17 6.2zM9 52.2c4.5-4.6 14.4-3.7 18 1.6c-4.5 4.6-14.4 3.7-18-1.6z"/><path d="M30 58c3-1 6-5 9-9 2-3 4-4 7-4s5 1 7 4c2 4 4 8 6 9z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M46 45c3 0 5 1 7 4 2 4 4 8 6 9H44c2-4 3-9 2-13z"/></g>
<g class="ink"><path class="thin" d="M8.6 20.2c0.4-6.4 8.6-12.2 14.8-10.4c-0.4 6.4-8.6 12.2-14.8 10.4zM31.3 9.7c5.2-3.8 14.8-1.2 17.4 4.6c-5.2 3.8-14.8 1.2-17.4-4.6zM10.9 27.5c6.1 2.1 9.5 11.5 6.2 17c-6.1-2.1-9.5-11.5-6.2-17zM25.5 33.1c2.1-6.1 11.5-9.5 17-6.2c-2.1 6.1-11.5 9.5-17 6.2zM9 52.2c4.5-4.6 14.4-3.7 18 1.6c-4.5 4.6-14.4 3.7-18-1.6zM11.9 17.9l8.2-5.8M35.2 10.7l9.6 2.6M12.3 31.3l3.4 9.4M29.3 31.7l9.4-3.4M13 52.6l10 0.8"/><path d="M30 58c3-1 6-5 9-9 2-3 4-4 7-4s5 1 7 4c2 4 4 8 6 9z"/><path d="M42 54v0.5M47 50v0.5M51 55v0.5"/></g>`,
    words: ['cumin', 'cumin seed', 'cumin seeds', 'ground cumin', 'black cumin', 'black seed', 'jeera', 'zeera', 'comino', 'cominos', 'cumino', 'cominho', 'kamoun', 'kammoun', 'kimion', 'caraway', 'caraway seeds', 'fennel seed', 'fennel seeds', 'ajwain', 'carom', 'nigella', 'nigella seeds', 'kalonji', 'coriander seed', 'coriander seeds', 'ground coriander', 'coriander powder', 'dhania powder', 'anise', 'aniseed', 'anise seed', 'celery seed', 'fenugreek', 'fenugreek seeds', 'methi seeds', 'abish', 'tikur azmud'],
    aisle: 'spices',
  },
  turmeric: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M8 44c-2-4 0-8 4-10 8-6 15-13 21-21 2-3 6-4 9-2s4 6 2 9c-2 4-5 7-8 11 4-1 9-1 13 0 3 1 5 4 4 7s-4 5-7 4c-5-1-10-1-15 1-6 2-11 5-16 7-3 1-6-2-7-6z"/><path d="M36 58c3-1 5-4 7-6 2-2 3-3 5-3s4 1 5 3c2 2 3 5 6 6z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M47 31c3 0 6 3 6 6s-3 6-7 5c-2-3-2-8 1-11zM9 46c7-2 13-5 19-9 5-3 10-5 16-5l-8 1c-3 1-4 5-5 10-6 2-11 5-16 7-3 1-5-1-6-4z"/></g>
<g class="ink"><path d="M8 44c-2-4 0-8 4-10 8-6 15-13 21-21 2-3 6-4 9-2s4 6 2 9c-2 4-5 7-8 11 4-1 9-1 13 0 3 1 5 4 4 7s-4 5-7 4c-5-1-10-1-15 1-6 2-11 5-16 7-3 1-6-2-7-6z"/><path class="thin" d="M17 31c2 2 4 5 4 8M24 24c2 2 5 4 6 7M31 16c2 2 5 3 8 3M47 31c-2 3-2 8-1 11"/><path d="M36 58c3-1 5-4 7-6 2-2 3-3 5-3s4 1 5 3c2 2 3 5 6 6z"/><path d="M46 55v0.5M50 53v0.5M53 56v0.5"/></g>`,
    words: ['turmeric', 'tumeric', 'ground turmeric', 'turmeric powder', 'turmeric root', 'fresh turmeric', 'yellow ginger', 'haldi', 'curcuma', 'luyang dilaw', 'kunyit', 'kurkum', 'acafrao da terra'],
    aisle: 'spices',
  },
  paprika: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M12 20c0-5 5-8 11-8s11 3 11 8c0 6-1 12-3 18-1 4-3 8-5 10-3-3-6-7-9-12-3-5-5-11-5-16z"/><path d="M28 58c4-1 6-6 9-11 2-4 5-6 8-6s5 2 7 6c2 4 3 9 6 11z"/></g>
<g class="spot2" transform="translate(2 1.5)"><path d="M16 15c3-4 11-4 14 0-2 1-4 2-7 2s-5-1-7-2z"/></g>
<g class="ink"><path d="M12 20c0-5 5-8 11-8s11 3 11 8c0 6-1 12-3 18-1 4-3 8-5 10-3-3-6-7-9-12-3-5-5-11-5-16z"/><path d="M23 12c0-3 1-5 3-7"/><path class="thin" d="M16 15c2 1 4 2 7 2s5-1 7-2M19 21c0 6 2 12 5 18M27 21c0 6-1 11-2 16"/><path d="M28 58c4-1 6-6 9-11 2-4 5-6 8-6s5 2 7 6c2 4 3 9 6 11z"/><path d="M41 52v0.5M46 47v0.5M50 53v0.5M44 56v0.5"/></g>`,
    words: ['paprika', 'paprika powder', 'smoked paprika', 'sweet paprika', 'hot paprika', 'pimenton', 'ground red pepper', 'red pepper powder', 'kashmiri chili powder', 'chili powder', 'chilli powder', 'chile powder', 'cayenne powder', 'ground dried pepper', 'dried pepper', 'dry pepper', 'aleppo', 'aleppo pepper', 'pul biber', 'espelette', 'berbere', 'mitmita', 'achiote', 'annatto', 'atsuete', 'achuete', 'colorau', 'urucum', 'sumac'],
    aisle: 'spices',
  },
  'curry-powder': {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M10 56c6-2 10-9 14-16 3-5 5-8 8-8s5 3 8 8c4 7 8 14 14 16z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M32 32c3 0 5 3 8 8 4 7 8 14 14 16H30c3-8 4-16 2-24z"/><path d="M8 12c5-1 10 1 14 5 3 3 5 7 5 11-4-1-8-3-11-6-4-3-7-6-8-10z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M56 10c-8 0-15 4-18 12 8 0 15-4 18-12z"/></g>
<g class="ink"><path d="M10 56c6-2 10-9 14-16 3-5 5-8 8-8s5 3 8 8c4 7 8 14 14 16z"/><path d="M8 12c5-1 10 1 14 5 3 3 5 7 5 11-4-1-8-3-11-6-4-3-7-6-8-10z"/><path d="M8 12c-1-2-1-4 0-6"/><path d="M56 10c-8 0-15 4-18 12 8 0 15-4 18-12z"/><path class="thin" d="M53 12c-5 2-9 5-13 9"/><path d="M27 46v0.5M33 40v0.5M38 48v0.5M30 52v0.5M22 52v0.5M44 53v0.5"/></g>`,
    words: ['curry powder', 'curry-powder', 'curry', 'curry paste', 'red curry paste', 'green curry paste', 'yellow curry paste', 'thai curry paste', 'massaman', 'curry blend', 'curry seasoning', 'curry roux', 'curry cube', 'curry block', 'madras curry', 'jamaican curry', 'garam masala', 'masala', 'tandoori masala', 'chaat masala', 'tikka masala', 'biryani masala', 'sambar powder', 'rasam powder', 'ras el hanout', 'baharat', 'seven spice', 'hawaij', 'vadouvan', 'colombo', 'bot ca ri'],
    aisle: 'spices',
  },
  cloves: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M25.8 52.8c-4.6-6.8-9.4-15.7-12.8-25.1c-1.9 0.7-4-0.7-4.7-2.6l-1-7.1l5.2 2.4l-0.5-5.7l3.3 4.7l2.4-5.1l3.8 6c0.7 1.9-0.1 4.3-1.9 5c3.4 9.4 5.4 19.3 6.2 27.5zM30.6 52c-1.4-8.2-2.2-18.2-1.5-28.2c-2-0.2-3.4-2.3-3.2-4.3l1.9-6.8l3.8 4.2l1.8-5.4l1.1 5.6l4.3-3.7l1 7.1c-0.1 2-1.8 3.9-3.8 3.8c-0.6 9.9-2.8 19.8-5.4 27.7zM37.5 53.5c1.2-8.1 3.5-18 7.3-27.2c-1.9-0.8-2.5-3.2-1.8-5l4-6l2.2 5.2l3.5-4.5l-0.7 5.7l5.2-2.3l-1.2 7.1c-0.8 1.9-2.9 3.1-4.8 2.4c-3.7 9.3-8.8 18-13.7 24.6z"/></g>
<g class="ink"><path d="M25.8 52.8c-4.6-6.8-9.4-15.7-12.8-25.1c-1.9 0.7-4-0.7-4.7-2.6l-1-7.1l5.2 2.4l-0.5-5.7l3.3 4.7l2.4-5.1l3.8 6c0.7 1.9-0.1 4.3-1.9 5c3.4 9.4 5.4 19.3 6.2 27.5zM30.6 52c-1.4-8.2-2.2-18.2-1.5-28.2c-2-0.2-3.4-2.3-3.2-4.3l1.9-6.8l3.8 4.2l1.8-5.4l1.1 5.6l4.3-3.7l1 7.1c-0.1 2-1.8 3.9-3.8 3.8c-0.6 9.9-2.8 19.8-5.4 27.7zM37.5 53.5c1.2-8.1 3.5-18 7.3-27.2c-1.9-0.8-2.5-3.2-1.8-5l4-6l2.2 5.2l3.5-4.5l-0.7 5.7l5.2-2.3l-1.2 7.1c-0.8 1.9-2.9 3.1-4.8 2.4c-3.7 9.3-8.8 18-13.7 24.6z"/><path class="thin" d="M13 27.7l6.6-2.4M29.1 23.8l6.9 0.5M44.8 26.3l6.4 2.6"/></g>`,
    words: ['cloves', 'clove', 'whole cloves', 'ground cloves', 'clavo', 'clavos', 'clavos de olor', 'laung', 'lavang', 'chiodi di garofano', 'kanafuru', 'cravo', 'qurunful', 'krinfud', 'garifalo', 'dinh huong'],
    aisle: 'spices',
  },
  'star-anise': {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M32.5 28Q28.2 16.3 35.1 6.2Q39.4 17.7 32.5 28zM35.1 29.5Q39.4 19.8 50.1 17.8Q45.6 27.7 35.1 29.5zM36 32.5Q47.7 28.2 57.8 35.1Q46.3 39.4 36 32.5zM34.5 35.1Q44.2 39.4 46.2 50.1Q36.3 45.6 34.5 35.1zM31.5 36Q35.8 47.7 28.9 57.8Q24.6 46.3 31.5 36zM28.9 34.5Q24.6 44.2 13.9 46.2Q18.4 36.3 28.9 34.5zM28 31.5Q16.3 35.8 6.2 28.9Q17.7 24.6 28 31.5zM29.5 28.9Q19.8 24.6 17.8 13.9Q27.7 18.4 29.5 28.9z"/></g>
<g class="ink"><path d="M32.5 28Q28.2 16.3 35.1 6.2Q39.4 17.7 32.5 28zM35.1 29.5Q39.4 19.8 50.1 17.8Q45.6 27.7 35.1 29.5zM36 32.5Q47.7 28.2 57.8 35.1Q46.3 39.4 36 32.5zM34.5 35.1Q44.2 39.4 46.2 50.1Q36.3 45.6 34.5 35.1zM31.5 36Q35.8 47.7 28.9 57.8Q24.6 46.3 31.5 36zM28.9 34.5Q24.6 44.2 13.9 46.2Q18.4 36.3 28.9 34.5zM28 31.5Q16.3 35.8 6.2 28.9Q17.7 24.6 28 31.5zM29.5 28.9Q19.8 24.6 17.8 13.9Q27.7 18.4 29.5 28.9z"/><path d="M33.6 19.1L33.9 16M41 24.9L43.2 23.2M44.9 33.6L48 33.9M39.1 41L40.8 43.2M30.4 44.9L30.1 48M23 39.1L20.8 40.8M19.1 30.4L16 30.1M24.9 23L23.2 20.8"/></g>`,
    words: ['star anise', 'star-anise', 'staranise', 'anise star', 'anis estrella', 'badian', 'chakra phool', 'chakri phool', 'anice stellato', 'dai hoi', 'hoa hoi', 'bajiao', 'five spice', 'five-spice', 'chinese five spice', 'five spice powder'],
    aisle: 'spices',
  },
  cardamom: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M12.4 13.4c6.3 1.2 10.8 5.5 12.8 11.3c1.4 4.9 1.1 8.5-1.6 9.9c-2.6 1.4-5.8-0.3-9-4.3c-3.7-4.8-4.8-11-2.2-16.9zM46.5 8.9c3.1 5.6 2.7 11.9-0.4 17.1c-2.8 4.2-5.8 6.3-8.6 5.1c-2.8-1.1-3.5-4.6-2.6-9.6c1.4-6 5.5-10.8 11.6-12.6zM41.9 44.3c-3.3 5.5-8.9 8.4-15 8.2c-5.1-0.3-8.4-1.9-8.8-4.8c-0.4-3 2.3-5.4 7.1-7.1c5.8-1.8 12-0.7 16.7 3.7z"/></g>
<g class="ink"><path d="M12.4 13.4c6.3 1.2 10.8 5.5 12.8 11.3c1.4 4.9 1.1 8.5-1.6 9.9c-2.6 1.4-5.8-0.3-9-4.3c-3.7-4.8-4.8-11-2.2-16.9zM46.5 8.9c3.1 5.6 2.7 11.9-0.4 17.1c-2.8 4.2-5.8 6.3-8.6 5.1c-2.8-1.1-3.5-4.6-2.6-9.6c1.4-6 5.5-10.8 11.6-12.6zM41.9 44.3c-3.3 5.5-8.9 8.4-15 8.2c-5.1-0.3-8.4-1.9-8.8-4.8c-0.4-3 2.3-5.4 7.1-7.1c5.8-1.8 12-0.7 16.7 3.7z"/><path class="thin" d="M13.8 16.1l8.9 16.7M13.9 22.8c1 4 2.9 7.5 5.7 10.6M19.2 19.9c2.8 3.1 4.7 6.6 5.7 10.6M45.4 11.7l-7.1 17.6M40.3 16.1c-2.4 3.3-3.9 7-4.5 11.1M45.9 18.3c-0.6 4.1-2.1 7.8-4.5 11.2M38.9 44.7l-18.8 2.7M32.6 42.6c-4.1-0.4-8.1 0.1-11.9 1.7M33.4 48.6c-3.8 1.5-7.8 2.1-11.9 1.6"/><path d="M12.4 13.4l-1.4-2.6M46.5 8.9l1.1-2.8M41.9 44.3l3-0.4"/><circle class="solid" cx="50" cy="42" r="2"/><circle class="solid" cx="55" cy="48" r="2"/><circle class="solid" cx="49" cy="51" r="1.8"/><circle class="solid" cx="12" cy="50" r="1.8"/></g>`,
    words: ['cardamom', 'cardamon', 'cardamom pod', 'cardamom pods', 'cardamom seeds', 'green cardamom', 'black cardamom', 'ground cardamom', 'elaichi', 'cardamomo', 'korerima', 'kardamo', 'habbahan', 'thao qua'],
    aisle: 'spices',
  },
  saffron: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M32 46c-6-4-9-10-9-16 0-4 4-8 9-10 5 2 9 6 9 10 0 6-3 12-9 16z"/><path d="M30 46c-8 0-14-5-17-12-2-6-1-12 3-17 3 1 6 3 8 6l-1 7c0 6 3 12 7 16zM34 46c8 0 14-5 17-12 2-6 1-12-3-17-3 1-6 3-8 6l1 7c0 6-3 12-7 16z"/></g>
<g class="spot" transform="translate(2 2)"><path d="M29 21c-2-5-5-9-10-12 0-2 2-3 3-2 5 3 8 8 10 13zM31 20c0-4 0-9 1-13 1-1 3-1 3 1 0 4-1 8-1 12zM35 21c1-5 4-9 8-12 1-1 3 0 3 2-4 3-7 7-8 11z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M30 56c-4-5-9-8-16-9 3 6 8 10 15 11zM34 56c4-5 9-8 16-9-3 6-8 10-15 11z"/></g>
<g class="ink"><path d="M32 46c-6-4-9-10-9-16 0-4 4-8 9-10 5 2 9 6 9 10 0 6-3 12-9 16z"/><path d="M30 46c-8 0-14-5-17-12-2-6-1-12 3-17 3 1 6 3 8 6M34 46c8 0 14-5 17-12 2-6 1-12-3-17-3 1-6 3-8 6"/><path d="M29 21c-2-5-5-9-10-12 0-2 2-3 3-2 5 3 8 8 10 13M31 20c0-4 0-9 1-13 1-1 3-1 3 1 0 4-1 8-1 12M35 21c1-5 4-9 8-12 1-1 3 0 3 2-4 3-7 7-8 11"/><path d="M32 46v12"/><path d="M30 56c-4-5-9-8-16-9 3 6 8 10 15 11M34 56c4-5 9-8 16-9-3 6-8 10-15 11"/><path class="thin" d="M32 26v14M19 24c1 6 4 12 8 17M45 24c-1 6-4 12-8 17"/></g>`,
    words: ['saffron', 'saffron threads', 'saffron strands', 'saffron powder', 'kesar', 'azafran', 'zafferano', 'zaafaran', 'krokos', 'acafrao', 'safflower', 'kasubha'],
    aisle: 'spices',
  },
  mustard: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M14 24c0-3 8-5 18-5s18 2 18 5-8 5-18 5-18-2-18-5z"/><path d="M18 28c0 5-1 9 1 12 2 2 4 1 4-2 0-3-1-6-1-9z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M14 38c12 3 24 3 36 0l-1 12c-11 3-23 3-34 0z"/></g>
<g class="spot" transform="translate(2 2)"><path d="M36 22L50 6c1-2 4-1 4 1L42 24z"/></g>
<g class="ink"><path d="M15 27c-2 8-2 17 1 25 1 4 5 6 10 6h12c5 0 9-2 10-6 3-8 3-17 1-25"/><path d="M14 24c0-3 8-5 18-5s18 2 18 5-8 5-18 5-18-2-18-5z"/><path d="M36 22L50 6c1-2 4-1 4 1L42 23"/><path d="M18 29c0 4-1 8 1 11 2 2 4 1 4-2 0-3-1-6-1-8"/><path class="thin" d="M14 38c12 3 24 3 36 0M15 50c11 3 23 3 34 0"/><path class="thin" d="M22 23c2-1 5-2 9-2"/><path d="M8 54v0.5M5 58v0.5M10 59v0.5M56 55v0.5M58 59v0.5"/></g>`,
    words: ['mustard', 'dijon', 'dijon mustard', 'yellow mustard', 'english mustard', 'hot mustard', 'brown mustard', 'honey mustard', 'wholegrain mustard', 'whole grain mustard', 'mustard seed', 'mustard seeds', 'black mustard seeds', 'mustard powder', 'dry mustard', 'ground mustard', 'mostaza', 'senape', 'mostarda', 'moutarde', 'sarson', 'senafich', 'karashi', 'gyeoja'],
    aisle: 'pantry',
  },
  jam: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M16 26c-2 2-3 5-3 8v16c0 5 3 8 8 8h22c5 0 8-3 8-8V34c0-3-1-6-3-8z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M12 22c2-8 10-12 20-12s18 4 20 12c-2 3-4 4-6 2-2 3-5 3-7 0-2 3-5 3-7 0-2 3-5 3-7 0-2 3-5 3-7 0-2 2-4 1-6-2z"/></g>
<g class="paper"><path d="M32 34c6 0 10 4 10 9s-4 9-10 9-10-4-10-9 4-9 10-9z"/></g>
<g class="spot" transform="translate(1.5 1.5)"><path d="M32 39c2-2 6-1 6 2 0 3-3 6-6 8-3-2-6-5-6-8 0-3 4-4 6-2z"/></g>
<g class="ink"><path d="M16 27c-2 2-3 4-3 7v16c0 5 3 8 8 8h22c5 0 8-3 8-8V34c0-3-1-5-3-7"/><path d="M12 22c2-8 10-12 20-12s18 4 20 12c-2 3-4 4-6 2-2 3-5 3-7 0-2 3-5 3-7 0-2 3-5 3-7 0-2 3-5 3-7 0-2 2-4 1-6-2z"/><path class="thin" d="M14 19c11-3 25-3 36 0M23 12c-1 3-1 6 0 9M32 10v11M41 12c1 3 1 6 0 9"/><path class="thin" d="M32 34c6 0 10 4 10 9s-4 9-10 9-10-4-10-9 4-9 10-9z"/></g>`,
    words: ['jam', 'jelly', 'marmalade', 'orange marmalade', 'preserves', 'fruit preserves', 'fruit spread', 'conserve', 'compote', 'strawberry jam', 'raspberry jam', 'apricot jam', 'fig jam', 'grape jelly', 'guava jam', 'guava jelly', 'guava paste', 'goiabada', 'membrillo', 'quince paste', 'redcurrant jelly', 'cranberry sauce', 'lemon curd', 'coconut jam', 'kaya', 'ube jam', 'ube halaya', 'dulce de leche', 'cajeta', 'mermelada', 'jalea', 'marmellata', 'geleia', 'murabba'],
    aisle: 'pantry',
  },
  water: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M19 24c4 2 8 0 13 0s9 2 13 0l-3 32c0 2-2 3-4 3H26c-2 0-4-1-4-3z"/><path d="M53 30c2 3 4 5 4 8s-2 4-4 4-4-1-4-4 2-5 4-8z"/></g>
<g class="paper"><path d="M24 26l7-3 3 7-7 3zM33 31l7-1 1 7-7 1z"/></g>
<g class="ink"><path d="M18 12l4 44c0 2 2 3 4 3h12c2 0 4-1 4-3l4-44z"/><path class="thin" d="M19 24c4 2 8 0 13 0s9 2 13 0"/><path class="thin" d="M24 26l7-3 3 7-7 3zM33 31l7-1 1 7-7 1z"/><path d="M53 30c2 3 4 5 4 8s-2 4-4 4-4-1-4-4 2-5 4-8z"/><path class="thin" d="M24 42l1 10"/></g>`,
    words: ['water', 'cold water', 'warm water', 'hot water', 'lukewarm water', 'boiling water', 'ice water', 'filtered water', 'tap water', 'mineral water', 'sparkling water', 'soda water', 'tonic water', 'club soda', 'seltzer', 'soda', 'ice', 'ice cube', 'ice cubes', 'crushed ice', 'agua', 'tubig', 'acqua', 'pani', 'nuoc', 'wuha'],
    aisle: 'drinks',
  },
  wine: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M17 12v6c-3 3-5 6-5 11v26c0 2 1 3 3 3h10c2 0 3-1 3-3V29c0-5-2-8-5-11v-6z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M17 5h6v7h-6zM37 29c5 1 11 1 16 0-1 8-4 13-8 13s-7-5-8-13z"/></g>
<g class="paper"><path d="M14 34h12v12H14z"/></g>
<g class="ink"><path d="M17 5v13c-3 3-5 6-5 11v26c0 2 1 3 3 3h10c2 0 3-1 3-3V29c0-5-2-8-5-11V5z"/><path class="thin" d="M17 12h6M14 34h12v12H14zM17 38h6M17 42h4"/><path d="M36 22h18c0 12-3 20-9 20s-9-8-9-20z"/><path d="M45 42v13M38 57c2-2 4-2 7-2s5 0 7 2"/><path class="thin" d="M37 29c5 1 11 1 16 0"/></g>`,
    words: ['wine', 'red wine', 'white wine', 'rose wine', 'cooking wine', 'sparkling wine', 'champagne', 'prosecco', 'rice wine', 'shaoxing', 'shaoxing wine', 'michiu', 'mirin', 'sake', 'cooking sake', 'sherry', 'dry sherry', 'port', 'marsala', 'vermouth', 'vino', 'vino tinto', 'vino blanco', 'vinho', 'krasi', 'palm wine', 'beer', 'stout', 'lager', 'ale', 'cerveza', 'rum', 'white rum', 'dark rum', 'rhum', 'brandy', 'cognac', 'bourbon', 'whiskey', 'whisky', 'vodka', 'tequila', 'mezcal', 'cachaca', 'soju', 'makgeolli', 'cheongju', 'ouzo', 'arak', 'liqueur', 'amaretto', 'anisado', 'lambanog'],
    aisle: 'drinks',
  },
  tea: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M28 28c7 2 13 2 20 0v14H28z"/><path d="M8 50c4-6 10-8 16-6-3 6-9 9-16 6zM36 56c5-5 12-6 18-2-5 5-12 6-18 2z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M28 28c7 2 13 2 20 0v14H28z"/><path d="M8 20h12v10H8z"/></g>
<g class="ink"><path d="M28 18l10-8 10 8v24H28z"/><path d="M28 18h20"/><path d="M38 10c-2-4-8-6-14-4-5 2-8 6-9 13"/><path d="M8 20h12v10H8z"/><path class="thin" d="M28 28c7 2 13 2 20 0M36 14h4"/><path d="M8 50c4-6 10-8 16-6-3 6-9 9-16 6zM36 56c5-5 12-6 18-2-5 5-12 6-18 2z"/><path class="thin" d="M10 50c4-2 8-4 12-5M38 56c5-1 9-2 14-2"/></g>`,
    words: ['tea', 'tea bag', 'tea bags', 'teabag', 'teabags', 'tea leaves', 'loose tea', 'black tea', 'green tea', 'herbal tea', 'mint tea', 'jasmine tea', 'barley tea', 'chai', 'matcha', 'chamomile', 'earl grey', 'oolong', 'rooibos', 'yerba mate', 'hibiscus', 'sorrel', 'zobo', 'bissap', 'flor de jamaica', 'tisane', 'boricha', 'hojicha', 'sencha', 'genmaicha', 'tsaa', 'shai', 'tsai', 'cerasee'],
    aisle: 'drinks',
  },
  coffee: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M13.5 12.2c5.4-2.5 10.7 1.7 13.7 8c2.9 6.3 2.7 13-2.7 15.6c-5.4 2.5-10.7-1.7-13.7-8c-2.9-6.3-2.7-13 2.7-15.6zM51.5 12.7c5.2 3 4.8 9.7 1.3 15.8c-3.5 6.1-9.1 9.8-14.3 6.8c-5.2-3-4.8-9.7-1.3-15.8c3.5-6.1 9.1-9.8 14.3-6.8zM45 44.9c0.5 5.9-5.2 9.5-12.2 10.1c-7 0.6-13.2-1.9-13.8-7.9c-0.5-5.9 5.2-9.5 12.2-10.1c7-0.6 13.2 1.9 13.8 7.9z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M13.5 12.2c5.4-2.5 10.7 1.7 13.7 8c2.9 6.3 2.7 13-2.7 15.6c-5.4 2.5-10.7-1.7-13.7-8c-2.9-6.3-2.7-13 2.7-15.6zM51.5 12.7c5.2 3 4.8 9.7 1.3 15.8c-3.5 6.1-9.1 9.8-14.3 6.8c-5.2-3-4.8-9.7-1.3-15.8c3.5-6.1 9.1-9.8 14.3-6.8zM45 44.9c0.5 5.9-5.2 9.5-12.2 10.1c-7 0.6-13.2-1.9-13.8-7.9c-0.5-5.9 5.2-9.5 12.2-10.1c7-0.6 13.2 1.9 13.8 7.9z"/></g>
<g class="paper"><path d="M13 13.5c-1.5 6.3 7 7.8 6.4 13.6c-0.2 4.5 2.9 6.4 3.8 8.2l1.8-0.8c-0.4-3.2-3-4.2-2.9-8.6c0.2-6.7-7.9-7.4-7.3-13.2zM50.1 13.1c-5.9 2.3-2.4 10.2-7.5 13c-3.7 2.5-3.5 6.1-4.5 7.8l1.8 1c2.3-2.1 1.6-4.8 5.3-7.3c5.6-3.7 1.6-10.7 6.7-13.5zM43.9 44c-5.4-3.6-9.7 3.8-15 1.3c-4.1-1.7-6.9 0.6-8.9 0.7l0.1 2c3.1 0.8 4.9-1.4 9.1 0.3c6.2 2.4 9.6-4.9 14.8-2.3z"/></g>
<g class="ink"><path d="M13.5 12.2c5.4-2.5 10.7 1.7 13.7 8c2.9 6.3 2.7 13-2.7 15.6c-5.4 2.5-10.7-1.7-13.7-8c-2.9-6.3-2.7-13 2.7-15.6zM51.5 12.7c5.2 3 4.8 9.7 1.3 15.8c-3.5 6.1-9.1 9.8-14.3 6.8c-5.2-3-4.8-9.7-1.3-15.8c3.5-6.1 9.1-9.8 14.3-6.8zM45 44.9c0.5 5.9-5.2 9.5-12.2 10.1c-7 0.6-13.2-1.9-13.8-7.9c-0.5-5.9 5.2-9.5 12.2-10.1c7-0.6 13.2 1.9 13.8 7.9z"/></g>`,
    words: ['coffee', 'coffee beans', 'ground coffee', 'instant coffee', 'coffee granules', 'coffee powder', 'brewed coffee', 'strong coffee', 'cold brew', 'espresso', 'espresso powder', 'decaf', 'mocha', 'cafe', 'kape', 'kapeng barako', 'barako', 'caffe', 'cafezinho', 'buna', 'bunna', 'ca phe', 'kafes', 'qahwa', 'kopi'],
    aisle: 'drinks',
  },
  'spice-jar': {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M20 34c8 2 16 2 24 0v20c0 2-2 4-4 4H24c-2 0-4-2-4-4z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M25 7c5-1 9-1 14 0v8H25z"/></g>
<g class="paper"><path d="M24 39c5-1 11-1 16 0v10c-5 1-11 1-16 0z"/></g>
<g class="ink"><path d="M22 15v5c-1 1-2 3-2 5v29c0 2 2 4 4 4h16c2 0 4-2 4-4V25c0-2-1-4-2-5v-5"/><path d="M21 15h22"/><path d="M25 15V7c5-1 9-1 14 0v8"/><path class="thin" d="M20 34c8 2 16 2 24 0"/><path class="thin" d="M24 39c5-1 11-1 16 0v10c-5 1-11 1-16 0zM28 43h8M28 46h5"/><path d="M25 30v0.5M29 27v0.5M33 30.5v0.5M37 27.5v0.5M40 31v0.5"/></g>`,
    words: ['spice', 'spices', 'spice mix', 'spice blend', 'mixed spice', 'seasoning', 'seasonings', 'all-purpose seasoning', 'all purpose seasoning', 'allspice', 'pimento', 'pimento berries', 'pimento seeds', 'adobo', 'adobo seasoning', 'sazon', 'sazon completa', 'zaatar', 'za atar', 'jerk seasoning', 'jerk spice', 'suya spice', 'yaji', 'pepper soup spice', 'cajun seasoning', 'creole seasoning', 'italian seasoning', 'herbes de provence', 'mixed herbs', 'dried herbs', 'bouquet garni', 'poultry seasoning', 'taco seasoning', 'steak seasoning', 'fish seasoning', 'chicken seasoning', 'meat seasoning', 'pickling spice', 'pumpkin spice', 'pumpkin pie spice', 'apple pie spice', 'locust bean', 'locust beans', 'iru', 'dawadawa', 'ogiri', 'furikake', 'togarashi', 'shichimi', 'dukkah', 'relajo', 'recado', 'mekelesha', 'tempero', 'tempero baiano'],
    aisle: 'spices',
  },
  jar: {
    art: `<g class="spot2" transform="translate(2 2)"><path d="M17 9c10-1 20-1 30 0v9c-10 1-20 1-30 0z"/></g>
<g class="spot3" transform="translate(2.5 2.5)"><path d="M44 30l10 3 3 10-9 3-6-9z"/></g>
<g class="ink"><path d="M19 18v4c-4 2-6 5-6 9v21c0 4 3 6 7 6h24c4 0 7-2 7-6V31c0-4-2-7-6-9v-4"/><path d="M17 9c10-1 20-1 30 0v9c-10 1-20 1-30 0z"/><path class="thin" d="M17 13c10-1 20-1 30 0M19 22c9 1 17 1 26 0"/><path class="thin" d="M19 32v18M24 30v8"/><path d="M44 30l10 3 3 10-9 3-6-9z"/><path class="thin" d="M45 22c0 3-1 6 0 9"/><path d="M46.5 34v0.5"/></g>`,
    words: ['jar', 'jarred', 'paste', 'pickled', 'preserved', 'gochujang', 'doenjang', 'ssamjang', 'doubanjiang', 'miso', 'miso paste', 'bean paste', 'fermented bean paste', 'chili bean paste', 'chili paste', 'chilli paste', 'pepper paste', 'red pepper paste', 'chili crisp', 'chilli crisp', 'harissa', 'sambal', 'sambal oelek', 'shito', 'tamarind', 'tamarind paste', 'tamarind pulp', 'achiote paste', 'ginger garlic paste', 'mole', 'mole paste', 'salsa', 'sofrito', 'recaito', 'chutney', 'mango chutney', 'tomato chutney', 'relish', 'achar', 'atchara', 'lime pickle', 'mango pickle', 'pickled ginger', 'pickled onions', 'pickled jalapenos', 'pickled vegetables', 'giardiniera', 'sun-dried tomatoes', 'sundried tomatoes', 'roasted red peppers', 'artichoke', 'artichoke hearts', 'ajvar', 'umeboshi', 'mayonnaise', 'mayo'],
    aisle: 'pantry',
  },
  can: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M16 36c0 3 7 5 16 5s16-2 16-5v12c0 3-7 5-16 5s-16-2-16-5z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M15.4 18.6c-0.9-3.9 5.1-8.5 12.9-10.4c7.8-1.9 15.3-0.7 16.3 3.2c0.9 3.9-5.1 8.5-12.9 10.4c-7.8 1.9-15.3 0.7-16.3-3.2z"/></g>
<g class="ink"><path d="M16 27c0-3 7-5 16-5s16 2 16 5-7 5-16 5-16-2-16-5z"/><path d="M16 27v27c0 3 7 5 16 5s16-2 16-5V27"/><path d="M15.4 18.6c-0.9-3.9 5.1-8.5 12.9-10.4c7.8-1.9 15.3-0.7 16.3 3.2c0.9 3.9-5.1 8.5-12.9 10.4c-7.8 1.9-15.3 0.7-16.3-3.2z"/><path class="thin" d="M19.3 17.7c-0.5-2 3.9-5.1 9.7-6.6c5.9-1.4 11.2-0.7 11.7 1.2"/><path class="thin" d="M16 36c0 3 7 5 16 5s16-2 16-5M16 48c0 3 7 5 16 5s16-2 16-5"/><path class="thin" d="M21 27c2-1 6-2 10-2"/></g>`,
    words: ['can', 'cans', 'tin', 'tins', 'canned', 'tinned', 'canned goods', 'canned soup', 'condensed soup', 'cream of mushroom soup', 'cream of chicken soup', 'soup', 'luncheon meat', 'canned pumpkin', 'canned pineapple'],
    aisle: 'pantry',
  },
  sack: {
    art: `<g class="spot3" transform="translate(2.5 2.5)"><path d="M20 20c-2-3-2-6 0-8 4 2 8 1 12 0s8 2 12 0c2 2 2 5 0 8-2 2-3 4-3 6 6 5 11 12 11 20 0 7-5 12-12 12H24c-7 0-12-5-12-12 0-8 5-15 11-20 0-2-1-4-3-6z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M22 21c6 2 14 2 20 0l-1 5c-6 2-12 2-18 0z"/></g>
<g class="ink"><path d="M20 20c-2-3-2-6 0-8 4 2 8 1 12 0s8 2 12 0c2 2 2 5 0 8-2 2-3 4-3 6 6 5 11 12 11 20 0 7-5 12-12 12H24c-7 0-12-5-12-12 0-8 5-15 11-20 0-2-1-4-3-6z"/><path d="M22 21c6 2 14 2 20 0M23 26c6 2 12 2 18 0"/><path class="thin" d="M30 27c-2 3-3 6-3 9M34 27c2 3 3 5 3 8"/><path class="thin" d="M26 42h12v9H26zM16 44c0 4 1 7 3 9M27 14v4M37 14v4"/></g>`,
    words: ['sack', 'bag', 'grain', 'grains', 'whole grains', 'dry goods', 'bulgur', 'bulgur wheat', 'burghul', 'burgul', 'cracked wheat', 'wheat berries', 'couscous', 'quinoa', 'millet', 'barley', 'pearl barley', 'fonio', 'acha', 'sorghum', 'guinea corn', 'freekeh', 'farro', 'spelt', 'rye', 'kasha', 'trigo', 'dried corn', 'adlai'],
    aisle: 'pantry',
  },
  pinch: {
    art: `<g class="spot" transform="translate(2.5 2.5)"><path d="M41 8l4-3 12 20-4 3z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M19 41c4-4 8-8 13-11 3 2 5 6 4 11l1 1c3 2 6 2 8-1 3-3 6-8 8-13l-12-20c-6 3-11 8-15 13-4 5-8 10-10 15-2 3-1 6 2 7 2 3 6 4 9 2 3-2 7-3 10-3z"/></g>
<g class="ink"><path d="M41 8c-6 3-11 8-15 13-4 5-8 10-10 15-2 3-1 6 2 7 2 3 6 4 9 2 3-2 7-3 10-3 3 2 6 2 8-1 3-3 6-8 8-13"/><path d="M41 8l4-3 12 20-4 3z"/><path d="M19 41c4-4 8-8 13-11 3 2 5 6 4 11"/><path class="thin" d="M20 42c2 0 4-1 5-3M40 41c0-3 1-5 3-7M44 39c0-2 1-4 3-6"/><path d="M17 49v0.5M12 53v0.5M21 54v0.5M16 58v0.5M25 59v0.5M9 59v0.5"/></g>`,
    words: ['pinch', 'a pinch', 'dash', 'smidgen'],
    aisle: 'spices',
  },
};
