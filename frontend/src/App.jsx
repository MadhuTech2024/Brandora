import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'

import { GuestRoute } from './components/auth/GuestRoute'
import { ProtectedRoute } from './components/auth/ProtectedRoute'
import { RoleBasedRoute } from './components/auth/RoleBasedRoute'
import { AdvertiserLayout } from './layouts/AdvertiserLayout'
import { CreatorLayout } from './layouts/CreatorLayout'
import { PublicLayout } from './layouts/PublicLayout'
import { CampaignDiscoveryLayout } from './layouts/CampaignDiscoveryLayout'
import { ComingSoonPage } from './pages/public/ComingSoonPage'
import { CreatorMarketplacePage } from './pages/public/CreatorMarketplacePage'
import { CreatorProfilePage } from './pages/public/CreatorProfilePage'
import { CampaignDiscoveryDetailPage } from './pages/public/CampaignDiscoveryDetailPage'
import { LandingPage } from './pages/public/LandingPage'
import { OrganizationProfilePage } from './pages/public/OrganizationProfilePage'
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage'
import { LoginPage } from './pages/auth/LoginPage'
import { PasswordResetPage } from './pages/auth/PasswordResetPage'
import { RegisterPage } from './pages/auth/RegisterPage'
import { UnauthorizedPage } from './pages/auth/UnauthorizedPage'
import { AdvertiserAnalyticsPage } from './pages/advertiser/AdvertiserAnalyticsPage'
import { AdvertiserCreatorProfilePage } from './pages/advertiser/AdvertiserCreatorProfilePage'
import { AdvertiserDashboard } from './pages/advertiser/AdvertiserDashboard'
import { AdvertiserDiscoveryPage } from './pages/advertiser/AdvertiserDiscoveryPage'
import { AdvertiserProfilePage } from './pages/advertiser/AdvertiserProfilePage'
import { AdvertiserPortfolioPage } from './pages/advertiser/AdvertiserPortfolioPage'
import { AdvertiserSettingsPage } from './pages/advertiser/AdvertiserSettingsPage'
import { CampaignDetailPage } from './pages/advertiser/CampaignDetailPage'
import { CampaignListPage } from './pages/advertiser/CampaignListPage'
import { CollaborationRequestsPage } from './pages/advertiser/CollaborationRequestsPage'
import { AdvertiserApplicationsPage } from './pages/advertiser/AdvertiserApplicationsPage'
import { DeliverablesPage } from './pages/advertiser/DeliverablesPage'
import { SavedCreatorsPage } from './pages/advertiser/SavedCreatorsPage'
import { CreatorCollaborationsPage } from './pages/creator/CreatorCollaborationsPage'
import { CreatorDashboard } from './pages/creator/CreatorDashboard'
import { CreatorDeliverablesPage } from './pages/creator/CreatorDeliverablesPage'
import { CreatorEarningsPage } from './pages/creator/CreatorEarningsPage'
import { CreatorOpportunitiesPage } from './pages/creator/CreatorOpportunitiesPage'
import { CreatorDiscoveryPage } from './pages/creator/CreatorDiscoveryPage'
import { CreatorPortfolioPage } from './pages/creator/CreatorPortfolioPage'
import { CreatorProfilePage as CreatorWorkspaceProfilePage } from './pages/creator/CreatorProfilePage'
import { CreatorRequestsPage } from './pages/creator/CreatorRequestsPage'
import { CreatorApplicationsPage } from './pages/creator/CreatorApplicationsPage'
import { CreatorSettingsPage } from './pages/creator/CreatorSettingsPage'
import { NotificationsRoute } from './pages/NotificationsRoute'
const CampaignCreatePage = lazy(() => import('./pages/advertiser/CampaignCreatePage').then((module) => ({ default: module.CampaignCreatePage })))
const MessagingPage = lazy(() => import('./pages/MessagingPage').then((module) => ({ default: module.MessagingPage })))
const ReviewsPage = lazy(() => import('./pages/ReviewsPage').then((module) => ({ default: module.ReviewsPage })))
const AdvertiserPaymentsPage = lazy(() => import('./pages/advertiser/AdvertiserPaymentsPage').then((module) => ({ default: module.AdvertiserPaymentsPage })))
const CreatorAnalyticsPage = lazy(() => import('./pages/creator/CreatorAnalyticsPage').then((module) => ({ default: module.CreatorAnalyticsPage })))
const CampaignAnalyticsPage = lazy(() => import('./pages/advertiser/CampaignAnalyticsPage').then((module) => ({ default: module.CampaignAnalyticsPage })))
const AdminAnalyticsPage = lazy(() => import('./pages/admin/AdminAnalyticsPage').then((module) => ({ default: module.AdminAnalyticsPage })))
const ModerationWorkspacePage = lazy(() => import('./pages/admin/ModerationWorkspacePage').then((module) => ({ default: module.ModerationWorkspacePage })))

function RouteLoadingFallback() {
  return <div role="status" className="grid min-h-[40vh] place-items-center text-sm text-[var(--color-muted)]">Loading…</div>
}

function App() {
  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<LandingPage />} />
        <Route path="creators/:creatorId" element={<CreatorProfilePage />} />
        <Route path="organizations/:organizationId" element={<OrganizationProfilePage />} />
        {[
          ['about', 'About Brandora'],
          ['careers', 'Careers'],
          ['contact', 'Contact'],
          ['resources', 'Resources'],
          ['privacy', 'Privacy'],
          ['terms', 'Terms'],
          ['cookies', 'Cookie policy'],
          ['community-guidelines', 'Community guidelines'],
        ].map(([path, title]) => (
          <Route
            key={path}
            path={path}
            element={
              <ComingSoonPage
                title={title}
                description="This page is part of the planned public information experience."
              />
            }
          />
        ))}
        <Route
          path="*"
          element={
            <ComingSoonPage
              title="Page not found"
              description="The page you requested does not exist in this stage of the product."
            />
          }
        />
      </Route>
      <Route element={<CampaignDiscoveryLayout />}>
        <Route path="creators" element={<CreatorMarketplacePage />} />
        <Route path="campaigns/:campaignId" element={<CampaignDiscoveryDetailPage />} />
      </Route>
      <Route element={<GuestRoute />}>
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="forgot-password" element={<ForgotPasswordPage />} />
        <Route path="reset-password/:uid/:token" element={<PasswordResetPage />} />
      </Route>
      <Route element={<ProtectedRoute />}>
        <Route path="notifications" element={<NotificationsRoute />} />
        <Route element={<RoleBasedRoute allowedRole="ADVERTISER" />}>
          <Route path="advertiser" element={<AdvertiserLayout />}>
            <Route index element={<AdvertiserDashboard />} />
            <Route path="campaigns" element={<CampaignListPage />} />
            <Route path="campaigns/new" element={<CampaignCreatePage />} />
            <Route path="campaigns/:campaignId" element={<CampaignDetailPage />} />
            <Route path="campaigns/:campaignId/analytics" element={<CampaignAnalyticsPage />} />
            <Route path="discover" element={<AdvertiserDiscoveryPage />} />
            <Route path="discover/:creatorId" element={<AdvertiserCreatorProfilePage />} />
            <Route path="saved" element={<SavedCreatorsPage />} />
            <Route path="requests" element={<CollaborationRequestsPage />} />
            <Route path="applications" element={<AdvertiserApplicationsPage />} />
            <Route path="deliverables" element={<DeliverablesPage />} />
            <Route path="analytics" element={<AdvertiserAnalyticsPage />} />
            <Route path="profile" element={<AdvertiserProfilePage />} />
            <Route path="portfolio" element={<AdvertiserPortfolioPage />} />
            <Route path="settings" element={<AdvertiserSettingsPage />} />
            <Route path="messages" element={<MessagingPage />} />
            <Route path="messages/:conversationId" element={<MessagingPage />} />
            <Route path="reviews" element={<ReviewsPage />} />
            <Route path="payments" element={<AdvertiserPaymentsPage />} />
          </Route>
        </Route>
        <Route element={<RoleBasedRoute allowedRole="CREATOR" />}>
          <Route path="creator" element={<CreatorLayout />}>
            <Route index element={<CreatorDashboard />} />
            <Route path="opportunities" element={<CreatorOpportunitiesPage />} />
            <Route path="discover" element={<CreatorDiscoveryPage />} />
            <Route path="requests" element={<CreatorRequestsPage />} />
            <Route path="applications" element={<CreatorApplicationsPage />} />
            <Route path="collaborations" element={<CreatorCollaborationsPage />} />
            <Route path="deliverables" element={<CreatorDeliverablesPage />} />
            <Route path="profile" element={<CreatorWorkspaceProfilePage />} />
            <Route path="portfolio" element={<CreatorPortfolioPage />} />
            <Route path="earnings" element={<CreatorEarningsPage />} />
            <Route path="settings" element={<CreatorSettingsPage />} />
            <Route path="messages" element={<MessagingPage />} />
            <Route path="messages/:conversationId" element={<MessagingPage />} />
            <Route path="reviews" element={<ReviewsPage />} />
            <Route path="analytics" element={<CreatorAnalyticsPage />} />
          </Route>
        </Route>
        <Route element={<RoleBasedRoute allowedRole="ADMIN" />}>
          <Route path="admin" element={<AdminAnalyticsPage />} />
          <Route path="admin/moderation" element={<ModerationWorkspacePage />} />
        </Route>
      </Route>
      <Route path="unauthorized" element={<UnauthorizedPage />} />
      </Routes>
    </Suspense>
  )
}

export default App
