import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { LoginPage } from './LoginPage'

const login = vi.fn()

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ login }),
}))

function renderPage(initialEntry = '/login') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/creators/maya-chen" element={<p>Creator profile</p>} />
        <Route path="/advertiser" element={<p>Advertiser workspace</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('LoginPage', () => {
  beforeEach(() => login.mockReset())

  it('shows validation feedback for invalid input', async () => {
    renderPage()

    fireEvent.submit(screen.getByRole('button', { name: 'Sign in' }).closest('form'))

    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument()
    expect(screen.getByText('Enter your password.')).toBeInTheDocument()
  })

  it('logs in and follows a safe return destination', async () => {
    const user = userEvent.setup()
    login.mockResolvedValue({ role: 'ADVERTISER' })
    renderPage('/login?next=%2Fcreators%2Fmaya-chen')

    await user.type(screen.getByLabelText('Email address'), 'alex@example.com')
    await user.type(screen.getByLabelText('Password'), 'StrongPass123!')
    fireEvent.submit(screen.getByRole('button', { name: 'Sign in' }).closest('form'))

    expect(login).toHaveBeenCalledWith({
      email: 'alex@example.com',
      password: 'StrongPass123!',
    })
    expect(await screen.findByText('Creator profile')).toBeInTheDocument()
  })

})
