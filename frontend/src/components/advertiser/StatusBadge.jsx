import { Badge } from '../ui/Badge'

const statusVariants = {
  DRAFT: 'neutral',
  PUBLISHED: 'action',
  IN_PROGRESS: 'accent',
  COMPLETED: 'success',
  CANCELLED: 'danger',
  RESTRICTED: 'danger',
  PENDING: 'warning',
  ACCEPTED: 'action',
  REJECTED: 'danger',
  SUBMITTED: 'warning',
  RESUBMITTED: 'action',
  REVISION_REQUESTED: 'warning',
  APPROVED: 'success',
}

const statusLabels = {
  DRAFT: 'Draft',
  PUBLISHED: 'Published',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  RESTRICTED: 'Restricted',
  PENDING: 'Pending',
  ACCEPTED: 'Accepted',
  REJECTED: 'Rejected',
  SUBMITTED: 'Submitted',
  REVISION_REQUESTED: 'Revision requested',
  APPROVED: 'Approved',
}

export function StatusBadge({ status }) {
  return <Badge variant={statusVariants[status] || 'neutral'}>{statusLabels[status] || status}</Badge>
}
