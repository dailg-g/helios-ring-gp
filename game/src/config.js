export const RACE = Object.freeze({
  laps: 3, step: 1 / 60, countdown: 3, halfWidth: 10.5, bridgeWidth: 4.6,
  kartHalfWidth: 1.15, kartHalfLength: 2.05, railMargin: .35, pairMargin: .3,
  hoverFloor: .42, shadowHeight: .015, topSpeed: 21.8, spinDuration: .72,
  comboLimit: 5, comboDuration: 4.5, slipGain: .16, slipDuration: 1,
  invulnerability: 1.8, bank: 28 * Math.PI / 180
});

export const INK='#3B261B', PAPER='#F3EAD8', IVORY='#FCF7EC', RED='#C84B31';
export const PINE='#1D4E47', TEAL='#2C7A70', JADE='#52A896', GOLD='#E5AE32';
export const TEAMS = [
  { name:'VALKYR', paint:IVORY, chassis:INK, stripe:RED, lamp:GOLD, map:IVORY },
  { name:'COBALT', paint:'#2563A8', chassis:PINE, stripe:IVORY, lamp:'#88e3dc', map:'#2563A8' },
  { name:'MANTIS', paint:'#359678', chassis:PINE, stripe:GOLD, lamp:IVORY, map:'#359678' },
  { name:'NOVA', paint:'#7E4A8C', chassis:'#482741', stripe:IVORY, lamp:'#fa8761', map:'#7E4A8C' }
];

export const COURSES = [
  { name:'SOLAR', tile:TEAL, rail:GOLD, stripe:RED, mapColor:TEAL, targets:[113,132,164] },
  { name:'BASALT', tile:'#B55339', rail:PINE, stripe:GOLD, mapColor:RED, targets:[300,350,450] },
  { name:'ATELIER', tile:'#CF942A', rail:INK, stripe:TEAL, mapColor:'#C68F1F', targets:[255,300,375] }
];
export const WEATHER = [
  { name:'SUNLIT', paper:PAPER, light:[-.64,.86,-.35], tint:[1,.99,.96], fog:168, sun:[.72,.7] },
  { name:'HAZE', paper:'#E4DFD3', light:[.38,.9,.4], tint:[.88,.96,1], fog:84, sun:[.31,.72] },
  { name:'DUSK', paper:'#F2D3B1', light:[.85,.39,-.3], tint:[1,.87,.74], fog:141, sun:[.22,.53] },
  { name:'ECLIPSE', paper:'#8EA4A2', light:[.84,.59,-.47], tint:[.82,.785,.75], deckShade:.13, fog:118, sun:[.681,.856] }
];
export const SURFACES = {
  TILE:{grip:1,speed:1,charge:1}, GRIP:{grip:1.22,speed:.97,charge:1.38},
  BOOST:{grip:1.07,speed:1.08,charge:1.05}
};
export const MEDALS=['GOLD','SILVER','BRONZE'];
export const SETUPS=COURSES.length*WEATHER.length*TEAMS.length;
export const TAGLINE='Drift, slipstream & combo across '+COURSES.length+' circuits';
export const FEATURES=[COURSES.length+' TRACKS',WEATHER.length+' WEATHERS',
  Object.keys(SURFACES).length+' SURFACES',MEDALS.length+' MEDALS',SETUPS+' SETUPS'].join(' · ');
export const WINDOWS=[[9,69,309,136],[326,69,309,136],[643,69,309,136],[960,69,311,136]];
export const HERO=[0,212,1280,508];

export const ITEMS = {
  core: { name: 'OVERDRIVE CORE', color:GOLD },
  pulse: { name: 'ION PULSE', color:RED },
  shield: { name: 'PHASE SHIELD', color:JADE }
};
export const TURBO = [
  { time: 0, duration: 0, gain: 0, color:IVORY },
  { time: .46, duration: .62, gain: 5, color:'#7DE5C7' },
  { time: 1.18, duration: 1.04, gain: 9, color:GOLD },
  { time: 2.15, duration: 1.54, gain: 14, color:RED }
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
