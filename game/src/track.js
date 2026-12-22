import { RACE, clamp, mix, smoothstep, wrap } from './config.js';

export function buildHeliosTrack() {
  const knots = [
    [0, 0, 0], [0, 0, 52], [-14, 2, 91], [-54, 5, 106],
    [-95, 5, 90], [-118, 4, 54], [-117, 2, 12], [-95, 2, -22],
    [-60, 3, -30], [-35, 4, -51], [-39, 10, -90], [-71, 16, -107],
    [-109, 21, -97], [-129, 24, -60], [-109, 25, -20], [-61, 23, -4],
    [3, 20, -25], [49, 16, -61], [47, 8, -106], [9, 3, -109],
    [2, 0, -69], [0, 0, -32]
  ].map(([x, y, z]) => [x * .91, y, z * .91]);
  const route = tabulateCurve(knots.length, t => closedSpline(knots, t));
  const { markers, length } = route;
  const track = {
    route, length, markers, halfWidth: RACE.halfWidth, gate: 0,
    entry: markers[13] + 17, exit: markers[17] + 12,
    tunnel: [markers[20] - 12, markers[21] - 17],
    pads: [], boxes: []
  };
  const fork = sampleTrackFrame(track, track.entry);
  const join = sampleTrackFrame(track, track.exit);
  const a = roadPoint(fork, 5.25, .055);
  const b = roadPoint(join, 5.25, .055);
  const c1 = add(a, fork.T, 23);
  const c2 = add(b, join.T, -25);
  track.bridge = tabulateCurve(1, t => {
    const q = 1 - t;
    const p = a.map((v, i) => v*q*q*q + 3*c1[i]*q*q*t + 3*c2[i]*q*t*t + b[i]*t*t*t);
    const arch = Math.sin(Math.PI*t) ** 2;
    p[1] += 3.4 * arch;
    p[2] -= 12 * arch;
    return p;
  }, 480);
  track.bridgeRatio = (track.exit - track.entry) / track.bridge.length;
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
    [3.4, [-5.8,2.35,7.65]], [vista+17, [-7.2,2.6,6.35]], [markers[5]+19], [markers[8]],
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
