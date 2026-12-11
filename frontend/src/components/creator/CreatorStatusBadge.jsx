import { Badge } from '../ui/Badge'

const variants = {
  DRAFT: 'neutral',
  PENDING: 'warning',
  ACCEPTED: 'action',
  REJECTED: 'danger',
  IN_PROGRESS: 'accent',
  SUBMITTED: 'warning',
  REVISION_REQUESTED: 'warning',
  RESUBMITTED: 'action',
  COMPLETED: 'success',
  APPROVED: 'success',
}

export function CreatorStatusBadge({ status }) {
  return (
    <Badge variant={variants[status] || 'neutral'}>
      {status.replaceAll('_', ' ').toLowerCase().replace(/^\w/, (letter) => letter.toUpperCase())}
    </Badge>
  )
}
