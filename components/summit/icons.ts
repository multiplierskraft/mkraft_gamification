/**
 * Icons for the world's metrics. The engine names them (so content stays plain data the server
 * and a future content editor can hold); the screens turn names into icons here.
 */
import { BatteryMedium, Brain, Heart, LifeBuoy, Package, Shield, Target, Users, Wrench, Zap, type LucideIcon } from "lucide-react";

import type { MetricIcon } from "@/engine/summit/world";

const ICONS: Record<MetricIcon, LucideIcon> = {
  shield: Shield,
  package: Package,
  lifebuoy: LifeBuoy,
  heart: Heart,
  users: Users,
  zap: Zap,
  target: Target,
  battery: BatteryMedium,
  wrench: Wrench,
  brain: Brain,
};

export const metricIcon = (name: MetricIcon): LucideIcon => ICONS[name] ?? Shield;
