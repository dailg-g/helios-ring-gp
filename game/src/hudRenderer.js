import { COURSES, GOLD, INK, ITEMS, IVORY, JADE, MEDALS, PAPER, PINE, RACE, RED,
  SETUPS, SURFACES, TAU, TEAL, TEAMS, TURBO, WEATHER, WINDOWS, clamp } from './config.js';
import { buildHeliosTrack, kartFrame, roadPoint, sampleShortcutFrame, sampleTrackFrame } from './track.js';
import { kartSurface, medalForTime, raceGapSeconds } from './physics.js';

const medals=[GOLD,'#B1C6C2','#C78051'];
const ranks=['1ST','2ND','3RD','4TH'];
const mapCache=new WeakMap();
const outlines=[];
const itemPanel=[1054,18,206,88];
const number=v=>String(v).padStart(2,'0');
const pilot=k=>number(k.pilot+1)+' '+TEAMS[k.pilot].name;
const targetTime=t=>Math.floor(t/60)+':'+number(t%60);
const seconds=t=>(t<0?'-':'+')+Math.abs(t).toFixed(1)+'s';

function clock(t) {
  if (!Number.isFinite(t)) return '–:––.–––';
  const ms=Math.floor(t*1000+.00001);
  return targetTime(Math.floor(ms/1000))+'.'+String(ms%1000).padStart(3,'0');
}

function box(c,x,y,w,h,fill) {
  c.fillStyle=fill;
  c.fillRect(x,y,w,h);
}

function path(c,points,fill,stroke,lineWidth=2) {
  c.beginPath();
  for (const p of points) c.lineTo(...p);
  if (fill) {
    c.closePath();
    c.fillStyle=fill; c.fill();
  }
  if (stroke) {
    c.lineWidth=lineWidth; c.strokeStyle=stroke; c.stroke();
  }
}

function circle(c,x,y,r,fill,stroke,width=2) {
  c.beginPath(); c.arc(x,y,r,0,TAU);
  c.fillStyle=fill; c.fill();
  if (stroke) { c.lineWidth=width; c.strokeStyle=stroke; c.stroke(); }
}

function type(c,text,x,y,size,color=INK,align='left',width=800,slant=0) {
  c.save();
  c.translate(x,y); c.transform(1,0,-slant,1,0,0);
  c.font='900 '+size+'px "Arial Black", "Arial", sans-serif';
  c.textAlign=align; c.textBaseline='middle';
  c.fillStyle=color;
  c.fillText(String(text),0,0,width);
  c.restore();
}

function stamp(c,x,y,w,h,color,cut=8,offset=4) {
  const vertices=[[x+cut,y],[x+w,y],[x+w,y+h-cut],[x+w-cut,y+h],[x,y+h],[x,y+cut]];
  if (offset) path(c,vertices.map(([a,b])=>[a+offset,b+offset]),INK);
  path(c,vertices,color,INK,3.5);
}

function checkers(c,x,y,n,size,first=INK,second=IVORY) {
  for (let i=0;i<n;i++) for (let j=0;j<2;j++) {
    box(c,x+i*size,y+j*size,size,size,(i+j)%2?first:second);
  }
}

function medal(c,x,y,index,r=10) {
  path(c,[[x-r*.7,y+r*.26],[x-r*.94,y+r*1.76],[x,y+r*1.25],[x+r*.94,y+r*1.76],[x+r*.7,y+r*.26]],RED,INK,1.5);
  circle(c,x,y,r,medals[index],INK,2);
  const points=Array.from({length:10},(_,i)=>{
    const a=i*TAU/10, d=r*(i%2?.29:.67);
    return [x+d*Math.sin(a),y-d*Math.cos(a)];
  });
  path(c,points,INK);
}

function arrow(c,x,y,color,scale=1) {
  c.save(); c.translate(x,y); c.scale(scale,scale);
  path(c,[[0,-8],[6,-8],[13,0],[6,8],[0,8],[7,0]],color);
  c.restore();
}

function button(c,bounds,title,hover,small=false) {
  const [x,y,w,h]=bounds;
  const fill=hover?GOLD:RED, text=hover?INK:IVORY;
  stamp(c,x,y,w,h,fill,10);
  arrow(c,x+12,y+h/2,text,small?.8:1.13);
  arrow(c,x+(small?20:24),y+h/2,text,small?.8:1.13);
  type(c,title,x+w/2+13,y+h*.5,small?21:29,text,'center',w-51,.14);
}

export function getHudButtons(race) {
  if (race.hub) return {
    play:[1094,9,173,43],pilot:WINDOWS[0],track:WINDOWS[1],standings:WINDOWS[2],podium:WINDOWS[3],
    route:[1054,327,206,41],weather:[1054,373,206,41],
    ...(race.showTable?{close:[810,285,48,42]}:{})
  };
  if (race.phase==='finished') return {play:[899,586,336,73],hub:[894,60,158,39],mute:[1157,60,84,39]};
  if (race.paused) return {play:[454,375,372,60],hub:[454,452,372,49]};
  return {item:itemPanel,mute:[1114,134,69,28],restart:[1187,134,73,28],
    [race.frozen?'hub':'pause']:[1054,134,56,28]};
}

function drawCourseList(c,track) {
  for (let id=0;id<COURSES.length;id++) {
    const active=id===track.id, top=100+38*id;
    if (!outlines[id]) {
      const route=active?track:buildHeliosTrack(id);
      const {x,z,w,h}=route.plan;
      const scale=28/Math.max(w,h);
      const line=route.route.points.filter((_,i)=>i%12===0).map(p=>
        [353+(p[0]-x)*scale,top+17-(p[2]-z)*scale]);
      outlines[id]={line,length:Math.round(route.length)};
    }
    const {line,length}=outlines[id];
    box(c,334,top,109,34,active?GOLD:IVORY);
    c.strokeStyle=active?RED:INK;
    c.lineWidth=active?3:1;
    c.strokeRect(334,top,109,34);
    path(c,line,null,INK,2.85);
    path(c,line,null,COURSES[id].mapColor,1.62);
    type(c,number(id+1)+' '+COURSES[id].name,371,top+10,13,INK,'left',68);
    type(c,length+' M',371,top+24,13,PINE,'left',66);
  }
}

function standingGap(c,leader,k,x,y,size) {
  const delta=(leader.s-k.s)/Math.max(5,leader.speed);
  const first=k.place===1;
  type(c,first?'LEAD':'-'+delta.toFixed(2)+'s',x,y,size,first?PINE:RED,'right',size*4.8);
}

function printHeader(c,race,ui,bounds) {
  box(c,0,0,1280,225,PAPER);
  box(c,0,59,1280,4,INK);
  circle(c,34,30,22,GOLD,INK,3);
  for (let i=0;i<3;i++) {
    const y=28+6*i;
    path(c,[[5+i*3,y],[51-i*3,y]],null,INK,3.6);
  }
  type(c,'HELIOS',65,33,48,INK,'left',199,.14);
  type(c,'HELIOS',63,30,48,PINE,'left',199,.14);
  type(c,'— Drift 3 tracks, chain items & finish first',278,30,23,PINE,'left',364,.045);
  stamp(c,657,10,421,39,PINE,12,0);
  const totals=[COURSES.length+' TRACKS',WEATHER.length+' WEATHERS',
    Object.keys(SURFACES).length+' SURFACES',MEDALS.length+' MEDALS',SETUPS+' SETUPS'];
  type(c,totals.join(' · '),868,29,17,IVORY,'center',396);
  button(c,bounds.play,'PLAY (ENTER)',ui.hover==='play',true);
  const names=['TITLE · GRID','3 TRACKS MAP','STANDINGS','PODIUM'];
  const tabs=['pilot','track','standings','podium'];
  for (let i=0;i<4;i++) {
    const [x,y,w,h]=WINDOWS[i], active=ui.hover===tabs[i];
    const tabWidth=[120,156,129,98][i];
    c.clearRect(x,y,w,h);
    c.strokeStyle=INK; c.lineWidth=4;
    c.strokeRect(x,y,w,h);
    path(c,[[x,y],[x+tabWidth+17,y],[x+tabWidth,y+26],[x,y+26]],active?RED:INK);
    type(c,names[i],x+9,y+13,17,IVORY,'left',tabWidth-9,.07);
    box(c,x+w-29,y,29,26,active?RED:GOLD);
    arrow(c,x+w-20,y+13,INK,.82);
    if (active) { c.lineWidth=4; c.strokeStyle=GOLD; c.strokeRect(x+4,y+4,w-8,h-8); }
  }
  const team=TEAMS[race.pilot];
  stamp(c,12,190,136,24,IVORY,3,0);
  circle(c,23,202,6,team.map,INK,1.5);
  type(c,pilot(race.karts[0])+'  [C]',34,202,15,INK,'left',107);
  drawCourseList(c,race.track);
  const x=WINDOWS[2][0];
  type(c,clock(race.time),x+206,82,17,INK,'center',113);
  for (const k of race.order) {
    const y=106+(k.place-1)*21;
    box(c,x+6,y-9,22,18,k.id?PINE:RED);
    type(c,k.place,x+17,y,15,IVORY,'center');
    type(c,pilot(k),x+83,y,16,k.id?INK:RED,'left',126);
    standingGap(c,race.order[0],k,x+294,y,16);
  }
  for (let i=0;i<3;i++) {
    const left=x+10+i*100;
    medal(c,left+7,199,i,7);
    type(c,MEDALS[i],left+19,196,11,INK,'left',70);
    type(c,targetTime(race.track.targets[i]),left+19,208,13,PINE);
  }
  box(c,0,221,1280,5,INK);
}

function mapPlan(track) {
  if (mapCache.has(track)) return mapCache.get(track);
  const {w,h,x,z}=track.plan;
  const scale=Math.min(181/w,142/h);
  const project=f=>[131+(f.p[0]-x)*scale,614-(f.p[2]-z)*scale];
  const road=Array.from({length:321},(_,i)=>project(sampleTrackFrame(track,track.length*i/320)));
  const bridge=Array.from({length:81},(_,i)=>project(sampleShortcutFrame(track,track.entry+(track.exit-track.entry)*i/80)));
  const plan={road,bridge,project};
  mapCache.set(track,plan);
  return plan;
}

export function mapPilotMarkers(race,project=mapPlan(race.track).project) {
  const marks=race.order.map(kart=>{
    const f=kartFrame(race.track,kart);
    const [x,y]=project({p:roadPoint(f,kart.d)});
    const [u,v]=project({p:roadPoint(f,kart.d,0,1)});
    return {kart,x,y,heading:Math.atan2(u-x,y-v),a:x,b:y};
  });
  for (const m of marks) for (const n of marks) {
    if (n===m) continue;
    const dx=m.x-n.x,dy=m.y-n.y;
    const overlap=Math.max(0,22-Math.hypot(dx,dy));
    const lead=Math.sign(n.kart.place-m.kart.place)*overlap*.22;
    m.a+=lead*Math.sin(m.heading)+dx*overlap*.035;
    m.b+=dy*overlap*.035-lead*Math.cos(m.heading);
  }
  for (let pass=0;pass<40;pass++) {
    let done=true;
    for (const m of marks) {
      m.a=clamp(m.a,38,224);
      m.b=clamp(m.b,545,683);
    }
    for (let i=0;i<marks.length;i++) for (let j=i+1;j<marks.length;j++) {
      const m=marks[i],n=marks[j],dx=m.a-n.a,dy=m.b-n.b;
      const gap=Math.hypot(dx,dy), space=m.kart.id&&n.kart.id?22:28;
      if (gap>=space) continue;
      const move=(space+.25-gap)/2;
      const x=gap?dx*move/gap:0,y=gap?dy*move/gap:-move;
      m.a+=x; m.b+=y; n.a-=x; n.b-=y;
      done=false;
    }
    if (done) break;
  }
  return marks;
}

function drawMap(c,race) {
  const {track}=race;
  const {road,bridge,project}=mapPlan(track);
  stamp(c,18,492,226,211,PAPER,13);
  const label=number(track.id+1)+' '+track.name+' · '+Math.round(track.length)+' M';
  path(c,[[28,507],[35,500],[235,500],[235,520],[228,527],[28,527]],INK);
  box(c,34,506,6,15,track.mapColor);
  type(c,label,137,513,17,IVORY,'center',181,.045);
  path(c,road,null,INK,9);
  path(c,road,null,track.mapColor,5);
  c.setLineDash([5,5]);
  path(c,bridge,null,track.mapColor===RED?PINE:RED,4);
  c.setLineDash([]);
  checkers(c,road[0][0]-9,road[0][1]-3,6,3);
  const marks=mapPilotMarkers(race,project).reverse();
  for (const {a,b,x,y} of marks) {
    path(c,[[x,y],[a,b]],null,INK,2);
    circle(c,x,y,1.9,INK);
  }
  for (const {kart,a,b,heading} of marks) {
    if (!kart.id) {
      c.save(); c.translate(a,b); c.rotate(heading);
      path(c,[[0,-16],[8,-4],[-8,-4]],RED,INK,2); c.restore();
    }
    circle(c,a,b,9.5,TEAMS[kart.pilot].map,INK,2.25);
    type(c,kart.place,a,b+.3,14,kart.pilot?IVORY:INK,'center');
  }
}

export function speedDialState(k,phase) {
  const speed=Math.round(k.speed*3.6);
  const tier=k.drifting?k.tier:k.turbo?k.power:0;
  const power=phase==='countdown'?'READY':k.overdrive?'OVERDRIVE':k.turbo?'MINI-TURBO':k.pad?'BOOST':'NITRO';
  const level=Math.max(k.charge/TURBO[3].time,k.turbo/TURBO[k.power||1].duration,k.pad/1.12,k.overdrive/2.05);
  return {speed,tier,power,fraction:clamp(level,0,1)};
}

function instruments(c,race) {
  const k=race.karts[0];
  const {speed,tier,power,fraction}=speedDialState(k,race.phase);
  const x=1042, y=500;
  stamp(c,x,y,218,203,PINE,17);
  type(c,String(speed).padStart(3,'0'),x+11,y+45,81,IVORY,'left',134,.14);
  type(c,'KM/H',x+207,y+59,21,GOLD,'right',53,.1);
  type(c,'SPEED',x+207,y+32,14,IVORY,'right',51);
  box(c,x+11,y+87,196,3,IVORY);
  type(c,power,x+12,y+109,23,GOLD,'left',122,.08);
  type(c,Math.round(100*fraction)+'%',x+207,y+109,24,IVORY,'right',66);
  for (let i=0;i<10;i++) {
    const left=x+12+i*19.7;
    box(c,left,y+127,17,19,INK);
    box(c,left,y+127,17*clamp(fraction*10-i,0,1),19,GOLD);
  }
  type(c,'DRIFT',x+11,y+174,21,IVORY,'left',63);
  type(c,tier+'/3',x+120,y+174,24,IVORY,'right',39);
  for (let i=0;i<3;i++) {
    const left=x+128+26*i;
    path(c,[[left,y+184],[left+7,y+162],[left+26,y+162],[left+19,y+184]],i<tier?GOLD:TEAL,INK,2);
  }
}

function counters(c,race,y) {
  const k=race.karts[0];
  stamp(c,18,y,226,171,PAPER,12);
  box(c,20,y+10,10,84,RED);
  type(c,'POS',39,y+23,19,INK);
  type(c,k.lap===3?'FINAL':'LAP',151,y+23,19,INK);
  type(c,k.place,36,y+67,70,RED,'left',54,.11);
  type(c,'/4',88,y+72,30,INK,'left',40,.06);
  box(c,134,y+14,3,76,INK);
  type(c,k.lap,147,y+66,54,PINE,'left',43,.09);
  type(c,'/3',190,y+71,27,PINE,'left',40,.06);
  box(c,20,y+101,222,40,PINE);
  type(c,'GAP',34,y+122,22,IVORY);
  type(c,seconds(raceGapSeconds(race)),229,y+122,32,GOLD,'right',132,.05);
  type(c,clock(race.time),131,y+155,21,INK,'center',181);
}

function itemIcon(c,k,x,y) {
  c.save(); c.translate(x,y);
  circle(c,0,0,29,k.item?ITEMS[k.item].color:GOLD,INK,3);
  if (k.item==='core') {
    path(c,[[-4,-20],[13,-20],[3,-4],[15,-4],[-11,22],[-5,4],[-16,4]],IVORY,INK,2.6);
  } else if (k.item==='shield') {
    path(c,[[0,-20],[17,-12],[14,7],[0,21],[-14,7],[-17,-12]],IVORY,INK,3);
    path(c,[[0,-11],[9,-7],[7,4],[0,12]],PINE);
  } else if (k.item==='pulse') {
    circle(c,0,0,16,RED,IVORY,3.4);
    circle(c,0,0,7,IVORY,INK,2);
    for (let i=0;i<4;i++) {
      box(c,-2,-24,4,12,IVORY); c.rotate(Math.PI/2);
    }
  } else {
    box(c,-14,-2,28,4,INK); box(c,-2,-14,4,28,INK);
  }
  c.restore();
}

function setupCard(c,race,ui,buttons,y) {
  const k=race.karts[0];
  const [x,,w,panelHeight]=itemPanel;
  const h=race.hub?79:panelHeight;
  stamp(c,x,y,w,h,ui.hover==='item'?GOLD:PAPER,10);
  itemIcon(c,k,x+36,y+h/2);
  type(c,'ITEM',x+74,y+21,18,INK);
  type(c,'[E]',x+194,y+21,19,RED,'right');
  type(c,(k.item||'empty').toUpperCase(),x+73,y+h/2+13,32,PINE,'left',121,.09);
  if (race.hub) {
    for (const [index,key,text] of [[0,'route',race.track.name],[1,'weather',race.weather.name]]) {
      const top=buttons[key][1];
      stamp(c,...buttons[key],ui.hover===key?RED:PINE,5,3);
      type(c,index?'[Y]':'[T]',x+11,top+21,17,GOLD);
      type(c,text,x+46,top+21,23,IVORY,'left',121,.07);
      arrow(c,x+178,top+21,GOLD);
    }
  }
}

function banner(c,title,y,fill,text=INK) {
  const w=title.length>12?343:244;
  stamp(c,640-w/2,y,w,51,fill,14);
  type(c,title,640,y+26,30,text,'center',w-32,.1);
}

function warnings(c,race,y) {
  const k=race.karts[0];
  if (race.phase==='countdown') {
    circle(c,640,239,70,GOLD,INK,6);
    type(c,Math.ceil(race.countdown),640,241,101,INK,'center',112,.12);
    return;
  }
  if (k.warning && race.hub) {
    stamp(c,811,231,212,28,RED,8,2);
    path(c,[[828,255],[839,235],[850,255]],GOLD,INK,1.6);
    type(c,'!',839,248,15,INK,'center');
    type(c,'ION LOCK',931,245,24,IVORY,'center',146,.11);
  } else if (k.warning) {
    stamp(c,523,y,234,50,RED,14);
    path(c,[[539,y+39],[556,y+9],[573,y+39]],GOLD,INK,2);
    type(c,'!',556,y+29,22,INK,'center');
    type(c,'ION LOCK',657,y+26,28,IVORY,'center',155,.11);
  } else if (k.lap===RACE.laps) banner(c,'FINAL LAP  3/3',y,GOLD);
  const message=race.time<1?'GO!':k.spin?'ION HIT':k.tow?'MAGNETIC RECOVERY':
    k.shield?'SHIELD  '+k.shield.toFixed(1)+'s':k.overdrive?'OVERDRIVE!':
    k.shortcut?'SHORTCUT':k.turbo?'MINI-TURBO '+k.power:k.pad?'BOOST':'';
  if (message && !race.hub) banner(c,message,640,k.spin?RED:GOLD,k.spin?IVORY:INK);
}

function table(c,race) {
  stamp(c,403,282,472,376,PAPER,12,7);
  type(c,'STANDINGS',430,315,33,PINE,'left',315,.1);
  type(c,'×',835,307,36,RED,'center');
  for (const k of race.order) {
    const y=365+41*(k.place-1);
    box(c,420,y-18,435,36,k.id?IVORY:GOLD);
    type(c,ranks[k.place-1],432,y,20,PINE);
    type(c,pilot(k),507,y,22);
    standingGap(c,race.order[0],k,841,y,22);
  }
  type(c,race.track.name+'  ·  MEDAL TARGETS',640,533,19,PINE,'center');
  for(let i=0;i<3;i++){
    const x=488+152*i;
    medal(c,x-46,586,i,15);
    type(c,MEDALS[i],x+18,576,16,INK,'center');
    type(c,targetTime(race.track.targets[i]),x+18,602,22,PINE,'center');
  }
  type(c,'[B]  CLOSE   /   [ENTER]  RACE',640,634,15,INK,'center');
}

function raceButton(c,rect,text,active) {
  const [x,y,w,h]=rect;
  path(c,[[x+4,y],[x+w,y],[x+w,y+h-4],[x+w-4,y+h],[x,y+h],[x,y+4]],
    active?GOLD:'rgba(252,247,236,.84)',active?INK:'rgba(59,38,27,.48)',1.5);
  type(c,text,x+w/2,y+h/2,14,INK,'center',w-9);
}

function smallButton(c,rect,text,active) {
  const [x,y,w,h]=rect;
  stamp(c,x,y,w,h,active?GOLD:PAPER,6,2);
  type(c,text,x+w/2,y+h/2,16,INK,'center',w-10);
}

function showResults(c,race,ui,buttons) {
  const k=race.karts[0], medalName=medalForTime(race.track,k.time);
  stamp(c,873,34,387,653,PAPER,19,7);
  smallButton(c,buttons.hub,'‹  HUB  [H]',ui.hover==='hub');
  smallButton(c,buttons.mute,ui.muted?'SFX OFF':'SFX ON',ui.hover==='mute');
  type(c,race.track.name,1105,80,18,RED,'center',89);
  type(c,ranks[k.place-1]+' PLACE',1067,153,59,PINE,'center',341,.12);
  box(c,892,196,348,55,INK);
  if (medalName) medal(c,926,219,MEDALS.indexOf(medalName),15);
  type(c,medalName?medalName+' MEDAL':'FINISHER',1080,224,30,GOLD,'center',264,.08);
  for (const kart of race.order) {
    const y=284+39*(kart.place-1);
    box(c,894,y-17,345,34,kart.id?IVORY:GOLD);
    type(c,kart.place,915,y,22,INK,'center');
    circle(c,944,y,8,TEAMS[kart.pilot].map,INK,2);
    type(c,pilot(kart),970,y,20,INK,'left',129);
    type(c,kart.finished?clock(kart.time):'RACING',1226,y,20,PINE,'right',114);
  }
  box(c,895,430,344,3,INK);
  type(c,'BEST LAP',899,455,16,PINE);
  type(c,'DRIFT BURSTS',1238,455,16,PINE,'right');
  type(c,clock(k.best),897,484,28,INK);
  type(c,number(k.bursts),1235,484,29,RED,'right');
  for (let i=0;i<3;i++) {
    const x=908+i*116;
    medal(c,x+1,539,i,12);
    type(c,MEDALS[i],x+20,530,15,INK,'left',73);
    type(c,targetTime(race.track.targets[i]),x+20,552,20,PINE);
  }
  button(c,buttons.play,race.preview?'PLAY (ENTER)':'PLAY AGAIN (R)',ui.hover==='play');
  stamp(c,24,24,294,54,PAPER,10);
  checkers(c,36,39,5,12);
  type(c,'HELIOS',109,51,37,PINE,'left',170,.12);
  if (race.preview) type(c,'PODIUM PREVIEW',40,103,19,INK);
}

function pauseScreen(c,buttons,ui) {
  box(c,0,0,1280,720,'rgba(59,38,27,.38)');
  stamp(c,407,184,466,355,PAPER,16,7);
  type(c,'PAUSED',640,243,54,PINE,'center',352,.14);
  type(c,'W A S D   DRIVE      SHIFT   DRIFT      E   ITEM',640,304,17,INK,'center',398);
  type(c,'M   SOUND      R   RESTART      P   RESUME',640,334,17,INK,'center',398);
  button(c,buttons.play,'RESUME',ui.hover==='play');
  smallButton(c,buttons.hub,'BACK TO HUB  [H]',ui.hover==='hub');
}

function drawSpeedLines(c,race) {
  const k=race.karts[0];
  if (race.hub || race.phase!=='racing' || race.paused ||
    !(k.overdrive || k.turbo || k.pad || k.speed*3.6>=295)) return;
  c.save();
  function streak(x,y,length,weight,phase) {
    const wave=Math.sin(phase+race.clock*9);
    const dx=640-x+k.yaw*92,dy=304-y+16*Math.sin(phase);
    const r=Math.hypot(dx,dy),u=dx/r,v=dy/r;
    const reach=length*(.92+.08*wave), bend=length*.034*Math.sin(phase+1.4);
    const mx=x+u*reach*.43-v*bend,my=y+v*reach*.43+u*bend;
    c.globalAlpha=(k.overdrive?.78:.59)*(.88+.12*wave);
    c.beginPath();
    c.moveTo(x-v*weight,y+u*weight);
    c.quadraticCurveTo(mx-v*weight*.55,my+u*weight*.55,x+u*reach,y+v*reach);
    c.quadraticCurveTo(mx+v*weight*.35,my-u*weight*.35,x+v*weight,y-u*weight);
    c.closePath();
    c.fillStyle=weight<2?GOLD:IVORY; c.fill();
    c.strokeStyle='rgba(59,38,27,.46)'; c.lineWidth=.55; c.stroke();
  }
  for (const side of [-1,1]) {
    for (const [y,len,w] of [[220,152,3.4],[235,83,1.6],[272,54,1.2],[355,118,2.3],
      [388,205,3.7],[402,127,1.55],[418,65,1.2],[468,131,2.6]]) {
      const phase=side*y*.17;
      streak(640+side*644,y+11*Math.sin(phase),len*(.9+.1*Math.cos(phase)),w,phase);
    }
    streak(640+side*(306+23*side),-3,77,2.4,side);
    streak(640+side*(328+23*side),-3,44,1.3,side*3);
    streak(640+side*(243-21*side),724,69,2.9,side*7);
    streak(640+side*(274-21*side),724,43,1.4,side*11);
    streak(640+side*(341+12*side),724,88,1.8,side*17);
  }
  c.restore();
}

export function renderHudOverlay(c,race,ui={}) {
  const buttons=getHudButtons(race);
  c.save();
  c.setTransform(c.canvas.width/1280,0,0,c.canvas.height/720,0,0);
  c.lineJoin='round';
  if (race.phase==='finished') {
    showResults(c,race,ui,buttons);
  } else {
    const y=race.hub?243:18;
    if (race.hub) printHeader(c,race,ui,buttons);
    drawSpeedLines(c,race);
    counters(c,race,y);
    setupCard(c,race,ui,buttons,y);
    drawMap(c,race);
    instruments(c,race);
    warnings(c,race,y);
    if (race.showTable) table(c,race);
    if (race.paused) pauseScreen(c,buttons,ui);
    else if (!race.hub) {
      box(c,1054,106,206,23,INK);
      type(c,race.track.name+' · '+race.weather.name+' · '+kartSurface(race.track,race.karts[0]),1157,117,15,IVORY,'center',198);
      raceButton(c,buttons.mute,ui.muted?'SFX OFF':'SFX ON',ui.hover==='mute');
      raceButton(c,buttons.restart,'RETRY R',ui.hover==='restart');
      raceButton(c,buttons.pause||buttons.hub,race.frozen?'HUB':'II  P',ui.hover==='pause'||ui.hover==='hub');
    }
  }
  c.restore();
}
