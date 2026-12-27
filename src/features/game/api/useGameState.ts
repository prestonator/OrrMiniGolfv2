import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "../../../utils/supabase";
import { useKioskStore } from "../../../store/useKioskStore";

export async function getUserTier(userId: string) {
  const { count } = await supabase
    .from("visits")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId);

  return count || 0;
}

export function useGameState() {
  const session = useKioskStore((state) => state.session);
  const [currentStage, setCurrentStage] = useState(1);
  const [loading, setLoading] = useState(true);
  const totalStages = 26;
  const rounds = useLocation().state?.roundsPurchased;
  const [previousStage, setPreviousStage] = useState(1);

  useEffect(() => {
    async function load() {
      if (!session?.pioneerId) {
        setLoading(false);
        return;
      }
      const tier = await getUserTier(session.pioneerId);
      // Only the visit count grants progress. Subtract before capping over-26 purchases.
      const added = Number.isSafeInteger(rounds) && rounds > 0 ? rounds : 0;
      setPreviousStage(Math.min(totalStages, Math.max(0, tier - added)));
      setCurrentStage(Math.min(totalStages, tier));
      setLoading(false);
    }
    load();
  }, [session?.pioneerId, rounds]);

  return { previousStage, currentStage, loading, totalStages, session };
}
