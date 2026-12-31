import api from './api'

export const analyticsService = {
  async get(path, params = {}, config = {}) {
    const response = await api.get(`/analytics/${path}/`, { ...config, params })
    return response.data
  },
  creatorOverview(params = {}, config = {}) {
    return this.get('creator/overview', params, config)
  },
  creatorEarnings(params = {}, config = {}) {
    return this.get('creator/earnings', params, config)
  },
  creatorCollaborations(params = {}, config = {}) {
    return this.get('creator/collaborations', params, config)
  },
  creatorReviews(params = {}, config = {}) {
    return this.get('creator/reviews', params, config)
  },
  organizationOverview(params = {}, config = {}) {
    return this.get('organization/overview', params, config)
  },
  organizationCampaigns(params = {}, config = {}) {
    return this.get('organization/campaigns', params, config)
  },
  organizationApplications(params = {}, config = {}) {
    return this.get('organization/applications', params, config)
  },
  organizationSpending(params = {}, config = {}) {
    return this.get('organization/spending', params, config)
  },
  campaign(campaignId, config = {}) {
    return this.get(`campaigns/${campaignId}`, {}, config)
  },
  adminOverview(params = {}, config = {}) {
    return this.get('admin/overview', params, config)
  },
}
