import {
  Activity,
  Blocks,
  Code2,
  History,
  Image,
  type LucideIcon,
  Map as MapIcon,
  MousePointerClick,
  PanelsTopLeft,
  Users,
} from 'lucide-react';

export type NavItem = { label: string; segment: string; icon: LucideIcon; badge?: string };
export type NavGroup = { label: string; items: NavItem[] };

/** The app sidebar. `segment` is the path under the app's root; the AI editor is the root itself. */
export const APP_NAV: NavGroup[] = [
  {
    label: 'Build',
    items: [
      { label: 'AI Editor', segment: '', icon: PanelsTopLeft },
      { label: 'Visual Editor', segment: 'visual-edit', icon: MousePointerClick },
      { label: 'Users & Access', segment: 'users', icon: Users },
      { label: 'Files & Media', segment: 'files', icon: Image },
    ],
  },
  {
    label: 'Zuesly AI Agent',
    items: [
      { label: 'Roadmap', segment: 'roadmap', icon: MapIcon },
      { label: 'Stream Inspector', segment: 'inspector', icon: Activity },
      { label: 'Component Library', segment: 'gallery', icon: Blocks, badge: 'Dev' },
    ],
  },
  {
    label: 'Advanced',
    items: [
      { label: 'Versions', segment: 'versions', icon: History },
      { label: 'Codebase', segment: 'code', icon: Code2 },
    ],
  },
];
