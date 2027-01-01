const key = "homestead:first-arrival";
export interface ArrivalReceipt {
  entry: string;
  pioneer: string;
  rounds: number;
  expires: number;
  complete: boolean;
}

export function firstVisit(previousStage: number, currentStage: number) {
  return previousStage === 0 && currentStage > 0;
}

export function rememberArrival(receipt: ArrivalReceipt | null) {
  try {
    if (receipt) sessionStorage.setItem(key, JSON.stringify(receipt));
    else sessionStorage.removeItem(key);
  } catch {
    // Private browsing can disable storage. Leave normal route protection intact.
  }
}

export function readArrival(entry: string, rounds: number): ArrivalReceipt | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || "null");
    if (value?.entry === entry && Number.isSafeInteger(rounds) && rounds > 0 &&
        value.rounds === rounds && typeof value.pioneer === "string" &&
        typeof value.complete === "boolean" && value.expires > Date.now()) return value;
  } catch {
    return null;
  }
  return null;
}
