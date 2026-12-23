import { GRID, MEDALS, PODIUM, RACE, SURFACES, TAU, TURBO, clamp, delta, smoothstep, wrap } from './config.js';
import { add, blendAxis, cross, dot, kartFrame, onGripStrip, roadPoint } from './track.js';
import { chainCombo, crossesBoostPad, updateItems, useKartItem } from './items.js';
import { updateAiDrivers } from './ai.js';

const dt = RACE.step;
const width = RACE.kartHalfWidth, length = RACE.kartHalfLength;
const pairWidth = 2*width + RACE.pairMargin, pairLength = 2*length + RACE.pairMargin;

export function slipstreamLeader({track,karts},k) {
  if (k.finished || k.spin) return null;
  // Wrapping a fractional lap can move an exact boundary by a few ulps.
  const eps=1e-9;
  let leader=null, nearest=20+eps;
  for (const other of karts) {
    if (other===k || other.finished || other.shortcut!==k.shortcut || Math.abs(other.d-k.d)>2.8+eps) continue;
    const gap=delta(other.s,k.s,track.length)/(k.shortcut?track.bridgeRatio:1);
    if (gap>=3.5-eps && gap<=nearest) {
      nearest=gap;
      leader=other;
    }
  }
  return leader;
}

function updateChains(race,k) {
  k.comboTimer=Math.max(0,k.comboTimer-dt);
  if (k.comboTimer<1e-8) k.comboTimer=k.combo=0;
  if (!slipstreamLeader(race,k)) {
    k.slip=0;
  } else if (k.slip<1) {
    k.slip=Math.min(1,k.slip+dt/RACE.slipDuration);
    if (k.slip===1) {
      k.slips++;
      chainCombo(k);
    }
  }
}

export function stepRacePhysics(race, controls) {
  if (race.frozen || race.paused || race.hub) return;
  race.clock += dt;
  if (race.phase === 'countdown') {
    const count = Math.ceil(race.countdown);
    race.countdown = Math.max(0, race.countdown-dt);
    if (Math.ceil(race.countdown) < count) race.sounds.push(race.countdown ? 'tick' : 'go');
    if (race.countdown === 0) race.phase = 'racing';
    return;
  }
  if (race.phase === 'grid' || race.karts.every(k => k.finished)) return;
  race.time += dt;
  const commands = updateAiDrivers(race);
  commands[0] = controls;
  // All four drivers sample the same pack before any position changes.
  for (const k of race.karts) if (!k.finished) updateChains(race,k);
  for (const kart of race.karts) {
    if (kart.finished) continue;
    const input = commands[kart.id];
    if (input.use) useKartItem(race, kart);
    advanceKart(race, kart, input);
    resolveTrackConstraints(race.track, kart);
  }
  separateKartPairs(race);
  for (const kart of race.karts) {
    if (kart.finished) continue;
    const completed = Math.floor(kart.s / race.track.length);
    if (completed >= kart.lap) {
      const overshoot = kart.s - kart.lap*race.track.length;
      const time = race.time - clamp(overshoot / Math.max(1, kart.speed), 0, dt);
      kart.best = Math.min(kart.best, time - kart.split);
      kart.split = time;
      if (kart.lap === RACE.laps) {
        kart.finished = true;
        kart.time = time;
        kart.speed = 0;
        kart.warning = 0;
        if (!kart.id) {
          race.phase = 'finished';
          race.celebration = race.clock;
          race.sounds.push('finish');
        }
      } else {
        kart.lap++;
        if (!kart.id) {
          race.lapFlash = race.clock;
          race.sounds.push('lap');
        }
      }
    }
  }
  updateStandings(race);
  updateItems(race, triggerSpinOnce);
}

export function resolveTrackConstraints(track, k) {
  const s = wrap(k.s, track.length);
  if (k.shortcut && s >= track.exit) {
    k.shortcut = false;
    k.d += 5.25;
  }
  if (!k.shortcut && k.previousS < track.entry && s >= track.entry && s < track.entry+3
    && Math.abs(k.d - 5.25) < 2.6 && !k.spin) {
    k.shortcut = true;
    k.d -= 5.25;
    k.side *= .55;
  }
  if (k.shortcut && (s < track.entry || Math.abs(k.d) > safeHalfWidth(k))) {
    k.shortcut = false;
    k.d = 5.25;
    k.side = 0;
    k.speed *= .48;
    k.tow = 1;
    k.overdrive = k.turbo = 0;
  }
  k.bend = kartFrame(track,k).curvature;
  const limit = safeHalfWidth(k);
  if (Math.abs(k.d) > limit) {
    k.d = Math.sign(k.d)*limit;
    if (k.side*k.d > 0) {
      k.side *= -.38;
      k.spark = .25;
      k.speed *= .987;
    }
  }
  const wave = Math.sin(k.s*1.4 + k.id*1.31);
  k.h = Math.max(RACE.hoverFloor, .625 + .036*wave + width*Math.abs(Math.sin(k.roll)));
  fitHoverEnvelope(track,k);
}

function fitHoverEnvelope(track,k) {
  const base=kartFrame(track,k);
  const pose=kartPose(track,k);
  const s=wrap(k.s,track.length);
  const junction=Math.min(Math.abs(s-track.entry),Math.abs(s-track.exit))<25;
  const floor=junction ? .69 : .485;
  let minimum=k.h, lift=0, alignment=1;
  for (const x of [-width,width]) {
    for (const z of [-length,0,length]) {
      const corner=roadPoint(pose,x,0,z);
      const offset=add(corner,base.p,-1);
      let distance=dot(offset,base.T)/clamp(1-base.curvature*dot(offset,base.N),.32,1.8);
      let road;
      for (let i=0; i<3; i++) {
        road=kartFrame(track,k,distance);
        const toCorner=add(corner,road.p,-1);
        const error=dot(toCorner,road.T);
        if (Math.abs(error)<.025) break;
        distance+=error/clamp(1-road.curvature*dot(toCorner,road.N),.32,1.8);
      }
      const clearance=dot(add(corner,road.p,-1),road.B);
      const scale=Math.max(.5,dot(base.B,road.B));
      alignment=Math.min(alignment,scale);
      lift=Math.max(lift,(floor-clearance)/scale);
      minimum=Math.min(minimum,clearance);
    }
  }
  k.h+=lift;
  k.clearance=minimum+lift*alignment;
}

export function separateKartPairs(race) {
  const running = race.karts.filter(k => !k.finished).sort((a, b) => b.s-a.s || a.id-b.id);
  const { track } = race;
  for (let i = 1; i < running.length; i++) {
    const k = running[i];
    for (let pass = 0; pass < 96; pass++) {
      let contact = false;
      for (let j = 0; j < i; j++) {
        const lead = running[j];
        const ds = delta(k.s, lead.s, track.length), dd = k.d - lead.d;
        if (pairGap(track, k, lead) >= RACE.pairMargin) continue;
        contact = true;
        const normal = Math.hypot(dd/pairWidth, ds/pairLength) || 1;
        const lateral = Math.abs(dd/pairWidth) / normal;
        const dir = Math.sign(dd) || (k.id % 2 ? 1 : -1);
        const canMove = Math.abs(k.d + dir*.45) < safeHalfWidth(k);
        if (pass < 7 && lateral > .47 && canMove && k.shortcut === lead.shortcut) {
          k.d += dir * lateral * Math.max(.22, pairWidth - Math.abs(dd) + .325);
        } else {
          const shift = Math.max(.48, pairLength - Math.abs(ds) + .33);
          const lappedAhead = pass<12 && lead.s-k.s > track.length/2 && ds>.00001;
          k.s += lappedAhead ? shift : -shift;
          k.speed = Math.min(k.speed, lead.speed*.99 + .05);
        }
        if (pass === 0) {
          const exchange = (k.side - lead.side)*.46;
          k.side -= exchange;
          lead.side += exchange;
          k.spark = lead.spark = .18;
        }
        resolveTrackConstraints(track, k);
      }
      if (!contact) break;
    }
  }
}

export function triggerSpinOnce(k) {
  if (k.hitInvuln > 0 || k.spin > 0 || k.shield > 0 || k.finished) return false;
  k.spinCount++;
  k.spin = RACE.spinDuration;
  k.hitInvuln = RACE.invulnerability;
  k.speed *= .38;
  k.turbo = k.overdrive = k.pad = k.side = k.charge = k.tier = k.slip = 0;
  k.drifting = false;
  return true;
}

export function createKart(id) {
  return {
    id, pilot:id, ...GRID[id], previousS: -1, h: .625, speed: 0, side: 0, bend: 0, yaw: !id ? .185 : 0, roll: 0,
    lap: 1, place: 4, time: 0, best: Infinity, split: 0, finished: false,
    shortcut: false, drifting: false, sign: 0, charge: 0, tier: 0, bursts: 0,
    slip:0, slips:0, combo:0, comboTimer:0, maxCombo:0, onPad:null,
    turbo: 0, power: 0, pad: 0, overdrive: 0, tow: 0, spark: 0, braking: false,
    item: null, acquired: 0, shield: 0, warning: 0, spin: 0, spinCount: 0, yawSpin: 0, hitInvuln: 0
  };
}

export function updateStandings(race) {
  const order = [...race.karts].sort((a,b) => {
    if (a.finished && b.finished) return a.time-b.time;
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    return b.s-a.s;
  });
  order.forEach((k,i) => { k.place = i+1; });
  race.order = order;
  if (race.phase === 'finished') {
    race.podium = order.map((driver,index) => {
      const stand = PODIUM[index];
      return { ...createKart(driver.id), pilot:driver.pilot, ...stand, place:index+1, h:stand.deck+.46, clearance:.46 };
    });
  }
}

export function kartPose(track, k) {
  const f = kartFrame(track, k);
  const yaw = k.yaw + k.yawSpin;
  const T = blendAxis(f.T, f.N, yaw);
  const N = blendAxis(blendAxis(f.N, f.T, -yaw), f.B, k.roll);
  return { p: roadPoint(f, k.d, k.h), T, N, B: cross(T, N) };
}

export function medalForTime(track,time) {
  return time>0 ? MEDALS[track.targets.findIndex(limit=>time<=limit)] ?? null : null;
}

export function raceGapSeconds(race) {
  const player=race.karts[0], rival=race.order[player.place===1?1:0];
  if (player.finished && rival.finished) return rival.time-player.time;
  if (rival.finished) return rival.time-race.time;
  if (player.finished) return race.time-player.time;
  const pace=Math.max(5,rival.speed)*(rival.shortcut?race.track.bridgeRatio:1);
  return (player.s-rival.s)/pace;
}

export function kartSurface(track,k) {
  if (k.shortcut || track.pads.some(pad=>crossesBoostPad(track,k,pad))) return 'BOOST';
  return onGripStrip(track,k.s)?'GRIP':'TILE';
}

export function getTelemetry(race, cameraHeight) {
  const { track, phase } = race, player = race.karts[0];
  const karts = race.podium ?? race.karts;
  let minPairGap = Infinity, minHoverClearance = Infinity, maxWallOverflow = 0;
  karts.forEach((k, i) => {
    minHoverClearance = Math.min(minHoverClearance, k.clearance ?? k.h - width*Math.abs(Math.sin(k.roll)));
    maxWallOverflow = Math.max(maxWallOverflow, Math.abs(k.d)-safeHalfWidth(k));
    for (const other of karts.slice(i+1)) {
      if (!k.finished && !other.finished) minPairGap = Math.min(minPairGap, pairGap(track, k, other));
    }
  });
  return Object.freeze({
    phase, lap: player.lap, place: player.place, speedKmh: Math.round(player.speed*3.6),
    item: player.item, minHoverClearance, minPairGap: Number.isFinite(minPairGap) ? minPairGap : track.length,
    maxWallOverflow, minCameraHeight: cameraHeight, spinCount: player.spinCount,
    raceTime: player.time || race.time, finished: player.finished, hub:!!race.hub,
    track:track.name, weather:race.weather.name, pilot:player.pilot, surface:kartSurface(track,player),
    gapSeconds:raceGapSeconds(race), medal:medalForTime(track,player.time), driftTier:player.tier,
    slip:player.slip, slips:player.slips, combo:player.combo, comboTimer:player.comboTimer, maxCombo:player.maxCombo
  });
}

function safeHalfWidth(k) {
  const yaw = k.yaw + k.yawSpin;
  const extent = width*Math.abs(Math.cos(yaw)) + length*Math.abs(Math.sin(yaw)) + 1.56*Math.abs(Math.sin(k.roll));
  const sweep = .09 + Math.min(.26,Math.abs(k.bend)*length*length*.71);
  return (k.shortcut ? RACE.bridgeWidth : RACE.halfWidth) - Math.max(1.35, extent+sweep) - RACE.railMargin;
}

function supportRadius(pose, axis) {
  return width*Math.abs(dot(pose.N, axis)) + length*Math.abs(dot(pose.T, axis)) + .75*Math.abs(dot(pose.B, axis));
}

function pairGap(track, a, b) {
  const longitudinal = Math.abs(delta(a.s, b.s, track.length));
  const laneGap = Math.max(longitudinal - pairLength, Math.abs(a.d-b.d) - pairWidth);
  if (longitudinal > 32 && a.shortcut === b.shortcut) return laneGap;
  const u = kartPose(track, a), v = kartPose(track, b);
  const diff = add(roadPoint(u, 0, .75), roadPoint(v, 0, .75), -1);
  let space = -Infinity;
  for (const axis of [u.N, u.T, v.N, v.T, u.B, v.B]) {
    space = Math.max(space, Math.abs(dot(diff, axis)) - supportRadius(u, axis) - supportRadius(v, axis) - .3);
  }
  return a.shortcut === b.shortcut ? Math.min(space, laneGap) : space;
}

function advanceKart(race, k, input) {
  const { track } = race;
  const spinning = k.spin > 0;
  for (const field of ['turbo','pad','overdrive','spark','shield','spin','hitInvuln','tow']) {
    k[field] = Math.max(0, k[field] - dt);
  }
  k.yawSpin = spinning ? TAU * smoothstep(1 - k.spin/RACE.spinDuration) : 0;
  const steer = k.spin ? 0 : input.steer;
  const curve = kartFrame(track, k).curvature;
  k.braking = input.brake;
  const surface=SURFACES[kartSurface(track,k)];
  updateDrift(race, k, input.drift, steer, surface.charge);
  const grip = (k.drifting ? 1.28 : 1)*surface.grip;
  const slide = k.drifting ? -.42*k.sign : -clamp(curve*48, -1, 1)*1.15;
  const control = (steer*8.8*grip + slide) * Math.min(1, k.speed/12);
  k.side += (control - k.side) * (k.drifting ? .076 : .132);
  k.d += k.side*dt;
  k.yaw += ((k.drifting ? .39*k.sign : .038*k.side) - k.yaw)*.15;
  k.roll += ((k.drifting ? -.145*k.sign : -.009*k.side) - k.roll)*.13;
  const thrust = (k.turbo ? TURBO[k.power].gain : 0) + (k.pad ? 9 : 0);
  const core = k.overdrive ? 21 + 54*Math.max(0, (k.overdrive-1.56)/.49) : 0;
  const draft=1+RACE.slipGain*k.slip;
  const cruise = RACE.topSpeed * (input.pace ?? 1) * (k.shortcut ? 1.37 : 1) * surface.speed * draft;
  const target = k.spin ? 5 : input.brake ? 0 : (input.gas || core || thrust) ? cruise + thrust + core : 0;
  const rate = input.brake ? 25 : core ? 310 : thrust ? 46 : k.speed > cruise+2 ? 32 : input.gas ? 10*draft : 6;
  k.speed += clamp(target-k.speed, -rate*dt, rate*dt);
  k.previousS = wrap(k.s, track.length);
  const line = clamp(1 - curve*k.d, .86, 1.2);
  k.s += k.speed * dt * (k.shortcut ? track.bridgeRatio : 1) / line;
}

function updateDrift(race, k, held, steer, chargeRate) {
  if (held && !k.spin && k.speed > 9 && (k.drifting || Math.abs(steer) > .15)) {
    if (!k.drifting) k.sign = Math.sign(steer);
    k.drifting = true;
    k.charge = Math.min(2.5, k.charge+dt*chargeRate);
    k.tier = TURBO.findLastIndex(t => t.time <= k.charge);
    return;
  }
  if (k.drifting && k.tier && !held) {
    k.power = k.tier;
    k.turbo = TURBO[k.tier].duration;
    k.bursts++;
    chainCombo(k);
    if (!k.id) race.sounds.push('turbo'+k.tier);
  }
  k.drifting = false;
  k.charge = k.tier = 0;
}
