import { COURSES, RACE, clamp, mix, smoothstep, wrap } from './config.js';

const circuits = [
  [
    [0, 0, 0], [0, 0, 52], [-14, 2, 91], [-54, 5, 106],
    [-95, 5, 90], [-118, 4, 54], [-117, 2, 12], [-95, 2, -22],
    [-60, 3, -30], [-35, 4, -51], [-39, 10, -90], [-71, 16, -107],
    [-109, 21, -97], [-129, 24, -60], [-109, 25, -20], [-61, 23, -4],
    [3, 20, -25], [49, 16, -61], [47, 8, -106], [9, 3, -109],
    [2, 0, -69], [0, 0, -32]
  ],
  [
    [0,0,0],[0,0,78],[-18,3,148],[-68,6,161],[-194,7,123],
    [-279,6,95],[-280,5,33],[-195,3,38],[-99,2,74],[-44,1,9],
    [-256,2,-126],[-327,4,-185],[-292,6,-236],[-198,9,-214],
    [-85,13,-176],[-32,16,-223],[-87,17,-320],[-210,19,-418],
    [-197,22,-483],[-119,26,-455],[65,33,-257],[77,36,-140],
    [15,39,-98],[-112,40,-126],[-255,39,-169],[-278,36,-101],
    [-186,30,-67],[-103,17,-56],[-45,6,-83],[0,0,-66],[0,0,-32]
  ],
  [
    [0,0,0],[0,0,85],[-50,3,138],[-139,5,47],[-221,5,52],
    [-330,5,162],[-415,2,122],[-432,2,17],[-331,0,-91],[-278,0,-49],
    [-111,5,-65],[-112,14,-169],[-220,22,-116],[-230,26,-56],
    [-155,29,-5],[-86,30,29],[8,30,-3],[76,29,-68],
    [160,26,-130],[239,19,-53],[204,14,80],[127,9,116],
    [88,4,48],[112,2,-62],[27,0,-139],[0,0,-76],[0,0,-32]
  ]
];

export function buildHeliosTrack(id=0) {
  const knots=circuits[id].map(([x,y,z])=>[x*.91,y,z*.91]);
  const route = tabulateCurve(knots.length, t => closedSpline(knots, t));
  const { markers, length } = route;
  const track = {
    route, length, markers, id, ...COURSES[id], halfWidth: RACE.halfWidth, gate: 0,
    entry: markers[13] + 17, exit: markers[17] + 12,
    tunnel: [markers.at(-3) - 12, markers.at(-2) - 17],
    pads: [], boxes: [], grips:[[markers[1]+6,markers[3]-4],[markers[7],markers[8]+5],
      [markers[10]-15,markers[11]],[markers[18]-13,markers[19]]]
  };
  const fork = sampleTrackFrame(track, track.entry);
  const join = sampleTrackFrame(track, track.exit);
  const a = roadPoint(fork, 5.25, .055);
  const b = roadPoint(join, 5.25, .055);
  const c1 = add(a, fork.T, [23,54,32][id]);
  const c2 = add(b, join.T, -[25,49,34][id]);
  track.bridge = tabulateCurve(1, t => {
    const q = 1 - t;
    const p = a.map((v, i) => v*q*q*q + 3*c1[i]*q*q*t + 3*c2[i]*q*t*t + b[i]*t*t*t);
    const arch = Math.sin(Math.PI*t) ** 2;
    p[1] += [3.4,5,3][id] * arch;
    p[2] -= [12,7,21][id] * arch;
    return p;
  }, 480);
  track.bridgeRatio = (track.exit - track.entry) / track.bridge.length;
  const bounds=axis=>route.points.reduce(([lo,hi],p)=>[Math.min(lo,p[axis]),Math.max(hi,p[axis])],[Infinity,-Infinity]);
  const [west,east]=bounds(0),[south,north]=bounds(2);
  track.plan={x:(west+east)/2,z:(south+north)/2,w:east-west,h:north-south};
  const vista = markers[2] + 3;
  for (const [s, lane] of [[12, -2.4], [vista + 31, 3.2], [markers[5], 4],
    [markers[7] + 8, -4], [markers[10], 2],
    [markers[15] + 5, -2], [markers[18], 3.6], [length - 47, 0]]) {
    track.pads.push({ s, d: lane, width: 4.2, length: 8 });
  }
  const gate=sampleShortcutFrame(track,track.entry);
  const approach={...gate,p:roadPoint(gate,0,-.09,-4.5)};
  const mid=sampleTrackFrame(track,track.entry-5.2);
  track.pads.push({s:track.entry-5.2,d:dot(add(approach.p,mid.p,-1),mid.N),width:4.2,length:8,approach});
  const rows = [
    [3.4, [-5.8,2.35,7.65]], [vista+17, id===1?[-5.9,-1,6.35]:[-7.2,2.6,6.35]], [markers[5]+19], [markers[8]],
    [markers[11]+2], [track.entry+13, [-7.3,-3.8]], [markers[16]], [markers[19]+12]
  ];
  for (const [row, [s, lanes = [-5.7,0,5.7]]] of rows.entries()) {
    lanes.forEach((d,i) => {
      const color = row===0 ? [1,0,2][i] : (row+(row%2?2*i:i))%3;
      track.boxes.push({ s, d, color });
    });
  }
  return track;
}

export function onGripStrip(track,distance) {
  const s=wrap(distance,track.length);
  return track.grips.some(([a,b])=>s>=a && s<=b);
}

export function sampleTrackFrame(track, distance) {
  const s = wrap(distance, track.length);
  const m = track.markers;
  const bank = RACE.bank * (
    ramp(s, m[1] - 10, m[2] - 5, m[4], m[5] + 5)
    - .58 * ramp(s, m[8], m[9] + 8, m[11], m[12] + 8)
    - .42 * ramp(s, m[17] + 14, m[18] + 12, m[19], m[20]));
  return frenetFrame(track.route, s, bank, RACE.halfWidth);
}

export function sampleShortcutFrame(track, distance) {
  const s = clamp(wrap(distance, track.length), track.entry, track.exit);
  const bridge = frenetFrame(track.bridge, (s - track.entry) / track.bridgeRatio, 0, RACE.bridgeWidth);
  const endDistance = Math.min(s-track.entry,track.exit-s);
  const weight = smoothstep(clamp((38-endDistance)/16,0,1));
  if (weight > 0) {
    const road = sampleTrackFrame(track,s);
    const offset = dot(add(bridge.p,road.p,-1),road.B);
    bridge.p[1] += weight*(.09-offset)/road.B[1];
    const normal = unit(blend(bridge.B,road.B,weight));
    bridge.N = unit(cross(normal,bridge.T));
    bridge.T = cross(bridge.N,normal);
    bridge.B = normal;
  }
  return bridge;
}

export function kartFrame(track, kart, offset = 0) {
  if (!kart.shortcut) return sampleTrackFrame(track, kart.s + offset);
  const s = wrap(kart.s, track.length) + offset * track.bridgeRatio;
  if (s < track.entry || s > track.exit) {
    const end = clamp(s, track.entry, track.exit);
    const f = sampleTrackFrame(track, end + (s - end) / track.bridgeRatio);
    f.p = roadPoint(f, 5.25);
    return f;
  }
  return sampleShortcutFrame(track, s);
}

export function roadPoint(frame, d = 0, h = 0, forward = 0) {
  const { p, N, B, T } = frame;
  return [0, 1, 2].map(i => p[i] + N[i]*d + B[i]*h + T[i]*forward);
}

export const add = (a, b, k = 1) => [a[0]+b[0]*k, a[1]+b[1]*k, a[2]+b[2]*k];
export const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
export const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
export const unit = v => v.map(n => n / Math.hypot(...v));
export const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t));

function ramp(s, start, peak, hold, end) {
  return smoothstep(clamp(Math.min((s-start)/(peak-start), (end-s)/(end-hold)), 0, 1));
}

function closedSpline(points, t) {
  const i = Math.floor(t);
  const u = t - i;
  const at = n => points[wrap(i+n, points.length)];
  return at(0).map((b, axis) => {
    const a = at(-1)[axis], c = at(1)[axis], d = at(2)[axis];
    const spline = (a+4*b+c + u*(3*(c-a) + u*(3*(a-2*b+c) + u*(3*(b-c)+d-a)))) / 6;
    const cardinal = b + .5*u*(c-a + u*(2*a-5*b+4*c-d + u*(3*(b-c)+d-a)));
    return mix(spline, cardinal, .19);
  });
}

function tabulateCurve(segments, evaluate, steps = 96) {
  const points = [], lengths = [], markers = [];
  let length = 0;
  for (let i = 0; i <= segments * steps; i++) {
    const p = evaluate(i / steps);
    if (i) length += Math.hypot(...add(p, points[i-1], -1));
    points.push(p);
    lengths.push(length);
    if (i % steps === 0) markers.push(length);
  }
  return { points, lengths, markers, length, closed: segments > 1 };
}

function pointAt(route, distance) {
  const { points, lengths, length } = route;
  const s = route.closed ? wrap(distance, length) : clamp(distance, 0, length);
  let left = 0, right = points.length - 1;
  while (right - left > 1) {
    const mid = (left + right) >> 1;
    if (lengths[mid] <= s) left = mid;
    else right = mid;
  }
  return blend(points[left], points[right], (s-lengths[left])/(lengths[right]-lengths[left]));
}

function frenetFrame(route, s, bank, halfWidth) {
  const p = pointAt(route, s);
  const before = pointAt(route, s - 1), after = pointAt(route, s + 1);
  const T = unit(add(after, before, -1));
  const right = unit([T[2], 0, -T[0]]);
  const N = blendAxis(right, cross(T, right), bank);
  const curvature = dot(add(add(after, before), p, -2), right);
  return { p, T, N, B: cross(T, N), bank, curvature, halfWidth };
}

export function blendAxis(axis, other, angle) {
  return axis.map((x, i) => x * Math.cos(angle) + other[i] * Math.sin(angle));
}
