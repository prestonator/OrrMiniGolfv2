import { useState, Suspense, useEffect } from "react";
import { Canvas } from "@react-three/fiber";
import { useProgress } from "@react-three/drei";
import { Model } from "./Homestead-final";
import { PrairieSky, sun } from "./PrairieSky";
import * as THREE from "three";
import { Spinner } from "../../../components/ui/Spinner";
import { CameraPanController } from "./CameraPanController";

function LoadingOverlay() {
  const { active, progress } = useProgress();
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (!active && progress === 100) {
      const t = setTimeout(() => setVisible(false), 300);
      return () => clearTimeout(t);
    } else if (active) {
      setVisible(true);
    }
  }, [active, progress]);

  if (!visible) return null;

  return (
    <div className="absolute inset-0 z-50 bg-cream flex flex-col items-center justify-center transition-opacity duration-500">
      <Spinner
        size="lg"
        text={`Loading Homestead... ${progress > 0 ? `${Math.round(progress)}%` : ""}`}
        subtext="Pioneering the frontier..."
      />
    </div>
  );
}

interface SceneProps {
  currentStage: number;
}

export default function Scene({ currentStage }: SceneProps) {
  return (
    <div className="relative w-full h-full">
      <LoadingOverlay />
      {/* 3D Canvas */}
      <Canvas
        shadows="percentage"
        dpr={[1, 1.5]}
        gl={{ toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.12 }}
        camera={{ position: [30, 8, 44], fov: 50 }}
      >
        <fog attach="fog" args={["#ffb78b", 91, 270]} />
        <hemisphereLight args={["#c5ccff", "#f5ac83", 1.62]} />
        <directionalLight
          castShadow
          color="#ffb765"
          position={sun}
          intensity={4.6}
          shadow-normalBias={0.025}
          shadow-radius={2.5}
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.0005}
        >
          <orthographicCamera
            attach="shadow-camera"
            args={[-36, 36, 19, -8, 1, 162]}
          />
        </directionalLight>
        <Suspense fallback={null}>
          <Model currentStage={currentStage} />
          <PrairieSky />
        </Suspense>
        {/* Camera Pan Animation and Interactive Orbit Controls */}
        <CameraPanController />
      </Canvas>
    </div>
  );
}
