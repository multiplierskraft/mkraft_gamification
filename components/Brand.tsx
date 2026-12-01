/**
 * MultipliersKraft's brand: the full logo (mark and wordmark) and the mark alone, both with a
 * transparent background for dark screens. Made from docs/mkraft_logo.png.
 */
import Image from "next/image";

import logo from "@/public/brand/multiplierskraft-logo.png";
import mark from "@/public/brand/multiplierskraft-mark.png";

export const BRAND = "MultipliersKraft";

export function BrandLogo({ className, priority }: { className?: string; priority?: boolean }) {
  return <Image src={logo} alt={BRAND} className={className} priority={priority} />;
}

export function BrandMark({ className, title = BRAND }: { className?: string; title?: string }) {
  return <Image src={mark} alt={title} title={title} className={className} />;
}
