export const creatorCategories = [
  'All categories',
  'Technology',
  'Fashion',
  'Beauty',
  'Fitness',
  'Food',
  'Travel',
  'Lifestyle',
  'Gaming',
]

export const creatorPlatforms = ['Instagram', 'TikTok', 'YouTube']

export const audienceRanges = [
  { value: 'all', label: 'Any audience size' },
  { value: 'under-100k', label: 'Under 100K', min: 0, max: 99999 },
  { value: '100k-250k', label: '100K–250K', min: 100000, max: 250000 },
  { value: '250k-500k', label: '250K–500K', min: 250000, max: 500000 },
  { value: '500k-plus', label: '500K+', min: 500000, max: Infinity },
]

export const budgetRanges = [
  { value: 'all', label: 'Any budget' },
  { value: 'under-750', label: 'Under $750', min: 0, max: 749 },
  { value: '750-1000', label: '$750–$1,000', min: 750, max: 1000 },
  { value: '1000-plus', label: '$1,000+', min: 1000, max: Infinity },
]

export const creators = [
  {
    id: 'maya-chen',
    name: 'Maya Chen',
    category: 'Travel',
    bio: 'Travel-led storytelling for brands that want useful, memorable content.',
    location: 'Singapore',
    platforms: ['Instagram', 'TikTok'],
    audience: 284000,
    startingPrice: 850,
    engagement: 5.8,
    availability: 'Available for Q1 campaigns',
    image: '/images/creator-maya.jpg',
    coverImage: '/images/hero-workspace.jpg',
    introduction:
      'I create grounded travel and lifestyle stories that help audiences plan better trips and discover brands with confidence.',
    services: [
      {
        name: 'Destination story',
        description: 'A short-form campaign featuring a destination, experience, or travel product.',
        price: 850,
        deliverables: '1 short-form video, 3 story frames',
      },
      {
        name: 'Multi-platform campaign',
        description: 'A coordinated launch across Instagram and TikTok with reusable campaign assets.',
        price: 1450,
        deliverables: '2 videos, 6 story frames, usage-ready cuts',
      },
    ],
    portfolio: [
      {
        id: 'maya-bali',
        title: 'A thoughtful weekend in Bali',
        category: 'Travel',
        platform: 'Instagram',
        description: 'A destination guide shaped around local food, design, and responsible travel.',
        image: '/images/hero-workspace.jpg',
      },
      {
        id: 'maya-city',
        title: 'Singapore after dark',
        category: 'Lifestyle',
        platform: 'TikTok',
        description: 'A concise evening itinerary built around independent restaurants and neighborhoods.',
        image: '/images/creator-camera.jpg',
      },
    ],
  },
  {
    id: 'andre-lewis',
    name: 'Andre Lewis',
    category: 'Technology',
    bio: 'Product-focused reviews and practical explainers for modern technology brands.',
    location: 'London, UK',
    platforms: ['YouTube', 'Instagram'],
    audience: 196000,
    startingPrice: 720,
    engagement: 6.2,
    availability: 'Booking new collaborations',
    image: '/images/creator-andre.jpg',
    coverImage: '/images/creator-team.jpg',
    introduction:
      'I turn complex technology into useful, honest stories for people who want to make informed buying decisions.',
    services: [
      {
        name: 'Product walkthrough',
        description: 'A practical introduction to a product, feature set, and real-world use.',
        price: 720,
        deliverables: '1 YouTube video, 1 social cut',
      },
      {
        name: 'Launch review',
        description: 'A complete launch story with product context, demonstrations, and key takeaways.',
        price: 1250,
        deliverables: '1 long-form review, 2 short-form cuts',
      },
    ],
    portfolio: [
      {
        id: 'andre-workflow',
        title: 'A calmer creative workflow',
        category: 'Technology',
        platform: 'YouTube',
        description: 'A hands-on review of tools that help independent creative teams work more efficiently.',
        image: '/images/creator-team.jpg',
      },
      {
        id: 'andre-mobile',
        title: 'The everyday smartphone test',
        category: 'Technology',
        platform: 'Instagram',
        description: 'A practical comparison of camera, battery, and productivity features.',
        image: '/images/creator-camera.jpg',
      },
    ],
  },
  {
    id: 'sofia-ramirez',
    name: 'Sofia Ramirez',
    category: 'Beauty',
    bio: 'Beauty, style, and everyday routines presented with an editorial point of view.',
    location: 'Miami, US',
    platforms: ['TikTok', 'Instagram'],
    audience: 412000,
    startingPrice: 1100,
    engagement: 4.9,
    availability: 'Limited February availability',
    image: '/images/creator-sofia.jpg',
    coverImage: '/images/creator-maya.jpg',
    introduction:
      'My work connects beauty and fashion with everyday routines, using clear formats and polished visual storytelling.',
    services: [
      {
        name: 'Beauty routine',
        description: 'A focused routine featuring a product or collection in an authentic setting.',
        price: 1100,
        deliverables: '1 short-form video, 4 stills',
      },
      {
        name: 'Editorial launch',
        description: 'A campaign package with a cohesive visual direction across short-form and social assets.',
        price: 1800,
        deliverables: '2 videos, 8 stills, 3 story frames',
      },
    ],
    portfolio: [
      {
        id: 'sofia-routine',
        title: 'Five-minute morning routine',
        category: 'Beauty',
        platform: 'TikTok',
        description: 'A straightforward routine centered on realistic time, texture, and finish.',
        image: '/images/creator-sofia.jpg',
      },
      {
        id: 'sofia-color',
        title: 'Color, texture, and light',
        category: 'Fashion',
        platform: 'Instagram',
        description: 'An editorial series exploring seasonal color through accessible wardrobe choices.',
        image: '/images/creator-maya.jpg',
      },
    ],
  },
  {
    id: 'jordan-price',
    name: 'Jordan Price',
    category: 'Fitness',
    bio: 'Accessible training content that helps people build consistent routines.',
    location: 'Austin, US',
    platforms: ['Instagram', 'YouTube'],
    audience: 148000,
    startingPrice: 680,
    engagement: 7.1,
    availability: 'Available for new briefs',
    image: '/images/creator-jordan.jpg',
    coverImage: '/images/creator-camera.jpg',
    introduction:
      'I make fitness content practical, inclusive, and achievable for people building habits around busy lives.',
    services: [
      {
        name: 'Training feature',
        description: 'An approachable demonstration of a program, product, or training format.',
        price: 680,
        deliverables: '1 video, 2 social cuts',
      },
      {
        name: 'Four-week challenge',
        description: 'A structured campaign that introduces a challenge and supports participant progress.',
        price: 1350,
        deliverables: '4 videos, 8 story frames',
      },
    ],
    portfolio: [
      {
        id: 'jordan-home',
        title: 'A home workout that fits',
        category: 'Fitness',
        platform: 'YouTube',
        description: 'A realistic strength session designed for small spaces and limited equipment.',
        image: '/images/creator-jordan.jpg',
      },
      {
        id: 'jordan-recovery',
        title: 'Recovery without the noise',
        category: 'Fitness',
        platform: 'Instagram',
        description: 'A practical guide to mobility, rest, and sustainable training habits.',
        image: '/images/creator-camera.jpg',
      },
    ],
  },
  {
    id: 'priya-shah',
    name: 'Priya Shah',
    category: 'Food',
    bio: 'Warm, ingredient-led food stories for restaurants and everyday kitchen brands.',
    location: 'Toronto, Canada',
    platforms: ['TikTok', 'Instagram'],
    audience: 326000,
    startingPrice: 950,
    engagement: 6.8,
    availability: 'Booking March campaigns',
    image: '/images/creator-priya.jpg',
    coverImage: '/images/creator-maya.jpg',
    introduction:
      'I tell approachable food stories through recipes, restaurant discoveries, and the people behind the ingredients.',
    services: [
      {
        name: 'Recipe story',
        description: 'A step-by-step recipe that highlights a product naturally in the cooking process.',
        price: 950,
        deliverables: '1 recipe video, 4 process stills',
      },
      {
        name: 'Restaurant feature',
        description: 'A short editorial feature focused on a menu, atmosphere, and dining experience.',
        price: 1200,
        deliverables: '1 short-form video, 6 stills',
      },
    ],
    portfolio: [
      {
        id: 'priya-weeknight',
        title: 'The weeknight pantry',
        category: 'Food',
        platform: 'TikTok',
        description: 'A simple recipe series built around flexible ingredients and useful preparation.',
        image: '/images/creator-priya.jpg',
      },
      {
        id: 'priya-table',
        title: 'A table worth sharing',
        category: 'Food',
        platform: 'Instagram',
        description: 'A restaurant story that gives equal attention to dish, people, and place.',
        image: '/images/creator-maya.jpg',
      },
    ],
  },
  {
    id: 'elena-rossi',
    name: 'Elena Rossi',
    category: 'Fashion',
    bio: 'Editorial fashion content with a practical point of view on personal style.',
    location: 'Milan, Italy',
    platforms: ['Instagram', 'TikTok'],
    audience: 518000,
    startingPrice: 1350,
    engagement: 4.6,
    availability: 'Open to selected launches',
    image: '/images/creator-elena.jpg',
    coverImage: '/images/creator-sofia.jpg',
    introduction:
      'I create fashion stories that balance editorial craft with the everyday decisions people make about their wardrobes.',
    services: [
      {
        name: 'Style edit',
        description: 'A curated selection showing how a collection works across real outfits.',
        price: 1350,
        deliverables: '1 video, 8 stills',
      },
      {
        name: 'Seasonal campaign',
        description: 'A visual campaign with a defined story, wardrobe direction, and launch assets.',
        price: 2400,
        deliverables: '2 videos, 12 stills, 4 story frames',
      },
    ],
    portfolio: [
      {
        id: 'elena-uniform',
        title: 'The everyday uniform',
        category: 'Fashion',
        platform: 'Instagram',
        description: 'A capsule wardrobe story built around repeatable silhouettes and thoughtful layers.',
        image: '/images/creator-elena.jpg',
      },
      {
        id: 'elena-detail',
        title: 'Details that change the look',
        category: 'Fashion',
        platform: 'TikTok',
        description: 'A close study of texture, proportion, and accessories in everyday styling.',
        image: '/images/creator-sofia.jpg',
      },
    ],
  },
  {
    id: 'daniel-okafor',
    name: 'Daniel Okafor',
    category: 'Gaming',
    bio: 'Accessible gaming commentary and thoughtful coverage of creative game design.',
    location: 'Berlin, Germany',
    platforms: ['YouTube', 'TikTok'],
    audience: 672000,
    startingPrice: 1600,
    engagement: 5.4,
    availability: 'Limited Q2 availability',
    image: '/images/creator-daniel.jpg',
    coverImage: '/images/creator-team.jpg',
    introduction:
      'I cover games through design, community, and play—helping audiences understand what makes a release worth their time.',
    services: [
      {
        name: 'Game spotlight',
        description: 'A focused introduction to a game, mechanic, or community experience.',
        price: 1600,
        deliverables: '1 YouTube video, 2 short-form cuts',
      },
      {
        name: 'Launch coverage',
        description: 'A coordinated launch story with gameplay context and audience-focused takeaways.',
        price: 2800,
        deliverables: '1 long-form video, 4 short-form cuts',
      },
    ],
    portfolio: [
      {
        id: 'daniel-world',
        title: 'Worlds worth exploring',
        category: 'Gaming',
        platform: 'YouTube',
        description: 'A design-led introduction to memorable environments and player discovery.',
        image: '/images/creator-daniel.jpg',
      },
      {
        id: 'daniel-community',
        title: 'When a community becomes the game',
        category: 'Gaming',
        platform: 'TikTok',
        description: 'A short-form series about player-created rituals and shared experiences.',
        image: '/images/creator-team.jpg',
      },
    ],
  },
  {
    id: 'amara-cole',
    name: 'Amara Cole',
    category: 'Lifestyle',
    bio: 'Design-conscious lifestyle stories about home, work, and well-being.',
    location: 'Cape Town, South Africa',
    platforms: ['Instagram', 'YouTube'],
    audience: 238000,
    startingPrice: 780,
    engagement: 6.5,
    availability: 'Available for new collaborations',
    image: '/images/creator-amara.jpg',
    coverImage: '/images/creator-camera.jpg',
    introduction:
      'I create calm, useful lifestyle stories that explore how design and everyday choices shape better routines.',
    services: [
      {
        name: 'Lifestyle feature',
        description: 'A thoughtful product or routine feature with a clear, useful narrative.',
        price: 780,
        deliverables: '1 video, 4 stills',
      },
      {
        name: 'Home and wellbeing story',
        description: 'A multi-part story connecting a brand with a considered home or wellbeing routine.',
        price: 1400,
        deliverables: '2 videos, 8 stills, 4 story frames',
      },
    ],
    portfolio: [
      {
        id: 'amara-space',
        title: 'A workspace with fewer distractions',
        category: 'Lifestyle',
        platform: 'YouTube',
        description: 'A practical look at the objects and decisions that support focused work.',
        image: '/images/creator-amara.jpg',
      },
      {
        id: 'amara-sunday',
        title: 'A slower Sunday',
        category: 'Lifestyle',
        platform: 'Instagram',
        description: 'A quiet editorial story about rest, routines, and everyday design.',
        image: '/images/creator-camera.jpg',
      },
    ],
  },
]

export function formatAudience(value) {
  if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`
  if (value >= 1000) return `${Math.round(value / 1000)}K`
  return String(value)
}

export function formatPrice(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value)
}
