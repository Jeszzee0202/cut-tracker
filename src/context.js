import { createContext, useContext } from "react";

export const CutContext = createContext(null);

export function useCut() {
  const value = useContext(CutContext);
  if (!value) throw new Error("Cut Tracker is missing its app context");
  return value;
}
