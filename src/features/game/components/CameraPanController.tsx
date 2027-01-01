import { useLayoutEffect, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as Controls } from "three-stdlib";
import * as THREE from "three";
import { cinematicDuration, duration } from "./arrival";
import type { Sequence } from "./reveals";

const offset = new THREE.Vector3(6.2, 3.2, 9);
const hero = new THREE.Vector3(46.01, 19.54, 58.72);
const origin = new THREE.Vector3();

interface Props {
  attention: THREE.Vector3;
  cinematic?: boolean;
  focus?: THREE.Vector3;
  clock: RefObject<{time: number}>;
  sequence: Sequence;
}

export function CameraPanController({ cinematic, attention, clock, focus, sequence }: Props) {
  const controls = useRef<Controls>(null);
  const manual = useRef(false);
  useLayoutEffect(() => {
    if (focus && controls.current) {
      manual.current = false;
      controls.current.enabled = false;
      controls.current.reset();
    }
  }, [focus, sequence]);

  useFrame(({ camera }, dt) => {
    const orbit = controls.current;
    if (!orbit || manual.current) return;
    const time = clock.current.time;
    if (focus && time < (cinematic ? cinematicDuration : duration)) {
      const progress = THREE.MathUtils.smootherstep(time, .72, duration);
      // Keep the horses in frame through the turn before widening out.
      const pan = cinematic ? (Math.pow(45, THREE.MathUtils.smootherstep(time, 9.12, cinematicDuration))-1)/44 : (Math.pow(7, progress) - 1) / 6;
      orbit.target.copy(focus).lerp(origin, pan);
      camera.position.copy(focus).add(offset);
      if (cinematic) {
        const close = THREE.MathUtils.smootherstep(time, 1, 5.6);
        camera.position.x += .6 * close;
        camera.position.y -= 1.8 * close;
        camera.position.z -= 8.55 * close;
      }
      camera.position.lerp(hero, pan);
    } else {
      orbit.enabled = true;
      camera.position.copy(hero);
      orbit.target.lerp(attention, 1 - Math.exp(-dt * 7));
      if (orbit.target.lengthSq() < .00001 && !attention.lengthSq()) orbit.target.set(0,0,0);
    }
    orbit.update();
  });
  return <OrbitControls ref={controls} makeDefault onStart={() => { manual.current = true; }} />;
}
