import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { readArrival, rememberArrival } from "../firstArrival";
import { getUserTier } from "../api/useGameState";
import Scene from "./Scene";

// Restore only the public diorama. A reload never restores login or deed access.
export default function ResumeArrival() {
  const location = useLocation();
  const [receipt] = useState(() => readArrival(location.key, location.state?.roundsPurchased));
  const [valid, setValid] = useState<boolean>();
  useEffect(() => {
    if (!receipt) return;
    let active = true;
    getUserTier(receipt.pioneer).then(count => {
      if (active) setValid(count === receipt.rounds && Date.now() < receipt.expires);
    }).catch(() => { if (active) setValid(false); });
    return () => { active = false; };
  }, [receipt]);
  if (!receipt || valid === false) return <Navigate to="/" replace />;
  if (!valid) return null;
  const stage = Math.min(26, receipt.rounds);
  return <main className="relative h-screen">
    <Scene currentStage={stage} previousStage={receipt.complete ? stage : 0}
      onPark={() => rememberArrival({...receipt, complete:true})} />
    <button className="absolute top-5 right-5 rounded bg-cream px-4 py-2"
      onClick={() => { rememberArrival(null); window.location.replace("/"); }}>Done</button>
  </main>;
}
