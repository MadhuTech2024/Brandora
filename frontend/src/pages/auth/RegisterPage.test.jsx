import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { RegisterPage } from './RegisterPage'

const register = vi.fn()

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ register }),
}))

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/register']}>
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/creator" element={<p>Creator workspace</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('RegisterPage', () => {
  beforeEach(() => register.mockReset())

  it('keeps the account type radio group keyboard accessible', () => {
    renderPage()

    expect(screen.getByRole('radio', { name: /Advertiser/ })).not.toHaveAttribute(
      'tabindex',
      '-1',
    )
  })

  it('validates password confirmation', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.type(screen.getByLabelText('Full name'), 'Taylor Reed')
    await user.type(screen.getByLabelText('Email address'), 'taylor@example.com')
    await user.type(screen.getByLabelText('Organization or brand name'), 'Studio North')
    await user.type(screen.getByLabelText('Password'), 'StrongPass123!')
    await user.type(screen.getByLabelText('Confirm password'), 'Different123!')
    fireEvent.submit(
      screen.getByRole('button', { name: 'Create account' }).closest('form'),
    )

    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument()
  })

  it('registers a creator with role-specific fields', async () => {
    const user = userEvent.setup()
    register.mockResolvedValue({ role: 'CREATOR' })
    renderPage()

    await user.click(screen.getByRole('radio', { name: /Creator/ }))
    await user.type(screen.getByLabelText('Full name'), 'Taylor Reed')
    await user.type(screen.getByLabelText('Email address'), 'taylor@example.com')
    await user.type(screen.getByLabelText('Creator display name'), 'Taylor Makes')
    await user.type(screen.getByLabelText('Password'), 'StrongPass123!')
    await user.type(screen.getByLabelText('Confirm password'), 'StrongPass123!')
    fireEvent.submit(
      screen.getByRole('button', { name: 'Create account' }).closest('form'),
    )

    expect(register).toHaveBeenCalledWith({
      full_name: 'Taylor Reed',
      email: 'taylor@example.com',
      password: 'StrongPass123!',
      role: 'CREATOR',
      organization_name: '',
      creator_display_name: 'Taylor Makes',
    })
    expect(await screen.findByText('Creator workspace')).toBeInTheDocument()
  })

})
