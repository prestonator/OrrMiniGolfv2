import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as Controls } from "three-stdlib";
import * as THREE from "three";

const opening = new THREE.Vector3(30, 8, 44);
const hero = new THREE.Vector3(46.01, 19.54, 58.72);

export function CameraPanController({ attention }: { attention: THREE.Vector3 }) {
  const controls = useRef<Controls>(null);
  const manual = useRef(false);
  const elapsed = useRef(0);

  useFrame(({ camera }, dt) => {
    const orbit = controls.current;
    if (!orbit || manual.current) return;
    elapsed.current += Math.min(dt, .08);
    const pan = THREE.MathUtils.smoothstep(elapsed.current, .15, 1.55);
    if (pan === 1 && orbit.target.lengthSq() < .00001 && !attention.lengthSq()) {
      orbit.target.set(0, 0, 0);
      if (camera.position.distanceToSquared(hero) < .00001) return;
    }
    orbit.target.lerp(attention, 1 - Math.exp(-dt * 7));
    camera.position.lerpVectors(opening, hero, pan);
    orbit.update();
  });

  return <OrbitControls ref={controls} makeDefault onStart={() => { manual.current = true; }} />;
}
