import {
  ArrowUpDown,
  DropletOff,
  Flame,
  FlameKindling,
  HandCoins,
  HeartPulse,
  Megaphone,
  ShieldAlert,
  TriangleAlert,
  Waves,
  Wind,
  Zap,
  ZapOff,
  type LucideIcon,
} from "lucide-react";
import type { AlertKind, NoticeKind } from "@/types/database";

// H6: the icon of each kind of notice and alert, shared by the lists, the
// pages and the forms.

export const NOTICE_ICON: Record<NoticeKind, LucideIcon> = {
  general: Megaphone,
  water_off: DropletOff,
  power_off: ZapOff,
  gas_off: FlameKindling,
  rent_change: HandCoins,
};

export const ALERT_ICON: Record<AlertKind, LucideIcon> = {
  fire: Flame,
  gas_leak: Wind,
  electrical: Zap,
  flooding: Waves,
  break_in: ShieldAlert,
  medical: HeartPulse,
  lift_stuck: ArrowUpDown,
  other: TriangleAlert,
};
