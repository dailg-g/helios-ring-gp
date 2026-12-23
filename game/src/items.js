import { RACE, clamp, delta, wrap } from './config.js';
import { add, dot, kartFrame, roadPoint } from './track.js';

export function chainCombo(k) {
  k.combo=Math.min(RACE.comboLimit,k.combo+1);
  k.maxCombo=Math.max(k.maxCombo,k.combo);
  k.comboTimer=RACE.comboDuration;
}

export function updateItems(race, triggerSpinOnce) {
  const { track, karts, clock, charges, pulses } = race;
  for (const kart of karts) {
    kart.warning = 0;
    // A spin cancels thrust but cannot earn a second link on the same pad.
    if (kart.onPad && !crossesBoostPad(track,kart,kart.onPad)) kart.onPad=null;
    if (kart.finished || kart.shortcut || kart.spin > 0) continue;
    if (!kart.item) {
      for (let i = 0; i < track.boxes.length; i++) {
        const box = track.boxes[i];
        if (clock < charges[i] || Math.abs(kart.d - box.d) > 1.8) continue;
        if (Math.abs(delta(kart.s, box.s, track.length)) > 1.65) continue;
        charges[i] = clock + 3.3;
        kart.item = rollComebackItem(kart.place, race.rng);
        kart.acquired = clock;
        chainCombo(kart);
        if (!kart.id) race.sounds.push('pickup');
        break;
      }
    }
    if (kart.onPad) continue;
    const pad=track.pads.find(p=>crossesBoostPad(track,kart,p));
    if (pad) {
      kart.onPad=pad;
      kart.pad = 1.12;
      chainCombo(kart);
      if (!kart.id) race.sounds.push('turbo1');
    }
  }
  for (let i = pulses.length-1; i >= 0; i--) {
    const p = pulses[i];
    const target = karts[p.target];
    p.age += RACE.step;
    p.s += p.speed * RACE.step * (p.shortcut ? track.bridgeRatio : 1);
    if (p.shortcut && wrap(p.s, track.length) >= track.exit) {
      p.shortcut = false;
      p.d += 5.25;
    }
    if (target && !target.finished && target.shortcut === p.shortcut) {
      p.d += clamp(target.d - p.d, -.31, .31);
      signalIonLock(race,p);
    }
    const victim = karts.find(k => k.id !== p.owner && !k.finished && k.shortcut === p.shortcut
      && Math.abs(delta(k.s, p.s, track.length)) < 2 && Math.abs(k.d-p.d) < 1.65);
    if (victim) {
      victim.warning = 0;
      if (victim.shield > 0) {
        victim.shield = 0;
        victim.hitInvuln = Math.max(victim.hitInvuln, .65);
        if (!victim.id) race.sounds.push('shield');
      } else if (triggerSpinOnce(victim) && !victim.id) race.sounds.push('hit');
    }
    if (victim || p.age > 3.8) pulses.splice(i, 1);
  }
}

export function crossesBoostPad(track,kart,pad) {
  const distance=delta(kart.s,pad.s,track.length);
  if (Math.abs(distance)>pad.length || kart.shortcut) return false;
  if (!pad.approach) return Math.abs(distance)<pad.length/2 && Math.abs(kart.d-pad.d)<pad.width/2;
  const {p,N,T}=pad.approach;
  const offset=add(roadPoint(kartFrame(track,kart),kart.d),p,-1);
  return Math.abs(dot(offset,T))<pad.length/2 && Math.abs(dot(offset,N))<pad.width/2;
}

export function signalIonLock(race,pulse) {
  const target=race.karts[pulse.target];
  if (!target || target.finished || target.shortcut!==pulse.shortcut) return;
  const gap=delta(target.s,pulse.s,race.track.length);
  if (gap>=44 || gap<=-2) return;
  target.warning=Math.max(target.warning,1-gap/55);
  if (!target.id && !pulse.beep) {
    race.sounds.push('lock');
    pulse.beep=true;
  }
}

export function rollComebackItem(place, rng) {
  const n = rng();
  const shieldChance = [.65, .36, .21, .12][place - 1];
  const pulseChance = [.14, .31, .36, .38][place - 1];
  if (n < shieldChance) return 'shield';
  return n < shieldChance + pulseChance ? 'pulse' : 'core';
}

export function useKartItem(race, kart) {
  if (!kart.item || kart.spin > 0 || kart.finished) return;
  if (kart.item === 'core') kart.overdrive = 2.05;
  if (kart.item === 'shield') kart.shield = 7;
  if (kart.item === 'pulse') spawnIonPulse(race, kart);
  chainCombo(kart);
  if (!kart.id) race.sounds.push(kart.item);
  kart.item = null;
}

export function spawnIonPulse(race, kart) {
  const ahead = race.karts.filter(other => !other.finished && other !== kart
    && other.shortcut === kart.shortcut && other.s > kart.s && other.s - kart.s < 145);
  ahead.sort((a, b) => a.s - b.s);
  race.pulses.push({
    owner: kart.id, target: ahead[0]?.id ?? -1, age: 0, beep: false,
    s: kart.s + 2, d: kart.d, shortcut: kart.shortcut, speed: Math.max(48, kart.speed + 18)
  });
}
