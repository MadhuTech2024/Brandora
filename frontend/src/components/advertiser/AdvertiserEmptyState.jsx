import { EmptyState } from '../ui/EmptyState'

export function AdvertiserEmptyState({ icon, title, description, action }) {
  return <EmptyState icon={icon} title={title} description={description} action={action} />
}
