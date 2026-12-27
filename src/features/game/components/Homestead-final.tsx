import { useLayoutEffect, useMemo, type RefObject } from "react";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { HOMESTEAD_URL } from "../modelUrl";
import { createDiorama, type Sequence } from "./reveals";
import { CameraPanController } from "./CameraPanController";

export function Model({ sequence, sunLight }: { sequence: Sequence; sunLight: RefObject<THREE.DirectionalLight | null> }) {
  const { scene, animations } = useGLTF(HOMESTEAD_URL);
  const model = useMemo(() => createDiorama(scene, animations), [scene, animations]);
  const attention = useMemo(() => new THREE.Vector3(), []);

  useLayoutEffect(() => model.mount(), [model]);
  useLayoutEffect(() => model.start(sequence), [model, sequence]);
  useFrame((_, dt) => {
    const strength = model.update(Math.min(dt, .08));
    attention.copy(model.focus).multiplyScalar(.12 * strength);
    if (sunLight.current) sunLight.current.intensity = 4.6 + model.barn.pulse.value * 1.55;
  });

  return (
    <>
      <primitive object={model.root} dispose={null} />
      <CameraPanController attention={attention} />
    </>
  );
}
