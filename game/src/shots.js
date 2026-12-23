import { COURSES, GRID, RACE, TEAMS, TURBO, WEATHER } from './config.js';
import { createRng } from './random.js';
import { buildHeliosTrack } from './track.js';
import { createKart, updateStandings } from './physics.js';
import { signalIonLock } from './items.js';

function raceState(track,weather,pilot,seed) {
  const karts=GRID.map((_,i)=>createKart(i));
  karts[0].pilot=pilot;
  karts[pilot].pilot=0;
  return {
    track,weather,pilot,seed,karts,rng:createRng(seed),phase:'grid',clock:4.2,time:0,
    frozen:false,paused:false,hub:false,shot:null,sounds:[],lapFlash:-9,celebration:0,
    countdown:RACE.countdown,pulses:[],charges:track.boxes.map(()=>0)
  };
}

export function createSceneFromQuery(query, existing) {
  const params=new URLSearchParams(query);
  const seed=Number(params.get('seed')||1)>>>0;
  const choice=(key,options)=>options[Number(params.get(key))] ? Number(params.get(key)) : 0;
  const id=params.has('track')?choice('track',COURSES):existing?.id??0;
  const track=existing?.id===id?existing:buildHeliosTrack(id);
  const weather=WEATHER[params.has('weather')?choice('weather',WEATHER):id];
  const pilot=choice('pilot',TEAMS);
  const race=raceState(track,weather,pilot,seed);
  const shot=params.get('shot');
  race.frozen=['grid','hub','drift','final','finish'].includes(shot);
  race.shot=race.frozen?shot:null;
  race.hub=!race.frozen || shot==='hub';
  if (race.hub || shot==='drift') stagePass(race);
  if (race.hub) {
    race.gridView=raceState(track,weather,pilot,seed);
    updateStandings(race.gridView);
    race.finishView=raceState(track,weather,pilot,seed);
    stageFinish(race.finishView);
  } else if (shot==='final') {
    setRunningFormation(race,3,track.entry-7,track.targets[0]*.84,[
      [0,.68,95],[-6.18,-5.96,5.15],[-7.1,-2.56,18],[-8.53,3.77,26]
    ]);
    Object.assign(race.karts[0],{overdrive:1.91,power:3,turbo:1.25,bursts:8,yaw:.09,item:'pulse'});
  } else if (shot==='finish') stageFinish(race);
  updateStandings(race);
  return race;
}

export function startRace(scene) {
  const {track,weather,pilot,seed}=scene;
  const race=raceState(track,weather,pilot,seed);
  race.phase='countdown';
  race.clock=0;
  race.sounds.push('tick');
  updateStandings(race);
  return race;
}

function stageFinish(race) {
  const factor=race.track.targets[0]/113;
  race.phase='finished';
  race.time=116.387*factor;
  race.celebration=110.732*factor;
  race.clock=race.celebration+2.3;
  race.karts.forEach((k,i)=>Object.assign(k,{
    lap:RACE.laps,s:race.track.length*RACE.laps,finished:true,
    time:[110.732,112.469,114.084,116.387][i]*factor,best:(34.927+i)*factor,bursts:9-i
  }));
  // The preview stages the finishing order. Player counters come from three-lap runs.
  const samples=[
    {best:33.175,bursts:7,slips:8,maxCombo:5},
    {bursts:54,slips:1,maxCombo:5},
    {bursts:46,slips:1,maxCombo:4}
  ];
  Object.assign(race.karts[0],samples[race.track.id]);
  updateStandings(race);
}

function setRunningFormation(race,lap,s,time,formation) {
  race.phase=race.hub?'grid':'racing';
  race.clock=race.time=time;
  formation.forEach(([gap,d,speed],i)=>{
    Object.assign(race.karts[i],{s:(lap-1)*race.track.length+s+gap,d,speed,lap});
  });
}

function stagePass(race,elapsed=0) {
  const {track,hub}=race;
  const phase=Math.sin(elapsed*.86);
  const behind=hub?12:10;
  setRunningFormation(race,2,track.markers[2]+3+phase*1.8,53.628*track.length/816+elapsed,[
    [0,3.34,(hub?278:282)/3.6],hub?[-.77-phase*.32,-1.16,53.1]:[-.92-phase*.56,-.84,53.1],
    hub?[-1.37,-4.6,44]:[-30,-5.6,33.1],
    [behind,.74,hub?20:25]
  ]);
  Object.assign(race.karts[0],{item:hub?'pulse':'core',drifting:true,sign:-1,
    slip:.92,slips:2,combo:3,comboTimer:3.81,maxCombo:3,
    tier:2,charge:TURBO[3].time*.85,yaw:-.54+.045*phase,roll:.16,h:.82,bursts:4});
  race.karts[3].shield=5.6;
  const lock={owner:2,target:0,age:.43,s:race.karts[0].s-16.8,d:3.5,shortcut:false,speed:93,beep:true};
  race.pulses[0]=lock;
  signalIonLock(race,lock);
}

export function animateShowcase(race,elapsed) {
  race.demoTime=(race.demoTime||0)+elapsed;
  stagePass(race,race.demoTime);
  race.gridView.clock+=elapsed;
  race.finishView.clock+=elapsed;
  for (const k of race.gridView.karts) k.h=.625+.037*Math.sin(race.demoTime*3.1+k.id);
  updateStandings(race);
}
