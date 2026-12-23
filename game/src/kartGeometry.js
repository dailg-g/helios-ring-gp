import { GOLD, INK, IVORY, PINE, RED, TAU, TEAMS } from './config.js';
import { add, cross, unit } from './track.js';

export function buildKartMesh(id) {
  const hull = new Mesh(), team = TEAMS[id];
  const { paint, chassis, lamp, stripe } = team;
  const carbon=INK, alloy='#B88B5F', black=PINE;
  hull.loft([[ -1.84,.44,.09,.36 ],[-1.32,.74,.02,.52],[.7,.68,0,.48],[1.82,.27,.13,.33]], chassis);
  hull.loft([[-1.61,.51,.18,.48],[-.56,.76,.1,.75],[.56,.61,.12,.65],[1.78,.28,.17,.48]], paint);
  hull.loft([[.42,.25,.42,.74],[1.48,.19,.29,.55],[1.93,.13,.24,.44]], stripe);
  hull.loft([[-.89,.47,.52,.8],[-.28,.54,.48,.92],[.45,.48,.48,.83],[1,.27,.42,.58]], carbon);
  hull.loft([[.08,.43,.65,.93],[.38,.42,.6,1.02],[.88,.26,.48,.66]], '#105478', 0, -1);
  hull.loft([[-1.68,.39,.33,.63],[-1.03,.55,.33,.79],[-.67,.42,.54,.96]], chassis);
  hull.loft([[-1.6,.18,.57,.66],[-1.03,.2,.64,.84],[-.73,.14,.7,1]], stripe);
  for (let j = 0; j < 5; j++) {
    const z = -1.52 + j*.118;
    hull.bar([-.136,.707+j*.031,z],[.136,.707+j*.031,z],.042,carbon);
  }
  hull.ellipsoid([0,.96,-.22],[.315,.32,.32],black,16,7);
  hull.ellipsoid([0,1.19,-.18],[.345,.35,.335],id===3?IVORY:id?paint:stripe,20,12);
  hull.ellipsoid([0,1.212,-.06],[.36,.212,.295],INK,20,8,-1);
  hull.ellipsoid([0,1.235,.005],[.345,.14,.26],GOLD,20,8,-1);
  hull.ellipsoid([0,1.41,-.19],[.093,.144,.26],id===3?RED:id?stripe:IVORY,16,8);
  hull.tube([0,1.062,-.18],[0,1,0],.328,.061,20,chassis);
  hull.tube([0,1.083,-.18],[0,1,0],.331,.014,20,lamp,1);
  hull.bar([0,1.422,-.434],[0,1.193,-.512],.073,paint);
  hull.bar([0,1.193,-.512],[0,1.099,-.48],.073,paint);
  for (const side of [-1,1]) {
    const x = n => side*n;
    hull.box([x(.316),1.17,-.23],[.071,.181,.18],chassis);
    hull.box([x(.349),1.18,-.23],[.018,.096,.115],lamp,1);
    hull.bar([x(.233),.91,-.28],[x(.375),.792,.035],.132,chassis);
    hull.bar([x(.375),.792,.035],[x(.197),.87,.28],.102,paint);
    hull.bar([x(.415),1.018,.325],[x(.227),.685,.85],.036,'#b9faff',1);
    hull.loft([[1.22,.26,.17,.36],[1.68,.38,.14,.31],[2.04,.183,.1,.24]],paint,x(.51));
    hull.loft([[1.27,.086,.22,.38],[1.78,.075,.155,.305],[2.045,.07,.1,.255]],stripe,x(.572));
    hull.bar([x(.25),.165,1.8],[x(.99),.195,1.63],.107,chassis);
    hull.bar([x(.71),.215,1.795],[x(1.01),.245,1.666],.065,lamp,1);
    hull.loft([[-1.21,.19,.18,.53],[-.49,.24,.16,.715],[.47,.197,.17,.68],[1.07,.106,.18,.46]],paint,x(.705));
    hull.loft([[-.82,.102,.48,.69],[-.28,.11,.49,.75],[.5,.121,.42,.695]],stripe,x(.719));
    hull.loft([[-1.21,.041,.25,.7],[-.85,.055,.195,.775],[.4,.028,.21,.52]],chassis,x(.864));
    hull.box([x(.706),.478,.83],[.23,.195,.24],carbon);
    hull.bar([x(.79),.55,.96],[x(.602),.55,.96],.03,alloy);
    hull.quad([x(.95),.27,-.54],[x(.95),.27,-.26],[x(.95),.605,.08],[x(.95),.605,-.2],stripe);
    for (const z of [-1.221,1.167]) buildPodMesh(hull, team, side, z);
    buildVectorTurbine(hull,x(.393),lamp,side);
    hull.bar([x(.032),.47,-1.84],[x(.09),.47,-1.84],.048,alloy);
  }
  buildWingAndTail(hull, team);
  addRaceNumber(hull,id+1);
  return hull;
}

function buildVectorTurbine(mesh,x,lamp,side) {
  const axis=[0,0,1], center=z=>[x,.357,z];
  mesh.tube(center(-1.67),axis,.293,.55,20,'#0d1729');
  mesh.tube(center(-1.866),axis,.275,.182,20,'#809db1');
  mesh.tube(center(-1.951),axis,.236,.035,20,'#081629');
  mesh.ring(center(-1.978),axis,.224,.184,20,lamp,1);
  mesh.ring(center(-1.98),axis,.183,.094,20,'#2e7893');
  const blade=(r,a,z)=>[x+r*Math.cos(a),.357+r*Math.sin(a),z];
  for (let i=0;i<10;i++) {
    const a=i*TAU/10, twist=side*.257;
    mesh.quad(blade(.183,a,-1.985),blade(.18,a+.43,-1.986),
      blade(.091,a+twist+.32,-1.995),blade(.091,a+twist,-1.996),'#091324');
  }
  mesh.tube(center(-1.988),axis,.109,.021,20,lamp,1);
  mesh.tube(center(-2),axis,.075,.014,20,'#eaffff',1);
}

export function buildPodMesh(mesh, team, side, z) {
  const x = .798*side, axis = [0,1,0], metal = '#AF8A62';
  mesh.bar([side*.4,.288,z+.13],[x,.262,z],.208,team.chassis);
  mesh.bar([side*.42,.356,z-.18],[x,.36,z],.128,metal);
  mesh.tube([x,.21,z],axis,.33,.31,14,INK);
  mesh.tube([x,.111,z],axis,.348,.118,14,metal);
  mesh.tube([x,.214,z],axis,.34,.076,14,team.lamp,1);
  mesh.tube([x,.319,z],axis,.351,.115,14,team.chassis);
  mesh.tube([x,.392,z],axis,.317,.081,14,team.paint);
  mesh.ring([x,.441,z],axis,.292,.22,16,metal);
  mesh.ring([x,.444,z],axis,.218,.132,16,team.lamp,1);
  mesh.tube([x,.448,z],axis,.131,.042,14,team.chassis);
  mesh.tube([x,.476,z],axis,.061,.022,10,'#e6ffff',1);
  mesh.ring([x,.049,z],axis,.287,.162,16,team.lamp,1);
  mesh.tube([x,.056,z],axis,.256,.106,14,'#1c344d');
  mesh.bar([x+side*.314,.306,z-.108],[x+side*.314,.306,z+.108],.052,team.stripe);
}

export function buildWingAndTail(mesh, team) {
  const { paint, stripe, chassis, lamp } = team;
  mesh.loft([[-1.81,.54,.49,.683],[-1.32,.64,.46,.753],[-1,.46,.51,.77]],paint);
  for (const s of [-1,1]) {
    mesh.bar([s*.288,.613,-1.464],[s*.34,.985,-1.622],.114,chassis);
    mesh.bar([s*.288,.645,-1.464],[s*.34,.966,-1.622],.059,stripe);
    mesh.bar([s*.216,.627,-1.822],[s*.519,.614,-1.822],.071,RED,1);
    mesh.bar([s*.288,.645,-1.853],[s*.48,.64,-1.853],.026,'#ffc2ac',1);
    mesh.loft([[-1.924,.055,.819,1.059],[-1.556,.046,.751,1.143],[-1.352,.043,.84,1.003]],team.name==='NOVA'?RED:stripe,s*.994);
    mesh.bar([s*.953,1.026,-1.912],[s*.998,1.056,-1.57],.038,lamp,1);
  }
  mesh.loft([[-1.872,.996,.79,.861],[-1.636,.946,.787,.855]],chassis);
  mesh.loft([[-1.865,.98,.931,1.033],[-1.563,1.01,.948,1.02],[-1.392,.82,.924,.991]],paint);
  for (const s of [-1,1]) {
    mesh.bar([s*.478,1.019,-1.809],[s*.625,1.015,-1.486],.066,stripe);
    mesh.bar([s*.58,1.019,-1.81],[s*.726,1.015,-1.49],.031,chassis);
    mesh.bar([s*.44,.985,-1.876],[s*.921,.985,-1.876],.046,stripe);
  }
  mesh.box([0,.944,-1.876],[.487,.245,.048],INK);
  for (const s of [-1,1]) {
    mesh.bar([s*.269,.982,-1.884],[s*.423,.982,-1.884],.038,lamp,1);
  }
}

function addRaceNumber(mesh,number) {
  const numerals=['0006464000','122026','004043030646','00404606 0343','4046 000343'];
  const mark = (cx,cy,scale,digit,point) => {
    for (const stroke of numerals[digit].split(' ')) {
      let a;
      for (let i=0;i<stroke.length;i+=2) {
        const y=3-Number(stroke[i+1]);
        const b=point(cx+(Number(stroke[i])-2+.18*y)*scale,cy+y*scale);
        if (a) mesh.bar(a,b,1.26*scale,IVORY,1);
        a=b;
      }
    }
  };
  const aft=(x,y)=>[x,y,-1.911];
  mark(-.083,.943,.025,0,aft);
  mark(.083,.943,.025,number,aft);
  for (const side of [-1,1]) {
    mesh.box([side*.913,.409,0],[.097,.329,.704],INK);
    const point=(u,v)=>[side*.964,v,u*side];
    mesh.quad(point(-.35,.246),point(.35,.246),point(.35,.575),point(-.35,.575),INK);
    mark(-.093,.41,.031,0,point);
    mark(.093,.41,.031,number,point);
  }
}

const palette = new Map();

function rgb(hex) {
  if (typeof hex !== 'string') return hex;
  if (!palette.has(hex)) {
    const n = parseInt(hex.slice(1), 16);
    palette.set(hex, [(n>>16)/255, ((n>>8)&255)/255, (n&255)/255]);
  }
  return palette.get(hex);
}

function radialBasis(axis) {
  const a = unit(cross(axis, Math.abs(axis[1]) > .93 ? [1,0,0] : [0,1,0]));
  return [a, cross(axis, a)];
}

export class Mesh {
  constructor() { this.vertices = []; }

  vertex(p, n, color, material, alpha) {
    const c = rgb(color);
    this.vertices.push(p[0],p[1],p[2], n[0],n[1],n[2], c[0],c[1],c[2],alpha,material);
  }

  tri(a,b,c,color,material=0,alpha=1) {
    const n = cross(add(b,a,-1),add(c,a,-1));
    const normal = Math.hypot(...n) > .0000001 ? unit(n) : [0,1,0];
    for (const p of [a,b,c]) this.vertex(p,normal,color,material,alpha);
  }

  quad(a,b,c,d,color,material=0,alpha=1) {
    this.tri(a,b,c,color,material,alpha);
    this.tri(a,c,d,color,material,alpha);
  }

  box([x,y,z],[w,h,l],color,material=0) {
    this.loft([[z-l/2,w/2,y-h/2,y+h/2],[z+l/2,w/2,y-h/2,y+h/2]],color,x,material);
  }

  loft(sections,color,x=0,material=0) {
    let last;
    for (const [z,w,y,h] of sections) {
      const q = Math.min(w*.33,(h-y)*.32);
      const rim = [[x-w,y,z],[x+w,y,z],[x+w,h-q,z],[x+w-q,h,z],[x-w+q,h,z],[x-w,h-q,z]];
      if (last) this.join(last,rim,color,material);
      if (!last || z === sections.at(-1)[0]) this.cap(rim,color,material);
      last = rim;
    }
  }

  cap(rim,color,mat,alpha=1) {
    for (let i=2; i<rim.length; i++) this.tri(rim[0],rim[i-1],rim[i],color,mat,alpha);
  }

  join(a,b,color,mat,alpha=1) {
    for (let i=0; i<a.length; i++) {
      const j = (i+1)%a.length;
      this.quad(a[i],b[i],b[j],a[j],color,mat,alpha);
    }
  }

  bar(a,b,size,color,mat=0,alpha=1) {
    const dir = add(b,a,-1);
    if (Math.hypot(...dir)<.00001) return;
    const [u,v] = radialBasis(unit(dir));
    const rim = p => [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y]) => add(add(p,u,x*size/2),v,y*size/2));
    const one = rim(a), two = rim(b);
    this.join(one,two,color,mat,alpha);
    this.cap(one,color,mat,alpha);
    this.cap(two,color,mat,alpha);
  }

  circle(p,axis,radius,n) {
    const [u,v] = radialBasis(axis);
    return Array.from({length:n},(_,i) => add(add(p,u,radius*Math.cos(i*TAU/n)),v,radius*Math.sin(i*TAU/n)));
  }

  tube(p,axis,radius,h,n,color,mat=0) {
    const a = this.circle(add(p,axis,-h/2),axis,radius,n);
    const b = this.circle(add(p,axis,h/2),axis,radius,n);
    this.join(a,b,color,mat);
    this.cap(a,color,mat);
    this.cap(b,color,mat);
  }

  ring(p,axis,r1,r2,n,color,mat=0,alpha=1) {
    this.join(this.circle(p,axis,r1,n),this.circle(p,axis,r2,n),color,mat,alpha);
  }

  ellipsoid(p,r,nColor,slices,stacks,mat=0,alpha=1) {
    let last;
    for (let i=0; i<=stacks; i++) {
      const a = Math.PI*(i/stacks-.5);
      const ring = Array.from({length:slices},(_,j) => {
        const b = TAU*j/slices;
        return [p[0]+r[0]*Math.cos(a)*Math.cos(b),p[1]+r[1]*Math.sin(a),p[2]+r[2]*Math.cos(a)*Math.sin(b)];
      });
      if (last) this.join(last,ring,nColor,mat,alpha);
      last = ring;
    }
  }

  glow(p,r,color,alpha=.5) {
    for (const [x,y] of [[-1,-1],[1,-1],[1,1],[1,1],[-1,1],[-1,-1]]) {
      this.vertex(p,[x,y,r],color,2,alpha);
    }
  }
}
