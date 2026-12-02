/**
 * Inside a level. A level can't be left until it ends (leaving used to start it again), so the
 * top bar hides Back and Home while this is true.
 */
import { createContext } from "react";

export const InLevelContext = createContext(false);

/**
 * Inside a level: start the same level again from the beginning. Only a facilitator does this
 * (admin "Reset current level"); the player has no way to.
 */
export const RestartLevelContext = createContext<(() => void) | null>(null);
