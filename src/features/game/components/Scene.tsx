import { useMemo, useRef, useState, Suspense, useEffect } from "react";
import { Canvas } from "@react-three/fiber";
import { useProgress } from "@react-three/drei";
import { enabled, firstVisit } from "../firstArrival";
import { Model } from "./Homestead-final";
import { PrairieSky, sun } from "./PrairieSky";
import * as THREE from "three";
import { Spinner } from "../../../components/ui/Spinner";
import type { Sequence } from "./reveals";

function LoadingOverlay({ ready }: { ready: () => void }) {
  const { active, progress } = useProgress();
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (!active && progress === 100) {
      const t = setTimeout(() => { setVisible(false); ready(); }, 300);
      return () => clearTimeout(t);
    } else if (active) {
      setVisible(true);
    }
  }, [active, progress, ready]);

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
  previousStage?: number;
  onPark?: () => void;
  onSettled?: () => void;
}

export default function Scene({ currentStage, previousStage = currentStage, onPark, onSettled }: SceneProps) {
  const [ready, setReady] = useState(false);
  const markReady = useMemo(() => () => setReady(true), []);
  const sunLight = useRef<THREE.DirectionalLight>(null);
  const [preview, setPreview] = useState<Sequence | null>(null);
  const unlocked = useMemo(() => ({ from: previousStage, to: currentStage, delay: 0, drive: !enabled || firstVisit(previousStage, currentStage) }),
    [previousStage, currentStage]);
  const sequence = preview ?? unlocked;
  return (
    <div className="relative w-full h-full">
      <LoadingOverlay ready={markReady} />
      {/* 3D Canvas */}
      <Canvas
        shadows="percentage"
        dpr={[1, 1.5]}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.12 }}
        camera={{ position: [30, 8, 44], fov: 50 }}
      >
        <fog attach="fog" args={["#ffb78b", 91, 270]} />
        <hemisphereLight args={["#c5ccff", "#f5ac83", 1.62]} />
        <directionalLight
          ref={sunLight}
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
          <Model sequence={sequence} sunLight={sunLight} ready={ready} onPark={onPark} onSettled={onSettled} />
          <PrairieSky />
        </Suspense>

      </Canvas>
      {import.meta.env.DEV && (
        <details className="absolute bottom-3 left-3 z-50 rounded-lg bg-slate-950/90 p-3 text-sm text-white shadow-xl">
          <summary className="cursor-pointer">Reveal preview · Stage {sequence.to}</summary>
          <div className="mt-3 grid gap-3">
            <input aria-label="Stage" type="range" min={1} max={26} value={sequence.to}
              onChange={e => {
                const to = e.currentTarget.valueAsNumber;
                setPreview({ from: to - 1, to, delay: 0 });
              }} />
            <button className="rounded bg-amber-800 p-2" onClick={() =>
              setPreview({ from: sequence.to - 1, to: sequence.to, delay: 0, drive: true })}>
              Replay Wagon Arrival
            </button>
            <button className="rounded bg-amber-800 p-2" onClick={() =>
              setPreview({ from: sequence.to - 1, to: sequence.to, delay: 0 })}>
              Replay Current Stage Reveal
            </button>
            <button className="rounded bg-slate-600 p-2 disabled:opacity-40"
              disabled={sequence.to >= 26} onClick={() =>
                setPreview({ from: sequence.to, to: Math.min(26, sequence.to + 3), delay: 0 })}>
              Test Multi-Round (+3 Stages)
            </button>
          </div>
        </details>
      )}
    </div>
  );
}
