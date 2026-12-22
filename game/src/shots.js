import { GRID, RACE } from './config.js';
import { createRng } from './random.js';
import { buildHeliosTrack } from './track.js';
import { createKart, updateStandings } from './physics.js';
import { signalIonLock } from './items.js';

export function createSceneFromQuery(query, track = buildHeliosTrack()) {
  const params = new URLSearchParams(query);
  const seed = Number(params.get('seed') || 1) >>> 0;
  const shot = params.get('shot');
  const frozen = ['grid', 'drift', 'final', 'finish'].includes(shot);
  const race = {
    track, seed, rng: createRng(seed), karts: GRID.map((_, i) => createKart(i)),
    phase: 'grid', time: 0, clock: frozen ? 4.2 : 0, countdown: RACE.countdown,
    frozen, shot: frozen ? shot : null, paused: false, sounds: [], lapFlash: -9,
    pulses: [], charges: track.boxes.map(() => 0), celebration: 0
  };
  if (shot === 'drift') {
    setRunningFormation(race, 2, track.markers[2]+3, 53.628, [
      [0, 3.9, 75], [-1.14, -.6, 54.2], [-32, -5.6, 33.1], [12.8, -2.95, 60.3]
    ]);
    Object.assign(race.karts[0], { item: 'core', drifting: true, sign: -1,
      tier: 2, charge: 1.89, yaw: -.46, roll: .15, h: .79, bursts: 4 });
    race.karts[3].shield = 5.6;
    race.pulses.push({ owner:2, target:0, age:.43, s:race.karts[0].s-16.8,
      d:3.5, shortcut:false, speed:93, beep:true });
    signalIonLock(race,race.pulses[0]);
  } else if (shot === 'final') {
    setRunningFormation(race, 3, track.entry-6.3, 96.215, [
      [0, .75, 96.67], [-.84, -6.34, 32], [-2.47, -3.08, 38], [-6.03, 3.22, 35]
    ]);
    Object.assign(race.karts[0], { overdrive: 1.91, power: 3, turbo: 1.25,
      bursts: 8, yaw: .09, item: 'pulse' });
  } else if (shot === 'finish') {
    race.phase = 'finished';
    race.time = 110.732;
    race.clock = 113.032;
    race.celebration = 110.732;
    race.karts.forEach((k,i) => Object.assign(k, {
      lap: 3, s: track.length*3, finished: true, time: [110.732,112.469,114.084,116.387][i],
      best: 34.927, bursts: 9
    }));
  }
  updateStandings(race);
  return race;
}

function setRunningFormation(race, lap, s, time, formation) {
  race.phase = 'racing';
  race.clock = race.time = time;
  formation.forEach(([gap, d, speed], i) => {
    Object.assign(race.karts[i], { s: (lap-1)*race.track.length + s + gap, d, speed, lap });
  });
}
