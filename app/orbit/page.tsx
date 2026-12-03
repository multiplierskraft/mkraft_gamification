import type { Metadata } from "next";

import OrbitLoader from "./OrbitLoader";

export const metadata: Metadata = {
  title: "Orbital Horizon · MultipliersKraft",
  description:
    "Command a damaged research ship forty-one days from Earth: a five-day leadership simulation where each crew member holds a piece of the truth.",
};

export default function OrbitPage() {
  // data-world themes the accent colour (cyan for Space).
  return (
    <div className="summit" data-world="space">
      <OrbitLoader />
    </div>
  );
}
