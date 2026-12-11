import { Route, Routes } from 'react-router-dom'

import { GuestRoute } from './components/auth/GuestRoute'
import { ProtectedRoute } from './components/auth/ProtectedRoute'
import { RoleBasedRoute } from './components/auth/RoleBasedRoute'
import { AdvertiserLayout } from './layouts/AdvertiserLayout'
import { CreatorLayout } from './layouts/CreatorLayout'
import { PublicLayout } from './layouts/PublicLayout'
import { ComingSoonPage } from './pages/public/ComingSoonPage'
import { CreatorMarketplacePage } from './pages/public/CreatorMarketplacePage'
import { CreatorProfilePage } from './pages/public/CreatorProfilePage'
import { LandingPage } from './pages/public/LandingPage'
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage'
import { LoginPage } from './pages/auth/LoginPage'
import { RegisterPage } from './pages/auth/RegisterPage'
import { UnauthorizedPage } from './pages/auth/UnauthorizedPage'
import { AdvertiserAnalyticsPage } from './pages/advertiser/AdvertiserAnalyticsPage'
import { AdvertiserCreatorProfilePage } from './pages/advertiser/AdvertiserCreatorProfilePage'
import { AdvertiserDashboard } from './pages/advertiser/AdvertiserDashboard'
import { AdvertiserDiscoveryPage } from './pages/advertiser/AdvertiserDiscoveryPage'
import { AdvertiserProfilePage } from './pages/advertiser/AdvertiserProfilePage'
import { AdvertiserSettingsPage } from './pages/advertiser/AdvertiserSettingsPage'
import { CampaignCreatePage } from './pages/advertiser/CampaignCreatePage'
import { CampaignDetailPage } from './pages/advertiser/CampaignDetailPage'
import { CampaignListPage } from './pages/advertiser/CampaignListPage'
import { CollaborationRequestsPage } from './pages/advertiser/CollaborationRequestsPage'
import { DeliverablesPage } from './pages/advertiser/DeliverablesPage'
import { SavedCreatorsPage } from './pages/advertiser/SavedCreatorsPage'
import { CreatorCollaborationsPage } from './pages/creator/CreatorCollaborationsPage'
import { CreatorDashboard } from './pages/creator/CreatorDashboard'
import { CreatorDeliverablesPage } from './pages/creator/CreatorDeliverablesPage'
import { CreatorEarningsPage } from './pages/creator/CreatorEarningsPage'
import { CreatorOpportunitiesPage } from './pages/creator/CreatorOpportunitiesPage'
import { CreatorPortfolioPage } from './pages/creator/CreatorPortfolioPage'
import { CreatorProfilePage as CreatorWorkspaceProfilePage } from './pages/creator/CreatorProfilePage'
import { CreatorRequestsPage } from './pages/creator/CreatorRequestsPage'
import { CreatorSettingsPage } from './pages/creator/CreatorSettingsPage'
import { WorkspacePlaceholderPage } from './pages/workspaces/WorkspacePlaceholderPage'

function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<LandingPage />} />
        <Route path="creators" element={<CreatorMarketplacePage />} />
        <Route path="creators/:creatorId" element={<CreatorProfilePage />} />
        {[
          ['about', 'About AdConnect'],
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
      <Route element={<GuestRoute />}>
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="forgot-password" element={<ForgotPasswordPage />} />
      </Route>
      <Route element={<ProtectedRoute />}>
        <Route element={<RoleBasedRoute allowedRole="ADVERTISER" />}>
          <Route path="advertiser" element={<AdvertiserLayout />}>
            <Route index element={<AdvertiserDashboard />} />
            <Route path="campaigns" element={<CampaignListPage />} />
            <Route path="campaigns/new" element={<CampaignCreatePage />} />
            <Route path="campaigns/:campaignId" element={<CampaignDetailPage />} />
            <Route path="discover" element={<AdvertiserDiscoveryPage />} />
            <Route path="discover/:creatorId" element={<AdvertiserCreatorProfilePage />} />
            <Route path="saved" element={<SavedCreatorsPage />} />
            <Route path="requests" element={<CollaborationRequestsPage />} />
            <Route path="deliverables" element={<DeliverablesPage />} />
            <Route path="analytics" element={<AdvertiserAnalyticsPage />} />
            <Route path="profile" element={<AdvertiserProfilePage />} />
            <Route path="settings" element={<AdvertiserSettingsPage />} />
          </Route>
        </Route>
        <Route element={<RoleBasedRoute allowedRole="CREATOR" />}>
          <Route path="creator" element={<CreatorLayout />}>
            <Route index element={<CreatorDashboard />} />
            <Route path="opportunities" element={<CreatorOpportunitiesPage />} />
            <Route path="requests" element={<CreatorRequestsPage />} />
            <Route path="collaborations" element={<CreatorCollaborationsPage />} />
            <Route path="deliverables" element={<CreatorDeliverablesPage />} />
            <Route path="profile" element={<CreatorWorkspaceProfilePage />} />
            <Route path="portfolio" element={<CreatorPortfolioPage />} />
            <Route path="earnings" element={<CreatorEarningsPage />} />
            <Route path="settings" element={<CreatorSettingsPage />} />
          </Route>
        </Route>
        <Route element={<RoleBasedRoute allowedRole="ADMIN" />}>
          <Route
            path="admin"
            element={
              <WorkspacePlaceholderPage
                role="Admin"
                title="Admin workspace"
                description="Platform administration tools are planned for a later stage."
              />
            }
          />
        </Route>
      </Route>
      <Route path="unauthorized" element={<UnauthorizedPage />} />
    </Routes>
  )
}

export default App
