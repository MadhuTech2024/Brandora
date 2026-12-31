import { LogOut } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { useAuth } from '../../hooks/useAuth'
import { getApiErrorMessage } from '../../utils/authHelpers'
import { connectionService } from '../../services/connectionService'

export function CreatorSettingsPage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [incoming, setIncoming] = useState([])
  const [outgoing, setOutgoing] = useState([])
  const [accepted, setAccepted] = useState([])
  const [connectionError, setConnectionError] = useState('')

  useEffect(() => {
    Promise.all([
      connectionService.getIncoming({ status: 'PENDING' }),
      connectionService.getOutgoing({ status: 'PENDING' }),
      connectionService.getIncoming({ status: 'ACCEPTED' }),
    ])
      .then(([incomingData, outgoingData, acceptedIncoming]) => {
        setIncoming(incomingData)
        setOutgoing(outgoingData)
        setAccepted(acceptedIncoming)
      })
      .catch((error) => setConnectionError(getApiErrorMessage(error, 'Connections could not be loaded.')))
  }, [])

  const reloadConnections = async () => {
    const [incomingData, outgoingData, acceptedIncoming] = await Promise.all([
      connectionService.getIncoming({ status: 'PENDING' }),
      connectionService.getOutgoing({ status: 'PENDING' }),
      connectionService.getIncoming({ status: 'ACCEPTED' }),
    ])
    setIncoming(incomingData)
    setOutgoing(outgoingData)
    setAccepted(acceptedIncoming)
  }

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
        <p className="text-sm font-semibold text-[var(--color-accent)]">Account settings</p>
        <h2 className="mt-2 text-3xl font-bold text-[var(--color-ink)]">Settings</h2>
      </div>
      <Card className="mt-7 p-5 sm:p-6">
        <h3 className="font-bold text-[var(--color-ink)]">Account information</h3>
        <dl className="mt-5 grid gap-4 sm:grid-cols-2">
          <div><dt className="text-xs text-[var(--color-muted)]">Name</dt><dd className="mt-1 text-sm font-semibold">{user?.full_name || 'Not provided'}</dd></div>
          <div><dt className="text-xs text-[var(--color-muted)]">Email</dt><dd className="mt-1 text-sm font-semibold">{user?.email}</dd></div>
          <div><dt className="text-xs text-[var(--color-muted)]">Role</dt><dd className="mt-1 text-sm font-semibold">{user?.role}</dd></div>
          <div><dt className="text-xs text-[var(--color-muted)]">Display name</dt><dd className="mt-1 text-sm font-semibold">{user?.creator_display_name || 'Not provided'}</dd></div>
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
                <Button variant="secondary" onClick={async () => { await connectionService.acceptRequest(connection.id); await reloadConnections() }}>Accept</Button>
                <Button variant="ghost" onClick={async () => { await connectionService.rejectRequest(connection.id); await reloadConnections() }}>Reject</Button>
              </div>
            ))}
          </div>
          <div>
            <p className="text-sm font-semibold">Outgoing</p>
            {outgoing.length === 0 && <p className="mt-2 text-sm text-[var(--color-muted)]">No pending requests.</p>}
            {outgoing.map((connection) => (
              <Button key={connection.id} variant="ghost" className="mt-3" onClick={async () => { await connectionService.cancelRequest(connection.id); await reloadConnections() }}>Cancel request</Button>
            ))}
          </div>
        </div>
        {accepted.length > 0 && (
          <div className="mt-5 border-t border-[var(--color-border)] pt-4">
            <p className="text-sm font-semibold">Accepted connections</p>
            {accepted.map((connection) => (
              <Button
                key={connection.id}
                variant="ghost"
                className="mt-3"
                onClick={async () => {
                  if (window.confirm('Disconnect this connection?')) {
                    await connectionService.disconnect(connection.id)
                    await reloadConnections()
                  }
                }}
              >
                Disconnect
              </Button>
            ))}
          </div>
        )}
      </Card>
      <Card className="mt-5 p-5 sm:p-6">
        <h3 className="font-bold text-[var(--color-ink)]">Session</h3>
        <p className="mt-2 text-sm text-[var(--color-muted)]">Sign out from this browser and revoke your refresh session.</p>
        <Button variant="secondary" className="mt-5" onClick={handleLogout}>
          <LogOut size={17} /> Sign out
        </Button>
      </Card>
    </div>
  )
}
