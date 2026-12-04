// Marlow Bay — HEAT: every word the Harbour Patrol says. Dispatcher one-liners, Sergeant Bram's weary wisdom.
// Tokens: {car} vehicle label · {street} · {district} · {kmh} · {n}

export const DISPATCH = {
  'hijack': [
    'Harbour Patrol: caller says a stranger just "borrowed" their {car}. With them in it.',
    'Harbour Patrol: one {car} taken on {street}. Owner last seen shaking a fist.',
    'Harbour Patrol: somebody on {street} got out of their {car}. Not by choice.',
    'Harbour Patrol: a {car} has changed drivers mid-journey. Witnesses: plenty.',
  ],
  'hijack-bus': [
    'Harbour Patrol: somebody just borrowed a bus.',
    'Harbour Patrol: the number 9 is off its route. Way off.',
  ],
  'hijack-icecream': [
    'Harbour Patrol: the ice-cream truck has been taken. Repeat: this is not a drill.',
    'Harbour Patrol: suspect fleeing in a Scoop Truck. Follow the jingle.',
  ],
  'hijack-taxi': [
    'Harbour Patrol: an Okoro cab just lost its driver. Mr. Okoro has already called twice.',
  ],
  'hijack-police': [
    'Harbour Patrol: …somebody has taken car twelve. With the sergeant\'s sandwiches in it.',
    'Harbour Patrol: we appear to be missing a cruiser. Nobody tell Bram.',
  ],
  'theft': [
    'Harbour Patrol: caller reports someone trying door handles on {street}.',
    'Harbour Patrol: a {car} just left {street} without its owner.',
    'Harbour Patrol: a parked {car} is no longer parked. Eyes open.',
  ],
  'ped': [
    'Harbour Patrol: pedestrian knocked flat on {street}. They\'re up. They\'re furious.',
    'Harbour Patrol: caller says a {car} "came out of nowhere". Hat still airborne.',
    'Harbour Patrol: someone on {street} just learned to jump. Find that {car}.',
    'Harbour Patrol: one bumped citizen, one spilled coffee, one {car}.',
  ],
  'crash': [
    'Harbour Patrol: fender-bender on {street}. Somebody isn\'t stopping to swap details.',
    'Harbour Patrol: a {car} is rearranging traffic on {street}.',
    'Harbour Patrol: reports of a {car} using other cars as brakes.',
    'Harbour Patrol: loud crunch near {street}. Nobody\'s hurt, everybody\'s cross.',
  ],
  'speeding': [
    'Harbour Patrol: clocked a {car} at {kmh} on {street}. It\'s a street, not a runway.',
    'Harbour Patrol: {car} doing {kmh} past a marked cruiser. Bold.',
    'Harbour Patrol: unit reports a {car} in a real hurry on {street}.',
  ],
  'pavement': [
    'Harbour Patrol: there is a {car} on the pavement. Pavements are for feet.',
    'Harbour Patrol: unit watching a {car} mow the kerb on {street}.',
  ],
  'wrong-way': [
    'Harbour Patrol: {car} going the wrong way up {street}. Everyone else can\'t be wrong.',
    'Harbour Patrol: unit reports a {car} swimming upstream on {street}.',
  ],
  'ram': [
    'Harbour Patrol: suspect just rammed a cruiser. That\'s coming out of somebody\'s pocket.',
    'Harbour Patrol: unit hit! Unit fine! Unit very annoyed!',
    'Harbour Patrol: that was a brand-new bumper. All cars, all cars.',
  ],
  'escalate': [
    'Harbour Patrol: this one isn\'t slowing down. Send more cars.',
    'Harbour Patrol: suspect still at it in {district}. Everybody with wheels, roll.',
    'Harbour Patrol: upgrade that pursuit. And somebody put the kettle on, it\'s a long one.',
  ],
  'roadblock': [
    'Harbour Patrol: roadblock going up ahead of the suspect. Mind the cones.',
    'Harbour Patrol: blocking {street}. Nose to nose, lads, like we practised.',
  ],
  'spotted': [
    'Harbour Patrol: eyes on the suspect again!',
    'Harbour Patrol: got them — {street}!',
    'Harbour Patrol: there they are. Same {car}, same nerve.',
  ],
  'lost': [
    'Harbour Patrol: lost visual. Search the area.',
    'Harbour Patrol: suspect\'s gone quiet near {street}. Fan out.',
    'Harbour Patrol: anyone see where they went? Anyone?',
  ],
  'cooldown': [
    'Harbour Patrol: scaling it back. Keep your eyes peeled.',
    'Harbour Patrol: trail\'s going cold. One unit can stand down.',
  ],
  'swap': [
    'Harbour Patrol: still looking for the old car. Smart.',
  ],
  'clear': [
    'Harbour Patrol: all clear. Probably.',
    'Harbour Patrol: all clear. Whoever that was, they\'re somebody else\'s problem now.',
    'Harbour Patrol: suspect lost. All units back to regular loitering.',
    'Harbour Patrol: all clear. Bram says he "never liked that pursuit anyway".',
  ],
  'respray': [
    'Harbour Patrol: we\'re looking for a… what colour was it again?',
    'Harbour Patrol: suspect vehicle no longer matches the description. Or any description.',
  ],
  'generic': [
    'Harbour Patrol: caller reports "a situation" on {street}. Unit responding.',
    'Harbour Patrol: something\'s going on in {district}. Somebody take a look.',
  ],
  'hands-up': [
    'Harbour Patrol: engine off, hands where we can see them!',
    'Harbour Patrol: stay right there. Don\'t make us run.',
  ],
};

export const BRAM = [
  ['You know what I had planned today? A sandwich. Just the one sandwich.', 'Pay the desk and mind how you go.'],
  ['Thirty-one years on the Patrol and I still can\'t park a cruiser as badly as you drive one.', 'Fine\'s paid. Car\'s impounded. Try walking — it\'s good for the soul.'],
  ['My knees can\'t take another chase, so do me a favour and behave till Thursday.', 'Thursday\'s when I retire. I say that every week.'],
  ['I\'m not angry. I\'m just tired. I was tired before you got here, mind.', 'The car stays with us. The lecture\'s free.'],
  ['You again.', 'I\'ve got a form for this. I\'ve got a form for everything. Go on, off you go.'],
  ['Mama Tide says you\'re a good kid. Mama Tide also says the tide\'s a "suggestion".', 'Go on. Stay out of my rear-view mirror.'],
  ['We always catch them in the end. Mostly because they stop for chips.', 'That\'s your fine. Don\'t spend the change on petrol.'],
  ['Every time you do this, I have to do paperwork in triplicate. Triplicate!', 'One for the Patrol, one for the mayor, one for my mother. She worries.'],
  ['One day you\'ll be too quick for us. Today, as it turns out, was not that day.', 'Door\'s behind you. Use it gently.'],
  ['I had you on the Strand. Lost you by the market. Found you again by sheer bad luck — yours.', 'Lights off, sirens off, lesson learned. Probably not, but I\'m an optimist.'],
];

export const BUSTED_SUB = [
  'The {car} goes to the impound. You go home on foot.',
  'One {car}, impounded. One newcomer, lectured.',
  'Sergeant Bram would like a word. Several, actually.',
  'The Harbour Patrol always gets its {car}.',
];
export const BUSTED_SUB_FOOT = [
  'Caught on foot. Sergeant Bram didn\'t even have to jog.',
  'Collared. Politely, but collared.',
];

/** Rotating picker: never repeats a line until the others have had a turn. */
export function makePicker(rng = Math.random) {
  const bags = new Map();
  return function pick(list, key = list) {
    if (!list || !list.length) return '';
    let bag = bags.get(key);
    if (!bag || !bag.length) { bag = list.map((_, i) => i); bags.set(key, bag); }
    const i = bag.splice(Math.floor(rng() * bag.length), 1)[0];
    return list[i];
  };
}

export function fill(text, ctx = {}) {
  return String(text).replace(/\{(\w+)\}/g, (m, k) => (ctx[k] !== undefined && ctx[k] !== null && ctx[k] !== '' ? ctx[k] : FALLBACK[k] || ''));
}
const FALLBACK = { car: 'vehicle', street: 'the waterfront', district: 'the bay', kmh: 'a silly speed', n: '' };
