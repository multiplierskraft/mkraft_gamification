import type { Metadata } from "next";

import SummitLoader from "./SummitLoader";

export const metadata: Metadata = {
  title: "The Summit Window · MultipliersKraft",
  description:
    "Lead five climbers up Mt. Kaelen before the weather turns: a five-day leadership simulation where every decision echoes.",
};

export default function SummitPage() {
  // data-world themes the accent colour (amber for the Expedition).
  return (
    <div className="summit" data-world="expedition">
      <SummitLoader />
    </div>
  );
}
