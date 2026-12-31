import { LogOut } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { useAuth } from '../../hooks/useAuth'
import { getApiErrorMessage } from '../../utils/authHelpers'
import { connectionService } from '../../services/connectionService'

export function AdvertiserSettingsPage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [incoming, setIncoming] = useState([])
  const [outgoing, setOutgoing] = useState([])
  const [connectionError, setConnectionError] = useState('')

  useEffect(() => {
    Promise.all([
      connectionService.getIncoming({ status: 'PENDING' }),
      connectionService.getOutgoing({ status: 'PENDING' }),
    ])
      .then(([incomingData, outgoingData]) => {
        setIncoming(incomingData)
        setOutgoing(outgoingData)
      })
      .catch((error) => setConnectionError(getApiErrorMessage(error, 'Connections could not be loaded.')))
  }, [])

  const handleLogout = async () => {
    try {
      await logout()
      navigate('/login', { replace: true })
    } catch (error) {
      navigate('/login', {
        replace: true,
        state: {
          notice: `You are signed out on this device, but the server could not confirm session revocation. ${getApiErrorMessage(error)}`,
        },
      })
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div>
        <p className="text-sm font-semibold text-[var(--color-action)]">Account settings</p>
        <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Settings</h2>
      </div>
      <Card className="mt-7 p-5 sm:p-6">
        <h3 className="font-bold text-[var(--color-ink)]">Account information</h3>
        <dl className="mt-5 grid gap-4 sm:grid-cols-2">
          <div><dt className="text-xs text-[var(--color-muted)]">Name</dt><dd className="mt-1 text-sm font-semibold">{user?.full_name || 'Not provided'}</dd></div>
          <div><dt className="text-xs text-[var(--color-muted)]">Email</dt><dd className="mt-1 text-sm font-semibold">{user?.email}</dd></div>
          <div><dt className="text-xs text-[var(--color-muted)]">Role</dt><dd className="mt-1 text-sm font-semibold">{user?.role}</dd></div>
          <div><dt className="text-xs text-[var(--color-muted)]">Organization</dt><dd className="mt-1 text-sm font-semibold">{user?.organization_name || 'Not provided'}</dd></div>
        </dl>
      </Card>
      <Card className="mt-5 p-5 sm:p-6">
        <h3 className="font-bold text-[var(--color-ink)]">Connection requests</h3>
        {connectionError && <p role="alert" className="mt-3 text-sm text-[var(--color-danger)]">{connectionError}</p>}
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          <div>
            <p className="text-sm font-semibold">Incoming</p>
            {incoming.length === 0 && <p className="mt-2 text-sm text-[var(--color-muted)]">No pending requests.</p>}
            {incoming.map((connection) => (
              <div key={connection.id} className="mt-3 flex gap-2">
                <Button variant="secondary" onClick={async () => {
                  await connectionService.acceptRequest(connection.id)
                  setIncoming((current) => current.filter((item) => item.id !== connection.id))
                }}>Accept</Button>
                <Button variant="ghost" onClick={async () => {
                  await connectionService.rejectRequest(connection.id)
                  setIncoming((current) => current.filter((item) => item.id !== connection.id))
                }}>Reject</Button>
              </div>
            ))}
          </div>
          <div>
            <p className="text-sm font-semibold">Outgoing</p>
            {outgoing.length === 0 && <p className="mt-2 text-sm text-[var(--color-muted)]">No pending requests.</p>}
            {outgoing.map((connection) => (
              <Button key={connection.id} variant="ghost" className="mt-3" onClick={async () => {
                await connectionService.cancelRequest(connection.id)
                setOutgoing((current) => current.filter((item) => item.id !== connection.id))
              }}>Cancel request</Button>
            ))}
          </div>
        </div>
      </Card>
      <Card className="mt-5 p-5 sm:p-6">
        <h3 className="font-bold text-[var(--color-ink)]">Session</h3>
        <p className="mt-2 text-sm text-[var(--color-muted)]">Sign out from this browser. Your refresh session will be revoked.</p>
        <Button variant="secondary" className="mt-5" onClick={handleLogout}><LogOut size={17} /> Sign out</Button>
      </Card>
    </div>
  )
}
