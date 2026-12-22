import { clamp } from './config.js';

export function createAudioEngine() {
  let context, master, motor, overtone, arc;
  let muted=false;

  function unlock() {
    if (!window.AudioContext) return;
    if (!context) {
      context=new AudioContext();
      master=context.createGain();
      master.gain.value=muted?0:.41;
      master.connect(context.destination);
      motor=oscillator('triangle',58);
      overtone=oscillator('sine',117);
      arc=oscillator('sawtooth',157);
    }
    if (context.state==='suspended') context.resume().catch(()=>{});
  }

  function oscillator(type,hz) {
    const source=context.createOscillator(), gain=context.createGain();
    source.type=type;
    source.frequency.value=hz;
    gain.gain.value=0;
    source.connect(gain);
    gain.connect(master);
    source.start();
    return { hz:source.frequency, gain:gain.gain };
  }

  function sweep(type,start,end,duration,volume,delay=0) {
    const source=context.createOscillator(), amp=context.createGain();
    const t=context.currentTime+delay;
    source.type=type;
    source.frequency.setValueAtTime(start,t);
    source.frequency.exponentialRampToValueAtTime(end,t+duration);
    amp.gain.setValueAtTime(.0001,t);
    amp.gain.exponentialRampToValueAtTime(volume,t+.014);
    amp.gain.exponentialRampToValueAtTime(.0001,t+duration);
    source.connect(amp); amp.connect(master);
    source.start(t); source.stop(t+duration+.025);
  }

  function cue(event) {
    if (event.startsWith('turbo') || event==='core') {
      const tier=event==='core'?4:Number(event.at(-1));
      sweep('triangle',170,490+235*tier,.45+.103*tier,.28);
      sweep('sine',710+125*tier,102,.31+.082*tier,.15,.051);
    } else if (event==='finish' || event==='lap') {
      const chord=event==='finish'?[293.66,369.99,440,587.33,880]:[440,587.33,740];
      chord.forEach((n,i)=>sweep('triangle',n*.988,n,1.16,.226,i*.093));
    } else if (event==='lock') {
      for (const delay of [0,.18,.36]) sweep('square',855,620,.125,.092,delay);
    } else if (event==='hit') {
      sweep('sawtooth',318,43,.61,.31);
    } else if (event==='pulse') {
      sweep('triangle',1400,97,.52,.29);
    } else if (event==='tick' || event==='go') {
      const tone=event==='go'?880:440;
      sweep('sine',tone,tone,event==='go'?.54:.22,.36);
    } else {
      const pitch=event==='shield'?392:587;
      sweep('sine',pitch,pitch*1.5,.17,.33);
      sweep('triangle',pitch*1.5,pitch*2,.32,.23,.079);
    }
  }

  function update(race) {
    const cues=race.sounds.splice(0);
    if (!context) return;
    const t=context.currentTime;
    const k=race.karts[0];
    const running=race.phase==='racing' && !race.paused && !race.frozen;
    const throttle=clamp(k.speed/36,0,1.6);
    master.gain.setTargetAtTime(muted||race.paused?0:.41,t,.026);
    motor.hz.setTargetAtTime(48+throttle*115,t,.069);
    motor.gain.setTargetAtTime(running?.123:0,t,.081);
    overtone.hz.setTargetAtTime(97+throttle*231+Math.sin(6*race.clock)*3,t,.045);
    overtone.gain.setTargetAtTime(running?.044:0,t,.081);
    arc.hz.setTargetAtTime(163+27*k.tier+31*Math.sin(47*race.clock),t,.027);
    arc.gain.setTargetAtTime(running && k.drifting?.037:0,t,.036);
    if (!muted && !race.paused) cues.forEach(cue);
  }

  return { unlock,update, toggle(){ muted=!muted; }, get muted(){ return muted; } };
}
