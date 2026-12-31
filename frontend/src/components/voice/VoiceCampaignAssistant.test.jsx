import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { VoiceCampaignAssistant } from './VoiceCampaignAssistant'

vi.mock('../../i18n/useLocale', () => ({
  useLocale: () => ({ language: 'en' }),
}))

describe('VoiceCampaignAssistant', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('rejects an empty transcript before creating a draft', () => {
    const onUpdate = vi.fn()
    render(<VoiceCampaignAssistant values={{ title: '', description: '' }} onUpdate={onUpdate} />)
    fireEvent.click(screen.getByRole('button', { name: 'Use transcript as draft' }))
    expect(screen.getByRole('alert')).toHaveTextContent('No transcript is available')
    expect(onUpdate).not.toHaveBeenCalled()
  })

  it('allows the user to edit and apply a transcript without inventing missing fields', () => {
    const onUpdate = vi.fn()
    render(<VoiceCampaignAssistant values={{ title: '', description: '' }} onUpdate={onUpdate} />)
    const textarea = screen.getByLabelText('Original transcript')
    fireEvent.change(textarea, { target: { value: 'Promote a new product. The audience is small businesses.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Use transcript as draft' }))
    expect(onUpdate).toHaveBeenCalledWith(
      'title',
      'Promote a new product',
    )
    expect(onUpdate).toHaveBeenCalledWith(
      'description',
      'Promote a new product. The audience is small businesses.',
    )
  })
})
