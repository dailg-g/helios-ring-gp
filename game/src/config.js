export const RACE = Object.freeze({
  laps: 3, step: 1 / 60, countdown: 3, halfWidth: 10.5, bridgeWidth: 4.6,
  kartHalfWidth: 1.15, kartHalfLength: 2.05, railMargin: .35, pairMargin: .3,
  hoverFloor: .42, shadowHeight: .015, topSpeed: 21.8, spinDuration: .72,
  invulnerability: 1.8, bank: 28 * Math.PI / 180
});

export const TEAMS = [
  { name: 'VALKYR', paint: '#f4f7fa', chassis: '#18344b', stripe: '#ff5a2e', lamp: '#4dffff', map: '#ffffff' },
  { name: 'COBALT', paint: '#2e7bff', chassis: '#122552', stripe: '#ccddf4', lamp: '#30f6ff', map: '#438aff' },
  { name: 'MANTIS', paint: '#38e592', chassis: '#192933', stripe: '#bcff46', lamp: '#ffc443', map: '#38f5a5' },
  { name: 'NOVA', paint: '#a855f7', chassis: '#361867', stripe: '#ffabd9', lamp: '#85ffff', map: '#db7bff' }
];

export const ITEMS = {
  core: { name: 'OVERDRIVE CORE', color: '#ffb134' },
  pulse: { name: 'ION PULSE', color: '#dc80ff' },
  shield: { name: 'PHASE SHIELD', color: '#48edff' }
};
export const TURBO = [
  { time: 0, duration: 0, gain: 0, color: '#77b0cf' },
  { time: .46, duration: .62, gain: 5, color: '#4dffff' },
  { time: 1.18, duration: 1.04, gain: 9, color: '#ffa02e' },
  { time: 2.15, duration: 1.54, gain: 14, color: '#cf69ff' }
];
export const GRID = [
  { s: -26.9, d: 2.2 }, { s: -22.4, d: -4.68 },
  { s: -17.8, d: 1.55 }, { s: -19.8, d: 6.78 }
];
export const PODIUM = [
  { s: -10.25, d: -2.45, deck: 2.34, yaw: 24*Math.PI/180, trim: '#ffc458', inscription: '1ST' },
  { s: -7.65, d: -6.48, deck: 1.47, yaw: -.12, trim: '#b4efff', inscription: '2ND' },
  { s: -8.62, d: 1.55, deck: 1.08, yaw: .14, trim: '#ff925a', inscription: '3RD' },
  { s: -7.4, d: 5.82, deck: .14, yaw: -.08, trim: '#8ebdf8', inscription: '' }
];
export const TAU = 2 * Math.PI;
export const clamp = (x, low, high) => Math.min(high, Math.max(low, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const smoothstep = t => t * t * (3 - 2 * t);
export const wrap = (x, length) => ((x % length) + length) % length;
export const delta = (a, b, length) => wrap(a - b + length / 2, length) - length / 2;
