import {
  BarChart3,
  BriefcaseBusiness,
  CircleDollarSign,
  FileCheck2,
  Gauge,
  HeartHandshake,
  MessageSquareText,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react'

export const workflowSteps = [
  {
    icon: Search,
    title: 'Discover',
    description:
      'Find creators by category, platform, audience, location, and budget.',
  },
  {
    icon: HeartHandshake,
    title: 'Connect',
    description:
      'Send a collaboration request with a clear brief and campaign expectations.',
  },
  {
    icon: FileCheck2,
    title: 'Collaborate',
    description:
      'Manage deliverables, feedback, revisions, and approvals in one workflow.',
  },
  {
    icon: BarChart3,
    title: 'Grow',
    description:
      'Build lasting relationships and turn successful work into future campaigns.',
  },
]

export const creators = [
  {
    name: 'Maya Chen',
    category: 'Lifestyle & Travel',
    bio: 'Travel-led storytelling for brands that want useful, memorable content.',
    location: 'Singapore',
    followers: '284K',
    engagement: '5.8%',
    price: '$850',
    platforms: ['Instagram', 'TikTok'],
    image: '/images/creator-maya.jpg',
  },
  {
    name: 'Andre Lewis',
    category: 'Technology',
    bio: 'Product-focused reviews and practical explainers for modern technology brands.',
    location: 'London, UK',
    followers: '196K',
    engagement: '6.2%',
    price: '$720',
    platforms: ['YouTube', 'Instagram'],
    image: '/images/creator-andre.jpg',
  },
  {
    name: 'Sofia Ramirez',
    category: 'Beauty & Fashion',
    bio: 'Beauty, style, and everyday routines presented with an editorial point of view.',
    location: 'Miami, US',
    followers: '412K',
    engagement: '4.9%',
    price: '$1,100',
    platforms: ['TikTok', 'Instagram'],
    image: '/images/creator-sofia.jpg',
  },
]

export const platformFeatures = [
  {
    icon: Users,
    title: 'Curated creator discovery',
    description: 'Find creators through structured profiles and meaningful audience data.',
  },
  {
    icon: BriefcaseBusiness,
    title: 'Campaign workspaces',
    description: 'Keep briefs, budgets, approvals, and campaign milestones organized.',
  },
  {
    icon: MessageSquareText,
    title: 'Focused communication',
    description: 'Discuss requirements and feedback without losing context.',
  },
  {
    icon: ShieldCheck,
    title: 'Transparent collaboration',
    description: 'Set clear expectations for scope, timelines, and deliverables.',
  },
  {
    icon: Gauge,
    title: 'Actionable analytics',
    description: 'Understand content performance with campaign-level reporting.',
  },
  {
    icon: CircleDollarSign,
    title: 'Payment visibility',
    description: 'Follow transaction states and campaign costs from one view.',
  },
]

export const businessBenefits = [
  'Search creators by audience fit and category',
  'Launch campaigns with clear deliverables',
  'Track approvals and campaign progress',
  'Compare performance across collaborations',
]

export const creatorBenefits = [
  'Build a professional portfolio and service menu',
  'Receive relevant brand collaboration requests',
  'Submit deliverables and manage revisions',
  'Track earnings and campaign deadlines',
]

export const testimonials = [
  {
    quote:
      'AdConnect gave our team a faster, clearer way to find creators and keep every campaign decision in one place.',
    name: 'Nina Patel',
    role: 'Brand Lead, Northstar Labs',
  },
  {
    quote:
      'The platform makes the collaboration process feel professional from the first brief to final approval.',
    name: 'Marcus Green',
    role: 'Independent Content Creator',
  },
  {
    quote:
      'We can compare audience fit and campaign progress without juggling disconnected tools.',
    name: 'Elena Rossi',
    role: 'Marketing Director, Field & Form',
  },
]

export const faqs = [
  {
    question: 'Who is AdConnect designed for?',
    answer:
      'AdConnect is a marketplace for businesses and independent creators to discover one another, organize collaborations, and manage campaign deliverables.',
  },
  {
    question: 'Who can join AdConnect?',
    answer:
      'Businesses and advertisers can join to discover creators and organize campaigns. Creators can join to present their work, set services and pricing, and receive collaboration opportunities.',
  },
  {
    question: 'How can businesses discover creators?',
    answer:
      'Businesses can search and filter creator profiles by category, platform, audience size, location, and budget, then review portfolios and pricing before reaching out.',
  },
  {
    question: 'How can creators receive collaboration opportunities?',
    answer:
      'Creators can build a professional profile, add portfolio work, and define services. Relevant advertisers can then send collaboration requests for review.',
  },
  {
    question: 'How are collaboration requests managed?',
    answer:
      'Requests include campaign requirements, budget, and deadlines. Creators can accept or reject them, and both sides can track the resulting work through clear status updates.',
  },
  {
    question: 'Can creators define their own prices?',
    answer:
      'Yes. Creators can define service packages and starting prices so advertisers understand the scope and cost before initiating a collaboration.',
  },
  {
    question: 'How do campaign deliverables work?',
    answer:
      'Campaign deliverables are organized by requirement and deadline. Creators submit drafts, advertisers provide feedback, and revisions continue until the work is approved.',
  },
]
