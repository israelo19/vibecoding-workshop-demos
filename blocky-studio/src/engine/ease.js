// Easing functions for part tweens. Names are case-insensitive; "sine" style short names are in-out.
const c1 = 1.70158;
const c3 = c1 + 1;
const c4 = (2 * Math.PI) / 3;

function bounceOut(x) {
  const n1 = 7.5625, d1 = 2.75;
  if (x < 1 / d1) return n1 * x * x;
  if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
  if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
  return n1 * (x -= 2.625 / d1) * x + 0.984375;
}

export const EASINGS = {
  linear: (x) => x,
  sinein: (x) => 1 - Math.cos((x * Math.PI) / 2),
  sineout: (x) => Math.sin((x * Math.PI) / 2),
  sine: (x) => -(Math.cos(Math.PI * x) - 1) / 2,
  quadin: (x) => x * x,
  quadout: (x) => 1 - (1 - x) * (1 - x),
  quad: (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2),
  cubicin: (x) => x * x * x,
  cubicout: (x) => 1 - Math.pow(1 - x, 3),
  cubic: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  backin: (x) => c3 * x * x * x - c1 * x * x,
  backout: (x) => 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2),
  back: (x) => {
    const c2 = c1 * 1.525;
    return x < 0.5
      ? (Math.pow(2 * x, 2) * ((c2 + 1) * 2 * x - c2)) / 2
      : (Math.pow(2 * x - 2, 2) * ((c2 + 1) * (x * 2 - 2) + c2) + 2) / 2;
  },
  bounce: bounceOut,
  bounceout: bounceOut,
  bouncein: (x) => 1 - bounceOut(1 - x),
  elastic: (x) => (x === 0 ? 0 : x === 1 ? 1 : Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * c4) + 1),
  step: (x) => (x < 1 ? 0 : 1),
};
EASINGS.sineinout = EASINGS.sine;
EASINGS.quadinout = EASINGS.quad;
EASINGS.cubicinout = EASINGS.cubic;
EASINGS.backinout = EASINGS.back;
EASINGS.elasticout = EASINGS.elastic;
EASINGS.smooth = EASINGS.sine;
EASINGS.in = EASINGS.quadin;
EASINGS.out = EASINGS.quadout;
EASINGS.inout = EASINGS.quad;

export const EASE_NAMES = ['linear', 'sine', 'sineIn', 'sineOut', 'quad', 'quadIn', 'quadOut', 'cubic', 'cubicIn', 'cubicOut', 'back', 'backIn', 'backOut', 'bounce', 'elastic', 'step'];

export function getEase(name) {
  if (typeof name !== 'string') return EASINGS.sine;
  return EASINGS[name.toLowerCase().replace(/[^a-z]/g, '')] || EASINGS.sine;
}
