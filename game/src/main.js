import { COURSES, ITEMS, RACE, TEAMS, WEATHER } from './config.js';
import { animateShowcase, createSceneFromQuery, startRace } from './shots.js';
import { createGlRenderer, renderFrame3D } from './glRenderer.js';
import { getTelemetry, medalForTime, stepRacePhysics } from './physics.js';
import { renderHudOverlay } from './hudRenderer.js';
import { createAudioEngine } from './audio.js';
import { bindRaceInput } from './input.js';

const screen3D=document.getElementById('hud');
const status=document.getElementById('status');
const error=document.getElementById('error');

function startHeliosRing() {
  let race=createSceneFromQuery(location.search);
  const seed=race.seed;
  const audio=createAudioEngine();
  const overlay=new OffscreenCanvas(screen3D.width,screen3D.height);
  const ctx=overlay.getContext('2d');
  let renderer=createGlRenderer(screen3D,race.track);
  let dirty=true, lost=false, accumulator=0, cameraHeight=0;
  let previous=performance.now(), lastMessage='', lastAnnounced=-1;
  const input=bindRaceInput(screen3D,()=>race,dispatch,audio.unlock);
  function openShowcase(change) {
    const id=(race.track.id+Number(change==='track'))%COURSES.length;
    const weather=(WEATHER.indexOf(race.weather)+Number(change==='weather'))%WEATHER.length;
    const pilot=(race.pilot+Number(change==='pilot'))%TEAMS.length;
    const query='?track='+id+'&weather='+weather+'&pilot='+pilot+'&seed='+seed;
    race=createSceneFromQuery(query,race.track);
    lastAnnounced=-1;
    accumulator=0;
  }
  function dispatch(command) {
    dirty=true;
    if (command==='route') command='track';
    if (command==='close') command='standings';
    if (command==='mute') audio.toggle();
    else if (command==='hub' && (race.hub || race.paused || race.frozen || race.phase==='finished')) openShowcase();
    else if (race.hub && ['pilot','track','weather'].includes(command)) openShowcase(command);
    else if (race.hub && command==='standings') race.showTable=!race.showTable;
    else if (race.hub && command==='pause') race.showTable=false;
    else if (race.hub && command==='podium') {
      race=race.finishView;
      race.preview=true;
      race.frozen=true;
    } else if (command==='restart' || (command==='play' && (race.frozen || race.phase==='grid' || race.phase==='finished'))) {
      race=startRace(race);
      accumulator=0;
      lastAnnounced=-1;
      previous=performance.now();
    } else if (!race.frozen && (race.phase==='countdown'||race.phase==='racing')) {
      if (command==='pause' || (command==='play' && race.paused)) race.paused=!race.paused;
      if (command==='blur') race.paused=true;
      if (race.paused) accumulator=0;
    }
  }
  function resize() {
    const bounds=screen3D.getBoundingClientRect();
    const scale=Math.max(1,Math.min(2,window.devicePixelRatio || 1));
    const size=Math.max(1,Math.round(bounds.width*scale/16));
    for (const layer of [screen3D,overlay]) {
      if (layer.width!==size*16 || layer.height!==size*9) {
        layer.width=size*16;
        layer.height=size*9;
        dirty=true;
      }
    }
  }
  function announce() {
    const k=race.karts[0];
    const phase=race.paused?'Paused':race.phase==='countdown'?'Starting in '+Math.ceil(race.countdown):
      race.phase==='grid'?'Grid. Enter to start':k.finished?'Finished':'Racing';
    const item=k.item?ITEMS[k.item].name:'empty';
    const drift=k.drifting&&!k.finished?'Drift tier '+k.tier:'Drift off';
    const boost=k.finished?'':k.overdrive?'Overdrive':k.turbo?'Mini-turbo '+k.power:k.pad?'Boost':'';
    const warning=k.finished?'':k.warning?'Ion lock':k.shield?'Shield active':k.shortcut?'Shortcut':k.spin?'Ion hit':'';
    const name=race.hub?'Showcase. Enter to race':race.preview?'Podium preview':phase;
    const words=[name,race.track.name,race.weather.name,TEAMS[k.pilot].name,
      race.showTable?'Standings. Medal targets in seconds '+race.track.targets.join(', '):'',
      medalForTime(race.track,k.time),'Position '+k.place+'/4','Lap '+k.lap+'/3','Item '+item,drift,
      boost,warning,audio.muted?'Muted':'Sound on'].filter(Boolean).join('. ');
    if (words!==lastMessage || race.clock-lastAnnounced>=1) {
      const text=words+'. Speed '+Math.round(k.speed*3.6)+' km/h.';
      if (status.textContent!==text) status.textContent=text;
      lastMessage=words;
      lastAnnounced=race.clock;
    }
  }
  function animate(now) {
    const elapsed=Math.max(0,Math.min(.25,(now-previous)/1000));
    previous=now;
    if (!lost) {
      if (race.hub && !race.frozen) {
        animateShowcase(race,elapsed);
        dirty=true;
      } else if (!race.paused && !race.frozen) {
        accumulator+=elapsed;
        while (accumulator>=RACE.step) {
          stepRacePhysics(race,input.sample());
          accumulator-=RACE.step;
        }
        dirty=true;
      }
      if (dirty) {
        cameraHeight=renderFrame3D(renderer,race).height;
        ctx.setTransform(1,0,0,1,0,0);
        ctx.clearRect(0,0,overlay.width,overlay.height);
        renderHudOverlay(ctx,race,{muted:audio.muted,hover:input.hover});
        renderer.printHud(overlay);
        audio.update(race);
        announce();
        dirty=false;
      }
    }
    requestAnimationFrame(animate);
  }
  screen3D.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    lost=true;
    dispatch('blur');
    audio.update(race);
    showFailure('Graphics interrupted. Waiting for WebGL2 to recover.');
  });
  screen3D.addEventListener('webglcontextrestored',()=>{
    try {
      renderer=createGlRenderer(screen3D,race.track);
      error.hidden=true;
      lost=false;
      dirty=true;
    } catch (problem) { showFailure(problem.message); }
  });
  window.addEventListener('resize',resize);
  resize();
  animate(performance.now());
  Object.defineProperty(window,'__HELIOS_DEBUG__',{
    value:Object.freeze({ getTelemetry:()=>getTelemetry(race,cameraHeight) }),
    writable:false,configurable:false
  });
}

function showFailure(message) {
  error.textContent='HELIOS. '+message;
  error.hidden=false;
}

try { startHeliosRing(); }
catch (problem) { showFailure(problem.message); }
