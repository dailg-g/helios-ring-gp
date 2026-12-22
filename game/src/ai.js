import { clamp, delta, wrap } from './config.js';
import { kartFrame } from './track.js';

export function updateAiDrivers(race) {
  const { karts, track } = race;
  return karts.map(kart => {
    if (!kart.id || kart.finished) return null;
    const s = wrap(kart.s, track.length);
    const ahead = kartFrame(track, kart, 12).curvature;
    const turn = kartFrame(track, kart).curvature;
    const chase = clamp((karts[0].s - kart.s) / 80, -1, 1);
    const nearFork = s > track.entry - 42 && s < track.entry + 22;
    const dare = (kart.lap + kart.id) % 3 === 1 || chase > .78;
    const lane = [-2, -4, 0, 4][kart.id];
    let aim = lane + clamp(180 * turn - 108 * ahead, -4, 4);
    const target = [...track.boxes, ...track.pads].find(p => {
      const gap = delta(p.s, s, track.length);
      return gap > 0 && gap < 26 && Math.abs(p.d-lane) < 3.3 && (p.width || !kart.item);
    });
    if (target) aim = target.d;
    if (nearFork) aim = dare ? 5.25 : -2;
    if (kart.shortcut) aim = .63 * Math.sin(s * .1 + kart.id);
    let traffic = false;
    for (const other of karts) {
      if (other.finished || other === kart || other.shortcut !== kart.shortcut) continue;
      const gap = delta(other.s, kart.s, track.length);
      if (gap > 0 && gap < 11 && Math.abs(other.d - kart.d) < 3.5) {
        traffic = true;
        if (!kart.shortcut) aim = other.d + (other.d > 0 ? -4 : 4);
      }
    }
    const steer = clamp((clamp(aim, -7, 7) - kart.d)*.48 - kart.side*.072, -1, 1);
    const drift = !kart.shortcut && Math.abs(turn) > .018 && kart.charge < 1.45
      && (kart.drifting || Math.abs(steer) > .28) && !kart.turbo && !nearFork;
    const use = kart.item && race.clock - kart.acquired > .65 && (
      kart.item === 'shield' ? kart.warning || race.clock - kart.acquired > 3 :
      kart.item === 'pulse' ? kart.place > 1 : Math.abs(turn) < .025);
    return { gas: true, brake: traffic && kart.shortcut, steer, drift, use,
      pace: .864 + .014*kart.id + .075*chase - Math.min(.08, Math.abs(turn)*2) };
  });
}
