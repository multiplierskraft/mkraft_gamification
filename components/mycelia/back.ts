/**
 * Where the top bar's Back button goes. Inside a level it leaves the level (after asking);
 * anywhere else there's no handler, and Back goes home.
 */
import { createContext } from "react";

export const BackContext = createContext<(() => void) | null>(null);

/** Inside a level: start the same level again from the beginning (e.g. after a blast). */
export const RestartLevelContext = createContext<(() => void) | null>(null);
