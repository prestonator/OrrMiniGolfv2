import { useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { HOMESTEAD_URL } from "../modelUrl";
import { createDiorama, type Sequence } from "./reveals";
import { cinematicDuration, duration } from "./arrival";
import { CameraPanController } from "./CameraPanController";

import { useRider } from "./rider";

interface Props {
  sequence: Sequence;
  sunLight: RefObject<THREE.DirectionalLight | null>;
  ready: boolean;
  onPark?: () => void;
  onSettled?: () => void;
}

export function Model({ sequence, sunLight, ready, onPark, onSettled }: Props) {
  const { scene, animations } = useGLTF(HOMESTEAD_URL);
  const model = useMemo(() => createDiorama(scene, animations), [scene, animations]);
  const rider = useRider(model.arrival);
  const finish = rider ? cinematicDuration : duration;
  const attention = useMemo(() => new THREE.Vector3(), []);
  const clock = useRef({ time: 0, parked: false, settled: false });
  const drive = !!sequence.drive && !!model.arrival;
  useLayoutEffect(() => model.mount(), [model]);
  useLayoutEffect(() => {
    clock.current = { time: drive ? 0 : finish, parked: false, settled: false };
    attention.set(0,0,0);
    model.start({ from: sequence.from, to: sequence.from, delay: 0 });
    if (drive) model.arrival?.reset();
    else model.arrival?.pose(duration + 1);
    rider?.pose(clock.current.time);
  }, [model, sequence, drive, attention, rider, finish]);

  useFrame((_, dt) => {
    if (rider === undefined || !ready) return;
    const state = clock.current;
    const step = Math.min(dt, .08);
    state.time += step;
    const rig = model.arrival;
    if (rig && !state.parked) rig.pose(state.time);
    rider?.pose(state.time);
    if (!state.parked && state.time >= finish) {
      state.parked = true;
      model.start(sequence);
      onPark?.();
    }
    if (rig && state.parked && rig.dust.points.visible) {
      rig.dust.time.value = state.time;
      rig.dust.points.visible = state.time < duration + .82;
    }
    const strength = model.update(step);
    attention.copy(model.focus).multiplyScalar(.12 * strength);
    if (sunLight.current) sunLight.current.intensity = 4.6 + model.barn.pulse.value * 1.55;
    if (state.parked && !state.settled && model.isSettled()) {
      state.settled = true;
      onSettled?.();
    }
  });

  return (
    <>
      <primitive object={model.root} dispose={null} />
      <CameraPanController cinematic={!!rider} attention={attention} clock={clock} sequence={sequence}
        focus={drive ? model.arrival?.focus : undefined} />
    </>
  );
}
