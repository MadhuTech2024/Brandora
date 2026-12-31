import {
  BarChart3,
  Bell,
  Bookmark,
  BriefcaseBusiness,
  Building2,
  CircleDollarSign,
  FileCheck2,
  FileText,
  Handshake,
  Image,
  LayoutDashboard,
  MessageCircle,
  Settings,
  Star,
  Users,
} from 'lucide-react'

import { WorkspaceSidebar } from '../layout/WorkspaceSidebar'

const navigationGroups = [
  {
    title: 'Overview',
    items: [
      { label: 'Overview', to: '/advertiser', icon: LayoutDashboard, end: true },
      { label: 'Campaigns', to: '/advertiser/campaigns', icon: BriefcaseBusiness },
      { label: 'Discover Creators', to: '/advertiser/discover', icon: Users },
      { label: 'Saved Creators', to: '/advertiser/saved', icon: Bookmark },
    ],
  },
  {
    title: 'Collaborations',
    items: [
      { label: 'Collaboration Requests', to: '/advertiser/requests', icon: Handshake },
      { label: 'Campaign Applications', to: '/advertiser/applications', icon: FileText },
      { label: 'Deliverables', to: '/advertiser/deliverables', icon: FileCheck2 },
    ],
  },
  {
    title: 'Communication & Insights',
    items: [
      { label: 'Messages', to: '/advertiser/messages', icon: MessageCircle },
      { label: 'Notifications', to: '/notifications', icon: Bell },
      { label: 'Reviews', to: '/advertiser/reviews', icon: Star },
      { label: 'Payments', to: '/advertiser/payments', icon: CircleDollarSign },
      { label: 'Analytics', to: '/advertiser/analytics', icon: BarChart3 },
    ],
  },
  {
    title: 'Organization',
    items: [
      { label: 'Business Profile', to: '/advertiser/profile', icon: Building2 },
      { label: 'Portfolio', to: '/advertiser/portfolio', icon: Image },
      { label: 'Settings', to: '/advertiser/settings', icon: Settings },
    ],
  },
]

export function AdvertiserSidebar({ open, onClose }) {
  return (
    <WorkspaceSidebar
      open={open}
      onClose={onClose}
      groups={navigationGroups}
      roleLabel="Advertiser"
      navLabel="Advertiser navigation"
      profilePath="/advertiser/profile"
    />
  )
}
