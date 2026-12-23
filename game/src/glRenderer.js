import { GRID, PODIUM, RACE, TAU, TEAMS, TURBO, TAGLINE, FEATURES, HERO, WINDOWS, INK, PINE, PAPER, RED,
  IVORY, TEAL, JADE, GOLD, clamp, delta, mix, smoothstep, wrap } from './config.js';
import { createRng } from './random.js';
import { add, blend, blendAxis, cross, dot, kartFrame, onGripStrip, roadPoint, sampleShortcutFrame, sampleTrackFrame, unit } from './track.js';
import { buildKartMesh, Mesh } from './kartGeometry.js';
import { kartPose, slipstreamLeader } from './physics.js';

export function createGlRenderer(canvas, track) {
  if (canvas.ownerDocument) canvas.ownerDocument.title='HELIOS — '+TAGLINE+' ('+FEATURES+')';
  const gl = canvas.getContext('webgl2', {
    alpha: false, antialias: true, preserveDrawingBuffer: true
  });
  if (!gl) throw new Error('WebGL2 is unavailable. Enable hardware acceleration and reload.');
  const sky = linkProgram(gl, skyVertex, skyFragment, ['uClock','uView','uAspect','uPaper','uSun','uStyle','uEclipse']);
  const overlay=linkProgram(gl,skyVertex,printFragment,['uPrint']);
  const print=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,print);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  const skyTriangle = gl.createVertexArray();
  gl.bindVertexArray(skyTriangle);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0,2,gl.FLOAT,false,8,0);
  gl.clearColor(.23,.15,.106,1);
  const solid = linkProgram(gl, meshVertex, meshFragment,
    ['uOrigin','uBasis','uEye','uView','uFocus','uFlash','uAspect','uOrtho',
      'uLight','uTint','uPaper','uFog','uInk','uDeckShade']);
  const assets = new Map();
  function upload(mesh, dynamic) {
    const buffer = gl.createBuffer();
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (const [location, size, start] of [[0,3,0],[1,3,3],[2,4,6],[3,1,10]]) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, 44, start*4);
    }
    if (!dynamic) gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.vertices), gl.STATIC_DRAW);
    return { vao, buffer, count: dynamic ? 0 : mesh.vertices.length / 11 };
  }
  function setCircuit(track) {
    for (const {vao,buffer} of assets.values()) {
      gl.deleteVertexArray(vao);
      gl.deleteBuffer(buffer);
    }
    assets.clear();
    const world=buildRaceWorld(track);
    for (const part of [world.deck,world.bays,world.glass,world.lights,world.station,world.map,
      world.gate,world.podium,world.spotlights,...world.cars]) {
      assets.set(part,upload(part,false));
      part.vertices=null;
    }
    renderer.world=world;
    renderer.track=track;
  }
  const stream = upload(null,true);
  let blendMode = '', deckShade=0;
  function begin(view,race,rect) {
    const [left,top,w,h]=rect;
    const scale=canvas.width/1280;
    const x=Math.round(left*scale), y=Math.round((720-top-h)*scale);
    const width=Math.round((left+w)*scale)-x, height=Math.round((720-top)*scale)-y;
    gl.enable(gl.SCISSOR_TEST);
    gl.viewport(x,y,width,height);
    gl.scissor(x,y,width,height);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(sky.program);
    const weather=race.weather;
    deckShade=weather.deckShade||0;
    const paper=[1,3,5].map(i=>parseInt(weather.paper.slice(i,i+2),16)/255);
    gl.uniform3fv(sky.uPaper,paper);
    gl.uniform2fv(sky.uSun,weather.sun);
    gl.uniform1f(sky.uAspect,w/h);
    gl.uniform1f(sky.uStyle,view.ortho?-1:race.track.id);
    gl.uniform1f(sky.uEclipse,weather.name==='ECLIPSE'?1:0);
    gl.uniform1f(sky.uClock, race.clock);
    gl.uniformMatrix3fv(sky.uView,false,[...view.X,...view.Y,...view.Z]);
    gl.bindVertexArray(skyTriangle);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(solid.program);
    gl.uniform3fv(solid.uPaper,paper);
    gl.uniform3fv(solid.uLight,weather.light);
    gl.uniform3fv(solid.uTint,weather.tint);
    gl.uniform1f(solid.uFog,view.ortho?0:weather.fog);
    gl.uniform1f(solid.uAspect,w/h);
    gl.uniform1f(solid.uOrtho,view.ortho||0);
    gl.uniform3fv(solid.uEye, view.eye);
    gl.uniformMatrix3fv(solid.uView, false, [...view.X,...view.Y,...view.Z]);
    gl.uniform1f(solid.uFocus, view.focus||1);
    blendMode = 'opaque';
  }
  function draw(mesh, pose=identity, mode='opaque', flash=0, outline=false) {
    const asset = assets.get(mesh) || stream;
    if (asset === stream) {
      if (!mesh.vertices.length) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, stream.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.vertices), gl.STREAM_DRAW);
      stream.count = mesh.vertices.length / 11;
    }
    if (blendMode !== mode) {
      blendMode = mode;
      gl.depthMask(mode === 'opaque');
      if (mode === 'opaque') gl.disable(gl.BLEND);
      else {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      }
    }
    // The printed road bypasses toon lighting. Shade its ink separately from lamps and FX.
    if (deckShade && mesh===renderer.world.deck) gl.uniform1f(solid.uDeckShade,deckShade);
    gl.uniform1f(solid.uFlash, flash);
    gl.uniform3fv(solid.uOrigin,pose.p);
    gl.uniformMatrix3fv(solid.uBasis,false,[...pose.N,...pose.B,...pose.T]);
    gl.bindVertexArray(asset.vao);
    gl.drawArrays(gl.TRIANGLES,0,asset.count);
    if (deckShade && mesh===renderer.world.deck) gl.uniform1f(solid.uDeckShade,0);
    if (outline) {
      gl.enable(gl.CULL_FACE);
      gl.frontFace(gl.CW);
      gl.cullFace(gl.FRONT);
      gl.uniform1f(solid.uInk,.045);
      gl.drawArrays(gl.TRIANGLES,0,asset.count);
      gl.uniform1f(solid.uInk,0);
      gl.disable(gl.CULL_FACE);
    }
  }
  function finish() {
    gl.disable(gl.SCISSOR_TEST);
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
  }
  function printHud(sheet) {
    gl.useProgram(overlay.program);
    gl.bindVertexArray(skyTriangle);
    gl.bindTexture(gl.TEXTURE_2D,print);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sheet);
    gl.uniform1i(overlay.uPrint,0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.disable(gl.BLEND);
  }
  const renderer={setCircuit,begin,draw,finish,printHud};
  setCircuit(track);
  return renderer;
}

export function renderFrame3D(renderer, race) {
  if (renderer.track!==race.track) renderer.setCircuit(race.track);
  if (race.hub) {
    drawRaceView(renderer,race.gridView,WINDOWS[0],true);
    drawMapView(renderer,race,WINDOWS[1]);
    drawStandingsView(renderer,race,WINDOWS[2]);
    drawRaceView(renderer,race.finishView,WINDOWS[3],true);
  }
  const view=drawRaceView(renderer,race,race.hub?HERO:[0,0,1280,720],false);
  renderer.finish();
  return view;
}

function drawMapView({world,begin,draw},race,rect) {
  const plan=race.track.plan;
  const yaw=(plan.h>plan.w?1.47:-.12)+.08*Math.sin(race.clock*.42);
  const X=[Math.cos(yaw),0,-Math.sin(yaw)];
  const Z=blendAxis([Math.sin(yaw),0,Math.cos(yaw)],up,-.79);
  const Y=cross(Z,X);
  const ortho=Math.max(plan.w,plan.h)*.46;
  const eye=add(add(add([plan.x,14,plan.z],Z,-340),Y,ortho*.065),X,-ortho*.87);
  begin({eye,X,Y,Z,ortho},race,rect);
  draw(world.map);
}

function drawStandingsView({world,begin,draw},race,rect) {
  begin({eye:[0,0,0],X:identity.N,Y:up,Z:identity.T,ortho:10},race,rect);
  const a=1.17+.13*Math.sin(race.clock);
  const B=[0,.91,.415], fore=[0,-.415,.91];
  const T=blendAxis(fore,identity.N,a), N=cross(B,T);
  for (const k of race.order) {
    const p=[-14.42,(68-36-(k.place-1)*20)/6.8,26];
    draw(world.cars[k.pilot],{p,N,B,T},'opaque',0,true);
  }
}

function drawRaceView(renderer,race,rect,mini) {
  const { world, begin, draw } = renderer;
  const view = raceCamera(race,mini);
  const solid = new Mesh(), transparent = new Mesh(), light = new Mesh();
  begin(view,race,rect);
  draw(world.station,stationPose(view,race.clock));
  draw(world.deck);
  draw(world.gate,identity,'opaque',0,true);
  drawBendMarkers(world.signs,view,solid,transparent);
  const ceremony=race.phase==='finished';
  draw(ceremony ? world.podium : world.bays,identity,'opaque',0,ceremony);
  const cars = race.podium ?? race.karts;
  for (const k of cars) {
    if (k.finished) continue;
    const pose = kartPose(race.track,k);
    const depth = dot(add(pose.p,view.eye,-1),view.Z);
    if (k.id && !ceremony && (depth < 3.3 || depth > 180)) continue;
    if (k.id && !ceremony && !race.shot && !race.hub && depth < view.lag-2.8 && Math.abs(dot(add(pose.p,view.eye,-1),view.X)) < 2.45) continue;
    const flash = k.hitInvuln && Math.sin(race.clock*28)>0 ? .44 : 0;
    draw(world.cars[k.pilot],pose,'opaque',flash,true);
    const floor=surfaceUnderKart(race.track,k);
    drawThrustersAndShadows(transparent,light,race,k,pose,floor);
    if (!mini && k.slip>.25) drawSlipstream(transparent,race,k,pose);
    if (k.shield > 0) drawPhaseShield(transparent,light,floor,race.clock,view);
  }
  const crystals=new Mesh();
  if (!mini) drawTrackItems(crystals,transparent,light,race,view);
  draw(crystals,identity,'opaque',0,true);
  drawGateSignals(solid,light,race);
  if (ceremony) drawConfetti(solid,light,race,view);
  draw(solid);
  draw(world.glass,identity,'glass');
  draw(transparent,identity,'glass');
  draw(world.lights,identity,'light');
  if (ceremony) draw(world.spotlights,identity,'light');
  draw(light,identity,'light');
  return view;
}

const identity = { p:[0,0,0], N:[1,0,0], B:[0,1,0], T:[0,0,1] };
const cyan='#79E0C0', amber=GOLD, mint='#64E595', ice=IVORY;
const titanium=PINE, steel='#A87848', navy=INK, white=IVORY;
const up = [0,1,0];

function podiumCamera(track,mini) {
  const height=6.38, yaw=mini?.052:.299;
  const eye=roadPoint(sampleTrackFrame(track,mini?-22.8:-24.4),-2.35,height);
  const X=[Math.cos(yaw),0,-Math.sin(yaw)];
  const Z=blendAxis([Math.sin(yaw),0,Math.cos(yaw)],up,mini?-.134:-.18);
  const Y=cross(Z,X);
  return { eye,X,Y,Z,lag:13.75,height,focus:mini?2.18:2.11 };
}

export function raceCamera(race,mini=false) {
  if (race.phase==='finished') return podiumCamera(race.track,mini);
  const grid = race.hub ? 0 : race.phase === 'grid' ? 1 : race.phase === 'countdown' ?
    smoothstep(clamp(race.countdown / 1.2, 0, 1)) : 0;
  const drift = race.hub || race.shot === 'drift', final = race.shot === 'final';
  const k = race.karts[0];
  const boost = clamp(Math.max(k.turbo,k.overdrive,k.pad)*1.9,0,1);
  const base = kartFrame(race.track,k);
  const insideTurn = clamp(base.curvature*k.d,0,.56);
  const lag = final ? 19.5 : race.hub ? 10.43 : drift ? 10.83 : mix(9.7+.7*boost+6*insideTurn,11,grid);
  const gateDistance=Math.abs(delta(k.s,race.track.entry,race.track.length));
  // Shortcut progress is measured in main-course metres. The chase arm uses physical metres.
  const arch=k.shortcut?gateDistance/race.track.bridgeRatio:
    Math.min(gateDistance,Math.abs(delta(k.s,0,race.track.length)));
  const chase=mix(3.61,5.84,smoothstep(clamp((arch-Math.max(10,lag))/14,0,1)));
  const height=final?11.75:race.hub?7.5:drift?6.45:mix(chase,6.55,grid);
  const f = kartFrame(race.track,k,-lag);
  const d = final ? -4.3 : k.d*.52+4.66*grid;
  const eye = drift?roadPoint(base,k.d-(race.hub?3.52:1.24),height,-lag):roadPoint(f,d,height);
  const target = roadPoint(base,k.d-(race.hub?3.68:drift?2.2:0),1.24);
  const axis = unit(add(target,eye,-1));
  const right = unit(cross(base.B,axis));
  const yaw = race.hub?.013:drift?.043:final?-.016:mix(-.012*k.side,-.033,grid);
  const fov = race.hub?43:drift?46:final?45:mix(42+4*boost,mini?44:46,grid);
  const focus = 1/Math.tan(fov*Math.PI/360);
  const straight = blendAxis(axis,right,yaw);
  const X = blendAxis(right,axis,-yaw);
  const pitch = final ? -.041 : race.hub?.092:drift?.068:grid===1 ? .125 :
    mix(fitChasePitch(kartPose(race.track,k),eye,straight,cross(axis,right),focus),.125,grid);
  const Z = blendAxis(straight,cross(axis,right),pitch);
  const Y = unit(cross(Z,X));
  return { eye,X,Y,Z,lag,height,focus };
}

function fitChasePitch(pose,eye,forward,vertical,focus) {
  let pitch=.145;
  const lowerEdge=Math.atan(268/(360*focus));
  for (const x of [-1.15,1.15]) {
    for (const z of [-2.05,2.05]) {
      const v=add(roadPoint(pose,x,0,z),eye,-1);
      pitch=Math.min(pitch,lowerEdge+Math.atan2(dot(v,vertical),dot(v,forward)));
    }
  }
  return pitch;
}

function linkProgram(gl, vs, fs, names) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader) || 'Shader compilation failed.');
    }
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  const bindings = { program };
  for (const name of names) bindings[name] = gl.getUniformLocation(program,name);
  return bindings;
}

const skyVertex = `#version 300 es
layout(location=0) in vec2 corner;
out vec2 vPlane;
void main(){
  vPlane = .5+.5*corner;
  gl_Position = vec4(corner, 1.0, 1.0);
}`;

const printFragment = `#version 300 es
precision highp float;
in vec2 vPlane;
uniform sampler2D uPrint;
out vec4 pixel;
void main(){pixel=texture(uPrint,vec2(vPlane.x,1.-vPlane.y));}`;

const skyFragment = `#version 300 es
precision highp float;
in vec2 vPlane;
out vec4 pixel;
uniform float uClock;
uniform mat3 uView;
uniform vec3 uPaper;
uniform vec2 uSun;
uniform float uAspect,uStyle,uEclipse;

float hash(vec2 p){
  vec3 h = fract(p.xyx * vec3(.1031,.1030,.0973));
  h += dot(h,h.yzx+33.33);
  return fract((h.x+h.y)*h.z);
}
void main(){
  vec2 q = vPlane;
  vec3 sky=uPaper;
  if(uStyle>=0.){
    float yaw=uView[2].x;
    vec2 v=(q-uSun)*vec2(uAspect,1.)+vec2(.14*yaw,.12*uView[2].y);
    float r=length(v);
    vec3 gold=vec3(.898,.682,.196), rust=vec3(.784,.294,.192);
    sky*=1.-.041*q.y;
    if(uEclipse>.5){
      const float radius=.064;
      float edge=r-radius, halo=max(0.,edge);
      float aa=max(.00045,.68*fwidth(r));
      float arc=smoothstep(-.22,.96,dot(v,vec2(.68,-.733))/radius);
      vec3 moon=vec3(23.,49.,49.)/255.;
      sky=mix(sky,moon,.24*smoothstep(.52,1.,q.y));
      sky=mix(sky,vec3(.99,.49,.17),.65*exp(-halo*halo*215.));
      sky=mix(sky,vec3(1.,.76,.26),.88*exp(-halo*41.));
      sky=mix(sky,vec3(1.,.91,.59),(.56+.41*arc)*exp(-halo*119.));
      float rim=smoothstep(-aa,aa,edge);
      float crescent=rim-smoothstep(-aa,aa,edge-.0037*arc);
      sky=mix(moon,sky,rim);
      sky=mix(sky,vec3(1.,.95,.72),crescent);
      // Shared horizontal screen across the lower moon and the outer corona.
      float low=smoothstep(.0,.061,-v.y);
      float line=abs(fract(v.y/.0095+.5)-.5)*.0095;
      float width=.00075+.0007*low;
      float ink=(1.-smoothstep(width-aa,width+aa,line))*smoothstep(.0,.009,-v.y);
      vec3 honey=vec3(1.,.84,.47);
      sky=mix(sky,honey,ink*(.31+.38*low)*(1.-smoothstep(-.005,-.001,edge)));
      float fringe=smoothstep(.003,.016,edge)*(1.-smoothstep(.033,.061,edge));
      sky=mix(sky,rust,.34*fringe*ink);
      float etch=abs(edge-.015);
      sky=mix(sky,honey,.72*(1.-smoothstep(.0006-aa,.0006+aa,etch)));
      sky=mix(sky,moon,.35*(1.-smoothstep(.0005-aa,.0005+aa,abs(edge-.022))));
    }else{
      if(abs(r-.179)<.002 || abs(r-.194)<.001)sky=mix(sky,rust,.66);
      if(r<.156) sky=mix(gold,rust,.23+step(v.y,0.)*.42);
      if(r<.156 && v.y<0. && fract(v.y*31.)<.2)sky=uPaper;
      vec2 belt=mat2(.968,-.25,.25,.968)*v;
      float ring=length(belt*vec2(1.,5.4));
      if((belt.y<0.||r>.156) && abs(ring-.298)<.017)sky=rust;
    }
    float u=q.x*uAspect+.28*yaw+.003*uClock;
    float mountains=abs(fract(u*2.9)-.5)+.54*abs(fract(u*6.1)-.5);
    vec3 coast=uEclipse>.5?vec3(.13,.26,.25):uStyle==1.?vec3(.43,.45,.42):vec3(.13,.4,.36);
    if(q.y<.54+.24*mountains)sky=mix(uPaper,coast,.19);
    if(q.y<.33+.21*abs(sin(u*7.7)))sky=mix(uPaper,coast,.37);
    if(q.y<.28)sky=mix(uPaper,coast,.54);
  } else {
    vec2 tick=abs(fract(gl_FragCoord.xy/18.)-.5);
    sky*=1.-step(.47,max(tick.x,tick.y))*.05;
  }
  pixel=vec4(sky+.022*(hash(gl_FragCoord.xy)-.5),1.);
}`;

const meshVertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 tint;
layout(location=3) in float material;
uniform mat3 uBasis;
uniform mat3 uView;
uniform vec3 uOrigin;
uniform vec3 uEye;
uniform float uFocus;
uniform float uAspect,uOrtho,uInk;
out vec3 vNormal;
out vec3 vDelta;
out vec4 vTint;
flat out float vMat;
void main(){
  vDelta = uBasis*position + uOrigin - uEye;
  float ink=uInk*mix(.93,.48,smoothstep(10.,38.,length(vDelta)));
  vDelta+=uBasis*normal*ink;
  vec3 v = vDelta*uView;
  vNormal = uBasis*normal;
  if(material==2.) v.xy += normal.xy*normal.z;
  if(material==4.) v.x += normal.x*normal.z;
  if(material>=2.) vNormal = normal;
  vMat=material;
  vTint=tint;
  v.z+=ink*1.18;
  v.x/=uAspect;
  gl_Position=uOrtho>0.?vec4(v.xy/uOrtho,v.z/420.-1.,1.):
    vec4(v.xy*uFocus,v.z*1.00048-.24006,v.z);
}`;

const meshFragment = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vDelta;
in vec4 vTint;
flat in float vMat;
uniform float uFlash;
uniform float uFog,uInk,uDeckShade;
uniform vec3 uLight,uTint,uPaper;
out vec4 pixel;
void main(){
  vec3 color = vTint.rgb;
  float alpha = vTint.a;
  if(uInk>0.){
    color=vec3(59.,38.,27.)/255.;
    alpha=1.;
  } else if(vMat==1.){
    color*=1.-uDeckShade;
  } else if(vMat==2. || vMat==3.){
    float r = dot(vNormal.xy,vNormal.xy);
    alpha *= vMat==2. ? .32*pow(max(0.,1.-sqrt(r)),3.) : 1.-smoothstep(.08,1.,r);
  } else if(vMat==4.){
    float fall = vNormal.y;
    float radius = abs(vNormal.x) / (.71+.29*fall);
    float halo = exp(-3.6*radius*radius)*(1.-smoothstep(.66,1.,radius));
    alpha *= halo*smoothstep(0.,.11,fall)*(1.-smoothstep(.06,1.,fall));
  } else if(vMat==5.){
    float y = vNormal.y;
    float gleam = 1.-smoothstep(.0,.18,abs(y-.78));
    float edge = 1.-smoothstep(.0,.08,min(y,1.-y));
    color *= .8+.27*smoothstep(.46,.54,y)+.21*(1.-y);
    color = mix(color,vec3(1.),.45*gleam+.38*edge);
  } else if(vMat<1.){
    vec3 eye = normalize(-vDelta);
    vec3 n = normalize(vNormal);
    if(dot(n,eye)<0.) n=-n;
    float nl=dot(normalize(uLight),n);
    float tone=nl>.48?1.0:nl>-.18?.78:.56;
    color=color*tone*uTint+vec3(.052,.026,.007)*(1.-tone);
    if(dot(n,eye)<.24 && nl>.0)color+=vec3(.15,.094,.025);
    if(vMat<0. && n.y>.53)color=mix(color,vec3(1.,.86,.55),.8);
  }
  float haze=uFog>0.?smoothstep(17.,uFog,length(vDelta)):0.;
  color=mix(color,uPaper,haze*.93);
  pixel=vec4(mix(color,vec3(.84,1.,1.),uFlash),alpha);
}`;

export function buildRaceWorld(track) {
  const world = { deck:new Mesh(), gate:new Mesh(), map:new Mesh(), glass:new Mesh(), lights:new Mesh(), station:new Mesh(), signs:[],
    podium:new Mesh(), spotlights:new Mesh(), bays:new Mesh(), cars: TEAMS.map((_,i) => buildKartMesh(i)) };
  const bridge=Array.from({length:134},(_,i)=>sampleShortcutFrame(track,mix(track.entry,track.exit,i/133)));
  buildCircuit(world,track,bridge);
  buildDiorama(world.map,track);
  buildLandscape(world.deck,track);
  buildLightBridge(world,track,bridge);
  buildStartAndFinish(world,track);
  buildSolarTunnel(world,track);
  buildOrbitalStation(world.station);
  buildWinnersPodium(world,track);
  return world;
}

function strip(mesh, a, b, x, w, h, color, mat=0, alpha=1) {
  mesh.quad(roadPoint(a,x-w/2,h),roadPoint(a,x+w/2,h),
    roadPoint(b,x+w/2,h),roadPoint(b,x-w/2,h),color,mat,alpha);
}

function buildDiorama(mesh,t) {
  for (const bridge of [false,true]) {
    const count=bridge?88:336;
    const frame=i=>bridge?sampleShortcutFrame(t,mix(t.entry,t.exit,i/count)):sampleTrackFrame(t,t.length*i/count);
    const w=bridge?6:9;
    for (let i=0;i<count;i++) {
      const a=frame(i),b=frame(i+1);
      strip(mesh,a,b,0,w*2,0,bridge?'#20BA76':t.tile,1);
      if (i%5<3) strip(mesh,a,b,0,2,.43,bridge?IVORY:GOLD,1);
      for (const dir of [-1,1]) {
        const x=dir*w;
        strip(mesh,a,b,x,2,.19,INK,1);
        mesh.quad(roadPoint(a,x),roadPoint(b,x),roadPoint(b,x,-6),roadPoint(a,x,-6),INK,1);
      }
      if (i%22===0) mesh.bar(a.p,[a.p[0],-8,a.p[2]],4,steel);
    }
  }
  const origin=sampleTrackFrame(t,0);
  mesh.tube(roadPoint(origin,0,8),up,9,4,16,RED,1);
  mesh.tube(roadPoint(origin,0,11),up,4,3,16,IVORY,1);
}

function buildLandscape(mesh,track) {
  const rng=createRng(121+track.id);
  const {x,z,w,h}=track.plan;
  if (track.id===1) {
    const bank=sampleTrackFrame(track,track.markers[2]+3);
    for (const [d,s,top,r] of [[23,28,12,3.5],[32,28,9,3.8],[33,37,16,4.8],
      [24,40,13,3.7],[16,43,10,3.6],[22,52,12,5.2],[39,47,24,5],[14,60,12,4.5]]) {
      const p=roadPoint(bank,d,0,s);
      const rock=[p[0],top,p[2]];
      mesh.tube(add(rock,up,-28),up,r,56,6,top>14?'#785247':'#905438');
      mesh.tube(rock,up,r,.68,6,'#E8BB81');
      mesh.tube(add(rock,up,-1.3),up,r+.03,.32,6,INK);
    }
  }
  if (track.id===2) {
    const bend=sampleTrackFrame(track,track.entry-7);
    const axle=unit(cross(bend.N,up));
    for(const [d,y,r,reach] of [[-18.5,21,3.55,21],[-26.5,21,2.9,21],[-32,24,6.8,42]]) {
      const center=roadPoint(bend,d,0,reach);
      center[1]=y;
      const post=add(center,axle,1.2);
      mesh.bar(post,add(post,up,-38),1.27,steel);
      mesh.tube(center,axle,.29*r,3,12,INK);
      mesh.tube(add(center,axle,-1.51),axle,.18*r,.2,12,GOLD);
      mesh.ring(add(center,axle,.28),axle,r*1.02,.7*r,36,INK);
      mesh.ring(center,axle,r,.73*r,36,steel);
      mesh.ring(add(center,axle,-.05),axle,.9*r,.82*r,36,GOLD,1);
      for (let i=0;i<16;i++) {
        const axis=blendAxis(bend.N,up,i*TAU/16);
        mesh.bar(add(center,axis,.93*r),add(center,axis,1.14*r),.19*r,steel);
        if (i%2===0) mesh.bar(center,add(center,axis,.79*r),.12*r,steel);
        if (i%4===0) mesh.tube(add(add(center,axis,.84*r),axle,-.29),axle,.054*r,.42,8,IVORY,1);
      }
    }
  }
  for (let i=0;i<48;i++) {
    const a=TAU*i/48;
    const p=[x+Math.cos(a)*(w*.71+30),-15,z+Math.sin(a)*(h*.71+30)];
    if (track.id===1) {
      for (let j=0;j<3;j++) {
        const size=10+rng()*10, height=15+rng()*58;
        const foot=add(p,[Math.cos(a),0,Math.sin(a)],j*15);
        mesh.tube(foot,up,size,height,6,j===0?'#874934':'#B66D47');
        mesh.tube(add(foot,up,height/2),up,size,1.7,6,'#E2AC72');
      }
    } else if (track.id===2 && i%3===1) {
      const n=[Math.cos(a),0,Math.sin(a)], u=cross(up,n);
      const center=add(p,up,16+rng()*18);
      mesh.ring(center,n,18,14,36,GOLD,1);
      mesh.ring(center,n,14,13,36,INK,1);
      for (let j=0;j<16;j++) {
        const ray=blendAxis(u,up,j*TAU/16);
        mesh.bar(add(center,ray,17),add(center,ray,21),4,steel);
        if (j%2===0) mesh.bar(center,add(center,ray,15),1.8,INK);
      }
      mesh.tube(center,n,4,5,12,RED);
    } else if (i%2===0) {
      mesh.tube(p,up,9,24+rng()*27,9,i%4?TEAL:PINE);
    }
  }
}

function buildCrashCushion({deck},frame,dir) {
  const p=(x,h,z=0)=>roadPoint(frame,RACE.halfWidth+x,h,z*dir);
  deck.quad(p(0,0),p(2,-.055),p(2,-.78),p(0,-.78),INK,1);
  deck.bar(p(-.32,-.48),p(1,-.48),.54,INK);
  deck.bar(p(.56,-.77),p(.56,1.48),.73,titanium);
  deck.bar(p(.56,1.31),p(.56,1.49),.78,GOLD,1);
  // The guard flares away from the racing line at either end of the opening.
  const corner=(z,h,out=0)=>p(.06+.19*z+out,h,z);
  for (const x of [0,.76]) {
    const face=(z,h)=>corner(z,h,x);
    deck.quad(face(0,0),face(2.16,0),face(2.16,1.1),face(0,1.1),RED,1);
    for (const z of [.05,.76,1.47]) {
      const stripe=(s,h)=>corner(s,h,x?x+.014:-.014);
      deck.quad(stripe(z,.06),stripe(z+.32,.06),stripe(z+.64,1.04),stripe(z+.32,1.04),GOLD,1);
    }
  }
  for (const h of [0,1.1]) deck.quad(corner(0,h),corner(2.16,h),corner(2.16,h,.76),corner(0,h,.76),INK,1);
  for (const z of [0,2.16]) deck.quad(corner(z,0),corner(z,1.1),corner(z,1.1,.76),corner(z,0,.76),RED,1);
  for (const h of [.22,.86]) deck.bar(corner(2.1,h,.4),p(1.72,h*.7,3.63),.36,steel);
  deck.bar(p(1.72,0,3.63),p(1.72,.8,3.63),.39,GOLD,1);
}

// Split each print along the deck's diagonal so it follows both triangles on twisted tiles.
function printTileBand(deck,a,b,x,w,h,tint) {
  const edge=RACE.halfWidth, l=x-w/2, r=x+w/2;
  const seam=d=>blend(roadPoint(a,-edge,h),roadPoint(b,edge,h),.5+d/(2*edge));
  const u=seam(l),v=seam(r);
  deck.quad(roadPoint(a,l,h),roadPoint(a,r,h),v,u,tint,1);
  deck.quad(u,v,roadPoint(b,r,h),roadPoint(b,l,h),tint,1);
}

function buildCircuit(world,track,bridge) {
  const { deck, glass, lights } = world;
  const segments = Math.ceil(track.length/1.63);
  const step = track.length/segments;
  const at = s => sampleTrackFrame(track,s);
  const edge = track.halfWidth;
  let wasOpen=false;
  for (let i=0; i<segments; i++) {
    const s = step*i;
    const a = at(s), b = at(s+step);
    const left = (d,h) => roadPoint(a,d,h);
    const right = (d,h) => roadPoint(b,d,h);
    /* Leave room for the whole rail segment, its posts and the bridge edge at both junctions. */
    const rail=blend(roadPoint(a,edge+.24,.6),roadPoint(b,edge+.24,.6),.5);
    const opening=bridge.some(({p})=>Math.hypot(p[0]-rail[0],p[1]-rail[1],p[2]-rail[2])<RACE.bridgeWidth+4.1);
    if (opening!==wasOpen) buildCrashCushion(world,a,opening?1:-1);
    wasOpen=opening;
    const grip=onGripStrip(track,s+step/2);
    const surface=grip?['#286E62','#AA452D',TEAL][track.id]:
      track.id===2 && i%6<3?'#DFA63C':track.tile;
    strip(deck,a,b,0,2*edge,0,surface,1);
    strip(deck,a,b,0,2*edge,-.76,navy);
    if (i%3 === 0) {
      const seam = at(s+.072);
      strip(deck,a,seam,0,2*edge,.009,track.id===1?'#923F2C':grip?PINE:track.id===2?'#BC8123':'#24695F',1);
    }
    const band=track.id===2?printTileBand:strip;
    if (!grip) for (const lane of [-6,6]) band(deck,a,b,lane,.055,.008,track.id===2?steel:INK,1);
    if (track.id===2 && !grip) {
      for (const side of [-1,1]) {
        band(deck,a,b,side*.9,.36,.006,'#B97D25');
        band(deck,a,b,side*1.01,.055,.008,'#AA7020');
        band(deck,a,b,side*7.89,1.21,.006,'#C48A2A');
        band(deck,a,b,side*8.37,.26,.008,'#AB7125');
      }
    }
    if (i%5 < 2) band(deck,a,b,0,.16,.016,IVORY,1);
    for (const dir of [-1,1]) {
      const e = edge*dir;
      const lamp=track.rail;
      const open = dir === 1 && opening;
      if (!open) {
        strip(deck,a,b,dir*9.65,1.7,.011,track.stripe,1);
        strip(deck,a,b,dir*8.76,.19,.019,white,1);
        strip(deck,a,b,dir*8.53,.064,.019,navy,1);
      }
      if (grip) {
        strip(deck,a,b,dir*7.94,.78,.023,i%2?RED:IVORY,1);
        strip(deck,a,b,dir*7.38,.13,.022,RED,1);
      }
      if (!open && i%2 === 0) {
        deck.quad(left(dir*8.92,.02),left(dir*10.44,.02),right(dir*10.44,.02),
          right(dir*9.32,.02),white,1);
      }
      deck.quad(left(e,0),right(e,0),right(e,-.83),left(e,-.83),steel);
      deck.quad(left(e,-.14),right(e,-.14),right(e,-.29),left(e,-.29),lamp,1);
      if (open) {
        // A low shoulder carries the buffers and portal foot under the diverging deck.
        deck.quad(left(e,0),left(e+2,-.055),right(e+2,-.055),right(e,0),PINE,1);
        deck.quad(left(e+2,-.055),right(e+2,-.055),right(e+2,-.78),left(e+2,-.78),steel);
        deck.quad(left(e,-.78),left(e+2,-.78),right(e+2,-.78),right(e,-.78),navy);
        strip(deck,a,b,e+1.84,.18,-.039,GOLD,1);
        continue;
      }
      const far = e+dir*.24;
      glass.quad(left(e,0),right(e,0),right(far,1.06),left(far,1.06),INK,1,.24);
      for (const [low,high] of [[.04,.41],[.78,1.065]]) {
        const x0 = e+dir*low*.24, x1 = e+dir*high*.24;
        deck.quad(left(x0,low),right(x0,low),right(x1,high),left(x1,high),lamp,1);
      }
      strip(deck,a,b,far,.33,1.075,INK,1);
      if (i%3 === 0 && Math.abs(s-track.entry)>1.6) {
        const top = roadPoint(a,e+dir*.42,1.28,.47);
        deck.bar(left(e,-.27),top,.38,INK);
        deck.bar(left(e-dir*.19,.085),roadPoint(a,e+dir*.199,1.16,.39),.097,lamp,1);
        lights.glow(top,.95,lamp,.63);
      }
      if (i%7 === 0 && Math.abs(a.curvature)>.017 && dir*a.curvature<0) {
        world.signs.push(buildBendMarker(a,dir,edge));
      }
    }
  }
  for (let s=0; s<track.length; s+=9) {
    const a = at(s), b = at(s+9);
    for (const sign of [-1,1]) {
      const x = 8.7*sign;
      deck.bar(roadPoint(a,x,-.66),roadPoint(b,x,-2.74),.31,steel);
      deck.bar(roadPoint(a,x,-2.74),roadPoint(b,x,-.66),.26,navy);
      deck.bar(roadPoint(a,x,-2.74),roadPoint(b,x,-2.74),.38,steel);
    }
    deck.bar(roadPoint(a,-8.7,-2.74),roadPoint(a,8.7,-2.74),.32,navy);
  }
  for (const pad of track.pads) {
    if (pad.approach) continue;
    for (let i=0;i<8;i++) {
      const a = at(pad.s-4+i), b = at(pad.s-3+i);
      strip(deck,a,b,pad.d,pad.width,.037,i%2?PINE:'#215C51',1);
      for (const x of [-1.98,1.98]) strip(deck,a,b,pad.d+x,.162,.044,cyan,1);
    }
    for (let i=-3;i<4;i+=1.83) {
      const f = at(pad.s+i);
      for (const side of [-1.83,1.83]) {
        const p = (x,z) => roadPoint(f,pad.d+x,.074,z);
        deck.quad(p(0,0),p(side,-1.16),p(side,-.32),p(0,.87),GOLD,1);
      }
      lights.glow(roadPoint(f,pad.d,.102),2.92,cyan,.42);
    }
  }
}

function buildBendMarker(f,dir,edge) {
  const deck=new Mesh();
  const p = (z,h) => roadPoint(f,(edge+.63)*dir,h,z);
  deck.quad(p(-2,1),p(2,1),p(2,2.65),p(-2,2.65),navy);
  for (const z of [-1.6,1.6]) {
    deck.bar(roadPoint(f,(edge+.17)*dir,.74,z),p(z,1.31),.153,steel);
    deck.bar(p(z,1),p(z,2.65),.083,titanium);
  }
  deck.bar(p(-2,2.65),p(2,2.65),.048,steel);
  for (const lane of [-1.15,.28]) {
    for (const h of [1.27,2.38]) deck.bar(p(lane,h),p(lane+.85,1.82),.24,amber,1);
  }
  return {center:p(0,1.82),vertices:deck.vertices};
}

function drawBendMarkers(signs,view,solid,transparent) {
  for (const {center,vertices} of signs) {
    const offset=add(center,view.eye,-1);
    const range=Math.hypot(...offset);
    if (range>=96 || dot(offset,view.Z)<-3) continue;
    if (range<=68) {
      solid.vertices.push(...vertices);
    } else {
      const fade=1-smoothstep((range-68)/28);
      const first=transparent.vertices.length;
      transparent.vertices.push(...vertices);
      for (let i=first+9;i<transparent.vertices.length;i+=11) transparent.vertices[i]=fade;
    }
  }
}

function buildBridgeApproach({deck,lights,glass},track,pad,gate) {
  const start={...gate,p:roadPoint(pad.approach,0,.018,-pad.length/2)};
  const w=pad.width/2;
  const p=(x,h,t=0)=>blend(roadPoint(start,x,h),roadPoint(gate,x,h),t);
  deck.quad(p(-w,0),p(w,0),p(w,-.34),p(-w,-.34),INK,1);
  if (track.id===2) {
    // Fold the metal threshold down to the banked road, then feather its shadow.
    const lip=(d,h)=>[-1,1].map(side=>roadPoint(start,side*(w+.14*d),h,-d));
    const foot=d=>lip(d,0).map(point=>rampShadow(track,point));
    const rim=lip(.11,.044), bevel=lip(.34,.016), base=foot(.49);
    const plate=(a,b,color)=>deck.quad(a[0],a[1],b[1],b[0],color,1);
    plate(lip(0,0),rim,'#558575');
    plate(rim,bevel,'#123B33');
    plate(bevel,base,INK);
    for (const i of [0,1]) deck.quad(p(i?w:-w,0),rim[i],bevel[i],base[i],INK,1);
    for (const t of [.08,.32,.68,.92]) {
      const at=d=>blend(blend(rim[0],rim[1],t),blend(bevel[0],bevel[1],t),d);
      deck.bar(at(.32),at(.69),.066,'#D2AE61',1);
    }
    const contact=foot(.67);
    fadeRibbon(glass,base,contact,INK,.65,.32);
    fadeRibbon(glass,contact,foot(1.12),INK,.32,0);
  }
  for (const t of [.07,.36,.65]) {
    for (const x of [-w+.3,w-.3]) {
      deck.quad(p(0,.033,t+.18),p(x,.033,t),p(x,.033,t+.08),p(0,.033,t+.26),GOLD,1);
    }
    lights.glow(p(0,.1,t+.1),2.5,cyan,.35);
  }
  return start;
}

function rampShadow(track,point) {
  let s=track.entry;
  for (let i=0;i<4;i++) {
    const f=sampleTrackFrame(track,s);
    s+=dot(add(point,f.p,-1),f.T);
  }
  const f=sampleTrackFrame(track,s);
  return roadPoint(f,Math.min(track.halfWidth-.01,dot(add(point,f.p,-1),f.N)),.031);
}

function buildLightBridge(world,track,bridge) {
  const { deck,lights,glass } = world;
  const count=bridge.length-1;
  const mainEntry=sampleTrackFrame(track,track.entry);
  const at=i=>bridge[i];
  const pad=track.pads.find(p=>p.approach);
  const start=buildBridgeApproach(world,track,pad,at(0));
  const width=i=>mix(pad.width/2,RACE.bridgeWidth,smoothstep(1-(1-clamp(i/8,0,1))**2));
  // The arrow pad, expanding apron and bridge share the same cross sections.
  for (let i=-1; i<count; i++) {
    const a=i<0?start:at(i), b=at(i+1), wa=width(i),wb=width(i+1);
    const slab=(h,tint,mat)=>deck.quad(roadPoint(a,-wa,h),roadPoint(a,wa,h),
      roadPoint(b,wb,h),roadPoint(b,-wb,h),tint,mat);
    slab(0,i<8 || i%3 ? PINE : '#245F4E',1);
    slab(-.84,navy,0);
    for (const side of [-1,1]) {
      const fa=(h,d=0)=>roadPoint(a,side*(wa+d),h), fb=(h,d=0)=>roadPoint(b,side*(wb+d),h);
      deck.quad(fa(.018,-.22),fb(.018,-.22),fb(.018,-.06),fa(.018,-.06),mint,1);
      deck.quad(fa(0),fb(0),fb(-.095,.13),fa(-.095,.13),TEAL,1);
      deck.quad(fa(-.095,.13),fb(-.095,.13),fb(-.84),fa(-.84),navy,1);
      deck.quad(fa(-.26,.12),fb(-.26,.12),fb(-.41,.095),fa(-.41,.095),steel,1);
      if (i<10) {
        const foot=(point,d)=>rampShadow(track,point(0,d));
        glass.quad(foot(fa,0),foot(fb,0),foot(fb,.49),foot(fa,.49),INK,1,.47);
      }
      const inset=side<0 && track.id===0 ? 4 : 0;
      if (i>=10+inset && i<count-15-inset) {
        deck.bar(fa(.42),fb(.42),.13,mint,1);
        deck.bar(fa(.09),fb(.09),.16,steel);
        glass.quad(fa(.08),fb(.08),fb(.42),fa(.42),mint,1,.19);
        if (i%3===1) deck.bar(fa(-.58),fa(.5),.21,titanium);
      }
      if (i<8 && i%2===0) {
        const slash=(x,t)=>blend(roadPoint(a,side*x*wa,.034),roadPoint(b,side*x*wb,.034),t);
        deck.quad(slash(0,.69),slash(.82,.025),slash(.82,.30),slash(0,.965),i%4?IVORY:GOLD,1);
      }
    }
    if (i>=8) for (const d of [-3.9,0,3.9]) strip(deck,a,b,d,d===0?.066:.15,.022,mint,1);
    if (i>=8 && i%4===0) {
      for (const d of [-2.9,2.9]) {
        deck.bar(roadPoint(a,d,.041),roadPoint(b,0,.041),.104,mint,1);
      }
      lights.glow(roadPoint(a,0,.06),3.85,mint,.38);
    }
  }
  for (let i=12;i<114;i+=3) {
    const a=at(i),b=at(i+3);
    for (const side of [-1,1]) {
      const x=4.16*side;
      deck.bar(roadPoint(a,x,-.71),roadPoint(b,x,-2.38),.29,steel);
      deck.bar(roadPoint(a,x,-2.38),roadPoint(b,x,-.71),.18,GOLD);
      deck.bar(roadPoint(a,x,-2.38),roadPoint(b,x,-2.38),.42,titanium);
      deck.bar(roadPoint(a,x,-2.59),roadPoint(b,x,-2.59),.067,mint,1);
    }
    deck.bar(roadPoint(a,-4.16,-2.38),roadPoint(a,4.16,-2.38),.26,steel);
  }
  for (const i of [18,30,42,78,114]) {
    const frame=at(i);
    const pier=(x,y,z=0)=>roadPoint(frame,x,y,z);
    if (track.id===1) deck.tube(pier(0,-7),frame.B,3.1,9,6,'#91442d');
    deck.bar(pier(0,-2.38),pier(0,-12),1.95,titanium);
    deck.bar(pier(0,-10.6),pier(0,-12.7),2.63,steel);
    deck.bar(pier(0,-11.3),pier(0,-11.56),2.69,mint,1);
    for (const sign of [-1,1]) {
      deck.bar(pier(sign*.41,-7.5),pier(sign*4.16,-2.32),.96,steel);
      deck.bar(pier(0,-8.3),pier(0,-2.38,sign*5.2),.8,steel);
      deck.bar(pier(sign*.96,-10.55),pier(sign*.96,-6),.16,mint,1);
      lights.glow(pier(sign*3.9,-2.66),1.65,mint,.42);
    }
  }
  const span=(d,h,z=0)=>roadPoint(mainEntry,d,h,z);
  const mast=RACE.halfWidth+.56, beam=5.64, metal=track.id===2?INK:PINE;
  const frame=world.gate;
  frame.bar(span(-mast,beam,.21),span(mast,beam,.21),.48,metal);
  lights.bar(span(-mast,beam,-.06),span(mast,beam,-.06),.095,mint,1);
  for (const side of [-1,1]) {
    const post=(h,z=0)=>span(side*mast,h,z);
    frame.bar(post(-.82,.21),post(beam+.24,.21),.5,metal);
    frame.bar(post(4.24,.21),span(side*(mast-1.55),beam,.21),.23,steel);
    frame.bar(post(-.82,.21),post(1.56,.21),.68,steel);
    deck.bar(post(-.52,.21),span(side*(RACE.halfWidth-.26),-.52,.21),.54,metal);
    lights.bar(post(1.56,-.06),post(beam,-.06),.115,mint,1);
    for (const h of [.31,1.3]) deck.bar(post(h,.21),post(h+.14,.21),.7,GOLD,1);
    lights.glow(post(beam,-.09),1.28,mint,.63);
  }
  const f={...mainEntry,p:span(5.25,.09,-.12)};
  const p=(x,y,z=0)=>roadPoint(f,x,y,z);
  world.gate.quad(p(-4.25,4.19),p(4.25,4.19),p(4.25,5.78),p(-4.25,5.78),PINE,1);
  frame.bar(p(-4.32,4.19,.1),p(4.32,4.19,.1),.26,metal);
  for (const h of [4.19,5.78]) deck.bar(p(-4.25,h,-.06),p(4.25,h,-.06),.066,mint,1);
  for (const x of [-4.25,4.25]) deck.bar(p(x,4.19),p(x,5.78),.076,mint,1);
  panelLetters(deck,f,'SHORTCUT',4.99,.82,IVORY,-.12,1.21);
  if (track.id===2) {
    for (const sign of [-1,1]) {
      const right=sign>0, scale=right?.89:1, angle=right?.79:0;
      const axle=blendAxis(f.T,f.N,-angle), radial=blendAxis(f.N,f.T,angle);
      const hub=right?p(4.81,5.1,-.4):p(-5.08,4.93,-.21);
      const mount=add(hub,axle,right?.79:.54);
      frame.bar(add(mount,f.B,right?.48:.65),mount,.28,metal);
      frame.bar(mount,p(sign*4.15,4.93,.33),.23,metal);
      deck.tube(blend(hub,mount,.5),axle,.19,right?.92:.68,12,INK);
      deck.ring(hub,axle,.86*scale,.55*scale,24,GOLD,1);
      deck.tube(hub,axle,.32*scale,.38,12,steel);
      for (let n=0;n<10;n++) {
        const axis=blendAxis(radial,f.B,n*TAU/10);
        deck.bar(add(hub,axis,.81*scale),add(hub,axis,1.05*scale),.26*scale,steel);
        if (n%2===0) deck.bar(hub,add(hub,axis,.66*scale),.12*scale,INK);
      }
    }
  }
}

function buildStartAndFinish(world,track) {
  const { gate:deck,glass,lights } = world;
  const f = sampleTrackFrame(track,0);
  const p = (x,y,z=0) => roadPoint(f,x,y,z);
  for (let row=0;row<3;row++) {
    for (let i=-14;i<14;i++) {
      const x = i*.75, z = (row-1.5)*.75;
      const color = (i+row)%2 ? white : navy;
      deck.quad(p(x,.035,z),p(x+.75,.035,z),p(x+.75,.035,z+.75),p(x,.035,z+.75),color,1);
      const h = 4.76 + row*.47;
      glass.quad(p(x,h),p(x+.75,h),p(x+.75,h+.47),p(x,h+.47),color,1,.95);
    }
  }
  for (const sign of [-1,1]) {
    const x = 11.08*sign;
    for (const [height,radius,depth,color] of [[.09,1.29,.35,navy],[.34,1.11,.29,steel],
      [.507,1.01,.068,cyan],[.65,.89,.22,titanium]]) {
      deck.tube(p(x+sign*.44,height),f.B,radius,depth,12,color,color===cyan?1:0);
    }
    for (let i=0;i<8;i++) {
      const theta=TAU*i/8;
      deck.tube(p(x+sign*.44+1.14*Math.cos(theta),.287,1.14*Math.sin(theta)),f.B,.092,.108,6,steel);
    }
    deck.bar(p(x,-1.4),p(x,4.65),.96,navy);
    deck.bar(p(x,4.47),p(sign*8.77,6.27),.93,steel);
    deck.bar(p(x,1.4,-.59),p(x,4.65,-.59),.24,cyan,1);
    deck.bar(p(x,4.65,-.59),p(sign*8.77,6.27,-.59),.24,cyan,1);
    deck.bar(p(x,-.1,-.78),p(x,4.6,-.78),.065,white,1);
    lights.glow(p(x,4.55,-.68),2.73,cyan,.72);
    for (let i=0;i<4;i++) deck.bar(p(x+sign*.58,.28+i*.91),p(x+sign*.58,.75+i*.91),.319,amber,1);
  }
  deck.bar(p(-9,6.25),p(9,6.25),.53,navy);
  deck.bar(p(-9.1,6.52),p(9.1,6.52),.079,cyan,1);
  deck.bar(p(-10,4.74),p(10,4.74),.099,ice,1);
  deck.quad(p(-3.53,4.46,-.31),p(3.53,4.46,-.31),p(3.53,6.53,-.31),p(-3.53,6.53,-.31),navy);
  panelLetters(deck,f,'HELIOS',5.96,.73,white,-.405);
  buildStartingBays(world.bays,track);
}

function buildStartingBays(deck,track) {
  for (const {s,d} of GRID) {
    const bay = sampleTrackFrame(track,s);
    const q = (x,z) => roadPoint(bay,d+x,.036,z);
    for (const dir of [-1,1]) {
      deck.bar(q(dir*1.82,-2.4),q(dir*1.82,2.52),.074,white,1);
      deck.bar(q(dir*1.82,-2.4),q(dir*.97,-2.4),.074,white,1);
      deck.bar(q(dir*1.82,2.52),q(dir*1.31,2.52),.074,white,1);
    }
    deck.bar(q(-.84,-2.51),q(.84,-2.51),.076,amber,1);
  }
}

function buildWinnersPodium({podium,spotlights},track) {
  for (const stand of PODIUM) {
    const {s,d,deck,trim,inscription}=stand;
    const road=sampleTrackFrame(track,s);
    const f={ ...road, p:roadPoint(road,d) };
    const p=(x,h,z)=>roadPoint(f,x,h,z);
    const w=inscription?1.89:1.62, depth=2.65;
    const outline=(h,inset)=>{
      const a=w-inset,b=depth-inset,c=.31;
      return [[-a+c,-b],[a-c,-b],[a,-b+c],[a,b-c],[a-c,b],[-a+c,b],[-a,b-c],[-a,-b+c]]
        .map(([x,z])=>p(x,h,z));
    };
    const bands=inscription ? [
      [-.06,0,navy],[.15,0,steel],[.21,.064,trim],[.27,.085,titanium],
      [deck-.24,.085,PINE],[deck-.19,.007,steel],[deck-.099,.007,trim],
      [deck,0,PINE]
    ] : [[-.05,0,navy],[.08,0,steel],[deck,.06,trim]];
    let last;
    for (const [h,inset,color] of bands) {
      const loop=outline(h,inset);
      if (last) podium.join(last,loop,color,color===trim?1:0);
      last=loop;
    }
    podium.cap(last,inscription?PAPER:JADE,0);
    podium.join(outline(deck+.006,.105),outline(deck+.006,.156),trim,1);
    if (!inscription) continue;
    const middle=deck/2+.024, front=-depth+.052;
    const h=Math.min(.77,(deck-.48)*.79);
    const face=(x,y)=>p(x,y,front);
    podium.quad(face(-1.39,.277),face(1.39,.277),face(1.39,deck-.23),face(-1.39,deck-.23),INK,1);
    buildPodiumLettering(podium,spotlights,f,inscription,middle,h,trim,front-.078);
    for (const sign of [-1,1]) {
      const x=sign*1.46;
      podium.bar(face(x,.28),face(x,deck-.24),.078,trim,1);
      for (let i=0;i<5;i++) {
        const z=-1.68+i*.7;
        podium.bar(p(sign*(w-.072),.31,z),p(sign*(w-.073),deck-.29,z+.27),.16,steel);
      }
      spotlights.glow(p(x,deck-.095,-depth-.07),.98,trim,.56);
    }
  }
  for (const [d,s,dx,color] of [[-8.67,-4,4.5,cyan],[-5.32,-3.65,-4.84,'#ffb43b'],
    [1.18,-4.3,4.73,'#ffc766'],[5.8,-3.5,3.19,cyan],[8.31,-4.3,-3.12,'#ffc660']]) {
    const f=sampleTrackFrame(track,s);
    const origin=roadPoint(f,d,.4);
    const end=roadPoint(f,d+dx,11.5,3.5);
    const dir=unit(add(end,origin,-1));
    const intensity=d<0 ? .62 : 1;
    podium.tube(roadPoint(f,d,.21),f.B,.38,.43,12,steel);
    podium.tube(origin,dir,.284,.179,16,color,1);
    spotlights.glow(add(origin,dir,.18),1.16,color,.98*intensity);
    for (const [radius,alpha] of [[.98,.093],[.36,.16]]) {
      const a=spotlights.circle(origin,dir,.21,12);
      const b=spotlights.circle(end,dir,radius,12);
      fadeRibbon(spotlights,a,b,color,alpha*intensity,.006*intensity);
    }
  }
}

function fadeRibbon(mesh,start,end,color,nearAlpha,farAlpha) {
  const n=[0,1,0];
  const panels=start.length===2?1:start.length;
  for (let i=0;i<panels;i++) {
    const j=(i+1)%start.length;
    mesh.vertex(start[i],n,color,1,nearAlpha);
    mesh.vertex(start[j],n,color,1,nearAlpha);
    mesh.vertex(end[i],n,color,1,farAlpha);
    mesh.vertex(start[j],n,color,1,nearAlpha);
    mesh.vertex(end[j],n,color,1,farAlpha);
    mesh.vertex(end[i],n,color,1,farAlpha);
  }
}

const podiumOutlines = {
  1: [[[.4,2],[3.3,0],[5.6,0],[5.6,7.8],[8,7.8],[8,10],[.4,10],[.4,7.8],[3,7.8],[3,3],[.4,4.7]]],
  2: [[[0,0],[6.8,0],[8,1.2],[8,4.9],[6.8,6.1],[2.5,6.1],[2.5,7.8],[8,7.8],
    [8,10],[0,10],[0,5.1],[1.2,3.9],[5.5,3.9],[5.5,2.2],[0,2.2]]],
  3: [[[0,0],[6.8,0],[8,1.2],[8,4.1],[7.1,5],[8,5.9],[8,8.8],[6.8,10],[0,10],
    [0,7.8],[5.5,7.8],[5.5,6.1],[1.1,6.1],[1.1,3.9],[5.5,3.9],[5.5,2.2],[0,2.2]]],
  S: [[[8,0],[8,2.2],[2.5,2.2],[2.5,3.9],[6.8,3.9],[8,5.1],[8,8.8],[6.8,10],
    [0,10],[0,7.8],[5.5,7.8],[5.5,6.1],[1.2,6.1],[0,4.9],[0,1.2],[1.2,0]]],
  T: [[[0,0],[8,0],[8,2.3],[5.3,2.3],[5.3,10],[2.7,10],[2.7,2.3],[0,2.3]]],
  N: [[[0,0],[2.5,0],[5.6,5.6],[5.6,0],[8,0],[8,10],[5.5,10],[2.4,4.4],[2.4,10],[0,10]]],
  D: [[[0,0],[6.2,0],[8,1.8],[8,8.2],[6.2,10],[0,10]],
    [[2.5,2.2],[4.8,2.2],[5.5,2.9],[5.5,7.1],[4.8,7.8],[2.5,7.8]]],
  R: [[[0,0],[6.7,0],[8,1.3],[8,5.1],[6.7,6.4],[6,6.4],[8.2,10],[5.3,10],[3.3,6.5],[2.5,6.5],[2.5,10],[0,10]],
    [[2.5,2.2],[5.5,2.2],[5.5,4.3],[2.5,4.3]]]
};

function buildPodiumLettering(mesh,lights,frame,text,middle,height,metal,z) {
  const unitX=Math.max(.055,height*.104);
  for (let i=0;i<text.length;i++) {
    const loops=podiumOutlines[text[i]];
    const point=(x,y,depth=0)=>roadPoint(frame,((i-1)*9.8+x-4+(5-y)*.21)*unitX,
      middle+(5-y)*height/10,z+depth);
    const edges=[];
    const levels=new Set();
    for (const loop of loops) {
      let [a,b]=loop.at(-1);
      for (const [x,y] of loop) {
        mesh.quad(point(a,b),point(x,y),point(x,y,.077),point(a,b,.077),metal);
        levels.add(y);
        if (y!==b) edges.push({a,b,slope:(x-a)/(y-b),low:Math.min(b,y),high:Math.max(b,y)});
        a=x; b=y;
      }
    }
    const rows=[...levels].sort((a,b)=>a-b);
    const at=(edge,y)=>edge.a+edge.slope*(y-edge.b);
    const face=(edge,y)=>mesh.vertex(point(at(edge,y),y),[0,1-y/10,0],metal,5,1);
    for (let row=1;row<rows.length;row++) {
      const top=rows[row-1], bottom=rows[row], mid=(top+bottom)/2;
      const cuts=edges.filter(e=>e.low<mid && e.high>mid).sort((a,b)=>at(a,mid)-at(b,mid));
      for (let j=0;j<cuts.length;j+=2) {
        const left=cuts[j], right=cuts[j+1];
        face(left,top); face(right,top); face(left,bottom);
        face(left,bottom); face(right,top); face(right,bottom);
      }
    }
    lights.glow(point(4,5,-.06),height*.9,metal,.155);
  }
}

const glyphs = {
  H:['0600','4046','0343'], E:['40000646','0333'], L:['000646'], I:['0040','2026','0646'],
  O:['100105163645413010'], S:['400003434606'], R:['0600404303','2346'],
  T:['0040','2026'], C:['40000646'], U:['00064640']
};

function panelLetters(mesh,f,text,y,h,color,z,spacing=1) {
  for (let i=0; i<text.length; i++) {
    const cx = (i-text.length/2+.5)*h*spacing;
    for (const path of glyphs[text[i]]) {
      let last;
      for (let j=0; j<path.length; j+=2) {
        const pt = roadPoint(f,cx+(Number(path[j])-2)*h/6,y+(3-Number(path[j+1]))*h/6,z);
        if (last) mesh.bar(last,pt,.124*h,color,1);
        last=pt;
      }
    }
  }
}

function drawGateSignals(solid,light,race) {
  const frame = sampleTrackFrame(race.track,0);
  const colors=startingLights(race);
  for (let i=0; i<5; i++) {
    const color = colors[i];
    const p = roadPoint(frame,(i-2)*1.13,5.055,-.49);
    solid.tube(p,frame.T,.368,.115,20,steel);
    solid.tube(add(p,frame.T,-.063),frame.T,.309,.111,20,color,1);
    if (color!==titanium) light.glow(add(p,frame.T,-.16),1.16,color,.97);
  }
}

export function startingLights(race) {
  const red=race.phase==='grid'?3:race.phase==='countdown' && race.countdown>0?6-Math.ceil(race.countdown):0;
  return Array.from({length:5},(_,i)=>red===0?cyan:i<red?'#FF4026':INK);
}

function buildSolarTunnel({deck,glass,lights},track) {
  const [start,end] = track.tunnel;
  for (let s=start;s<=end;s+=5) {
    const a=sampleTrackFrame(track,s), b=sampleTrackFrame(track,s+5);
    const arch = f => [[-10.8,0],[-10.8,4.36],[-7.65,7.82],[7.65,7.82],[10.8,4.36],[10.8,0]]
      .map(([x,h])=>roadPoint(f,x,h));
    const one=arch(a), two=arch(b);
    for (let i=1;i<one.length;i++) {
      deck.bar(one[i-1],one[i],.56,steel);
      deck.bar(add(one[i-1],a.T,-.31),add(one[i],a.T,-.31),.165,amber,1);
      glass.quad(one[i-1],one[i],two[i],two[i-1],titanium,1,.61);
      if (i<5) {
        deck.bar(one[i],two[i],.32,navy);
        lights.glow(add(one[i],a.T,-.4),2.8,amber,.7);
      }
    }
  }
}

function buildOrbitalStation(mesh) {
  const count=84;
  const at = (r,i,z=0) => [Math.cos(i*TAU/count)*r,Math.sin(i*TAU/count)*r,z];
  for (let i=0;i<count;i++) {
    for (const r of [34,38,42]) {
      mesh.bar(at(r,i),at(r,i+1),r===38?1.11:.56,steel);
      if (i%4!==1) mesh.bar(at(r,i,-.7),at(r,i+1,-.7),.22,r===42?amber:cyan,1);
    }
    mesh.bar(at(34,i),at(42,i+1),.42,navy);
    mesh.bar(at(34,i),at(42,i-1),.27,steel);
    if (i%7===0) {
      mesh.bar(at(33,i),at(45,i),2.36,steel);
      mesh.bar(at(38,i,-1.6),at(43,i,-1.6),.83,white);
      mesh.bar(at(44,i),at(48,i),.37,amber,1);
      mesh.bar(at(34,i-2),at(29,i),.87,titanium);
      mesh.bar(at(34,i+2),at(29,i),.87,titanium);
      mesh.bar(at(29,i),at(37,i),.68,steel);
      mesh.bar(at(28,i),at(29,i),.79,cyan,1);
    }
  }
  for (const s of [-1,1]) {
    const join=at(39,63+s*8);
    mesh.bar(join,[s*11,-63,5],3.7,steel);
    mesh.bar([s*11,-63,5],[s*11,-75,5],5.4,titanium);
    mesh.bar(join,[0,-49,1],1.4,titanium);
  }
  mesh.bar([-11,-63,5],[11,-63,5],3,steel);
}

function stationPose(view,time) {
  const p = add(view.eye,[-165,-18,195]);
  const u = unit([.904,0,.426]);
  const v = blendAxis(up,cross(u,up),.33);
  const N = blendAxis(u,v,.093*Math.sin(time*.14)), B = blendAxis(v,u,-.093*Math.sin(time*.14));
  return { p,N,B,T:cross(N,B) };
}

function drawTrackItems(solid,glass,light,race,view) {
  if (race.phase === 'finished') return;
  const {track,clock}=race;
  for (let i=0;i<track.boxes.length;i++) {
    if (race.charges[i]>clock) continue;
    const box=track.boxes[i];
    const f=sampleTrackFrame(track,box.s);
    const diff=add(f.p,view.eye,-1);
    if (dot(diff,view.Z)<0 || Math.hypot(...diff)>95) continue;
    const color=[cyan,GOLD,'#B366AA'][box.color];
    const height=1.49+.103*Math.sin(clock*2.1+i);
    const p=roadPoint(f,box.d,height);
    const a=clock*1.9+i*.64;
    drawPickupCrystal(solid,glass,light,f,p,box.color,color,a);
    const foot=roadPoint(f,box.d,.084);
    light.ring(foot,f.B,.92,.853,28,color,1,.94);
    light.ring(foot,f.B,.45,.394,24,color,1,.64);
    light.glow(foot,1.13,color,.61);
    light.glow(p,1.43,color,.64);
  }
  for (const pulse of race.pulses) {
    let last;
    for (let i=0; i<19; i++) {
      const f=kartFrame(track,pulse,-i*.56);
      const p=roadPoint(f,pulse.d+Math.sin(clock*17-i*.53)*.46,1.39+.27*Math.sin(clock*15-i*.35));
      if (!i) {
        solid.ellipsoid(p,[.31,.31,.31],white,8,6,1);
        light.glow(p,2.4,'#ea68ff',1);
      } else {
        light.bar(last,p,.21-i*.01,i<7?cyan:'#eb4bff',1,1-i/21);
        light.glow(p,.95,'#ba38ff',.46);
      }
      last=p;
    }
  }
}

function drawPickupCrystal(solid,glass,light,f,p,kind,color,a) {
  const orbitAxis=blendAxis(f.B,blendAxis(f.N,f.T,a*.82),.48);
  light.ring(p,orbitAxis,.876,.825,32,color,1,.95);
  light.glow(add(p,blendAxis(f.N,f.T,a*.82+Math.PI/2),.85),.24,white,1);
  const ring=(n,r,h,phase)=>Array.from({length:n},(_,j)=>
    add(add(p,f.B,h),blendAxis(f.N,f.T,phase+j*TAU/n),r));
  const tips=[add(p,f.B,.71),add(p,f.B,-.71)];
  const faces=kind===0?4:kind===1?6:3;
  const rings=kind===0?[ring(4,.565,.08,a)]:
    kind===1?[ring(6,.5,.335,a),ring(6,.5,-.335,a)]:
      [ring(3,.63,.145,a),ring(3,.56,-.145,a+Math.PI/3)];
  if (rings.length>1) glass.join(rings[0],rings[1],color,1,.43);
  for (let i=0;i<faces;i++) {
    const j=(i+1)%faces;
    for (let side=0;side<2;side++) {
      const rim=side?rings.at(-1):rings[0];
      const x=rim[i], y=rim[j], tip=tips[side];
      solid.tri(x,y,tip,color);
      solid.bar(x,tip,.044,IVORY,1);
      solid.tri(blend(x,p,.41),blend(y,p,.41),blend(tip,p,.28),i%2?white:color,1);
      if (!side || rings.length>1) solid.bar(x,y,.025,white,1);
    }
    if (rings.length>1) solid.bar(rings[0][i],rings[1][i],.036,color,1);
  }
  if (kind===1) solid.tube(p,f.B,.196,.61,8,'#fff2b6',1);
  if (kind===2) {
    for (const sign of [-1,1]) {
      const dir=blendAxis(f.N,f.T,a*.61);
      solid.bar(add(add(p,dir,sign*.3),f.B,-.39),add(add(p,dir,sign*.63),f.B,.42),.082,color,1);
    }
  }
  for (const point of tips) light.glow(point,.45,color,.77);
}

const roadSlices=new WeakMap();

function surfaceUnderKart(track,k) {
  const f=kartFrame(track,k);
  if (k.deck) return {f,point:(x,z,h)=>roadPoint(f,k.d+x,k.deck+h,z)};
  if (!roadSlices.has(track)) {
    const main=Math.ceil(track.length/1.63), bridge=133;
    const section=frame=>({
      left:roadPoint(frame,-frame.halfWidth),right:roadPoint(frame,frame.halfWidth),normal:frame.B
    });
    roadSlices.set(track,{
      road:Array.from({length:main+1},(_,i)=>section(sampleTrackFrame(track,track.length*i/main))),
      ramp:Array.from({length:bridge+1},(_,i)=>section(sampleShortcutFrame(track,mix(track.entry,track.exit,i/bridge))))
    });
  }
  const {road,ramp}=roadSlices.get(track);
  const sections=k.shortcut?ramp:road;
  const interval=k.shortcut?track.exit-track.entry:track.length;
  const ratio=k.shortcut?track.bridgeRatio:1;
  const base=wrap(k.s,track.length)-(k.shortcut?track.entry:0);
  function point(x,z,h) {
    const d=clamp(k.d+x,-f.halfWidth,f.halfWidth);
    const s=base+z*ratio/clamp(1-f.curvature*d,.5,1.6);
    if (k.shortcut && (s<0 || s>interval)) return roadPoint(kartFrame(track,k,z),d,h);
    const along=(k.shortcut?s:wrap(s,interval))*(sections.length-1)/interval;
    const i=Math.min(sections.length-2,Math.floor(along)),t=along-i, u=.5+.5*d/f.halfWidth;
    const a=sections[i],b=sections[i+1];
    const p=[0,0,0];
    for (let j=0;j<3;j++) {
      const height=mix(a.normal[j],b.normal[j],t)*h;
      p[j]=u>t ? a.left[j]*(1-u)+a.right[j]*(u-t)+b.right[j]*t+height
        : a.left[j]*(1-t)+b.right[j]*u+b.left[j]*(t-u)+height;
    }
    return p;
  }
  return {f,point};
}

function drawContactShadow(mesh,project,x,z,rx,rz,segments) {
  const sample=(u,v)=>[project(x+rx*u,z+rz*v,RACE.shadowHeight),[u,v,0]];
  const ink=sample=>mesh.vertex(sample[0],sample[1],INK,3,.69);
  let left=sample(-1,-1),right=sample(1,-1);
  for (let i=1;i<=segments;i++) {
    const v=2*i/segments-1, a=sample(-1,v), b=sample(1,v);
    ink(left); ink(right); ink(a); ink(a); ink(right); ink(b);
    left=a;
    right=b;
  }
}

function drawHoverField(light,top,foot,lamp) {
  const ray=(side,fall)=>light.vertex(fall?foot:top,[side,fall,.51],lamp,4,.32);
  ray(-1,0); ray(1,0); ray(-1,1);
  ray(-1,1); ray(1,0); ray(1,1);
  light.glow(top,.43,lamp,.28);
  light.glow(foot,.62,lamp,.16);
}

function drawThrustersAndShadows(glass,light,race,k,pose,floor) {
  const {clock}=race, {point}=floor, paint=TEAMS[k.pilot];
  const yaw=k.yaw+k.yawSpin, sin=Math.sin(yaw),cos=Math.cos(yaw);
  const project=(x,z,h)=>point(x*cos+z*sin,z*cos-x*sin,h);
  drawContactShadow(glass,project,0,-.07,1.57,2.76,9);
  if (k.warning) drawTargetRing(light,floor,clock);
  for (const side of [-1,1]) {
    for (const z of [-1.221,1.167]) {
      const x=.798*side;
      drawContactShadow(glass,project,x,z,.69,.83,4);
      const top=roadPoint(pose,x,.064,z), foot=project(x,z,.041);
      drawHoverField(light,top,foot,paint.lamp);
      light.glow(roadPoint(pose,x,.46,z),.59,paint.lamp,.48);
    }
    drawExhaust(light,pose,k,side,clock,paint.lamp);
    light.glow(roadPoint(pose,side*.371,.643,-1.895),k.braking||k.drifting?.85:.47,'#ff1639',.9);
    if (k.drifting || k.spark) {
      const x=.798*side*cos-1.221*sin,z=-1.221*cos-.798*side*sin;
      drawDriftStream(light,floor,k,side,x,z,clock);
    }
  }
}

function drawExhaust(light,pose,k,side,clock,lamp) {
  const power=k.overdrive || k.turbo || k.pad;
  const port=roadPoint(pose,side*.393,.357,-2.017);
  const idle=k.deck || k.speed<1;
  light.glow(port,idle?.61:power?1.11:.64,lamp,idle?.52:.83);
  if (idle) return;
  const size=power?(k.overdrive?4.39:4.04)+.2*Math.sin(clock*29+side):
    (k.drifting?.76:.36+.013*Math.min(k.speed,55))*(.98+.049*Math.sin(clock*29+side));
  const layers=power?[[.258,1,k.overdrive?TEAL:'#E86A33',.94],[.205,.86,GOLD,.99],[.137,.69,IVORY,1]]:
    [[.216,1,GOLD,.91],[.132,.68,IVORY,.95]];
  const ripple=power && k.pilot===0;
  const profile=ripple?[[.1,1.12,1],[.23,.89,.95],[.37,.94,.91],[.52,.62,.85],
    [.64,.54,.78],[.76,.31,.74],[.86,.25,.62],[.94,.093,.45],[1,.008,.17]]:
    power?[[.12,1.09,.99],[.44,.75,.92],[.83,.23,.78],[1,.008,.41]]:
    [[.17,1.1,.84],[.58,.89,.47],[.86,.61,.18],[1,.39,0]];
  for (const [r,ratio,tint,alpha] of layers) {
    let ring=light.circle(port,pose.T,r,12);
    let last=alpha;
    for (const [t,width,density] of profile) {
      const u=t*ratio, phase=u*14-clock*22+side;
      let center=add(port,pose.T,-u*size);
      if (ripple) center=add(add(center,pose.N,.091*u*Math.sin(phase)),pose.B,.063*u*Math.cos(phase));
      const next=light.circle(center,pose.T,r*width,12);
      fadeRibbon(light,ring,next,tint,last,alpha*density);
      ring=next;
      last=alpha*density;
    }
  }
  if (power) {
    for (let i=0;i<5;i++) {
      const t=wrap(clock*2.7+i*.37+side*.12,1);
      const spark=(u,w)=>roadPoint(pose,side*(.56+u*(.1+i*.15))+w,
        .36+Math.sin(i*2.1+side)*u*.29,-2.02-u*size);
      const a=.09+t*.65, b=a+.22+i*.045;
      light.quad(spark(a,-.024),spark(a,.024),spark(b,.003),spark(b,-.003),[cyan,IVORY,'#E86A33'][i%3],1,.93);
    }
  }
}

function drawDriftStream(light,{point,f},k,side,x,z,clock) {
  const color=k.spark || k.tier===2?GOLD:TURBO[k.tier||1].color;
  const random=createRng(901+k.id*3+side);
  const outward=k.drifting?-k.sign:side;
  const slide=t=>outward*(.44*t+1.58*t*t);
  for (let i=0;i<16;i++) {
    const a=i/16,b=(i+1)/16;
    const trace=(t,w)=>point(x+w+slide(t),z-t*5.48,.067);
    for (const [w,tint,alpha] of [[.166,INK,.75],[.071,cyan,.98]]) {
      light.quad(trace(a,-w),trace(b,-w),trace(b,w),trace(a,w),tint,1,alpha*(1-a));
    }
  }
  for (let j=0;j<4;j++) {
    const flare=(t,edge)=>point(x+outward*(t*.29+t*t*(1.13+j*.61)),z-t*(4.13-j*.34),
      .21+edge+t*(j*.24+.33)-t*t*.4);
    for (let i=0;i<10;i++) {
      const a=i*.081,b=(i+1)*.081;
      const w=(1-a)*.045;
      light.quad(flare(a,w),flare(b,w),flare(b,-w),flare(a,-w),j%2?cyan:color,1,.99-a*.42);
    }
  }
  for (let n=0;n<44;n++) {
    const t=(random()+clock*(1.55+random()*.84))%1;
    const reach=2.54+random()*2.11, spread=(random()-.5)*2.2;
    const lift=.25+random()*.63, span=.038+random()*.152;
    const tint=n%5===0?cyan:n%4===0?IVORY:color;
    const path=u=>point(x+slide(u)+spread*u,z-reach*u,
      .15+.14*(1-u)+lift*4*u*(1-u));
    const head=path(t), width=.015+.027*random();
    for (let j=0;j<3;j++) {
      const a=path(Math.max(0,t-span*j/3)), b=path(Math.max(0,t-span*(j+1)/3));
      const axis=blendAxis(f.N,f.B,n*.69);
      const w=width*(1-j*.26);
      light.quad(add(a,axis,w),add(a,axis,-w),add(b,axis,-w*.67),add(b,axis,w*.67),
        tint,1,(1-t*.65)*(1-j*.27));
    }
    light.glow(head,.109+random()*.15,tint,1-t*.52);
    if (n%3===0) light.glow(head,.076,white,1);
  }
  light.glow(point(x,z,.19),.85,color,.91);
}

function drawTargetRing(light,{point},clock) {
  const r=2.52+.062*Math.sin(clock*14);
  const p=(a,w,h=.098)=>point(Math.sin(a)*w,Math.cos(a)*w,h);
  for (let i=0;i<72;i++) {
    if (i%12===11) continue;
    const a=i*TAU/72,b=(i+1)*TAU/72;
    light.quad(p(a,r),p(b,r),p(b,r-.145),p(a,r-.145),'#FF4D27',1,.99);
    if (i%12===5) {
      light.tri(p(a-.093,r+.31),p(a+.093,r+.31),p(a,r+.047),'#ff3a45',1,.98);
      light.glow(p(a,r,.18),.59,'#ff143c',.67);
    }
  }
}

function drawSlipstream(glass,race,k,pose) {
  const lead=slipstreamLeader(race,k);
  if (!lead) return;
  const {track,clock}=race;
  const gap=delta(lead.s,k.s,track.length)/(k.shortcut?track.bridgeRatio:1);
  const front=kartPose(track,lead), lane=kartFrame(track,k);
  const span=Math.max(.08,(gap-3.4)/3), flare=Math.min(.83,span*.39);
  const steps=26, bands=[[0,1,cyan,.23],[1,2,IVORY,.96],[3,4,cyan,.8]];
  for (const side of [-1,1]) {
    // Anchor the ends to the yawed wing and front pod. Only the approach tangent follows the road.
    const wing=roadPoint(front,side*.82,.62,-1.87);
    const out=roadPoint(front,side*(.82+flare),.47,-1.87-span);
    const outside=clamp(-side*k.yaw*1.9,0,1);
    const nose=roadPoint(pose,side*(.88+.21*outside),.35,1.5-.33*outside);
    const approach=add(add(nose,lane.T,span),lane.B,-.89*flare*outside);
    const into=add(approach,lane.N,side*flare*(.72+1.68*outside));
    const flow=clock*1.6+side*.23;
    let prev, lastAlpha=0;
    for (let i=0;i<=steps;i++) {
      const t=i/steps,u=1-t, swell=Math.sin(Math.PI*t);
      const center=wing.map((v,j)=>u*u*u*v+3*u*t*(u*out[j]+t*into[j])+t*t*t*nose[j]);
      const axis=blend(front.N,lane.N,t), up=blend(front.B,lane.B,t);
      const pt=x=>add(add(center,axis,side*x),up,x*.32);
      const pull=smoothstep(clamp((t-.79)/.21,0,1));
      const w=Math.sqrt(swell)*(1-.72*pull)*(.84+.13*Math.sin(10*t-clock*6+side));
      const alpha=k.slip*smoothstep(clamp(Math.min(t,u)*5,0,1));
      const edge=[pt(-.41*w),pt(-.065*w),pt(.065*w),pt(.19*w),pt(.27*w)];
      if (i===steps-2) {
        const strength=k.slip*clamp(span*2,0,1);
        glass.glow(center,.55,cyan,2.3*strength);
        glass.glow(center,.21,IVORY,3*strength);
      }
      if (prev) {
        for (const [a,b,tint,opacity] of bands) {
          fadeRibbon(glass,[prev[a],prev[b]],[edge[a],edge[b]],tint,lastAlpha*opacity,alpha*opacity);
        }
        // Short pulses travel from the leader toward the trailing kart.
        const pulse=wrap(flow-2*t,1);
        if (pulse<.31 && gap>7) {
          const shine=.72*Math.sin(Math.PI*pulse/.31);
          const inner=blend(prev[0],prev[1],.46);
          glass.quad(inner,blend(edge[0],edge[1],.46),blend(edge[0],edge[1],.69),
            blend(prev[0],prev[1],.69),IVORY,1,alpha*shine);
        }
      }
      prev=edge;
      lastAlpha=alpha;
    }
  }
}

function drawPhaseShield(glass,light,{point},clock,view) {
  const surface=(angle,latitude)=>{
    const r=2.58*Math.cos(latitude), a=angle+clock*.57;
    return point(r*Math.cos(a),r*Math.sin(a),.049+2.76*Math.sin(latitude));
  };
  const band=(h,r)=>Array.from({length:48},(_,i)=>point(r*Math.cos(i*TAU/48),r*Math.sin(i*TAU/48),h));
  light.join(band(.063,2.69),band(.063,2.51),cyan,1,.51);
  light.join(band(.09,2.608),band(.09,2.553),ice,1,.47);
  let last=band(.05,2.58);
  for (let j=1;j<=9;j++) {
    const row=Array.from({length:48},(_,i)=>surface(i*TAU/48-clock*.57,j*Math.PI/18));
    glass.join(last,row,JADE,1,.11);
    last=row;
  }
  const center=point(0,0,0);
  for (let row=0;row<4;row++) {
    for (let col=0;col<12;col++) {
      const a=TAU*(col+.5*(row%2))/12;
      const path=[];
      for (let i=0;i<6;i++) {
        const phi=i*TAU/6;
        path.push(surface(a+.29*Math.sin(phi),clamp(.19+row*.416+.262*Math.cos(phi),0,Math.PI/2)));
      }
      const depth=dot(add(path[0],center,-1),view.Z);
      const opacity=.18-.07*smoothstep(clamp(.5+depth*.41,0,1));
      for (let i=0;i<6;i++) light.bar(path[i],path[(i+1)%6],.012,cyan,1,opacity);
    }
  }
  light.glow(point(0,0,2.77),.92,cyan,.55);
}

function drawConfetti(solid,light,race,view) {
  const rng=createRng(race.seed+812);
  const elapsed=race.clock-race.celebration;
  for (let i=0;i<502;i++) {
    const z=7+rng()*17;
    const x=(rng()*2.66-1.86)*z/view.focus+.25*Math.sin(i+elapsed*1.6);
    const y=(wrap(rng()*1.16-elapsed*(.082+.096*rng()),1.16)-.52)*2*z/view.focus;
    const sx=640+360*view.focus*x/z,sy=360-360*view.focus*y/z;
    if (sx>272 && sx<663 && sy>127 && sy<312) continue;
    if (sx>209 && sx<542 && sy>555 && sy<688) continue;
    if (sx<356 && sy<109) continue;
    if (z<19 && sy>290 && sy<625 && sx>35 && sx<823 && (sy>457 || i%19!==0)) continue;
    const p=add(add(add(view.eye,view.X,x),view.Y,y),view.Z,z);
    const color=[RED,GOLD,TEAL,'#E86A33',JADE][i%5];
    const axis=blendAxis(view.X,view.Y,race.clock*2.3+i);
    if (i%7===0) {
      let last=p;
      for (let j=1;j<=7;j++) {
        const next=add(add(p,axis,j*.054),view.Y,.082*Math.sin(j*1.43+i));
        solid.bar(last,next,.042,color,1);
        last=next;
      }
    } else if (i%4===0) {
      for (const dir of [view.X,view.Y]) {
        light.bar(add(p,dir,-.125),add(p,dir,.125),.030,color,1);
      }
    } else {
      solid.bar(p,add(p,axis,.066+rng()*.152),.075,color,1);
    }
  }
}
