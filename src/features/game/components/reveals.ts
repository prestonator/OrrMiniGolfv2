import * as THREE from "three";
import { createArrival, railOffset } from "./arrival.ts";

// Entries within a beat share a start time. The first is the camera subject.
const beats = [
  [],
  ["Shrubs", "Tree", "Tree6"],
  ["Grass"], ["Tent"], ["Bonfire"], ["Washroom"], ["Shovel4"],
  ["Cut_Tree"], ["Well", "Barrels"], ["Plant_Sand"], ["Water_Shower"],
  ["Wood", "Crates"], ["Hen_House"], ["Lamp"], ["Plants"],
  ["Pigs", "Fence", "Gates"], ["Water_Basket"], ["Hen"],
  ["Trolley", "Plants_Growing"], ["Big_Fan"],
  ["Storage_Shed", "Cattle", "Wooden_Platforms", "Part"],
  ["Hitching_Posts", "Troughs"],
  ["House", "House_Part", "Plants_Mature"], ["Out_Door"],
  ["Pant_Shirt_Hang"], ["Pitch_Fork"], ["Farm_House"],
];
const gap = 0.4;
export type Sequence = { from: number; to: number; delay: number; drive?: boolean };

function prepare(source: THREE.Object3D, clips: THREE.AnimationClip[]) {
  const name = source.name;
  const stage = beats.findIndex(names => names.includes(name));
  const object = source.clone();
  if (name === "Hitching_Posts") object.position.add(railOffset);
  const box = new THREE.Box3().setFromObject(object);
  const pivot = box.getCenter(new THREE.Vector3());
  pivot.y = box.min.y;
  const size = box.getSize(new THREE.Vector3());
  const wrapper = new THREE.Group();
  wrapper.position.copy(pivot);
  object.position.sub(pivot);
  wrapper.add(object);
  const pulse = { value: 0 };
  const copies = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>();
  object.traverse(mesh => {
    if (!(mesh instanceof THREE.Mesh)) return;
    mesh.castShadow = !["Ground001", "Road", "Plant_Sand"].includes(name);
    mesh.receiveShadow = name !== "green";
    if (stage < 1) return;
    const original = mesh.material;
    if (!copies.has(original)) {
      const material = original.clone() as THREE.MeshStandardMaterial;
      // Use the canvas MSAA samples for a short fade without transparent sorting.
      material.alphaToCoverage = true;
      material.onBeforeCompile = shader => {
        shader.uniforms.revealGlow = pulse;
        shader.fragmentShader = "uniform float revealGlow;\n" +
          shader.fragmentShader.replace("#include <opaque_fragment>", `
            float rim = 1. - abs(dot(normal, normalize(vViewPosition)));
            outgoingLight += revealGlow * vec3(1., .49, .09) * (.19 + rim * rim);
            #include <opaque_fragment>
          `);
      };
      copies.set(original, material);
    }
    mesh.material = copies.get(original);
  });
  const clip = THREE.AnimationClip.findByName(clips, name + "_Idle");
  const mixer = clip ? new THREE.AnimationMixer(object) : null;

  return { name, stage, object, wrapper, size, pivot, pulse, copies, mixer, clip };
}

type Part = ReturnType<typeof prepare>;

// One persistent point buffer for the whole homestead. Replay only changes uniforms.
function dust(parts: Part[]) {
  const positions: number[] = [], seeds: number[] = [];
  for (const { stage, pivot, size, object } of parts) {
    if (stage < 1) continue;
    const wide = Math.max(size.x, size.z) > 15;
    const count = stage === 26 ? 80 : wide ? 44 : 24;
    const point = new THREE.Vector3();
    const vertices = object instanceof THREE.Mesh && wide ? object.geometry.attributes.position : null;
    for (let i = 0; i < count; i++) {
      const angle = i * 2.39996;
      point.copy(pivot);
      if (vertices) {
        // Merged fence runs, tents and scattered props need dust along their footprint.
        point.fromBufferAttribute(vertices, (i * 7919) % vertices.count).applyMatrix4(object.matrixWorld);
      } else {
        point.x += Math.cos(angle) * size.x * .48;
        point.z += Math.sin(angle) * size.z * .48;
      }
      positions.push(point.x, Math.max(.12, pivot.y) + .03, point.z);
      seeds.push(stage, angle, (i * .618 + stage * .317) % 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("seed", new THREE.Float32BufferAttribute(seeds, 3));
  const uniforms = { time: {value: 0}, first: {value: 0}, last: {value: 0} };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec3 seed;
      uniform float time, first, last;
      varying float alpha;
      varying float gold;
      void main() {
        float big = step(25.5,seed.x);
        float t = (time - (seed.x-first)*${gap} - seed.z*.095)/(.82 + big*.38);
        if (seed.x < first || seed.x > last || t < 0. || t > 1.) {
          gl_Position = vec4(2.,2.,2.,1.); gl_PointSize = 1.; return;
        }
        vec3 p = position;
        p.xz += vec2(cos(seed.y),sin(seed.y))*(1.-(1.-t)*(1.-t))*(.26+seed.z)*(1.+big);
        p.y += t*(.32 + seed.z*1.15)*(1.+big*.4);
        vec4 mv = modelViewMatrix*vec4(p,1.);
        gl_Position = projectionMatrix*mv;
        gold = step(.72,seed.z);
        gl_PointSize = clamp(mix(680.+600.*t,215.,gold)*(1.+big*.5)/max(1.,-mv.z),2.,38.);
        alpha = smoothstep(0.,.12,t)*(1.-t)*(.52+.42*gold);
      }`,
    fragmentShader: `
      varying float alpha;
      varying float gold;
      void main(){
        float a = 1.-smoothstep(0.,.5,length(gl_PointCoord-.5));
        gl_FragColor = vec4(mix(vec3(.75,.24,.065),vec3(2.,1.2,.32),gold),alpha*a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

export function createDiorama(scene: THREE.Group, clips: THREE.AnimationClip[]) {
  const parts = scene.children.filter(child => child.name !== "Horse").map(child => prepare(child, clips));
  const animals: Pick<Part,"mixer"|"clip"|"object"|"wrapper">[] = parts.filter(part => part.mixer);
  const team = scene.getObjectByName("Horse")?.clone() as THREE.Group | undefined;
  const arrival = team?.getObjectByName("Horse_Coach") ? createArrival(team) : null;
  if (team) {
    team.traverse(part => {
      if (part instanceof THREE.Mesh) part.castShadow = part.receiveShadow = true;
    });
    const clip = THREE.AnimationClip.findByName(clips,"Horse_Idle");
    // Older cached GLBs can still show the parked team without a drive.
    if (!arrival) {
      team.rotation.y = Math.PI;
      team.position.set(-21.51,0,27.48);
    }
    if (clip) {
      const mixer = new THREE.AnimationMixer(team);
      animals.push({ mixer, clip, object: team, wrapper: team });
    }
  }
  const root = new THREE.Group();
  const motes = dust(parts);
  if (team) root.add(team);
  root.add(motes, ...parts.map(part => part.wrapper));
  const focus = new THREE.Vector3();
  const subjects = beats.map(names => parts.find(part => part.name === names[0]));
  const barn = subjects[26];
  if (!barn) throw new Error("Missing barn in homestead model");

  let elapsed = 0, first = 0, last = 0, active = false;

  function update(dt: number) {
    for (const part of animals) {
      if (part.wrapper.visible) part.mixer?.update(dt);
    }
    if (!active) return 0;
    elapsed += dt;
    const latest = Math.min(last, first + Math.max(-1, Math.floor(elapsed / gap)));
    const u = motes.material.uniforms;
    u.time.value = elapsed;
    motes.visible = elapsed >= 0 && elapsed < (last-first)*gap + 1.3;
    for (const part of parts) {
      const { name, stage, wrapper, pivot, size, copies, pulse } = part;
      if (stage < 1) continue;
      const age = elapsed - (stage - first) * gap;
      const cropEnd = name === "Plants" ? 18 : name === "Plants_Growing" ? 22 : Infinity;
      wrapper.visible = stage <= latest && latest < cropEnd;
      if (!wrapper.visible) {
        pulse.value = 0;
        continue;
      }
      const t = stage < first ? 1 : THREE.MathUtils.clamp(age / (stage === 26 ? 1.08 : .76), 0, 1);
      const back = t - 1;
      // Y-only scaling also anchors every section within merged meshes.
      wrapper.scale.y = 1 + 1.94*back*back*back + .94*back*back;
      wrapper.position.y = pivot.y - Math.min(.42, size.y*.23)*(1-t)**3;
      for (const material of copies.values()) {
        material.opacity = THREE.MathUtils.smoothstep(t, 0, .23);
      }
      pulse.value = stage < first ? 0 : THREE.MathUtils.smoothstep(age, 0, .2) *
        (1 - THREE.MathUtils.smoothstep(age, .2, stage === 26 ? 1.65 : 1.2));
    }
    const subject = subjects[latest];
    if (subject && latest >= first) {
      focus.copy(subject.pivot);
      focus.y += subject.size.y * .35;
    }
    const tail = elapsed - (last-first)*gap;
    const end = last === 26 ? 2.25 : 1.7;
    if (tail >= end) active = false;
    return THREE.MathUtils.smoothstep(elapsed, 0, .62) *
      (1 - THREE.MathUtils.smoothstep(tail, end*.48, end));
  }

  function start(sequence: Sequence) {
    first = sequence.from + 1;
    last = sequence.to;
    elapsed = -sequence.delay;
    active = true;
    focus.set(0,0,0);
    motes.material.uniforms.first.value = first;
    motes.material.uniforms.last.value = last;
    update(0);
    if (first > last) active = false;
  }

  function mount() {
    for (const { mixer, clip } of animals) {
      if (clip) mixer?.clipAction(clip).play();
    }
    return dispose;
  }

  function dispose() {
    for (const part of parts) {
      part.copies.forEach(material => material.dispose());
    }
    arrival?.dispose();
    for (const { mixer, object } of animals) {
      mixer?.stopAllAction();
      mixer?.uncacheRoot(object);
    }
    motes.geometry.dispose();
    motes.material.dispose();
  }
  return { root, isSettled: () => !active, arrival, start, update, focus, mount, barn };
}
