import { ITEMS, RACE, TEAMS } from './config.js';
import { createSceneFromQuery } from './shots.js';
import { createGlRenderer, renderFrame3D } from './glRenderer.js';
import { getTelemetry, stepRacePhysics } from './physics.js';
import { renderHudOverlay } from './hudRenderer.js';
import { createAudioEngine } from './audio.js';
import { bindRaceInput } from './input.js';

const screen3D=document.getElementById('space');
const overlay=document.getElementById('hud');
const status=document.getElementById('status');
const error=document.getElementById('error');

function startHeliosRing() {
  let race=createSceneFromQuery(location.search);
  const {track,seed}=race;
  const audio=createAudioEngine();
  const ctx=overlay.getContext('2d');
  let renderer=createGlRenderer(screen3D,track);
  let dirty=true, lost=false, accumulator=0, cameraHeight=0;
  let previous=performance.now(), lastMessage='', lastAnnounced=-1;
  const input=bindRaceInput(overlay,()=>race,dispatch,audio.unlock);
  function dispatch(command) {
    dirty=true;
    if (command==='mute') audio.toggle();
    if (command==='restart' || (command==='play' && (race.frozen || race.phase==='grid' || race.phase==='finished'))) {
      race=createSceneFromQuery('?seed='+seed,track);
      race.phase='countdown';
      race.sounds.push('tick');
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
    const bounds=overlay.getBoundingClientRect();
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
    const words=[phase,TEAMS[0].name,'Position '+k.place+'/4','Lap '+k.lap+'/3','Item '+item,drift,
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
      if (!race.paused && !race.frozen) {
        accumulator+=elapsed;
        while (accumulator>=RACE.step) {
          stepRacePhysics(race,input.sample());
          accumulator-=RACE.step;
        }
        dirty=true;
      }
      if (dirty) {
        cameraHeight=renderFrame3D(renderer,race).height;
        ctx.clearRect(0,0,overlay.width,overlay.height);
        renderHudOverlay(ctx,race,{muted:audio.muted,hover:input.hover});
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
      renderer=createGlRenderer(screen3D,track);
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
  error.textContent='Helios Ring: Zero-G. '+message;
  error.hidden=false;
}

try { startHeliosRing(); }
catch (problem) { showFailure(problem.message); }
