import { useLocation } from "react-router-dom";
import { firstVisit, rememberArrival } from "../features/game/firstArrival";
import { useMemo, useEffect, useState } from "react";
import Scene from "../features/game/components/Scene";
import { GameUI } from "../features/game/components/GameUI";
import { useGameState } from "../features/game/api/useGameState";
import { Spinner } from "../components/ui/Spinner";

export default function Game() {
  const { previousStage, currentStage, totalStages, loading, session } = useGameState();

  const [parked, setParked] = useState(false);
  const [settled, setSettled] = useState(false);

  const location = useLocation();
  const rounds = location.state?.roundsPurchased;
  const receipt = useMemo(() => {
    if (!session || loading || !firstVisit(previousStage, currentStage) ||
        !Number.isSafeInteger(rounds) || Math.min(rounds,26) !== currentStage) return null;
    return {entry:location.key, pioneer:session.pioneerId, rounds,
      expires:Date.now()+45000, complete:false};
  }, [session, loading, previousStage, currentStage, location.key, rounds]);
  useEffect(() => { rememberArrival(receipt); }, [receipt]);

  if (loading) {
    return (
      <div className="w-full h-screen bg-cream flex flex-col items-center justify-center">
        <Spinner
          size="lg"
          text="Loading Homestead..."
          subtext="Pioneering the frontier..."
        />
      </div>
    );
  }

  return (
    <main className="relative w-full h-screen bg-sky-100 overflow-hidden">
      <Scene currentStage={currentStage} previousStage={previousStage}
        onPark={() => { setParked(true); if (receipt) rememberArrival({...receipt,complete:true}); }} onSettled={() => setSettled(true)} />
      <GameUI
        parked={parked} settled={settled}
        currentStage={currentStage}
        totalStages={totalStages}
        session={session}
      />
    </main>
  );
}
