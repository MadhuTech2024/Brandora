import {
  BarChart3,
  Bell,
  BriefcaseBusiness,
  Building2,
  Compass,
  FileCheck2,
  FileText,
  FolderKanban,
  Handshake,
  LayoutDashboard,
  MessageCircle,
  Settings,
  Star,
  UserRound,
  Wallet,
} from 'lucide-react'

import { WorkspaceSidebar } from '../layout/WorkspaceSidebar'

const navigationGroups = [
  {
    title: 'Overview',
    items: [
      { label: 'Overview', to: '/creator', icon: LayoutDashboard, end: true },
      { label: 'Opportunities', to: '/creator/opportunities', icon: Compass },
      { label: 'Discover Organizations', to: '/creator/discover', icon: Building2 },
    ],
  },
  {
    title: 'Collaborations',
    items: [
      { label: 'Requests', to: '/creator/requests', icon: BriefcaseBusiness },
      { label: 'Applications', to: '/creator/applications', icon: FileText },
      { label: 'Collaborations', to: '/creator/collaborations', icon: Handshake },
      { label: 'Deliverables', to: '/creator/deliverables', icon: FileCheck2 },
    ],
  },
  {
    title: 'Communication & Insights',
    items: [
      { label: 'Messages', to: '/creator/messages', icon: MessageCircle },
      { label: 'Notifications', to: '/notifications', icon: Bell },
      { label: 'Reviews', to: '/creator/reviews', icon: Star },
      { label: 'Analytics', to: '/creator/analytics', icon: BarChart3 },
      { label: 'Earnings', to: '/creator/earnings', icon: Wallet },
    ],
  },
  {
    title: 'Account',
    items: [
      { label: 'My Profile', to: '/creator/profile', icon: UserRound },
      { label: 'Portfolio', to: '/creator/portfolio', icon: FolderKanban },
      { label: 'Settings', to: '/creator/settings', icon: Settings },
    ],
  },
]

export function CreatorSidebar({ open, onClose }) {
  return (
    <WorkspaceSidebar
      open={open}
      onClose={onClose}
      groups={navigationGroups}
      roleLabel="Creator"
      navLabel="Creator navigation"
      profilePath="/creator/profile"
    />
  )
}
