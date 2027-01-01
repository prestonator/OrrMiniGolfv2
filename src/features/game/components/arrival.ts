import * as THREE from "three";

export const duration = 5.6;
export const cinematicDuration = 10.28;
const length = 10.8, wheelbase = 3.2395, stride = 1.65;
const { sin, cos, PI } = Math;
const smooth = THREE.MathUtils.smoothstep;

// Integrate the rear axle behind the steering pivot at one-centimetre intervals.
// Each wheel travels a different distance through the bend.
function makeTrack() {
  let x = -18.25, z = 21.85, rear = PI/2, rearTravel = 0;
  return Array.from({ length: 1081 }, (_, i) => {
    const s = i / 100;
    const yaw = PI/2 + 1.24 * smooth(s, 1.3, 8.5);
    if (i) {
      x += .01 * sin(yaw);
      z += .01 * cos(yaw);
      rearTravel += .01 * cos(yaw - rear);
      rear += .01 * sin(yaw - rear) / wheelbase;
    }
    return { x, z, yaw, rear, rearTravel };
  });
}
const track = makeTrack();
const end = track[track.length - 1];
export const railOffset = new THREE.Vector3(
  end.x + 4.55*sin(end.yaw) + 10.76, 0, end.z + 4.55*cos(end.yaw) - 18.42,
);
function sample(s: number, out: THREE.Vector3) {
  const index = Math.max(0, Math.min(length, s)) * 100;
  const i = Math.min(track.length - 2, Math.floor(index));
  const a = track[i], b = track[i+1], t = index-i;
  return out.set(a.x+(b.x-a.x)*t, a.yaw+(b.yaw-a.yaw)*t, a.z+(b.z-a.z)*t);
}

// Constant walk followed by a smooth ease to rest over the last 1.4 seconds.
function distance(t: number) {
  const brake = Math.max(0, (t-4.2)/1.4);
  return length * (t - 1.4 * brake**3 * (1-brake*.5)) / 4.9;
}

// The lane lies below the grass. Blend over the narrow shoulder at the turn.
function roadDrop(z: number) {
  return -.1133 * smooth(z, 20.00, 20.46);
}

function trail() {
  const count = 84;
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(count*3), 3);
  const birth = new THREE.BufferAttribute(new Float32Array(count).fill(-10), 1);
  geometry.setAttribute("position", position);
  geometry.setAttribute("birth", birth);
  const time = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: { time }, transparent: true, depthWrite: false,
    vertexShader: `
      uniform float time;
      attribute float birth;
      varying float opacity;
      void main() {
        float t = clamp((time-birth)/.82,0.,1.);
        float seed = fract(float(gl_VertexID)*.618034);
        vec3 p = position + vec3(seed-.7,.2+.52*seed,.24)*t;
        vec4 mv = modelViewMatrix*vec4(p,1.);
        gl_Position = projectionMatrix*mv;
        gl_PointSize = clamp((245.+780.*t)/max(1.,-mv.z),1.,60.);
        opacity = .54*smoothstep(0.,.12,t)*(1.-t)*(1.-t);
      }`,
    fragmentShader: `
      varying float opacity;
      void main() {
        float a = 1.-smoothstep(.02,.5,length(gl_PointCoord-.5));
        gl_FragColor = vec4(.90,.36,.115,a*opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  let next = 0;
  function emit(x: number, z: number) {
    position.setXYZ(next, x, .19 + roadDrop(z), z);
    birth.setX(next, time.value);
    position.needsUpdate = birth.needsUpdate = true;
    next = (next + 1) % count;
  }
  return { points, time, emit, reset() { birth.array.fill(-10); birth.needsUpdate = true; },
    dispose() { geometry.dispose(); material.dispose(); } };
}

type Trail = ReturnType<typeof trail>;

// The Blender export isolates legs from the barrel. Build four continuous
// deformation weights per horse once, keeping the cached Draco buffers immutable.
function gait(mesh: THREE.Mesh, center: number, offset: number) {
  const geometry = mesh.geometry = mesh.geometry.clone();
  const pos = geometry.getAttribute("position");
  if (pos instanceof THREE.BufferAttribute) pos.setUsage(THREE.DynamicDrawUsage);
  const feet = Array.from({length: 4}, (_, i) => {
    const hind = i >= 2, side = i % 2 ? 1 : -1;
    const x = center + side*.199;
    const z = 16.38 + (hind ? -.56 : .49) + side*(hind ? .103 : -.039);
    return { x, z, hind, phase: offset + [.25,.75,0,.5][i], move: new THREE.Vector3(), down: false };
  });
  const weights = Array.from({length: pos.count}, (_, i) => {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const foot = feet[(x > center ? 1 : 0) + (z < 16.38 ? 2 : 0)];
    const h = y - .1133;
    return { x,y,z,foot,index:feet.indexOf(foot), reach: 1-smooth(h,.12,1.28), bend: Math.exp(-((h-.54)**2)/.041) };
  });
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  const drop = new Float32Array(4);
  function plant(s: number, x: number, z: number, out: THREE.Vector3) {
    sample(s,out);
    const yaw = out.y;
    return out.set(out.x+x*cos(yaw)+z*sin(yaw),0,out.z-x*sin(yaw)+z*cos(yaw));
  }
  function walk(s: number, axle: THREE.Vector3, dust: Trail, bodyY: number) {
    mesh.position.y = -roadDrop(axle.z);
    for (let index=0;index<feet.length;index++) {
      const foot = feet[index];
      const cycle = s/stride + foot.phase;
      const phase = cycle-Math.floor(cycle);
      const step = s + (.28-phase)*stride;
      const swing = THREE.MathUtils.clamp((phase-.56)/.44,0,1);
      const x = foot.x+10.755, z = foot.z-13.9275;
      plant(step,x,z,a).lerp(plant(step+stride,x,z,b),smooth(swing,0,1));
      if (phase < .56 && !foot.down && s < length-.15) dust.emit(a.x,a.z);
      foot.down = phase < .56;
      drop[index] = roadDrop(a.z);
      const dx = a.x-axle.x, dz = a.z-axle.z;
      const settle = 1-smooth(s,length-.65,length);
      foot.move.set((dx*cos(axle.y)-dz*sin(axle.y)-x)*settle,
        .215*sin(PI*swing)**2*settle,(dx*sin(axle.y)+dz*cos(axle.y)-z)*settle);
    }
    for (let i=0; i<weights.length; i++) {
      const { x,y,z,foot,index,reach,bend } = weights[i];
      const m = foot.move;
      pos.setXYZ(i,x+reach*m.x,y+reach*(m.y+drop[index])+(1-reach)*bodyY,z+reach*m.z+bend*m.y*(foot.hind ? -.86 : 1.22));
    }
    pos.needsUpdate = true;
    geometry.computeVertexNormals();
  }
  return {walk, dispose: () => geometry.dispose()};
}

export function createArrival(team: THREE.Group) {
  const front = new THREE.Group(), rear = new THREE.Group();
  const get = (id: string) => team.getObjectByName("Horse_"+id) as THREE.Mesh;
  const dust = trail();
  const axle = new THREE.Vector3();
  rear.rotation.order = "YXZ";
  for (const part of team.children.slice()) {
    const back = /^Horse_(Rear|Coach)/.test(part.name);
    part.position.x += 10.755;
    part.position.z -= back ? 10.688 : 13.9275;
    (back ? rear : front).add(part);
  }
  team.add(front,rear,dust.points);
  const horses = ["Bay","Sorrel"].map((name,i) => {
    const head = get(name+"Head"), body = get(name+"Body"), tail = get(name+"TailR");
    for (const side of ["L","R"]) head.attach(get(name+"Ear"+side));
    return {head,body,tail,base:head.position.y,tailY:tail.position.y,
      legs:gait(get(name+"Legs"),i ? -10.29 : -11.2,i*.17)};
  });
  const wheels = ["FrontL","FrontR","RearL","RearR"].map(get);
  const focus = new THREE.Vector3();
  let lastDust = 0;
  function pose(time: number) {
    const s = distance(Math.min(duration,time));
    dust.time.value = time;
    dust.points.visible = time < duration+.82;
    sample(s,axle);
    const i = Math.min(1079,Math.floor(s*100)), t = s*100-i;
    const yaw = THREE.MathUtils.lerp(track[i].rear,track[i+1].rear,t);
    const travel = THREE.MathUtils.lerp(track[i].rearTravel,track[i+1].rearTravel,t);
    front.position.set(axle.x,roadDrop(axle.z),axle.z);
    front.rotation.y = axle.y;
    rear.position.set(axle.x-wheelbase*sin(yaw),0,axle.z-wheelbase*cos(yaw));
    rear.rotation.y = yaw;
    rear.position.y = roadDrop(rear.position.z);
    rear.rotation.x = Math.atan2(rear.position.y - front.position.y, wheelbase);
    focus.set(axle.x+.83*sin(axle.y),1.55,axle.z+.83*cos(axle.y));
    for (let j=0;j<4;j++) {
      const wheel = wheels[j], back = j>=2;
      const angle = back ? yaw : axle.y;
      wheel.rotation.x = ((back ? travel : s)-wheel.position.x*(angle-PI/2))/(back ? .7612 : .54725);
      const hub = back ? rear : front;
      const wheelZ = hub.position.z-wheel.position.x*sin(angle);
      wheel.position.y = (back ? .8744 : .6605) + roadDrop(wheelZ) - hub.position.y;
      if (s-lastDust>.24 && s<length-.12) {
        dust.emit(hub.position.x+wheel.position.x*cos(angle),wheelZ);
      }
    }
    if (s-lastDust>.24) lastDust=s;
    for (let j=0;j<horses.length;j++) {
      const {body,head,base,legs,tail,tailY} = horses[j];
      const phase = (s/stride+j*.17)*2*PI;
      const moving = 1-smooth(s,length-.8,length);
      const horseZ = axle.z + 2.45*cos(axle.y) - (j ? .465 : -.445)*sin(axle.y);
      const height = roadDrop(horseZ) + .026*sin(phase*2)*moving;
      body.position.y = height - front.position.y;
      head.position.y = base+body.position.y;
      head.rotation.x = .055*sin(phase*2+.7)*moving;
      tail.position.y = tailY+body.position.y;
      legs.walk(s,axle,dust, height);
    }
  }
  return {front, rear, focus, pose, dust, reset() { lastDust=0; dust.reset(); pose(0); },
    dispose() { for (const horse of horses) horse.legs.dispose(); dust.dispose(); }};
}
