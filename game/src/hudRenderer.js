import { ITEMS, RACE, TAU, TEAMS, TURBO, clamp } from './config.js';
import { kartFrame, roadPoint, sampleTrackFrame, sampleShortcutFrame } from './track.js';
import { createRng } from './random.js';

export function renderHudOverlay(ctx, race, ui) {
  ctx.save();
  ctx.setTransform(ctx.canvas.width/1280,0,0,ctx.canvas.height/720,0,0);
  ctx.lineJoin='round';
  ctx.lineCap='round';
  const k=race.karts[0];
  const buttons=getHudButtons(race);
  if (race.phase==='finished') {
    drawPodium(ctx,race,ui,buttons.play);
  } else {
    if (k.overdrive || k.turbo || k.speed>60) drawSpeedLines(ctx,race);
    if (k.warning) drawLockWarning(ctx,race);
    drawRaceCounters(ctx,race);
    drawItemSocket(ctx,k,itemBounds,ui);
    drawCircuitMap(ctx,race);
    drawSpeedAndCharge(ctx,k,race.phase);
    if (race.phase==='grid') drawLaunchTitle(ctx,buttons.play,ui);
    if (race.phase==='countdown') countdownLights(ctx,race);
    if (race.phase==='racing') drawRaceCallout(ctx,race);
    if (race.paused) pauseMenu(ctx,buttons.play,ui);
  }
  drawCornerControls(ctx,buttons,ui);
  ctx.restore();
}

export function getHudButtons(race) {
  const buttons={ mute:[1146,24,48,41], restart:[1203,24,48,41] };
  if (race.phase==='finished') buttons.play=[894,555,334,63];
  else if (race.paused) buttons.play=[485,377,310,62];
  else {
    buttons.item=itemBounds;
    if (race.phase==='grid') buttons.play=[454,74,238,40];
  }
  return buttons;
}

const cyan='#48f5ff', white='#f6fbff', gold='#ffb73d', orange='#ff6031', mint='#52ffbb';
const itemBounds=[30,138,178,62];
const muted='#a9c4dc', dark='#071526', shadow='rgba(4,12,26,.84)';
const font='Arial, Helvetica, sans-serif';
const shortFont='"Arial Black", Arial, sans-serif';

function label(c,str,x,y,size,color=white,align='left',slant=false,weight=800,limit=undefined) {
  c.save();
  c.translate(x,y);
  if (slant) c.transform(1,0,-.162,1,0,0);
  c.font=weight+' '+size+'px '+(weight>=900?shortFont:font);
  c.textAlign=align;
  c.textBaseline='middle';
  c.fillStyle=color;
  if (limit) c.fillText(str,0,0,limit);
  else c.fillText(str,0,0);
  c.restore();
}

function polygon(c,points,fill,edge=null,width=1) {
  c.beginPath();
  for (const [x,y] of points) c.lineTo(x,y);
  c.closePath();
  if (fill) { c.fillStyle=fill; c.fill(); }
  if (edge) { c.strokeStyle=edge; c.lineWidth=width; c.stroke(); }
}

function line(c,x,y,a,b,color,w=1) {
  c.beginPath(); c.moveTo(x,y); c.lineTo(a,b);
  c.strokeStyle=color; c.lineWidth=w; c.stroke();
}

function arc(c,x,y,r,a,b,color,width) {
  c.beginPath(); c.arc(x,y,r,a,b);
  c.strokeStyle=color; c.lineWidth=width; c.stroke();
}

function plate(c,x,y,w,h,fill,stroke,corner=10) {
  polygon(c,[[x+corner,y],[x+w,y],[x+w,y+h-corner],[x+w-corner,y+h],[x,y+h],[x,y+corner]],fill,stroke);
}

function chevron(c,x,y,size,color) {
  polygon(c,[[x,y-size],[x+size*.54,y-size],[x+size*1.3,y],[x+size*.54,y+size],
    [x,y+size],[x+size*.72,y]],color);
}

function clockText(t) {
  const ms=Math.floor(t*1000+.0001);
  return String(Math.floor(ms/60000)).padStart(2,'0')+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')
    +'.'+String(ms%1000).padStart(3,'0');
}

function drawRaceCounters(c,race) {
  const k=race.karts[0], final=k.lap===RACE.laps;
  const tint=final?gold:cyan;
  plate(c,30,24,245,67,shadow,'#537784');
  polygon(c,[[30,34],[40,24],[48,24],[36,90],[30,90]],tint);
  label(c,'POS',55,44,15,muted,'left',true);
  label(c,String(k.place),86,59,49,white,'left',true,900);
  label(c,'/4',122,65,23,muted,'left',true);
  line(c,160,35,149,80,'#4c667f',2);
  label(c,'LAP',173,43,15,tint,'left',true);
  label(c,k.lap+'/3',196,65,31,tint,'left',true,900);
  polygon(c,[[39,91],[246,91],[223,124],[39,124]],'rgba(3,14,31,.78)');
  arc(c,57,107,7,.05,TAU,cyan,1.8);
  line(c,57,107,57,102,cyan,1.3);
  line(c,57,107,61,109,cyan,1.3);
  label(c,clockText(race.time),77,108,21,white,'left',true,700);
  if (final) {
    plate(c,480,13,320,57,'rgba(23,18,21,.91)',gold,15);
    for (let i=0;i<3;i++) chevron(c,501+i*12,41,10,i===2?white:gold);
    label(c,'FINAL LAP 3/3',658,42,30,gold,'center',true,900,225);
    line(c,513,71,740,71,gold,3);
  }
}

function drawItemSocket(c,k,rect,ui) {
  const [x,y,w,h]=rect;
  const item=ITEMS[k.item], color=item?.color ?? '#8baec8';
  const active=ui.hover==='item' && item;
  plate(c,x,y,w,h,active?'#163650':shadow,color);
  c.save();
  c.translate(x+34,y+31);
  c.shadowColor=color;
  c.shadowBlur=item?14:0;
  if (k.item==='core') {
    polygon(c,[[-17,-6],[0,-23],[17,-6],[12,12],[0,22],[-12,12]],'#84421c',color,2.4);
    polygon(c,[[-9,3],[3,-18],[1,-4],[10,-4],[-4,17],[-1,3]],white);
  } else if (k.item==='pulse') {
    arc(c,0,0,16,-2.38,2.82,color,3);
    arc(c,0,0,8,.27,5.6,white,3);
    polygon(c,[[4,-10],[21,-19],[14,1],[11,-8]],color);
  } else if (k.item==='shield') {
    polygon(c,[[0,-20],[17,-12],[14,8],[0,21],[-14,8],[-17,-12]],'#0f4b6c',color,3);
    polygon(c,[[0,-13],[10,-8],[8,5],[0,14]],white);
  } else {
    polygon(c,[[0,-18],[14,0],[0,18],[-14,0]],null,color,2);
    line(c,-5,0,5,0,color,2); line(c,0,-5,0,5,color,2);
  }
  c.restore();
  label(c,'ITEM',x+64,y+19,14,color,'left',true);
  label(c,'[E]',x+151,y+19,14,white,'center');
  label(c,item?.name ?? 'EMPTY',x+63,y+42,item?13:16,item?white:muted,'left',true,900,104);
}

function drawCornerControls(c,buttons,ui) {
  for (const key of ['mute','restart']) {
    const [x,y,w,h]=buttons[key];
    const hot=ui.hover===key;
    plate(c,x,y,w,h,hot?'#205169':shadow,hot?cyan:'#547087',7);
    c.save();
    c.translate(x+w/2,y+h/2);
    if (key==='mute') {
      polygon(c,[[-13,-4],[-8,-4],[-1,-10],[-1,10],[-8,4],[-13,4]],white);
      if (ui.muted) {
        line(c,4,-5,13,5,orange,2.7); line(c,4,5,13,-5,orange,2.7);
      } else {
        arc(c,-2,0,8,-.75,.75,cyan,2.4); arc(c,-2,0,13,-.75,.75,cyan,2.4);
      }
    } else {
      arc(c,0,0,10,-2.45,2.61,white,2.6);
      polygon(c,[[-11,-12],[-11,-3],[-2,-5]],cyan);
    }
    c.restore();
  }
}

const mapCache=new WeakMap();
function circuitPlan(track) {
  if (mapCache.has(track)) return mapCache.get(track);
  const project=f=>[140+(f.p[0]+35)*.83,613-(f.p[2]+3)*.72];
  const road=Array.from({length:320},(_,i)=>project(sampleTrackFrame(track,i*track.length/320)));
  const bridge=Array.from({length:61},(_,i)=>project(sampleShortcutFrame(track,track.entry+(track.exit-track.entry)*i/60)));
  const plan={road,bridge,project};
  mapCache.set(track,plan);
  return plan;
}

function drawCircuitMap(c,race) {
  const {track}=race;
  const {road,bridge,project}=circuitPlan(track);
  c.save();
  c.translate(-16,-5);
  const shade=c.createRadialGradient(126,614,18,126,614,123);
  shade.addColorStop(0,'rgba(1,9,21,.83)'); shade.addColorStop(1,'rgba(1,9,21,0)');
  c.fillStyle=shade; c.fillRect(0,481,262,246);
  c.beginPath();
  for (const p of road) c.lineTo(...p);
  c.closePath();
  c.lineWidth=9; c.strokeStyle='#071525'; c.stroke();
  c.lineWidth=4; c.strokeStyle='#a6e4f4'; c.stroke();
  c.beginPath();
  for (const p of bridge) c.lineTo(...p);
  c.setLineDash([4,4]);
  c.lineWidth=3; c.strokeStyle=mint; c.stroke();
  c.setLineDash([]);
  const [x,y]=road[0];
  for (let i=0;i<6;i++) {
    c.fillStyle=i%2?white:dark; c.fillRect(x-9+3*i,y-2,3,6);
  }
  const marks=mapPilotMarkers(race,project).reverse();
  for (const {kart,x,y,a,b} of marks) {
    if (Math.hypot(a-x,b-y)<8) continue;
    const ink=TEAMS[kart.id].map;
    line(c,x,y,a,b,dark,3.4);
    line(c,x,y,a,b,ink,1.6);
    c.beginPath(); c.arc(x,y,1.8,0,TAU); c.fillStyle=ink; c.fill();
  }
  for (const {kart,heading,a,b} of marks) {
    if (!kart.id) {
      c.save();
      c.translate(a,b); c.rotate(heading);
      polygon(c,[[0,-15],[7,-5],[-7,-5]],orange,dark,2);
      c.restore();
    }
    c.beginPath(); c.arc(a,b,8.6,0,TAU); c.fillStyle=TEAMS[kart.id].map; c.fill();
    c.strokeStyle=dark; c.lineWidth=2; c.stroke();
    label(c,String(kart.place),a,b+.4,12,dark,'center',false,900);
  }
  c.restore();
}

export function mapPilotMarkers(race,project=circuitPlan(race.track).project) {
  const marks=race.order.map(kart=>{
    const f=kartFrame(race.track,kart);
    const [x,y]=project({...f,p:roadPoint(f,kart.d)});
    const [aheadX,aheadY]=project({...f,p:roadPoint(f,kart.d,0,1)});
    const heading=Math.atan2(aheadX-x,y-aheadY);
    return {kart,f,x,y,heading,a:x,b:y};
  });
  for (const m of marks) {
    for (const n of marks) {
      if (m===n) continue;
      const dx=m.x-n.x, dy=m.y-n.y;
      const overlap=Math.max(0,20-Math.hypot(dx,dy));
      const lead=Math.sign(n.kart.place-m.kart.place)*overlap*.22;
      m.a+=lead*Math.sin(m.heading)+dx*overlap*.035;
      m.b+=dy*overlap*.035-lead*Math.cos(m.heading);
    }
  }
  for (let pass=0;pass<12;pass++) {
    let separated=true;
    for (let i=0;i<marks.length;i++) for (let j=i+1;j<marks.length;j++) {
      const m=marks[i], n=marks[j];
      const dx=m.a-n.a, dy=m.b-n.b;
      const gap=Math.hypot(dx,dy);
      const spacing=m.kart.id && n.kart.id ? 20 : 26;
      if (gap>=spacing) continue;
      const move=(spacing+.1-gap)/2;
      const u=gap?dx/gap:0, v=gap?dy/gap:-1;
      m.a+=u*move; m.b+=v*move;
      n.a-=u*move; n.b-=v*move;
      separated=false;
    }
    if (separated) break;
  }
  return marks;
}

export function speedDialState(k,phase) {
  const speed=Math.round(k.speed*3.6);
  const tier=k.drifting?k.tier:k.turbo?k.power:0;
  const ready=phase==='grid'||phase==='countdown'||speed<20;
  const power=ready?'READY':k.overdrive?'OVERDRIVE':k.drifting?'DRIFT  '+tier+'/3':
    k.turbo?'MINI-TURBO '+tier:k.pad?'BOOST':'TURBO';
  return { speed, fraction:clamp(speed/375,0,1), tier, power };
}

function drawSpeedAndCharge(c,k,phase) {
  const { speed,fraction,tier,power }=speedDialState(k,phase);
  const x=1154, y=614;
  const start=Math.PI*.84, range=Math.PI*1.31;
  const fill=c.createRadialGradient(x,y,12,x,y,112);
  fill.addColorStop(0,'rgba(2,12,27,.91)');fill.addColorStop(.74,'rgba(3,17,34,.81)');fill.addColorStop(1,'rgba(3,17,34,0)');
  c.fillStyle=fill; c.fillRect(x-115,y-115,230,230);
  arc(c,x,y,84,start,start+range,'#203c50',11);
  const glow=k.overdrive?gold:cyan;
  if (fraction>0) arc(c,x,y,84,start,start+range*fraction,glow,7);
  for (let i=0;i<=32;i++) {
    const a=start+i*range/32, cos=Math.cos(a), sin=Math.sin(a);
    const inner=(i%4?93:89);
    line(c,x+cos*inner,y+sin*inner,x+cos*98,y+sin*98,i/32<=fraction?white:'#7696ae',i%4?1.3:2.6);
  }
  label(c,String(speed).padStart(3,'0'),x-1,y-9,52,white,'center',true,900,121);
  label(c,'KM/H',x,y+25,14,glow,'center',true);
  const color=k.overdrive?gold:tier?TURBO[tier].color:cyan;
  label(c,power,x,y+51,15,color,'center',true,900,139);
  for (let i=0;i<3;i++) {
    const amount=k.overdrive||k.pad?1:k.turbo?Number(i<tier):clamp((k.charge-TURBO[i].time)/(TURBO[i+1].time-TURBO[i].time),0,1);
    const base=x-82+56*i;
    line(c,base,y+69,base+48,y+69,'#243c55',8);
    if (amount>0) line(c,base,y+69,base+48*amount,y+69,k.drifting?TURBO[i+1].color:color,7);
    const a=2.59-(i+1)*.674;
    arc(c,x,y,73,a,a+.58,'#2c4759',3);
    if (amount>0) arc(c,x,y,73,a,a+.58*amount,TURBO[i+1].color,4);
  }
}

function drawButton(c,rect,text,hover) {
  const [x,y,w,h]=rect;
  c.save();
  c.shadowColor=cyan; c.shadowBlur=hover?25:10;
  polygon(c,[[x+14,y],[x+w,y],[x+w-14,y+h],[x,y+h]],hover?white:cyan);
  c.shadowBlur=0;
  polygon(c,[[x+14,y],[x+w,y],[x+w-2,y+3],[x+13,y+3]],white);
  chevron(c,x+24,y+h/2,h*.178,dark);
  chevron(c,x+35,y+h/2,h*.178,dark);
  label(c,text,x+w/2+14,y+h/2+1,h*.4,dark,'center',true,900,w-78);
  c.restore();
}

function drawLaunchTitle(c,rect,ui) {
  c.save();
  c.translate(-32,-5);
  c.scale(.92,.94);
  c.shadowColor='#010811'; c.shadowBlur=12; c.shadowOffsetY=3;
  const titleShade=c.createLinearGradient(373,0,908,0);
  titleShade.addColorStop(0,'rgba(5,12,28,0)'); titleShade.addColorStop(.25,'rgba(4,17,34,.6)');
  titleShade.addColorStop(.75,'rgba(4,17,34,.6)'); titleShade.addColorStop(1,'rgba(4,17,34,0)');
  c.fillStyle=titleShade; c.fillRect(370,18,540,58);
  label(c,'HELIOS RING:',700,48,39,white,'right',true,900,288);
  label(c,'ZERO-G',710,48,39,gold,'left',true,900,177);
  for (let i=0;i<3;i++) {
    const x=377+i*11;
    polygon(c,[[x,63],[x+10,32],[x+16,32],[x+6,63]],i===2?white:orange);
  }
  c.restore();
  drawButton(c,rect,'PLAY / START (ENTER)',ui.hover==='play');
  plate(c,397,676,486,31,'rgba(4,12,26,.87)','#49657a',8);
  const hints=[['W A S D','DRIVE'],['SHIFT','DRIFT'],['E','ITEM'],['P','PAUSE']];
  for (let i=0;i<hints.length;i++) {
    const x=[417,566,696,780][i];
    label(c,hints[i][0],x,692,14,cyan,'left',true,900);
    label(c,hints[i][1],x+[65,56,21,20][i],692,13,white,'left',true);
  }
}

function countdownLights(c,race) {
  const n=Math.ceil(race.countdown);
  c.save(); c.shadowBlur=19; c.shadowColor=dark;
  label(c,String(n),640,197,102,white,'center',true,900);
  for (let i=0;i<3;i++) {
    const x=582+i*46;
    line(c,x,262,x+26,262,i<n?orange:'#27384d',8);
  }
  c.restore();
}

function drawRaceCallout(c,race) {
  const k=race.karts[0];
  const notice=race.time<1?'GO!':k.tow?'MAGNETIC RECOVERY':k.spin?'ION HIT':
    race.clock-race.lapFlash<1.24?(k.lap===3?'FINAL LAP!':'LAP 2'):
    k.shortcut?'SHORTCUT':k.shield?'SHIELD  '+k.shield.toFixed(1)+' s':
    k.overdrive || k.turbo ? speedDialState(k,race.phase).power:k.drifting?'DRIFT  TIER '+k.tier:'';
  if (!notice) return;
  const color=k.tow||k.spin||k.overdrive?gold:k.shortcut?mint:k.tier?TURBO[k.tier].color:cyan;
  plate(c,515,639,250,41,shadow,color);
  label(c,notice,640,660,20,color,'center',true,900,223);
}

function drawSpeedLines(c,race) {
  const rng=createRng(race.seed+127);
  c.save();
  for (let i=0;i<76;i++) {
    const a=rng()*TAU, t=(race.clock*2.6+rng())%1;
    const r=.634+.245*t, l=.053+rng()*.161;
    const x=Math.cos(a)*805,y=Math.sin(a)*485;
    c.globalAlpha=.15+.43*t;
    line(c,640+x*r,340+y*r,640+x*(r+l),340+y*(r+l),i%4?cyan:white,rng()*1.7+.65);
  }
  c.restore();
}

function drawLockWarning(c,race) {
  const tint='#ff475b', y=race.karts[0].lap===3?112:52;
  c.save();
  c.shadowColor=tint; c.shadowBlur=10+4*Math.cos(race.clock*11);
  for (const sign of [-1,1]) {
    const x=640+sign*655, a=sign<0?0:Math.PI;
    arc(c,x,360,47,a-.96,a+.96,tint,4);
    arc(c,x,360,55,a-.51,a+.51,'#ff909b',1.5);
  }
  plate(c,537,y-22,206,44,'rgba(50,7,21,.95)',tint,11);
  c.shadowBlur=0;
  polygon(c,[[555,y+11],[568,y-12],[581,y+11]],tint);
  line(c,568,y-4,568,y+2,dark,3);
  line(c,568,y+6,568,y+6.5,dark,3);
  label(c,'ION LOCK',655,y+1,22,white,'center',true,900);
  c.restore();
}

function pauseMenu(c,rect,ui) {
  c.fillStyle='rgba(4,11,24,.62)'; c.fillRect(0,0,1280,720);
  label(c,'PAUSED',640,294,55,white,'center',true,900);
  label(c,'WASD  DRIVE     SHIFT  DRIFT     E  ITEM     R  RESTART',640,346,16,white,'center');
  drawButton(c,rect,'RESUME (P)',ui.hover==='play');
}

function drawPodium(c,race,ui,rect) {
  const k=race.karts[0];
  const bg=c.createLinearGradient(872,87,1252,643);
  bg.addColorStop(0,'rgba(11,38,62,.96)');
  bg.addColorStop(.36,'rgba(5,22,43,.95)');
  bg.addColorStop(1,'rgba(3,14,32,.94)');
  plate(c,872,87,378,559,bg,'#759cb3',21);
  polygon(c,[[894,88],[1114,88],[1103,95],[887,95]],gold);
  for (let i=0;i<3;i++) {
    const x=1178+i*14;
    polygon(c,[[x,136],[x+10,114],[x+18,114],[x+8,136]],i===2?gold:'#52768a');
  }
  label(c,'HELIOS   /   RACE RESULTS',898,128,15,cyan,'left',true);
  label(c,['1ST','2ND','3RD','4TH'][k.place-1]+' PLACE',893,185,52,gold,'left',true,900,327);
  line(c,895,228,1227,228,'#597994');
  label(c,'POS',904,250,13,muted);
  label(c,'PILOT',950,250,13,muted);
  label(c,'TIME',1219,250,13,muted,'right');
  for (const other of race.order) {
    const team=TEAMS[other.id], y=284+(other.place-1)*46;
    if (!other.id) {
      const shine=c.createLinearGradient(896,y,1226,y);
      shine.addColorStop(0,'#915227'); shine.addColorStop(1,'#3c2b25');
      plate(c,894,y-19,334,40,shine,gold,7);
    }
    label(c,String(other.place).padStart(2,'0'),903,y,17,other.id?muted:gold,'left',true);
    polygon(c,[[936,y+9],[942,y-9],[947,y-9],[941,y+9]],other.id?team.map:gold);
    label(c,team.name,952,y,19,other.id?team.map:'#fff4d8','left',true,900,125);
    label(c,other.finished?clockText(other.time):'RACING',1218,y,19,other.id?white:'#fff4d8','right',false,700);
  }
  line(c,895,456,1227,456,'#597994');
  label(c,'BEST LAP',899,480,13,muted);
  label(c,clockText(k.best),899,512,24,white,'left',true,900,164);
  label(c,'DRIFT BURSTS',1091,480,13,muted);
  label(c,String(k.bursts).padStart(2,'0'),1091,512,25,gold,'left',true,900);
  drawButton(c,rect,'PLAY AGAIN (R)',ui.hover==='play');
}
