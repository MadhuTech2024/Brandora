import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { CreatorProfilePage } from './CreatorProfilePage'

const { getProfile, updateProfile } = vi.hoisted(() => ({
  getProfile: vi.fn(),
  updateProfile: vi.fn(),
}))

vi.mock('../../services/creatorService', () => ({
  creatorService: {
    getProfile,
    updateProfile,
  },
}))

describe('CreatorProfilePage', () => {
  beforeEach(() => {
    getProfile.mockReset()
    updateProfile.mockReset()
  })

  it('loads and saves creator profile fields', async () => {
    const user = userEvent.setup()
    getProfile.mockResolvedValue({
      creator_display_name: 'Taylor Makes',
      bio: 'A focused creator.',
      location: 'London',
      categories: ['Technology'],
      platforms: ['YouTube'],
      audience_size: 120000,
      starting_price: '800.00',
      image_url: '',
    })
    updateProfile.mockResolvedValue({
      creator_display_name: 'Taylor Makes',
      bio: 'Updated bio.',
      location: 'London',
      categories: ['Technology'],
      platforms: ['YouTube'],
      audience_size: 120000,
      starting_price: '800.00',
      image_url: '',
    })
    render(<CreatorProfilePage />)

    await screen.findByDisplayValue('Taylor Makes')
    const bio = screen.getByLabelText('Bio')
    await user.clear(bio)
    await user.type(bio, 'Updated bio.')
    await user.click(screen.getByRole('button', { name: 'Save profile' }))

    expect(updateProfile).toHaveBeenCalledWith(
      expect.objectContaining({ bio: 'Updated bio.' }),
    )
    expect(await screen.findByText('Profile saved.')).toBeInTheDocument()
  })
})
