const applicationEvents = new Set([
  'APPLICATION_SUBMITTED',
  'APPLICATION_ACCEPTED',
  'APPLICATION_REJECTED',
  'APPLICATION_WITHDRAWN',
])

export function getNotificationPath(notification, role) {
  if (applicationEvents.has(notification.event_type)) {
    if (!['CREATOR', 'ADVERTISER'].includes(role)) return null
    return role === 'ADVERTISER'
      ? '/advertiser/applications'
      : '/creator/applications'
  }

  if (notification.related_entity_type === 'conversation') {
    const conversationId = Number(notification.related_entity_id)
    if (
      notification.event_type === 'MESSAGE_RECEIVED' &&
      Number.isSafeInteger(conversationId) &&
      conversationId > 0
    ) {
      if (role === 'CREATOR') return `/creator/messages/${conversationId}`
      if (role === 'ADVERTISER') return `/advertiser/messages/${conversationId}`
    }
    return null
  }

  if (notification.related_entity_type === 'collaboration') {
    const collaborationId = Number(notification.related_entity_id)
    if (!Number.isSafeInteger(collaborationId) || collaborationId < 1) return null
    if (
      notification.event_type === 'COLLABORATION_REQUESTED' &&
      role === 'CREATOR'
    ) {
      return '/creator/requests'
    }
    if (
      ['COLLABORATION_ACCEPTED', 'COLLABORATION_REJECTED'].includes(
        notification.event_type,
      ) &&
      role === 'ADVERTISER'
    ) {
      return '/advertiser/requests'
    }
  }
  return null
}
