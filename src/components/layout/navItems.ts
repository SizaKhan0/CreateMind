import {
  Home,
  MessageSquare,
  Image as ImageIcon,
  Clapperboard,
  LayoutGrid,
  Crown,
  Settings,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import type { MessageKey } from '../../lib/i18n';

export interface NavItem {
  to: string;
  labelKey: MessageKey;
  icon: LucideIcon;
}

export const mainNav: NavItem[] = [
  { to: '/', labelKey: 'nav.home', icon: Home },
  { to: '/chat', labelKey: 'nav.chat', icon: MessageSquare },
  { to: '/image', labelKey: 'nav.image', icon: ImageIcon },
  { to: '/video', labelKey: 'nav.video', icon: Clapperboard },
  { to: '/creations', labelKey: 'nav.creations', icon: LayoutGrid },
  { to: '/plans', labelKey: 'nav.plans', icon: Crown },
  { to: '/settings', labelKey: 'nav.settings', icon: Settings },
];

export const adminNavItem: NavItem = { to: '/admin', labelKey: 'nav.admin', icon: ShieldCheck };
