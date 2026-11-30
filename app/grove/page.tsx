import type { Metadata } from "next";

import { GroveLoader } from "./GroveLoader";

export const metadata: Metadata = {
  title: "Tree of Life: The Trust Grove",
  description: "Lead a grove of mushrooms to wake the Heartwood: a five-level leadership game.",
};

export default function GrovePage() {
  return <GroveLoader />;
}
