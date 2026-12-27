'use strict';

const canvas = document.querySelector('#scene');
const glCanvas = document.createElement('canvas');
canvas.appendChild(glCanvas);
const gl = glCanvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' });
if (!gl) {
  canvas.innerHTML = '<div style="padding:2rem;color:#f1e9dc;font:14px sans-serif">WebGL is unavailable in this browser. Enable hardware acceleration to drive.</div>';
  throw new Error('WebGL is required to run Leclerc Sunset Lap.');
}

const floatPrecision = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT).precision ? 'highp' : 'mediump';
const vertexShader = `
  precision ${floatPrecision} float;
  attribute vec3 aPosition;
  attribute vec3 aColor;
  attribute vec3 aNormal;
  uniform mat4 uViewProjection;
  uniform vec3 uCamera;
  uniform vec3 uSun;
  uniform float uUnlit;
  uniform float uAlpha;
  varying vec3 vColor;
  varying vec3 vWorld;
  varying float vLight;
  varying vec3 vNormal;
  void main() {
    gl_Position = uViewProjection * vec4(aPosition, 1.0);
    vWorld = aPosition;
    vColor = aColor;
    vNormal = normalize(aNormal);
    vLight = uUnlit > 0.5 ? 1.0 : (0.32 + max(dot(normalize(aNormal), normalize(uSun)), 0.0) * 0.74);
  }`;
const fragmentShader = `
  precision ${floatPrecision} float;
  uniform vec3 uCamera;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uUnlit;
  uniform float uAlpha;
  uniform vec3 uFirePosition[3];
  uniform vec3 uFireColor[3];
  uniform float uFireIntensity[3];
  uniform ${floatPrecision} float uDayPhase;
  uniform ${floatPrecision} float uRaceProgress;
  varying vec3 vColor;
  varying vec3 vWorld;
  varying float vLight;
  varying vec3 vNormal;
  float hash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float noise(vec2 p) {
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.0-2.0*f);
    return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x),f.y);
  }
  float fbm(vec2 p) {
    float v=0.0, a=0.5;
    for(int i=0;i<4;i++){v+=noise(p)*a;p*=2.02;a*=0.5;}
    return v;
  }
  void main() {
    vec3 skyDir=normalize(vWorld-vec3(0.0,10.0,0.0));
    if(abs(length(vWorld-vec3(0.0,10.0,0.0))-980.0)<24.0) {
      float h=skyDir.y;
      float dusk=clamp(uRaceProgress*0.68+uDayPhase*0.32,0.0,1.0);
      vec3 horizon=mix(vec3(0.91,0.69,0.43),vec3(0.70,0.42,0.36),dusk);
      vec3 mid=mix(vec3(0.74,0.51,0.43),vec3(0.48,0.34,0.43),dusk);
      vec3 zenith=mix(vec3(0.30,0.38,0.48),vec3(0.20,0.23,0.34),dusk);
      vec3 sky=mix(horizon,mid,smoothstep(-0.02,0.25,h));
      sky=mix(sky,zenith,smoothstep(0.25,0.92,h));
      vec3 sunDir=normalize(vec3(-235.0,mix(88.0,5.0,uRaceProgress),-480.0));
      float sunDot=dot(skyDir,sunDir);
      float halo=exp(-max(0.0,1.0-sunDot)*95.0);
      float disc=smoothstep(0.9994,0.99985,sunDot);
      float cloud=fbm(vec2(skyDir.x*42.0+uDayPhase*0.12,skyDir.z*38.0+skyDir.y*14.0));
      float cloudMask=smoothstep(0.42,0.57,cloud)*smoothstep(-0.03,0.13,h)*(1.0-smoothstep(0.82,0.96,h));
      vec3 cloudColor=mix(vec3(0.55,0.48,0.48),vec3(0.94,0.72,0.56),clamp(sunDot*0.75+0.4,0.0,1.0));
      sky=mix(sky,cloudColor,cloudMask*0.16);
      sky+=vec3(0.62,0.33,0.16)*halo*0.45;
      sky=mix(sky,vec3(1.0,0.84,0.63),disc);
      gl_FragColor=vec4(sky,uAlpha);
      return;
    }
    vec3 linearColor = pow(max(vColor, vec3(0.0)), vec3(2.2));
    float asphaltMask=step(0.12,vColor.r)*(1.0-step(0.23,vColor.r))*(1.0-step(0.13,abs(vColor.r-vColor.g)));
    float aggregate=(noise(vWorld.xz*5.2)-0.5)*0.075*asphaltMask;
    linearColor*=1.0+aggregate;
    vec3 lit = linearColor * vLight;
    vec3 normal=normalize(vNormal);
    vec3 sunDir=normalize(vec3(-235.0,mix(88.0,5.0,uRaceProgress),-480.0));
    vec3 viewDir=normalize(uCamera-vWorld);
    float spec=pow(max(dot(reflect(-sunDir,normal),viewDir),0.0),30.0);
    float redPaint=step(0.18,vColor.r)*step(vColor.g,0.28)*step(vColor.b,0.22);
    lit+=vec3(1.0,0.76,0.52)*spec*redPaint*0.38;
    for(int i=0;i<3;i++){
      float fireFalloff=exp(-distance(vWorld,uFirePosition[i])*.035)*uFireIntensity[i];
      float fireDiffuse=max(dot(normal,normalize(uFirePosition[i]-vWorld)),0.0)*fireFalloff;
      float fireSpec=pow(max(dot(reflect(normalize(vWorld-uFirePosition[i]),normal),viewDir),0.0),24.0)*fireFalloff;
      lit+=pow(uFireColor[i],vec3(2.2))*(fireDiffuse*.28+fireSpec*redPaint*.22);
    }
    float fog = smoothstep(uFogNear, uFogFar, distance(vWorld, uCamera));
    vec3 duskFog=mix(uFogColor,vec3(0.42,0.31,0.34),clamp(uRaceProgress*0.45,0.0,0.5));
    vec3 color = mix(lit, pow(duskFog, vec3(2.2)), fog);
    gl_FragColor = vec4(pow(max(color, vec3(0.0)), vec3(1.0 / 2.2)), uAlpha);
  }`;
function compileShader(type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
  return shader;
}
const program = gl.createProgram();
gl.attachShader(program, compileShader(gl.VERTEX_SHADER, vertexShader));
gl.attachShader(program, compileShader(gl.FRAGMENT_SHADER, fragmentShader));
gl.linkProgram(program);
if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
gl.useProgram(program);
const attrs = {
  position: gl.getAttribLocation(program, 'aPosition'),
  color: gl.getAttribLocation(program, 'aColor'),
  normal: gl.getAttribLocation(program, 'aNormal')
};
const uniforms = {
  vp: gl.getUniformLocation(program, 'uViewProjection'),
  camera: gl.getUniformLocation(program, 'uCamera'),
  sun: gl.getUniformLocation(program, 'uSun'),
  fog: gl.getUniformLocation(program, 'uFogColor'),
  fogNear: gl.getUniformLocation(program, 'uFogNear'),
  fogFar: gl.getUniformLocation(program, 'uFogFar'),
  unlit: gl.getUniformLocation(program, 'uUnlit'),
  dayPhase: gl.getUniformLocation(program, 'uDayPhase'),
  raceProgress: gl.getUniformLocation(program, 'uRaceProgress'),
  alpha: gl.getUniformLocation(program, 'uAlpha')
  ,firePosition: gl.getUniformLocation(program, 'uFirePosition[0]'),
  fireColor: gl.getUniformLocation(program, 'uFireColor[0]'),
  fireIntensity: gl.getUniformLocation(program, 'uFireIntensity[0]')
};
const staticBuffer = gl.createBuffer();
const carBuffer = gl.createBuffer();
const shadowBuffer = gl.createBuffer();
const particleProgram = gl.createProgram();
gl.attachShader(particleProgram, compileShader(gl.VERTEX_SHADER, `
  precision ${floatPrecision} float;
  attribute vec3 aPosition;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aAlpha;
  uniform mat4 uViewProjection;
  uniform vec3 uCamera;
  varying vec3 vColor;
  varying float vAlpha;
  void main(){
    gl_Position=uViewProjection*vec4(aPosition,1.0);
    float depth=max(1.0,distance(aPosition,uCamera));
    gl_PointSize=clamp(aSize*150.0/depth,1.5,36.0);
    vColor=aColor;
    vAlpha=aAlpha;
  }`));
gl.attachShader(particleProgram, compileShader(gl.FRAGMENT_SHADER, `
  precision ${floatPrecision} float;
  varying vec3 vColor;
  varying float vAlpha;
  void main(){
    vec2 p=gl_PointCoord-vec2(.5);
    float r=length(p);
    if(r>.5)discard;
    float core=1.0-smoothstep(.04,.31,r);
    float halo=exp(-r*r*22.0)*.35;
    gl_FragColor=vec4(vColor, vAlpha*(core+halo));
  }`));
gl.linkProgram(particleProgram);
if(!gl.getProgramParameter(particleProgram,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(particleProgram));
const particleAttributes={
  position:gl.getAttribLocation(particleProgram,'aPosition'),
  color:gl.getAttribLocation(particleProgram,'aColor'),
  size:gl.getAttribLocation(particleProgram,'aSize'),
  alpha:gl.getAttribLocation(particleProgram,'aAlpha')
};
const particleUniforms={
  vp:gl.getUniformLocation(particleProgram,'uViewProjection'),
  camera:gl.getUniformLocation(particleProgram,'uCamera')
};
const particleBuffer=gl.createBuffer();
const MAX_PARTICLES=1450;
const particleArray=new Float32Array(MAX_PARTICLES*8);
const fireworks={particles:[],rockets:[],elapsed:0,nextLaunch:0,launchCount:0,lights:[]};
gl.enable(gl.DEPTH_TEST);
gl.depthFunc(gl.LEQUAL);
gl.disable(gl.CULL_FACE);

const staticVertices = [];
const carVertices = [];
const PI = Math.PI;
const DAY_LENGTH = 180;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const color = (hex) => [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255];
const v3 = (x = 0, y = 0, z = 0) => [x, y, z];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

function emitTriangle(target, a, b, c, rgb, forcedNormal) {
  const n = forcedNormal || norm(cross(sub(b, a), sub(c, a)));
  for (const p of [a, b, c]) target.push(p[0], p[1], p[2], rgb[0], rgb[1], rgb[2], n[0], n[1], n[2]);
}
function emitQuad(target, a, b, c, d, rgb, normal) {
  emitTriangle(target, a, b, c, rgb, normal);
  emitTriangle(target, a, c, d, rgb, normal);
}
function rotatePoint(p, r) {
  let [x, y, z] = p;
  let c = Math.cos(r[0]), s = Math.sin(r[0]); [y, z] = [y * c - z * s, y * s + z * c];
  c = Math.cos(r[1]); s = Math.sin(r[1]); [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(r[2]); s = Math.sin(r[2]); [x, y] = [x * c - y * s, x * s + y * c];
  return [x, y, z];
}
function box(target, pos, size, hex, rotation = [0, 0, 0]) {
  const [w, h, d] = size.map(x => x / 2);
  const corners = [
    [-w,-h,-d],[w,-h,-d],[w,h,-d],[-w,h,-d],
    [-w,-h,d],[w,-h,d],[w,h,d],[-w,h,d]
  ].map(p => add(rotatePoint(p, rotation), pos));
  const rgb = color(hex);
  const faces = [[0,1,2,3],[5,4,7,6],[4,0,3,7],[1,5,6,2],[3,2,6,7],[4,5,1,0]];
  for (const [a,b,c,d] of faces) emitQuad(target, corners[a], corners[d], corners[c], corners[b], rgb);
}
function sphere(target, pos, radius, hex, scale = [1, 1, 1], rings = 9, segments = 14) {
  const rgb = color(hex);
  const grid = [];
  for (let y = 0; y <= rings; y++) {
    const lat = -PI / 2 + PI * y / rings;
    const row = [];
    for (let x = 0; x <= segments; x++) {
      const lon = 2 * PI * x / segments;
      const p = [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)];
      row.push(add(pos, [p[0] * radius * scale[0], p[1] * radius * scale[1], p[2] * radius * scale[2]]));
    }
    grid.push(row);
  }
  for (let y = 0; y < rings; y++) for (let x = 0; x < segments; x++) {
    emitQuad(target, grid[y][x], grid[y][x + 1], grid[y + 1][x + 1], grid[y + 1][x], rgb);
  }
}
function cylinder(target, pos, radiusTop, radiusBottom, height, hex, rotation = [0, 0, 0], segments = 12) {
  const rgb = color(hex), top = [], bottom = [];
  for (let i = 0; i <= segments; i++) {
    const a = i * 2 * PI / segments;
    top.push(add(rotatePoint([radiusTop * Math.cos(a), height / 2, radiusTop * Math.sin(a)], rotation), pos));
    bottom.push(add(rotatePoint([radiusBottom * Math.cos(a), -height / 2, radiusBottom * Math.sin(a)], rotation), pos));
  }
  for (let i = 0; i < segments; i++) {
    emitQuad(target, bottom[i], bottom[i + 1], top[i + 1], top[i], rgb);
    emitTriangle(target, add(pos, rotatePoint([0,height/2,0], rotation)), top[i], top[i+1], rgb);
    emitTriangle(target, add(pos, rotatePoint([0,-height/2,0], rotation)), bottom[i+1], bottom[i], rgb);
  }
}
function cone(target, pos, radius, height, hex, rotation = [0, 0, 0], segments = 10) {
  cylinder(target, pos, 0.025, radius, height, hex, rotation, segments);
}
function ribbon(target, samples, halfWidth, hex, y, normal = [0, 1, 0]) {
  const rgb = color(hex);
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i], n = s.normal;
    const p0 = [s.p[0] - n[0] * halfWidth, y + s.p[1], s.p[2] - n[2] * halfWidth];
    const p1 = [s.p[0] + n[0] * halfWidth, y + s.p[1], s.p[2] + n[2] * halfWidth];
    const next = samples[(i + 1) % samples.length], nn = next.normal;
    const p2 = [next.p[0] + nn[0] * halfWidth, y + next.p[1], next.p[2] + nn[2] * halfWidth];
    const p3 = [next.p[0] - nn[0] * halfWidth, y + next.p[1], next.p[2] - nn[2] * halfWidth];
    emitQuad(target, p0, p3, p2, p1, rgb, normal);
  }
}
function stripe(samples, side, offset, width, hex, y = 0.045) {
  const rgb = color(hex), pts = [];
  for (const s of samples) {
    const center = add(s.p, mul(s.normal, side * offset));
    pts.push([center[0], y + s.p[1], center[2]]);
  }
  for (let i = 0; i < pts.length; i++) {
    const s = samples[i], next = pts[(i + 1) % pts.length];
    const left = [s.normal[0] * width / 2, 0, s.normal[2] * width / 2];
    const left2 = [samples[(i + 1) % pts.length].normal[0] * width / 2, 0, samples[(i + 1) % pts.length].normal[2] * width / 2];
    emitQuad(staticVertices, sub(pts[i], left), sub(next, left2), add(next, left2), add(pts[i], left), rgb, [0, 1, 0]);
  }
}

function catmullRom(points, t) {
  const n = points.length, scaled = t * n, i = Math.floor(scaled), f = scaled - i;
  const p0 = points[(i - 1 + n) % n], p1 = points[i % n], p2 = points[(i + 1) % n], p3 = points[(i + 2) % n];
  return [0,1,2].map(k => 0.5 * ((2*p1[k]) + (-p0[k]+p2[k])*f + (2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*f*f + (-p0[k]+3*p1[k]-3*p2[k]+p3[k])*f*f*f));
}
const controlPoints = [
  [-92,0],[-101,-26],[-91,-55],[-66,-76],[-31,-84],[9,-80],
  [48,-67],[79,-47],[96,-19],[95,10],[79,37],[52,57],
  [18,68],[-15,65],[-38,51],[-49,32],[-64,18],[-83,21]
];
const count = 620;
const samples = [];
for (let i = 0; i < count; i++) {
  const p = catmullRom(controlPoints, i / count);
  const prev = catmullRom(controlPoints, (i - 1 + count) % count / count);
  const next = catmullRom(controlPoints, (i + 1) / count);
  const tangent = norm([next[0] - prev[0], 0, next[1] - prev[1]]);
  const elevation = 1.2 + Math.sin(i / count * 2 * PI) * 0.55 + Math.sin(i / count * 6 * PI) * 0.2;
  samples.push({ p: [p[0], elevation, p[1]], tangent, normal: [-tangent[2], 0, tangent[0]] });
}

function buildSky() {
  const rings = 20, segments = 48, radius = 980;
  for (let y = 0; y < rings; y++) for (let x = 0; x < segments; x++) {
    const point = (r, s) => {
      const lat = -PI / 2 + PI * r / rings;
      const lon = 2 * PI * s / segments;
      return [Math.cos(lat) * Math.cos(lon) * radius, Math.sin(lat) * radius + 10, Math.cos(lat) * Math.sin(lon) * radius];
    };
    const a = point(y,x), b = point(y,x+1), c = point(y+1,x+1), d = point(y+1,x);
    const skyColor = p => {
      const h = p[1] / radius;
      if (h < 0.08) return [0.78, 0.39, 0.26];
      if (h < 0.55) { const t = (h - 0.08) / 0.47; return [lerp(0.64,0.2,t),lerp(0.3,0.16,t),lerp(0.24,0.22,t)]; }
      const t = clamp((h - 0.55) / 0.45,0,1);
      return [lerp(0.2,0.11,t),lerp(0.16,0.12,t),lerp(0.22,0.18,t)];
    };
    for (const tri of [[a,b,c],[a,c,d]]) {
      const n = norm(cross(sub(tri[1],tri[0]),sub(tri[2],tri[0])));
      for (const p of tri) {
        const col = skyColor(p);
        staticVertices.push(p[0],p[1],p[2],col[0],col[1],col[2],n[0],n[1],n[2]);
      }
    }
  }
}
buildSky();

box(staticVertices, [0,-0.65,0], [2000,0.4,2000], 0x645644);
// The grass infield, paved apron, and asphalt are separate continuous 3D ribbons.
const innerDisk = [];
for (let i = 0; i < 80; i++) {
  const a = i * 2 * PI / 80, b = (i+1) * 2 * PI / 80;
  emitTriangle(staticVertices,[0,-0.42,0],[Math.cos(a)*126,-0.42,Math.sin(a)*126],[Math.cos(b)*126,-0.42,Math.sin(b)*126],color(0x3e453b),[0,1,0]);
}
ribbon(staticVertices, samples, 10.8, 0x544d46, -0.22);
ribbon(staticVertices, samples, 7.5, 0x2d2e2f, 0);
stripe(samples, -1, 7.34, 0.2, 0xe9e2d4);
stripe(samples, 1, 7.34, 0.2, 0xe9e2d4);

for (const side of [-1,1]) {
  for (let i = 0; i < count; i += 5) {
    const s = samples[i], p = add(s.p, mul(s.normal, side * 8.15));
    const yaw = -Math.atan2(s.tangent[0], -s.tangent[2]);
    box(staticVertices,[p[0],p[1]+0.08,p[2]],[1.45,0.16,Math.hypot(samples[(i+5)%count].p[0]-s.p[0],samples[(i+5)%count].p[2]-s.p[2])*0.9],Math.floor(i/5)%2 ? 0xe8dfce : 0xb5483b,[0,yaw,0]);
  }
  for (let i = 0; i < count; i += 3) {
    const s = samples[i], p = add(s.p, mul(s.normal, side * 12.35));
    const yaw = -Math.atan2(s.tangent[0], -s.tangent[2]);
    box(staticVertices,[p[0],p[1]+0.68,p[2]],[0.17,1.34,0.16],0x77716b,[0,yaw,0]);
    if (i % 6 === 0) {
      box(staticVertices,[p[0],p[1]+1.18,p[2]],[0.16,0.12,2.4],0xa49d94,[0,yaw,0]);
      box(staticVertices,[p[0],p[1]+0.62,p[2]],[0.12,0.09,2.4],0x8e8880,[0,yaw,0]);
    }
  }
}
// The start/finish line and alternating grid-box edge.
const startSample = samples[0];
const startYaw = -Math.atan2(startSample.tangent[0], -startSample.tangent[2]);
box(staticVertices,[startSample.p[0],0.04,startSample.p[2]],[15,0.035,0.42],0xf1e9dc,[0,startYaw,0]);
for (let i = 0; i < 24; i++) {
  const x = -7.2 + i * 0.62;
  const p = add(startSample.p, [Math.cos(startYaw)*x,0.045,-Math.sin(startYaw)*x]);
  box(staticVertices,[p[0],p[1],p[2]],[0.3,0.025,0.32],i%2 ? 0xf1e9dc : 0x171718,[0,startYaw,0]);
}

function grandstand(pos, yaw, width) {
  box(staticVertices,[pos[0],2.65,pos[2]],[width,5.3,9],0x383432,[0,yaw,0]);
  box(staticVertices,[pos[0],6.1,pos[2]],[width+2,0.7,12],0x252627,[0,yaw,0]);
  for (let row=0; row<7; row++) {
    const rowZ=pos[2]+Math.cos(yaw)*(-3.3+row*0.84);
    box(staticVertices,[pos[0],0.95+row*0.58,rowZ],[width-2,0.32,0.52],row%3===0?0x9d4439:0x716054,[0,yaw,0]);
    for(let i=0;i<Math.floor(width/1.35);i++){
      const palette=[0x554d47,0x89715d,0x9b4439,0x3f5154,0xb39c79];
      const seatX=pos[0]-width*.45+i*1.3;
      const front=add([seatX,0,rowZ],[Math.sin(yaw)*-.35,0,Math.cos(yaw)*-.35]);
      box(staticVertices,[front[0],1.22+row*.58,front[2]],[.38,.58,.34],palette[(i*7+row*3)%palette.length],[0,yaw,0]);
    }
  }
}
grandstand([-145,0,-100],0.2,42);
grandstand([115,0,17],-0.72,48);
grandstand([4,0,82],PI,52);

function tower(x,z,height) {
  box(staticVertices,[x,height/2,z],[2.5,height,2.5],0x4b433d);
  box(staticVertices,[x,height+0.45,z],[3.6,0.9,3.6],0x8e3831);
  for (let y=1.5;y<height;y+=2) box(staticVertices,[x,y,z],[2.55,0.4,2.55],0xd18c68);
}
tower(-131,-57,34);

function tree(x,z,scale=1) {
  cylinder(staticVertices,[x,2.7*scale,z],0.22*scale,0.43*scale,5.4*scale,0x514238,[0,0,0],7);
  cone(staticVertices,[x,7.4*scale,z],3.2*scale,8*scale,0x354036,[0,0,0],8);
}
[
  [-142,-86,.9],[-121,-105,1.2],[-88,-116,.8],[-44,-114,1.3],[5,-111,.9],[53,-100,1.2],
  [106,-74,.95],[127,-41,1.3],[128,2,.9],[111,52,1.1],[76,82,.85],[38,97,1.4],
  [-5,95,1],[-47,82,.9],[-105,57,1.25],[-126,29,.9],[-122,102,1.1],[139,83,1.2]
].forEach(t => tree(...t));

function distantHill(angle, radius, height, width) {
  const cx = Math.cos(angle)*radius, cz = Math.sin(angle)*radius;
  for (let i=0;i<32;i++) {
    const a=i*2*PI/32, b=(i+1)*2*PI/32;
    const h1=height*(0.6+0.4*Math.sin(angle*7+i*1.3)), h2=height*(0.6+0.4*Math.sin(angle*7+(i+1)*1.3));
    const p1=[cx+Math.cos(a)*width,0,cz+Math.sin(a)*width], p2=[cx+Math.cos(b)*width,0,cz+Math.sin(b)*width];
    const q1=[p1[0],h1,p1[2]], q2=[p2[0],h2,p2[2]];
    emitQuad(staticVertices,p1,p2,q2,q1,color(i%3===0?0x544035:0x665041));
  }
}
for(let i=0;i<160;i++){
  const a=i*2*PI/160,b=(i+1)*2*PI/160;
  const radiusA=760+72*Math.sin(a*4.3)+34*Math.sin(a*9.1);
  const radiusB=760+72*Math.sin(b*4.3)+34*Math.sin(b*9.1);
  const hA=22+8*Math.sin(a*5.7)+4*Math.sin(a*12.3);
  const hB=22+8*Math.sin(b*5.7)+4*Math.sin(b*12.3);
  const a0=[Math.cos(a)*680,-2,Math.sin(a)*680],b0=[Math.cos(b)*680,-2,Math.sin(b)*680];
  const a1=[Math.cos(a)*radiusA,hA,Math.sin(a)*radiusA],b1=[Math.cos(b)*radiusB,hB,Math.sin(b)*radiusB];
  emitQuad(staticVertices,a0,b0,b1,a1,color(i%5===0?0x554238:0x665144));
}
// A separated pit lane and a compact garage row add paddock scale without changing the racing ribbon.
const pitOffset=18.5;
for(let i=0;i<72;i++){
  const a=samples[i],b=samples[i+1],pa=add(a.p,mul(a.normal,-pitOffset)),pb=add(b.p,mul(b.normal,-pitOffset));
  const paL=add(pa,mul(a.normal,-2.8)),paR=add(pa,mul(a.normal,2.8));
  const pbL=add(pb,mul(b.normal,-2.8)),pbR=add(pb,mul(b.normal,2.8));
  emitQuad(staticVertices,[paL[0],pa[1]+.015,paL[2]],[pbL[0],pb[1]+.015,pbL[2]],[pbR[0],pb[1]+.015,pbR[2]],[paR[0],pa[1]+.015,paR[2]],color(i%2?0x3a3837:0x333333),[0,1,0]);
  if(i%6<3)emitQuad(staticVertices,[pa[0],pa[1]+.04,pa[2]],[pb[0],pb[1]+.04,pb[2]],[pb[0]+a.normal[0]*.1,pb[1]+.04,pb[2]+a.normal[2]*.1],[pa[0]+a.normal[0]*.1,pa[1]+.04,pa[2]+a.normal[2]*.1],color(0xc9c1b4),[0,1,0]);
}
const garageBase=add(samples[9].p,mul(samples[9].normal,-37));
for(let i=0;i<7;i++){
  const x=garageBase[0]+i*5.1,z=garageBase[2]+i*1.15;
  box(staticVertices,[x,2.1,z],[4.8,4.2,6.6],0x77716b);
  box(staticVertices,[x,4.4,z],[5.1,.38,6.9],0x3e4142);
  box(staticVertices,[x,1.55,z-3.34],[3.1,2.9,.12],0x3a3938);
  box(staticVertices,[x,3.55,z-3.42],[3.1,.35,.12],i%2?0x9d4439:0x8e8374);
  box(staticVertices,[x,3.72,z-3.5],[1.3,.16,.08],0xe8e0d1);
}

// The sky shader draws the sun disc and evolving cloud field at the low horizon.

function createCarGeometry(target) {
  const B=(pos,size,c,rot=[0,0,0])=>box(target,pos,size,c,rot);
  const C=(pos,rt,rb,h,c,rot=[0,0,0],seg=12)=>cylinder(target,pos,rt,rb,h,c,rot,seg);
  const rod=(a,b,width,c)=>{
    const d=sub(b,a),len=Math.hypot(...d),mid=mul(add(a,b),.5);
    C(mid,width,width,len,c,[Math.atan2(d[2],d[1]),0,-Math.atan2(d[0],Math.hypot(d[1],d[2]))],8);
  };
  B([0,0.45,-0.1],[0.85,0.37,3.5],0xb52f27);
  B([0,0.68,0.8],[0.72,0.52,1.8],0xb52f27);
  B([0,0.58,1.7],[1.18,0.25,1.2],0x731f25);
  B([0,0.72,2.12],[2.16,0.12,0.26],0x17191a);
  B([0,0.54,1.94],[1.72,0.1,0.23],0x25282a);
  B([-1.05,0.74,2.1],[0.12,0.46,0.22],0x25282a);
  B([1.05,0.74,2.1],[0.12,0.46,0.22],0x25282a);
  B([0,0.43,2.08],[0.11,0.45,0.14],0x17191a);
  B([0,0.32,-2.52],[1.62,0.13,0.2],0xb52f27);
  B([0,0.65,-2.55],[2.18,0.14,0.24],0x17191a);
  B([0,0.45,-2.4],[2.04,0.12,0.23],0x242729);
  B([-1.02,0.61,-2.53],[0.12,0.48,0.18],0x242729);
  B([1.02,0.61,-2.53],[0.12,0.48,0.18],0x242729);
  B([0,0.39,-2.55],[0.12,0.52,0.14],0x17191a);
  C([0,0.5,-1.35],0.1,0.48,2.65,0xb52f27,[PI/2,0,0],10);
  sphere(target,[0,0.78,-0.72],0.54,0x151718,[1,0.63,1.5],8,14);
  sphere(target,[0,0.86,-0.72],0.4,0x31404c,[1,0.5,1.3],8,14);
  // Open cockpit and the safety halo remain visible from the driver's eye point.
  C([0,1.15,-0.73],0.035,0.035,1.28,0x161819,[PI/2,0,0],20);
  B([0,1.02,-0.13],[0.07,0.43,0.08],0x17191a,[-0.38,0,0]);
  B([-0.87,0.99,-0.7],[0.26,0.1,0.2],0x731f25);
  B([0.87,0.99,-0.7],[0.26,0.1,0.2],0x731f25);
  B([-0.57,0.57,-0.67],[0.08,0.45,0.1],0x17191a,[0,0,-0.35]);
  B([0.57,0.57,-0.67],[0.08,0.45,0.1],0x17191a,[0,0,0.35]);
  B([0,0.66,-0.08],[0.08,0.018,3.8],0xe7b47c);
  B([0,0.91,0.58],[0.32,0.025,0.42],0xf1e9dc);
  B([0,0.98,0.21],[0.28,0.12,0.05],0x9bca9a);
  for (const x of [-0.92,0.92]) for (const z of [-1.76,1.52]) {
    const radius=z<0?0.54:0.59;
    C([x,0.4,z],radius,radius,0.38,0x111213,[0,0,PI/2],20);
    C([x+(x>0?0.205:-0.205),0.4,z],0.18,0.18,0.025,0x8e8982,[0,0,PI/2],16);
    C([x+(x>0?0.22:-0.22),0.4,z],0.105,0.105,0.03,0xb5483b,[0,0,PI/2],12);
    const inside=x>0?x-0.18:x+0.18;
    const rear=z>0;
    rod([inside,0.57,z-0.35],[x,0.42,z],0.035,0x777b79);
    rod([inside,0.29,z+0.28],[x,0.42,z],0.03,0x777b79);
    rod([inside,0.4,z+(rear?-0.25:0.25)],[x,0.42,z],0.025,0x434a4b);
  }
  B([0,0.84,-0.45],[0.2,0.1,0.72],0x25282a);
  for(let i=0;i<5;i++)B([0,0.84,-0.72+i*.11],[0.12,0.024,0.035],0x80827e);
  // Steering wheel with hub and cross-spokes.
  for(let i=0;i<22;i++){
    const a=i*2*PI/22,b=(i+1)*2*PI/22;
    const p=[Math.cos(a)*0.29,0.91+Math.sin(a)*0.29,-0.05];
    const q=[Math.cos(b)*0.29,0.91+Math.sin(b)*0.29,-0.05];
    emitTriangle(target,p,q,[0,0.91,-0.05],color(0x151718));
  }
  B([0,0.91,-0.05],[0.38,0.055,0.07],0x17191a);
  B([0,0.91,-0.05],[0.055,0.38,0.07],0x17191a);
}
createCarGeometry(carVertices);

function uploadBuffer(buffer, data, usage) {
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), usage);
}
uploadBuffer(staticBuffer, staticVertices, gl.STATIC_DRAW);
const stride = 9 * Float32Array.BYTES_PER_ELEMENT;
function bindAttributes() {
  gl.enableVertexAttribArray(attrs.position);
  gl.vertexAttribPointer(attrs.position,3,gl.FLOAT,false,stride,0);
  gl.enableVertexAttribArray(attrs.color);
  gl.vertexAttribPointer(attrs.color,3,gl.FLOAT,false,stride,3*Float32Array.BYTES_PER_ELEMENT);
  gl.enableVertexAttribArray(attrs.normal);
  gl.vertexAttribPointer(attrs.normal,3,gl.FLOAT,false,stride,6*Float32Array.BYTES_PER_ELEMENT);
}

function perspective(fov, aspect, near, far) {
  const f=1/Math.tan(fov/2), nf=1/(near-far);
  return new Float32Array([f/aspect,0,0,0, 0,f,0,0, 0,0,(far+near)*nf,-1, 0,0,2*far*near*nf,0]);
}
function lookAt(eye,target) {
  const z=norm(sub(eye,target)), x=norm(cross([0,1,0],z)), y=cross(z,x);
  return new Float32Array([
    x[0],y[0],z[0],0, x[1],y[1],z[1],0, x[2],y[2],z[2],0,
    -dot(x,eye),-dot(y,eye),-dot(z,eye),1
  ]);
}
function multiply(a,b) {
  const out=new Float32Array(16);
  for(let c=0;c<4;c++) for(let r=0;r<4;r++) out[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];
  return out;
}

const state = {
  pos: [startSample.p[0] + startSample.normal[0] * -1.3,startSample.p[1],startSample.p[2] + startSample.normal[2] * -1.3],
  yaw: Math.atan2(-startSample.tangent[0],-startSample.tangent[2]), speed: 0, sideSpeed: 0, steer: 0,
  active: false, paused: false, finishing: false, camera: 'CHASE', throttle: 0, brake: 0, rpm: 1200,
  raceTime: 0, lapStart: 0, lap: 1, bestLap: null, progress: 0, lastSample: 0, impact: 0, wheelAngle: 0, tireSkid: 0, soundEnabled: true
};
const held = new Set(), touch = new Set();
const camPos = [0,0,0], camTarget = [0,0,0];
let audio, osc, osc2, filter, engineGain, windGain, tireGain, toneGain;
const musicOscillators=[];
const cameraModes=['CHASE','CLOSE','COCKPIT'];
let lastCollisionAt=-10, finishElapsed=0, finishPosition=[0,0,0], personalShown=false, lastMusicStep=-1;

function nearestTrack(pos) {
  let best=Infinity, bi=state.lastSample;
  for(let d=-45;d<=45;d++){
    const i=(state.lastSample+d+count)%count;
    const dx=samples[i].p[0]-pos[0], dz=samples[i].p[2]-pos[2], dist=dx*dx+dz*dz;
    if(dist<best){best=dist;bi=i;}
  }
  if(best>2500) for(let i=0;i<count;i+=2){
    const dx=samples[i].p[0]-pos[0], dz=samples[i].p[2]-pos[2],dist=dx*dx+dz*dz;
    if(dist<best){best=dist;bi=i;}
  }
  state.lastSample=bi;
  const s=samples[bi], dx=pos[0]-s.p[0], dz=pos[2]-s.p[2];
  return {index:bi,lateral:dx*s.normal[0]+dz*s.normal[2]};
}
const $ = selector => document.querySelector(selector);
const rpmCells=[];
for(let i=0;i<18;i++){const cell=document.createElement('i');if(i>13)cell.classList.add('redline');$('#rpm-bars').appendChild(cell);rpmCells.push(cell);}
function formatTime(seconds) {
  const min=Math.floor(seconds/60), sec=Math.floor(seconds%60), ms=Math.floor(seconds%1*1000);
  return `${String(min).padStart(2,'0')}:${String(sec).padStart(2,'0')}.${String(ms).padStart(3,'0')}`;
}
function showToast(message) {
  const toast=$('#toast');toast.textContent=message;toast.classList.add('show');
  clearTimeout(showToast.timeout);showToast.timeout=setTimeout(()=>toast.classList.remove('show'),1400);
}
function resetCar() {
  state.pos=[startSample.p[0]+startSample.normal[0]*-1.3,startSample.p[1],startSample.p[2]+startSample.normal[2]*-1.3];
  state.yaw=Math.atan2(-startSample.tangent[0],-startSample.tangent[2]);
  state.speed=0;state.sideSpeed=0;state.steer=0;state.impact=0;state.lastSample=0;state.wheelAngle=0;
}
function cameraToggle() {
  state.camera=cameraModes[(cameraModes.indexOf(state.camera)+1)%cameraModes.length];
  $('#camera-button').innerHTML=`CAM&nbsp; / &nbsp;${state.camera}`;
  showToast(`${state.camera} CAMERA`);
}
function control(name,...aliases){return aliases.some(x=>held.has(x)||touch.has(x))||held.has(name)||touch.has(name);}
function updateDriving(dt) {
  const throttle=control('throttle','w','arrowup')?1:0, brake=control('brake','s','arrowdown')?1:0;
  const turn=(control('left','a','arrowleft')?1:0)-(control('right','d','arrowright')?1:0);
  state.throttle=throttle;state.brake=brake;state.steer+=(turn-state.steer)*Math.min(dt*7.5,1);
  const v=Math.abs(state.speed), handbrake=control(' ',' '), drag=0.28+v*0.018+v*v*0.00032;
  if(throttle)state.speed+=(13.8-drag)*dt;else state.speed-=Math.sign(state.speed)*drag*dt;
  if(brake)state.speed-=Math.sign(state.speed||1)*Math.min(25,4+v*.55)*dt;
  if(handbrake)state.speed-=Math.sign(state.speed)*11*dt;
  state.speed=clamp(state.speed,-12,91);if(Math.abs(state.speed)<0.15&&!throttle)state.speed=0;
  const steerAngle=state.steer*(0.53/(1+v*0.028));
  const yawRate=state.speed/3.45*Math.tan(steerAngle);
  const grip=handbrake?1.05:3.2;
  state.sideSpeed+=(state.steer*Math.min(v*.085,5.5)-state.sideSpeed)*Math.min(dt*grip,1);
  if(v<1)state.sideSpeed*=Math.max(0,1-dt*4);
  state.yaw+=yawRate*dt;
  const forward=[-Math.sin(state.yaw),0,-Math.cos(state.yaw)];
  const right=[Math.cos(state.yaw),0,-Math.sin(state.yaw)];
  state.pos[0]+=(forward[0]*state.speed+right[0]*state.sideSpeed)*dt;
  state.pos[2]+=(forward[2]*state.speed+right[2]*state.sideSpeed)*dt;
  const near=nearestTrack(state.pos);
  if(Math.abs(near.lateral)>8.55){
    const s=samples[near.index], sign=Math.sign(near.lateral);
    state.pos[0]-=s.normal[0]*sign*(Math.abs(near.lateral)-7.8);
    state.pos[2]-=s.normal[2]*sign*(Math.abs(near.lateral)-7.8);
    state.speed*=-0.16;state.sideSpeed*=-0.25;state.impact=1;playImpact();showToast('BARRIER CONTACT');
  }
  const track=samples[near.index];state.pos[1]=track.p[1];
  if(Math.abs(near.lateral)>6.7&&Math.abs(state.speed)>8)state.speed*=1-dt*0.3;
  state.impact=Math.max(0,state.impact-dt*1.8);
  state.wheelAngle+=state.speed/.34*dt;
  state.progress=near.index/count;
  if(state.progress<0.12&&state.lastProgress>0.88&&state.raceTime-state.lapStart>12){
    const lapTime=state.raceTime-state.lapStart;state.bestLap=state.bestLap===null?lapTime:Math.min(state.bestLap,lapTime);
    $('#best-time').textContent=formatTime(state.bestLap);
    if(state.lap===3){startFinish();}else{state.lap++;state.lapStart=state.raceTime;showToast(`LAP ${String(state.lap-1).padStart(2,'0')} COMPLETE`);}
  }
  state.lastProgress=state.progress;
  $('#lap').textContent=`${String(Math.min(state.lap,3)).padStart(2,'0')} / 03`;
  $('#lap-time').textContent=formatTime(state.raceTime-state.lapStart);
  $('#race-time').textContent=formatTime(state.raceTime);
  $('#progress-fill').style.width=`${Math.min(100,((state.lap-1+state.progress)/3)*100)}%`;
  $('#race-status').textContent=state.lap===3?'FINAL LAP':'RACING';
  $('#sunset-status').textContent=state.lap===1?'GOLDEN HOUR':state.lap===2?'LATE SUN':'LAST LIGHT';
  state.tireSkid=Math.min(1,Math.abs(state.sideSpeed)*.13+Math.abs(state.steer)*v/110);
  updateTelemetry(dt);
}
function updateTelemetry(dt) {
  const kmh=Math.round(Math.abs(state.speed)*3.6);
  $('#speed').textContent=String(kmh).padStart(3,'0');
  const gear=state.speed<-.2?'R':state.speed<1?'N':String(Math.min(8,Math.max(1,Math.floor(kmh/43)+1)));
  $('#gear').textContent=gear;
  const ratios=[0,.82,.62,.49,.4,.34,.3,.27,.24], g=gear==='R'||gear==='N'?1:Number(gear);
  const wheelRpm=Math.abs(state.speed)*60/(2*PI*.34);
  const target=Math.min(12000,Math.max(1250,1250+wheelRpm*ratios[g]+state.throttle*1600));
  state.rpm+=(target-state.rpm)*Math.min(dt*8,1);
  $('#rpm').textContent=Math.round(state.rpm).toLocaleString('en-US');
  rpmCells.forEach((cell,i)=>cell.classList.toggle('lit',i<Math.round(state.rpm/12000*rpmCells.length)));
}
function updateCamera(dt) {
  const forward=[-Math.sin(state.yaw),0,-Math.cos(state.yaw)];
  let desired;
  if(state.finishing){
    const side=[Math.cos(state.yaw),0,-Math.sin(state.yaw)];
    const orbit=0.1+Math.min(finishElapsed*.11,.48);
    const c=Math.cos(orbit),s=Math.sin(orbit);
    const offset=[side[0]*c-forward[0]*s,0,side[2]*c-forward[2]*s];
    desired=[state.pos[0]+offset[0]*10.5,state.pos[1]+4.2,state.pos[2]+offset[2]*10.5];
    camTarget.splice(0,3,state.pos[0],state.pos[1]+6,state.pos[2]);
  }else if(state.camera==='CHASE'){
    desired=[state.pos[0]-forward[0]*8.8,state.pos[1]+3.0,state.pos[2]-forward[2]*8.8];
    camTarget.splice(0,3,state.pos[0]+forward[0]*4.8,state.pos[1]+1,state.pos[2]+forward[2]*4.8);
  }else if(state.camera==='CLOSE'){
    desired=[state.pos[0]-forward[0]*4.25,state.pos[1]+1.65,state.pos[2]-forward[2]*4.25];
    camTarget.splice(0,3,state.pos[0]+forward[0]*8,state.pos[1]+.95,state.pos[2]+forward[2]*8);
  }else{
    const eye=[0,1.34,0.2], c=Math.cos(state.yaw),s=Math.sin(state.yaw);
    desired=[state.pos[0]+eye[0]*c+eye[2]*s,state.pos[1]+eye[1],state.pos[2]-eye[0]*s+eye[2]*c];
    camTarget.splice(0,3,state.pos[0]+forward[0]*38,state.pos[1]+1.6,state.pos[2]+forward[2]*38);
  }
  const shake=Math.min(Math.abs(state.speed)/91,.7)*.035+state.impact*.07;
  desired[1]+=Math.sin(performance.now()*.025)*shake;
  for(let i=0;i<3;i++)camPos[i]=lerp(camPos[i],desired[i],1-Math.exp(-dt*(state.camera==='COCKPIT'?10:state.finishing?1.9:4.8)));
}

function startAudio() {
  if(audio){if(audio.state==='suspended')audio.resume();return;}
  audio=new (window.AudioContext||window.webkitAudioContext)();
  filter=audio.createBiquadFilter();filter.type='lowpass';filter.frequency.value=1100;filter.Q.value=1.1;
  engineGain=audio.createGain();engineGain.gain.value=0.0001;
  osc=audio.createOscillator();osc.type='sawtooth';osc.frequency.value=55;
  osc2=audio.createOscillator();osc2.type='triangle';osc2.frequency.value=110;
  const harmonic=audio.createGain();harmonic.gain.value=.22;
  osc.connect(filter);osc2.connect(harmonic).connect(filter);filter.connect(engineGain).connect(audio.destination);osc.start();osc2.start();
  const buffer=audio.createBuffer(1,audio.sampleRate,audio.sampleRate),data=buffer.getChannelData(0);
  for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*.3;
  const source=audio.createBufferSource(),windFilter=audio.createBiquadFilter();
  source.buffer=buffer;source.loop=true;windFilter.type='lowpass';windFilter.frequency.value=370;
  windGain=audio.createGain();windGain.gain.value=.008;source.connect(windFilter).connect(windGain).connect(audio.destination);source.start();
  const tireNoise=audio.createBufferSource(),tireFilter=audio.createBiquadFilter();
  tireNoise.buffer=buffer;tireNoise.loop=true;tireFilter.type='bandpass';tireFilter.frequency.value=1900;tireFilter.Q.value=.7;
  tireGain=audio.createGain();tireGain.gain.value=.0001;tireNoise.connect(tireFilter).connect(tireGain).connect(audio.destination);tireNoise.start();
  toneGain=audio.createGain();toneGain.gain.value=.0001;toneGain.connect(audio.destination);
  for(const frequency of [220,261.63,329.63]){
    const tone=audio.createOscillator();tone.type='sine';tone.frequency.value=frequency;
    tone.connect(toneGain);tone.start();musicOscillators.push(tone);
  }
}
function playImpact() {
  if(!audio||!state.soundEnabled||audio.currentTime-lastCollisionAt<.5)return;
  lastCollisionAt=audio.currentTime;
  const oscHit=audio.createOscillator(),gain=audio.createGain();
  oscHit.type='triangle';oscHit.frequency.setValueAtTime(105,audio.currentTime);oscHit.frequency.exponentialRampToValueAtTime(42,audio.currentTime+.18);
  gain.gain.setValueAtTime(.12,audio.currentTime);gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.2);
  oscHit.connect(gain).connect(audio.destination);oscHit.start();oscHit.stop(audio.currentTime+.21);
}
function updateAudio() {
  if(!audio)return;const now=audio.currentTime;
  osc.frequency.setTargetAtTime(state.rpm/60*2.1,now,.05);
  osc2.frequency.setTargetAtTime(state.rpm/60*4.2,now,.05);
  filter.frequency.setTargetAtTime(520+state.rpm*.18,now,.08);
  const volume=state.soundEnabled?1:0;
  const engineLevel=state.active&&!state.paused ? 0.025+state.throttle*.045 : state.finishing ? .002+Math.abs(state.speed)/91*.025 : .002;
  engineGain.gain.setTargetAtTime(volume ? engineLevel : .0001, now, state.finishing ? .72 : .12);
  windGain.gain.setTargetAtTime(volume&&(state.active||state.finishing) ? .006+Math.abs(state.speed)/91*.035 : .0001,now,.8);
  tireGain.gain.setTargetAtTime(volume&&state.active ? state.tireSkid*.024 : .0001,now,.06);
  const musicLevel=personalShown ? .008 : state.finishing&&fireworks.launchCount>0 ? .0025 : .0001;
  toneGain.gain.setTargetAtTime(volume?musicLevel:.0001,now,personalShown?1.2:.8);
  if(personalShown&&state.soundEnabled){
    const step=Math.floor((performance.now()/1000)/5)%4;
    if(step!==lastMusicStep){
      lastMusicStep=step;
      const chords=[[220,261.63,329.63],[196,246.94,293.66],[174.61,220,261.63],[196,246.94,329.63]];
      musicOscillators.forEach((tone,index)=>tone.frequency.setTargetAtTime(chords[step][index],now,1.2));
    }
  }
}

function transformedCarData() {
  const data=[];
  const c=Math.cos(state.yaw),s=Math.sin(state.yaw), pitch=-state.steer*Math.min(Math.abs(state.speed)/65,.12)+Math.sin(performance.now()*.05)*.012*state.impact;
  for(let i=0;i<carVertices.length;i+=9){
    let x=carVertices[i], y=carVertices[i+1], z=carVertices[i+2];
    let nx=carVertices[i+6],ny=carVertices[i+7],nz=carVertices[i+8];
    for(const wx of [-.92,.92])for(const wz of [-1.76,1.52]){
      if(Math.abs(x-wx)<.22&&Math.abs(z-wz)<.64&&y>-.2&&y<1.1){
        if(wz<0){
          const steer=-state.steer*.34,cs=Math.cos(steer),ss=Math.sin(steer),dx=x-wx,dz=z-wz;
          x=wx+dx*cs+dz*ss;z=wz-dx*ss+dz*cs;
          const nx0=nx,nz0=nz;nx=nx0*cs+nz0*ss;nz=-nx0*ss+nz0*cs;
        }
        const dy=y-.4,dz=z-wz,ca=Math.cos(state.wheelAngle),sa=Math.sin(state.wheelAngle);
        y=.4+dy*ca-dz*sa;z=wz+dy*sa+dz*ca;
        const ny0=ny,nz0=nz;ny=ny0*ca-nz0*sa;nz=ny0*sa+nz0*ca;
      }
    }
    const wx=state.pos[0]+x*c+z*s, wz=state.pos[2]-x*s+z*c;
    const r=rotatePoint([nx,ny,nz],[0,state.yaw,pitch]);
    data.push(wx,state.pos[1]+y,wz,carVertices[i+3],carVertices[i+4],carVertices[i+5],r[0],r[1],r[2]);
  }
  return data;
}
function carShadowData() {
  const data=[];
  const sun=[-.42,0,-.38],center=[state.pos[0]-sun[0]*2,state.pos[1]+.025,state.pos[2]-sun[2]*2];
  const forward=[-Math.sin(state.yaw),0,-Math.cos(state.yaw)],side=[Math.cos(state.yaw),0,-Math.sin(state.yaw)];
  const shade=color(0x171719);
  for(let i=0;i<32;i++){
    const a=2*PI*i/32,b=2*PI*(i+1)/32;
    const point=t=>[
      center[0]+forward[0]*Math.cos(t)*3.2+side[0]*Math.sin(t)*1.25,
      center[1],
      center[2]+forward[2]*Math.cos(t)*3.2+side[2]*Math.sin(t)*1.25
    ];
    emitTriangle(data,center,point(a),point(b),shade,[0,1,0]);
  }
  return data;
}
function resize() {
  const dpr=Math.min(window.devicePixelRatio||1,1,1440/innerWidth),w=Math.floor(innerWidth*dpr),h=Math.floor(innerHeight*dpr);
  if(glCanvas.width!==w||glCanvas.height!==h){glCanvas.width=w;glCanvas.height=h;glCanvas.style.width='100%';glCanvas.style.height='100%';gl.viewport(0,0,w,h);}
}
let lastFrame=performance.now(), simulationCarry=0;
function updateLensFlare(fov) {
  const forward=norm(sub(camTarget,camPos)),right=norm(cross(forward,[0,1,0])),up=cross(right,forward);
  const delta=sub([-235,88,-480],camPos),depth=dot(delta,forward);
  if(depth<=0){$('#lens-flare').style.opacity='0';return;}
  const tan=Math.tan(fov/2),aspect=innerWidth/innerHeight;
  const x=dot(delta,right)/(depth*tan*aspect),y=dot(delta,up)/(depth*tan);
  const visibility=clamp(1-Math.max(Math.abs(x),Math.abs(y))*.8,0,.7);
  const flare=$('#lens-flare');
  flare.style.left=`${(x*.5+.5)*innerWidth}px`;
  flare.style.top=`${(-y*.5+.5)*innerHeight}px`;
  flare.style.opacity=String(visibility);
}
function pushParticle(particle) {
  if(fireworks.particles.length>=MAX_PARTICLES)fireworks.particles.shift();
  fireworks.particles.push(particle);
}
function fireworkLaunchSound() {
  if(!audio||!state.soundEnabled)return;
  const now=audio.currentTime;
  const source=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain();
  const buffer=audio.createBuffer(1,Math.floor(audio.sampleRate*.55),audio.sampleRate);
  const data=buffer.getChannelData(0);
  for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*.28;
  source.buffer=buffer;filter.type='bandpass';filter.frequency.setValueAtTime(640,now);filter.frequency.exponentialRampToValueAtTime(1900,now+.42);filter.Q.value=.7;
  gain.gain.setValueAtTime(.0001,now);gain.gain.linearRampToValueAtTime(.025,now+.06);gain.gain.exponentialRampToValueAtTime(.0001,now+.5);
  source.connect(filter).connect(gain).connect(audio.destination);source.start(now);source.stop(now+.56);
}
function fireworkBurstSound(colorType) {
  if(!audio||!state.soundEnabled)return;
  const now=audio.currentTime,duration=colorType==='gold'?1.5:1.05;
  const buffer=audio.createBuffer(1,Math.floor(audio.sampleRate*duration),audio.sampleRate);
  const data=buffer.getChannelData(0);
  for(let i=0;i<data.length;i++){
    const falloff=Math.exp(-i/audio.sampleRate*(colorType==='gold'?2.2:3.4));
    data[i]=(Math.random()*2-1)*falloff;
  }
  const source=audio.createBufferSource(),low=audio.createBiquadFilter(),high=audio.createBiquadFilter(),gain=audio.createGain();
  source.buffer=buffer;low.type='lowpass';low.frequency.value=colorType==='gold'?1100:1900;high.type='highpass';high.frequency.value=95;
  gain.gain.setValueAtTime(.0001,now);gain.gain.linearRampToValueAtTime(colorType==='gold'?.095:.068,now+.035);gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
  source.connect(low).connect(high).connect(gain).connect(audio.destination);source.start(now);source.stop(now+duration+.02);
}
function launchFirework(index) {
  const forward=[-Math.sin(state.yaw),0,-Math.cos(state.yaw)];
  const side=[Math.cos(state.yaw),0,-Math.sin(state.yaw)];
  const orbit=.1+Math.min(finishElapsed*.11,.48);
  const view=[-side[0]*Math.cos(orbit)+forward[0]*Math.sin(orbit),0,-side[2]*Math.cos(orbit)+forward[2]*Math.sin(orbit)];
  const lateral=[view[2],0,-view[0]];
  const lane=((index%5)-2)*12;
  const distance=58+Math.floor(index/5)*12;
  const x=state.pos[0]+view[0]*distance+lateral[0]*lane;
  const z=state.pos[2]+view[2]*distance+lateral[2]*lane;
  const height=28+(index*11%16);
  const colors=[
    {name:'gold',rgb:[1,.7,.31]},
    {name:'champagne',rgb:[1,.88,.62]},
    {name:'red',rgb:[.94,.18,.13]},
    {name:'gold',rgb:[1,.76,.39]}
  ];
  const palette=colors[index%colors.length];
  fireworks.rockets.push({pos:[x,.8,z],vel:[(Math.random()-.5)*1.1,25+Math.random()*2,(Math.random()-.5)*.8],target:height,color:palette.rgb,name:palette.name,age:0});
  fireworkLaunchSound();
}
function explodeFirework(rocket) {
  const count=rocket.name==='gold'?138:112;
  const velocity=rocket.name==='gold'?18:15;
  for(let i=0;i<count;i++){
    const y=1-Math.random()*2,a=Math.random()*2*PI,r=Math.sqrt(1-y*y);
    const direction=[Math.cos(a)*r,y,Math.sin(a)*r];
    const speed=velocity*(.55+Math.random()*.55);
    const variation=.76+Math.random()*.24;
    pushParticle({
      pos:rocket.pos.slice(),
      vel:[direction[0]*speed,direction[1]*speed,direction[2]*speed],
      color:rocket.color.map(c=>clamp(c*variation,0,1)),
      size:rocket.name==='gold'?1.4+Math.random()*1.8:1.5+Math.random()*1.5,
      life:1.7+Math.random()*1.6,maxLife:3.3,gravity:8.6,drag:.17,kind:'spark',twinkle:Math.random()*8
    });
  }
  for(let i=0;i<20;i++){
    const a=Math.random()*2*PI,r=Math.random()*1.4;
    pushParticle({
      pos:[rocket.pos[0]+Math.cos(a)*r,rocket.pos[1]+Math.random()*1.2,rocket.pos[2]+Math.sin(a)*r],
      vel:[Math.cos(a)*(.25+Math.random()),.35+Math.random()*1.1,Math.sin(a)*(.25+Math.random())],
      color:[.33,.29,.26],size:5+Math.random()*6,life:1.8+Math.random()*1.3,maxLife:3.1,gravity:-.12,drag:.26,kind:'smoke',twinkle:0
    });
  }
  fireworks.lights.push({pos:rocket.pos.slice(),color:rocket.color.slice(),age:0,life:1.55});
  fireworkBurstSound(rocket.name);
}
function updateFireworks(dt) {
  fireworks.elapsed=finishElapsed;
  if(finishElapsed>.65&&finishElapsed<9.5&&fireworks.launchCount<14&&finishElapsed>=fireworks.nextLaunch){
    launchFirework(fireworks.launchCount++);
    fireworks.nextLaunch+=.65+(Math.random()-.5)*.12;
  }
  for(let i=fireworks.rockets.length-1;i>=0;i--){
    const rocket=fireworks.rockets[i];
    rocket.age+=dt;
    rocket.pos[0]+=rocket.vel[0]*dt;rocket.pos[1]+=rocket.vel[1]*dt;rocket.pos[2]+=rocket.vel[2]*dt;
    rocket.vel[1]-=5.8*dt;
    if(Math.random()<dt*32){
      pushParticle({pos:rocket.pos.slice(),vel:[(Math.random()-.5)*.7,-1-Math.random()*2,(Math.random()-.5)*.7],
        color:rocket.color.map(c=>c*.72),size:1.2+Math.random()*1.1,life:.45+Math.random()*.3,maxLife:.75,gravity:2.5,drag:.4,kind:'spark',twinkle:Math.random()*5});
    }
    if(Math.random()<dt*12){
      pushParticle({pos:rocket.pos.slice(),vel:[(Math.random()-.5)*.5,-.35+Math.random()*.2,(Math.random()-.5)*.5],
        color:[.31,.26,.23],size:3.8+Math.random()*2.2,life:.8+Math.random()*.45,maxLife:1.3,gravity:-.04,drag:.4,kind:'smoke',twinkle:0});
    }
    if(rocket.pos[1]>=rocket.target||rocket.vel[1]<=2){
      explodeFirework(rocket);fireworks.rockets.splice(i,1);
    }
  }
  for(let i=fireworks.particles.length-1;i>=0;i--){
    const p=fireworks.particles[i];
    p.life-=dt;
    if(p.life<=0){fireworks.particles.splice(i,1);continue;}
    const drag=Math.max(0,1-p.drag*dt);
    p.vel[0]*=drag;p.vel[1]=p.vel[1]*drag-p.gravity*dt;p.vel[2]*=drag;
    p.pos[0]+=p.vel[0]*dt;p.pos[1]+=p.vel[1]*dt;p.pos[2]+=p.vel[2]*dt;
  }
  for(let i=fireworks.lights.length-1;i>=0;i--){
    fireworks.lights[i].age+=dt;
    if(fireworks.lights[i].age>=fireworks.lights[i].life)fireworks.lights.splice(i,1);
  }
}
function drawFireworks(vp) {
  const vertices=[];
  for(const p of fireworks.particles){
    const fade=clamp(p.life/Math.min(.48,p.maxLife),0,1);
    const pulse=p.kind==='spark'?.78+.22*Math.sin(performance.now()*.018+p.twinkle):1;
    const alpha=clamp(p.life/p.maxLife,0,1)*fade*pulse*(p.kind==='smoke'?.28:.98);
    vertices.push(p.pos[0],p.pos[1],p.pos[2],p.color[0],p.color[1],p.color[2],p.size,alpha);
  }
  for(const rocket of fireworks.rockets)vertices.push(rocket.pos[0],rocket.pos[1],rocket.pos[2],1,.76,.48,4.2,1);
  if(!vertices.length)return;
  gl.useProgram(particleProgram);
  gl.bindBuffer(gl.ARRAY_BUFFER,particleBuffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.DYNAMIC_DRAW);
  const step=8*Float32Array.BYTES_PER_ELEMENT;
  gl.enableVertexAttribArray(particleAttributes.position);gl.vertexAttribPointer(particleAttributes.position,3,gl.FLOAT,false,step,0);
  gl.enableVertexAttribArray(particleAttributes.color);gl.vertexAttribPointer(particleAttributes.color,3,gl.FLOAT,false,step,3*Float32Array.BYTES_PER_ELEMENT);
  gl.enableVertexAttribArray(particleAttributes.size);gl.vertexAttribPointer(particleAttributes.size,1,gl.FLOAT,false,step,6*Float32Array.BYTES_PER_ELEMENT);
  gl.enableVertexAttribArray(particleAttributes.alpha);gl.vertexAttribPointer(particleAttributes.alpha,1,gl.FLOAT,false,step,7*Float32Array.BYTES_PER_ELEMENT);
  gl.uniformMatrix4fv(particleUniforms.vp,false,vp);gl.uniform3fv(particleUniforms.camera,camPos);
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.depthMask(false);
  gl.drawArrays(gl.POINTS,0,vertices.length/8);
  gl.depthMask(true);gl.disable(gl.BLEND);
}
function fireworkLightUniforms() {
  const positions=new Float32Array(9),colors=new Float32Array(9),intensities=new Float32Array(3);
  const active=fireworks.lights.slice().sort((a,b)=>(1-a.age/a.life)-(1-b.age/b.life)).reverse().slice(0,3);
  active.forEach((light,i)=>{
    positions.set(light.pos,i*3);colors.set(light.color,i*3);
    intensities[i]=Math.max(0,1-light.age/light.life)*2.1;
  });
  gl.uniform3fv(uniforms.firePosition,positions);
  gl.uniform3fv(uniforms.fireColor,colors);
  gl.uniform1fv(uniforms.fireIntensity,intensities);
}
function startFinish() {
  state.active=false;
  state.finishing=true;
  state.throttle=0;
  state.brake=0;
  finishPosition.splice(0,3,...state.pos);
  finishElapsed=0;
  personalShown=false;
  fireworks.particles.length=0;fireworks.rockets.length=0;fireworks.lights.length=0;
  fireworks.elapsed=0;fireworks.nextLaunch=.65;fireworks.launchCount=0;
  $('#race-status').textContent='FINISH';
  $('#progress-fill').style.width='100%';
  $('#hud').classList.remove('active');
  $('#finish-screen').classList.remove('hidden');
}
function updateFinish(dt) {
  finishElapsed+=dt;
  const decel=Math.min(Math.abs(state.speed),dt*18);
  state.speed-=Math.sign(state.speed)*decel;
  state.pos.splice(0,3,...finishPosition);
  state.wheelAngle+=state.speed/.34*dt;
  updateFireworks(dt);
  if(finishElapsed>15&&!personalShown){
    personalShown=true;
    state.finishing=false;
    $('#finish-screen').classList.add('hidden');
    $('#personal').classList.add('visible');
    if(audio&&state.soundEnabled)toneGain.gain.setTargetAtTime(.008,audio.currentTime,1.5);
  }
}
function render(now) {
  requestAnimationFrame(render);
  resize();
  const frameTime=Math.min((now-lastFrame)/1000,.2);lastFrame=now;
  if(state.active&&!state.paused){
    simulationCarry+=frameTime;
    while(state.active&&simulationCarry>=1/60){
      state.raceTime+=1/60;
      updateDriving(1/60);
      simulationCarry-=1/60;
    }
  }
  if(state.finishing)updateFinish(frameTime);
  updateCamera(Math.min(frameTime,.1));updateAudio();
  const baseFov=state.camera==='CHASE'?67:state.camera==='CLOSE'?72:74;
  const fov=(baseFov+Math.min(Math.abs(state.speed)*.08,8))*PI/180;
  const projection=perspective(fov,glCanvas.width/glCanvas.height,.1,1800);
  updateLensFlare(fov);
  const vp=multiply(projection,lookAt(camPos,camTarget));
  gl.clearColor(.19,.12,.1,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.useProgram(program);
  gl.uniformMatrix4fv(uniforms.vp,false,vp);
  gl.uniform3fv(uniforms.camera,camPos);
  const raceProgress=Math.min(1,(state.lap-1+state.progress)/3);
  gl.uniform3f(uniforms.sun,-.42,lerp(.82,.08,raceProgress),-.38);
  gl.uniform3f(uniforms.fog,.59,.39,.31);
  gl.uniform1f(uniforms.fogNear,210);gl.uniform1f(uniforms.fogFar,820);
  gl.uniform1f(uniforms.unlit,0);
  const dayPhase=clamp(state.raceTime/180,0,1);
  gl.uniform1f(uniforms.dayPhase,dayPhase);
  gl.uniform1f(uniforms.raceProgress,raceProgress);
  fireworkLightUniforms();
  gl.uniform1f(uniforms.alpha,1);
  gl.bindBuffer(gl.ARRAY_BUFFER,staticBuffer);bindAttributes();
  gl.drawArrays(gl.TRIANGLES,0,staticVertices.length/9);
  const shadow=carShadowData();uploadBuffer(shadowBuffer,shadow,gl.DYNAMIC_DRAW);
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
  gl.uniform1f(uniforms.alpha,.3);
  gl.bindBuffer(gl.ARRAY_BUFFER,shadowBuffer);bindAttributes();
  gl.drawArrays(gl.TRIANGLES,0,shadow.length/9);
  gl.depthMask(true);gl.disable(gl.BLEND);gl.uniform1f(uniforms.alpha,1);
  const carData=transformedCarData();uploadBuffer(carBuffer,carData,gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER,carBuffer);bindAttributes();
  gl.drawArrays(gl.TRIANGLES,0,carData.length/9);
  drawFireworks(vp);
}
requestAnimationFrame(render);

function beginSession() {
  startAudio();state.active=true;state.paused=false;state.raceTime=0;state.lapStart=0;state.lap=1;
  state.finishing=false;state.bestLap=null;state.lastProgress=0;state.progress=0;state.lastSample=0;
  finishElapsed=0;personalShown=false;simulationCarry=0;lastMusicStep=-1;
  $('#best-time').textContent='--:--.---';$('#lap-time').textContent='00:00.000';$('#race-time').textContent='00:00.000';
  $('#lap').textContent='01 / 03';$('#progress-fill').style.width='0%';$('#race-status').textContent='RACING';
  $('#sunset-status').textContent='GOLDEN HOUR';
  resetCar();camPos.splice(0,3,state.pos[0],state.pos[1]+3,state.pos[2]-9);
  $('#intro').classList.add('hidden');$('#hud').classList.add('active');$('#pause-screen').classList.add('hidden');
  $('#finish-screen').classList.add('hidden');$('#personal').classList.remove('visible');$('#personal-details').classList.remove('revealed');
  $('#envelope').classList.remove('open');$('#open-letter').disabled=false;$('#open-letter').textContent='OPEN YOUR LETTER';
}
function pauseToggle() {
  if(!state.active)return;state.paused=!state.paused;$('#pause-screen').classList.toggle('hidden',!state.paused);
}
$('#start-button').addEventListener('click',beginSession);
$('#camera-button').addEventListener('click',cameraToggle);
$('#reset-button').addEventListener('click',()=>{resetCar();showToast('CAR RESET');});
$('#resume-button').addEventListener('click',pauseToggle);
$('#sound-button').addEventListener('click',()=>{
  state.soundEnabled=!state.soundEnabled;
  $('#sound-button').innerHTML=`SOUND&nbsp; / &nbsp;${state.soundEnabled?'ON':'OFF'}`;
  $('#sound-button').setAttribute('aria-pressed',String(state.soundEnabled));
  if(state.soundEnabled)startAudio();
});
$('#open-letter').addEventListener('click',()=>{
  $('#envelope').classList.add('open');
  $('#open-letter').disabled=true;
  $('#open-letter').textContent='OPENING…';
  setTimeout(()=>{
    $('#personal-details').classList.add('revealed');
    $('#personal-details').scrollIntoView({behavior:'smooth',block:'start'});
    $('#open-letter').textContent='LETTER OPENED';
  },800);
});
$('#restart-race').addEventListener('click',beginSession);
window.addEventListener('keydown',e=>{
  const key=e.key.toLowerCase();
  if(['arrowup','arrowdown','arrowleft','arrowright',' '].includes(key))e.preventDefault();
  if(key==='c'&&!e.repeat)cameraToggle();if(key==='p'&&!e.repeat)pauseToggle();
  if(key==='r'&&!e.repeat){resetCar();showToast('CAR RESET');}held.add(key);
});
window.addEventListener('keyup',e=>held.delete(e.key.toLowerCase()));
window.addEventListener('blur',()=>held.clear());
document.querySelectorAll('[data-control]').forEach(button=>{
  const name=button.dataset.control;
  const down=e=>{e.preventDefault();touch.add(name);button.setPointerCapture?.(e.pointerId);};
  const up=e=>{e.preventDefault();touch.delete(name);};
  button.addEventListener('pointerdown',down);button.addEventListener('pointerup',up);
  button.addEventListener('pointercancel',up);button.addEventListener('lostpointercapture',up);
});
window.addEventListener('resize',resize);
