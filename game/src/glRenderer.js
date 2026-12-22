import { GRID, PODIUM, RACE, TAU, TEAMS, TURBO, clamp, mix, smoothstep, wrap } from './config.js';
import { createRng } from './random.js';
import { add, blend, blendAxis, cross, dot, kartFrame, roadPoint, sampleShortcutFrame, sampleTrackFrame, unit } from './track.js';
import { buildKartMesh, Mesh } from './kartGeometry.js';
import { kartPose } from './physics.js';

export function createGlRenderer(canvas, track) {
  const gl = canvas.getContext('webgl2', {
    alpha: false, antialias: true, preserveDrawingBuffer: true
  });
  if (!gl) throw new Error('WebGL2 is unavailable. Enable hardware acceleration and reload.');
  const sky = linkProgram(gl, skyVertex, skyFragment, ['uClock','uView','uFocus']);
  const skyTriangle = gl.createVertexArray();
  gl.bindVertexArray(skyTriangle);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0,2,gl.FLOAT,false,8,0);
  gl.clearColor(.031,.071,.141,1);
  const solid = linkProgram(gl, meshVertex, meshFragment,
    ['uOrigin','uBasis','uEye','uView','uFocus','uFlash']);
  const world = buildRaceWorld(track);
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
  for (const part of [world.deck,world.bays,world.glass,world.lights,world.station,
    world.podium,world.spotlights,...world.cars]) {
    assets.set(part,upload(part,false));
    part.vertices = null;
  }
  const stream = upload(null,true);
  let blendMode = '';
  function begin(view, race) {
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(sky.program);
    gl.uniform1f(sky.uClock, race.clock);
    gl.uniformMatrix3fv(sky.uView,false,[...view.X,...view.Y,...view.Z]);
    gl.uniform1f(sky.uFocus,view.focus);
    gl.bindVertexArray(skyTriangle);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(solid.program);
    gl.uniform3fv(solid.uEye, view.eye);
    gl.uniformMatrix3fv(solid.uView, false, [...view.X,...view.Y,...view.Z]);
    gl.uniform1f(solid.uFocus, view.focus);
    blendMode = 'opaque';
  }
  function draw(mesh, pose=identity, mode='opaque', flash=0) {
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
        gl.blendFunc(gl.SRC_ALPHA, mode === 'light' ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
      }
    }
    gl.uniform1f(solid.uFlash, flash);
    gl.uniform3fv(solid.uOrigin,pose.p);
    gl.uniformMatrix3fv(solid.uBasis,false,[...pose.N,...pose.B,...pose.T]);
    gl.bindVertexArray(asset.vao);
    gl.drawArrays(gl.TRIANGLES,0,asset.count);
  }
  return { world, begin, draw };
}

export function renderFrame3D(renderer, race) {
  const { world, begin, draw } = renderer;
  const view = raceCamera(race);
  const solid = new Mesh(), transparent = new Mesh(), light = new Mesh();
  begin(view,race);
  draw(world.station,stationPose(view,race.clock));
  draw(world.deck);
  drawBendMarkers(world.signs,view,solid,transparent);
  const ceremony=race.phase==='finished';
  draw(ceremony ? world.podium : world.bays);
  const cars = race.podium ?? race.karts;
  for (const k of cars) {
    if (k.finished) continue;
    const pose = kartPose(race.track,k);
    const depth = dot(add(pose.p,view.eye,-1),view.Z);
    if (k.id && !ceremony && (depth < 3.3 || depth > 180)) continue;
    if (k.id && !ceremony && depth < view.lag-2.8 && Math.abs(dot(add(pose.p,view.eye,-1),view.X)) < 2.45) continue;
    const flash = k.hitInvuln && Math.sin(race.clock*28)>0 ? .44 : 0;
    draw(world.cars[k.id],pose,'opaque',flash);
    const floor=surfaceUnderKart(race.track,k);
    drawThrustersAndShadows(transparent,light,race,k,pose,floor);
    if (k.shield > 0) drawPhaseShield(transparent,light,floor,race.clock);
  }
  drawTrackItems(solid,transparent,light,race,view);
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
const cyan = '#22f0ff', amber = '#ff8a2b', mint = '#39ffae', ice = '#c6ffff';
const titanium = '#1e2b3d', steel = '#506780', navy = '#0b1829', white = '#f1f8ff';
const up = [0,1,0];

function podiumCamera(track) {
  const height=5.74, yaw=.307;
  const eye=roadPoint(sampleTrackFrame(track,-24),-2.35,height);
  const X=[Math.cos(yaw),0,-Math.sin(yaw)];
  const Z=blendAxis([Math.sin(yaw),0,Math.cos(yaw)],up,-.171);
  const Y=cross(Z,X);
  return { eye,X,Y,Z,lag:13.75,height,focus:1/Math.tan(25.5*Math.PI/180) };
}

export function raceCamera(race) {
  if (race.phase==='finished') return podiumCamera(race.track);
  const grid = race.phase === 'grid' ? 1 : race.phase === 'countdown' ?
    smoothstep(clamp(race.countdown / 1.2, 0, 1)) : 0;
  const drift = race.shot === 'drift', final = race.shot === 'final';
  const k = race.karts[0];
  const boost = clamp(Math.max(k.turbo,k.overdrive,k.pad)*1.9,0,1);
  const base = kartFrame(race.track,k);
  const insideTurn = clamp(base.curvature*k.d,0,.56);
  const lag = final ? 12 : drift ? 9.75 : mix(7.7 + .58*boost + 6*insideTurn,10.62,grid);
  const height = Math.max(2.2, final ? 8.15 : drift ? 3.82 : mix(3.52,5.47,grid));
  const f = kartFrame(race.track,k,-lag);
  const d = k.d*.52 + (drift ? .65 : final ? -5.64 : 5.16*grid);
  const eye = roadPoint(f,d,height);
  const target = roadPoint(base,k.d,1.24);
  const axis = unit(add(target,eye,-1));
  const right = unit(cross(base.B,axis));
  const yaw = drift ? -.199 : final ? .024 : mix(-.019*k.side,.021,grid);
  const fov = drift ? 51 : final ? 54 : mix(49 + 6*boost,48.5,grid);
  const focus = 1/Math.tan(fov*Math.PI/360);
  const straight = blendAxis(axis,right,yaw);
  const X = blendAxis(right,axis,-yaw);
  const pitch = final ? .052 : drift ? .082 : grid===1 ? .136 :
    mix(fitChasePitch(kartPose(race.track,k),eye,straight,cross(axis,right),focus),.136,grid);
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
  vPlane = corner * vec2(0.8888889, 0.5);
  gl_Position = vec4(corner, 1.0, 1.0);
}`;

const skyFragment = `#version 300 es
precision highp float;
in vec2 vPlane;
out vec4 pixel;
uniform float uClock;
uniform mat3 uView;
uniform float uFocus;

float hash(vec2 p){
  vec3 h = fract(p.xyx * vec3(.1031,.1030,.0973));
  h += dot(h,h.yzx+33.33);
  return fract((h.x+h.y)*h.z);
}
float clouds(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
    mix(hash(i+vec2(0,1)),hash(i+1.0),f.x),f.y);
}
float stars(vec2 p, float scale){
  vec2 cell = p*scale;
  float a = hash(floor(cell));
  float r = length(fract(cell)-.5);
  return smoothstep(.952,1.0,a)*(1.0-smoothstep(.0,.028+.063*a,r));
}
void main(){
  vec3 viewDir = normalize(uView * vec3(vPlane*2.,uFocus));
  vec2 p = vec2(atan(viewDir.x,viewDir.z),asin(clamp(viewDir.y,-1.,1.)));
  vec3 sky = vec3(.031,.071,.141);
  float dust = clouds(p*vec2(4.,9.))*.7+clouds(p*vec2(13.,17.))*.3;
  sky += vec3(.077,.11,.235)*dust*exp(-abs(p.y-.2*p.x-.1)*5.);
  sky += vec3(.04,.16,.25)*exp(-abs(p.y+.063)*7.);
  sky += vec3(.62,.85,1.)*(stars(p,48.)+stars(p,93.)*.63);
  float phase = uClock*.052;
  vec3 pole = normalize(vec3(.012-.139*sin(phase),-.036-.136*cos(phase),1.));
  vec3 east = normalize(cross(vec3(0.,1.,0.),pole));
  vec3 north = cross(pole,east);
  vec3 sunDir = normalize(pole - .313*east + .23*north);
  vec2 tangent = vec2(dot(viewDir,east),dot(viewDir,north));
  float facing = dot(viewDir,pole);
  vec2 q = tangent/(.377*max(.09,facing));
  if(facing<0.) q=vec2(9.);
  float r = length(q);
  float ray = length(viewDir-sunDir);
  float flare = abs(dot(viewDir-sunDir,north));
  vec3 gold = vec3(1.,.53,.19);
  sky += gold*(.037/(ray+.012)+.4*exp(-4.*ray));
  sky += gold*.83*exp(-70.*flare-5.*ray);
  sky += vec3(1.,.92,.57)*(1.-smoothstep(.032,.041,ray));
  vec3 air = mix(vec3(.12,.58,1.),vec3(1.,.78,.48),smoothstep(.26,.93,-q.x));
  sky += air*(.65*exp(-abs(r-1.)*23.)+.18*exp(-abs(r-1.)*6.));
  vec2 belt = mat2(.965,-.262,.262,.965)*q;
  if(r < 1.){
    float z = sqrt(max(0.,1.-r*r));
    vec3 normal = vec3(q,z);
    float light = clamp(dot(normal, normalize(vec3(-.88,.47,.16))),0.,1.);
    float latitude = belt.y+.21*z;
    vec2 samplePos = vec2(belt.x+uClock*.005,latitude);
    float swirl = clouds(samplePos*vec2(4.,9.))+.41*clouds(samplePos*vec2(10.,27.));
    float line = latitude + .04*swirl + .014*sin(19.*latitude+6.*belt.x);
    float bands = .45+.26*sin(24.*line)+.14*sin(64.*line)+.11*cos(141.*line)+.04*cos(351.*line);
    bands += .26*clouds(vec2(14.*samplePos.x,135.*line));
    vec3 body = mix(vec3(.024,.125,.34),vec3(.11,.74,.92),bands);
    body = mix(body,vec3(.65,.963,1.),.83*smoothstep(.84,1.21,bands));
    body *= .19 + .96*pow(light,.65);
    body += vec3(.024,.066,.15)*(1.-light);
    body += vec3(.15,.76,1.)*pow(1.-z,3.1);
    body += vec3(.97,.91,.69)*pow(1.-z,7.)*(.35+light);
    sky = body;
  }
  float orbit = length(vec2(belt.x,belt.y*4.8));
  if(orbit>1.115 && orbit<2.56 && (belt.y<0. || r>1.)){
    float shell = smoothstep(1.115,1.3,orbit) * (1.-smoothstep(2.03,2.55,orbit));
    float division = smoothstep(.002,.028,abs(orbit-1.64));
    float band = .38+.15*sin(orbit*35.)+.1*sin(orbit*90.)+.05*sin(orbit*232.);
    float rim = exp(-180.*abs(orbit-1.72))+.7*exp(-155.*abs(orbit-2.37));
    vec3 ring = mix(vec3(.57,.84,1.),vec3(1.,.83,.6),smoothstep(.21,1.2,-belt.x));
    sky = mix(sky,ring,shell*division*band);
    sky += ring*rim;
  }
  sky += gold*.32*exp(-abs(r-1.)*27.-ray*6.);
  sky += vec3(.7,.4,.21)*exp(-220.*flare-2.*ray);
  pixel = vec4(sky,1.);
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
out vec3 vNormal;
out vec3 vDelta;
out vec4 vTint;
flat out float vMat;
void main(){
  vDelta = uBasis*position + uOrigin - uEye;
  vec3 v = vDelta*uView;
  vNormal = uBasis*normal;
  if(material==2.) v.xy += normal.xy*normal.z;
  if(material==4.) v.x += normal.x*normal.z;
  if(material>=2.) vNormal = normal;
  vMat=material;
  vTint=tint;
  gl_Position=vec4(v.xy*uFocus*vec2(.5625,1.),v.z*1.00048-.24006,v.z);
}`;

const meshFragment = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vDelta;
in vec4 vTint;
flat in float vMat;
uniform float uFlash;
out vec4 pixel;
void main(){
  vec3 color = vTint.rgb;
  float alpha = vTint.a;
  if(vMat==2. || vMat==3.){
    float r = dot(vNormal.xy,vNormal.xy);
    alpha *= vMat==2. ? pow(max(0.,1.-sqrt(r)),2.35) : 1.-smoothstep(.08,1.,r);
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
    vec3 sun = normalize(vec3(-.64,.75,-.46));
    float diffuse = max(dot(sun,n),0.);
    float rim = pow(1.-max(0.,dot(n,eye)),3.);
    vec3 refl = reflect(-eye,n);
    float shine = pow(max(dot(refl,sun),0.),26.);
    vec3 fill = vec3(.49,.58,.73)+n.y*.14;
    color *= fill+vec3(.64,.56,.41)*diffuse;
    color += vec3(.074,.156,.226)*rim + vec3(.72,.6,.47)*shine;
    color += vec3(.042,.049,.077)*smoothstep(.11,.31,refl.y);
    if(vMat<0.){
      color += vec3(.17,.36,.53)*max(0.,refl.y)+.36*rim;
      color += vec3(.47,.9,1.)*(1.-smoothstep(.0,.085,abs(refl.y-.36)));
    }
  }
  float haze = smoothstep(26.,185.,length(vDelta));
  color=mix(color,vec3(.12,.242,.396),haze*.72);
  pixel=vec4(mix(color,vec3(.84,1.,1.),uFlash),alpha);
}`;

export function buildRaceWorld(track) {
  const world = { deck:new Mesh(), glass:new Mesh(), lights:new Mesh(), station:new Mesh(), signs:[],
    podium:new Mesh(), spotlights:new Mesh(), bays:new Mesh(), cars: TEAMS.map((_,i) => buildKartMesh(i)) };
  buildCircuit(world,track);
  buildLightBridge(world,track);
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

function buildCircuit(world,track) {
  const { deck, glass, lights } = world;
  const segments = Math.ceil(track.length/1.63);
  const step = track.length/segments;
  const at = s => sampleTrackFrame(track,s);
  const edge = track.halfWidth;
  for (let i=0; i<segments; i++) {
    const s = step*i;
    const a = at(s), b = at(s+step);
    const left = (d,h) => roadPoint(a,d,h);
    const right = (d,h) => roadPoint(b,d,h);
    const opening = (s > track.entry-3 && s < track.entry+27) || (s > track.exit-37 && s < track.exit+3);
    const roadColor = (i>>2)%2 ? '#213047' : titanium;
    strip(deck,a,b,0,2*edge,0,roadColor);
    strip(deck,a,b,0,2*edge,-.76,navy);
    if (i%3 === 0) {
      const seam = at(s+.072);
      strip(deck,a,seam,0,2*edge,.009,'#47586c');
    }
    for (const lane of [-7,-3.5,3.5,7]) strip(deck,a,b,lane,.044,.008,'#52647c');
    if (i%4 < 2) strip(deck,a,b,0,.138,.016,'#9bcee0',1);
    for (const dir of [-1,1]) {
      const e = edge*dir;
      const lamp = (a.curvature > .006 ? dir < 0 : dir > 0) ? amber : cyan;
      const open = dir === 1 && opening;
      strip(deck,a,b,dir*9.65,1.7,.011,navy);
      strip(deck,a,b,dir*8.83,.085,.019,open ? mint : lamp,1);
      strip(deck,a,b,dir*9.05,.035,.019,white,1);
      if (i%2 === 0) {
        deck.quad(left(dir*9.24,.02),left(dir*9.95,.02),right(dir*9.95,.02),
          right(dir*9.29,.02),i%4 === 0 ? '#849aad' : steel);
      }
      deck.quad(left(e,0),right(e,0),right(e,-.83),left(e,-.83),steel);
      deck.quad(left(e,-.14),right(e,-.14),right(e,-.29),left(e,-.29),lamp,1);
      if (open) continue;
      const far = e+dir*.24;
      glass.quad(left(e,0),right(e,0),right(far,1.06),left(far,1.06),lamp,1,.15);
      for (const [low,high] of [[.096,.247],[.86,.925],[1,1.085]]) {
        const x0 = e+dir*low*.24, x1 = e+dir*high*.24;
        deck.quad(left(x0,low),right(x0,low),right(x1,high),left(x1,high),lamp,1);
      }
      strip(deck,a,b,far,.22,1.089,lamp,1);
      if (i%3 === 0) {
        const top = roadPoint(a,e+dir*.42,1.28,.47);
        deck.bar(left(e,-.27),top,.38,steel);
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
    if (pad.approach) {
      buildBridgeApproach(world,pad);
      continue;
    }
    for (let i=0;i<8;i++) {
      const a = at(pad.s-4+i), b = at(pad.s-3+i);
      strip(deck,a,b,pad.d,pad.width,.037,'#036779',1);
      for (const x of [-1.98,1.98]) strip(deck,a,b,pad.d+x,.162,.044,cyan,1);
    }
    for (let i=-3;i<4;i+=1.83) {
      const f = at(pad.s+i);
      for (const side of [-1.83,1.83]) {
        const p = (x,z) => roadPoint(f,pad.d+x,.074,z);
        deck.quad(p(0,0),p(side,-1.16),p(side,-.32),p(0,.87),ice,1);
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

function buildBridgeApproach({deck,lights},pad) {
  const pavement=(x,z,h)=>roadPoint(pad.approach,x,h,z);
  const edge=pad.width/2;
  const end=pad.length/2;
  deck.quad(pavement(-edge,-end,.052),pavement(edge,-end,.052),pavement(edge,end,.052),
    pavement(-edge,end,.052),'#055a72',1);
  for (const x of [-edge,edge]) deck.bar(pavement(x,-end,.085),pavement(x,end,.085),.107,cyan,1);
  for (const z of [-2.1,.3,2.7]) {
    for (const x of [-1.82,1.82]) {
      deck.quad(pavement(0,z+.31,.088),pavement(x,z-1.31,.088),pavement(x,z-.63,.088),
        pavement(0,z+.99,.088),ice,1);
    }
    lights.glow(pavement(0,z,.14),2.5,cyan,.35);
  }
}

function buildLightBridge(world,track) {
  const { deck,lights,glass } = world;
  const count = 133;
  const at = i => sampleShortcutFrame(track,mix(track.entry,track.exit,i/count));
  for (let i=0; i<count; i++) {
    const a = at(i), b = at(i+1);
    strip(deck,a,b,0,9.2,0,i%3 ? '#06475c' : '#0c5862',1);
    strip(deck,a,b,0,9.2,-.84,navy);
    for (const side of [-1,1]) {
      const x=side*RACE.bridgeWidth;
      const fa=(h)=>roadPoint(a,x,h), fb=(h)=>roadPoint(b,x,h);
      deck.quad(fa(0),fb(0),fb(-.84),fa(-.84),steel);
      deck.quad(fa(-.17),fb(-.17),fb(-.34),fa(-.34),mint,1);
      if (i>=10 && i<count-15) {
        deck.bar(fa(.42),fb(.42),.13,mint,1);
        deck.bar(fa(.09),fb(.09),.16,steel);
        glass.quad(fa(.08),fb(.08),fb(.42),fa(.42),mint,1,.19);
        if (i%3===1) deck.bar(fa(-.58),fa(.5),.21,titanium);
      }
    }
    for (const d of [-4.47,-3.9,0,3.9,4.47]) strip(deck,a,b,d,d===0?.066:.15,.022,mint,1);
    if (i%4===0) {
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
      deck.bar(roadPoint(a,x,-2.38),roadPoint(b,x,-.71),.18,'#8ea7b9');
      deck.bar(roadPoint(a,x,-2.38),roadPoint(b,x,-2.38),.42,titanium);
      deck.bar(roadPoint(a,x,-2.59),roadPoint(b,x,-2.59),.067,mint,1);
    }
    deck.bar(roadPoint(a,-4.16,-2.38),roadPoint(a,4.16,-2.38),.26,steel);
  }
  for (const i of [18,30,42,78,114]) {
    const frame=at(i);
    const pier=(x,y,z=0)=>roadPoint(frame,x,y,z);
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
  const f = at(0);
  const p = (x,y,z=0) => roadPoint(f,x,y,z);
  for (const sign of [-1,1]) {
    const x = sign*4.59;
    const rim = [p(x,.05),p(x,3.64),p(sign*3.66,4.19),p(0,4.19)];
    for (let j=1;j<rim.length;j++) {
      glass.bar(rim[j-1],rim[j],.51,mint,1,.17);
      lights.bar(rim[j-1],rim[j],.13,mint,1,.85);
      lights.glow(rim[j-1],2,mint,.8);
    }
    deck.bar(p(x,.02),p(x,.62),.34,steel);
    deck.bar(p(x,.52),p(x,.63),.36,mint,1);
  }
  deck.quad(p(-4.25,4.19),p(4.25,4.19),p(4.25,5.78),p(-4.25,5.78),'#032c30');
  for (const h of [4.19,5.78]) deck.bar(p(-4.25,h),p(4.25,h),.066,mint,1);
  for (const x of [-4.25,4.25]) deck.bar(p(x,4.19),p(x,5.78),.076,mint,1);
  panelLetters(deck,f,'SHORTCUT',4.99,.81,mint,-.12,1.21);
}

function buildStartAndFinish(world,track) {
  const { deck,glass,lights } = world;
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
      [deck-.24,.085,'#162b43'],[deck-.19,.007,steel],[deck-.099,.007,trim],
      [deck,0,'#30516c']
    ] : [[-.05,0,navy],[.08,0,steel],[deck,.06,trim]];
    let last;
    for (const [h,inset,color] of bands) {
      const loop=outline(h,inset);
      if (last) podium.join(last,loop,color,color===trim?1:0);
      last=loop;
    }
    podium.cap(last,inscription?'#344b62':'#1e3348',0);
    podium.join(outline(deck+.006,.105),outline(deck+.006,.156),trim,1);
    if (!inscription) continue;
    const middle=deck/2+.024, front=-depth+.052;
    const h=Math.min(.77,(deck-.48)*.79);
    const face=(x,y)=>p(x,y,front);
    podium.quad(face(-1.39,.277),face(1.39,.277),face(1.39,deck-.23),face(-1.39,deck-.23),'#061528');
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
  for (let i=0;i<start.length;i++) {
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
  return Array.from({length:5},(_,i)=>red===0?cyan:i<red?'#ff4039':titanium);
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
    const color=[cyan,'#ffbf37','#d87aff'][box.color];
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
      glass.tri(x,y,tip,color,1,.34);
      solid.bar(x,tip,.043,color,1);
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
  const ink=sample=>mesh.vertex(sample[0],sample[1],'#000412',3,.58);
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
  const {clock}=race, {point}=floor, paint=TEAMS[k.id];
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
  const size=(power?2.43:k.drifting?.76:.36+.013*Math.min(k.speed,55))*(.98+.049*Math.sin(clock*29+side));
  for (const [r,ratio,tint,alpha] of [[.192,1,cyan,.47],[.102,.68,'#f6ffff',.83]]) {
    let ring=light.circle(port,pose.T,r,12);
    let last=alpha;
    for (const [t,width,density] of [[.17,1.1,.84],[.58,.89,.47],[.86,.61,.18],[1,.39,0]]) {
      const center=add(port,pose.T,-t*size*ratio);
      const next=light.circle(center,pose.T,r*width,12);
      fadeRibbon(light,ring,next,tint,last,alpha*density);
      ring=next;
      last=alpha*density;
    }
  }
  if (power) {
    for (let i=1;i<=5;i++) light.glow(add(port,pose.T,-size*i/6),.74,cyan,.48-i*.066);
  }
}

function drawDriftStream(light,{point,f},k,side,x,z,clock) {
  const color=k.spark || k.tier===2?'#ff771c':TURBO[k.tier||1].color;
  const random=createRng(901+k.id*3+side);
  const outward=k.drifting?-k.sign:side;
  const slide=t=>outward*(.44*t+1.58*t*t);
  for (let i=0;i<16;i++) {
    const a=i/16,b=(i+1)/16;
    const trace=(t,w)=>point(x+w+slide(t),z-t*5.48,.067);
    for (const [w,tint,alpha] of [[.143,color,.36],[.039,cyan,.81]]) {
      light.quad(trace(a,-w),trace(b,-w),trace(b,w),trace(a,w),tint,1,alpha*(1-a));
    }
  }
  for (let j=0;j<4;j++) {
    const flare=(t,edge)=>point(x+outward*(t*.29+t*t*(1.13+j*.61)),z-t*(4.13-j*.34),
      .21+edge+t*(j*.24+.33)-t*t*.4);
    for (let i=0;i<10;i++) {
      const a=i*.081,b=(i+1)*.081;
      const w=(1-a)*.016;
      light.quad(flare(a,w),flare(b,w),flare(b,-w),flare(a,-w),color,1,.89-a);
    }
  }
  for (let n=0;n<44;n++) {
    const t=(random()+clock*(1.55+random()*.84))%1;
    const reach=2.54+random()*2.11, spread=(random()-.5)*2.2;
    const lift=.25+random()*.63, span=.038+random()*.152;
    const tint=n%7===0?cyan:n%4===0?'#ffd16a':color;
    const path=u=>point(x+slide(u)+spread*u,z-reach*u,
      .15+.14*(1-u)+lift*4*u*(1-u));
    const head=path(t), width=.008+.012*random();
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
    light.quad(p(a,r),p(b,r),p(b,r-.084),p(a,r-.084),'#ff233f',1,.97);
    if (i%12===5) {
      light.tri(p(a-.093,r+.31),p(a+.093,r+.31),p(a,r+.047),'#ff3a45',1,.98);
      light.glow(p(a,r,.18),.59,'#ff143c',.67);
    }
  }
}

function drawPhaseShield(glass,light,{point},clock) {
  const surface=(angle,latitude)=>{
    const r=2.58*Math.cos(latitude), a=angle+clock*.57;
    return point(r*Math.cos(a),r*Math.sin(a),.049+2.76*Math.sin(latitude));
  };
  const band=(h,r)=>Array.from({length:48},(_,i)=>point(r*Math.cos(i*TAU/48),r*Math.sin(i*TAU/48),h));
  light.join(band(.063,2.69),band(.063,2.51),cyan,1,.95);
  light.join(band(.09,2.608),band(.09,2.553),ice,1,.95);
  let last=band(.05,2.58);
  for (let j=1;j<=9;j++) {
    const row=Array.from({length:48},(_,i)=>surface(i*TAU/48-clock*.57,j*Math.PI/18));
    glass.join(last,row,'#25dffe',1,.083);
    last=row;
  }
  for (let row=0;row<4;row++) {
    for (let col=0;col<12;col++) {
      const a=TAU*(col+.5*(row%2))/12;
      const path=[];
      for (let i=0;i<6;i++) {
        const phi=i*TAU/6;
        path.push(surface(a+.29*Math.sin(phi),clamp(.19+row*.416+.262*Math.cos(phi),0,Math.PI/2)));
      }
      for (let i=0;i<6;i++) light.bar(path[i],path[(i+1)%6],.021,cyan,1,.53);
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
    if (sx>306 && sx<626 && sy>142 && sy<296) continue;
    if (z<19 && sy>290 && sy<625 && sx>35 && sx<823 && (sy>457 || i%19!==0)) continue;
    const p=add(add(add(view.eye,view.X,x),view.Y,y),view.Z,z);
    const color=i%3?'#ffbf38':cyan;
    const axis=blendAxis(view.X,view.Y,race.clock*2.3+i);
    if (i%9===0) {
      let last=p;
      for (let j=1;j<=7;j++) {
        const next=add(add(p,axis,j*.054),view.Y,.082*Math.sin(j*1.43+i));
        solid.bar(last,next,.036,color,1);
        last=next;
      }
    } else if (i%4===0) {
      for (const dir of [view.X,view.Y]) light.bar(add(p,dir,-.063),add(p,dir,.063),.016,ice,1);
      light.glow(p,.48,color,.89);
    } else {
      solid.bar(p,add(p,axis,.049+rng()*.112),.042,color,1);
    }
  }
}
