import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MessagingPage } from './MessagingPage'

const messagingMocks = vi.hoisted(() => ({
  getConversations: vi.fn(),
  getConversation: vi.fn(),
  getMessages: vi.fn(),
  sendMessage: vi.fn(),
  markRead: vi.fn(),
  uploadAttachment: vi.fn(),
  uploadVoice: vi.fn(),
  fetchAttachment: vi.fn(),
}))

vi.mock('../services/messagingService', () => ({
  messagingService: messagingMocks,
}))

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: 10, role: 'ADVERTISER' },
  }),
}))

function renderPage(route = '/advertiser/messages') {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <Routes>
        <Route path="/advertiser/messages" element={<MessagingPage />} />
        <Route path="/advertiser/messages/:conversationId" element={<MessagingPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('MessagingPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
    messagingMocks.getConversations.mockResolvedValue({
      results: [
        {
          id: 21,
          context_type: 'GENERAL',
          other_participant: {
            id: 22,
            role: 'CREATOR',
            display_name: 'Avery Creator',
            avatar_url: '',
          },
          last_message_preview: 'Hello from Avery',
          last_message_at: '2026-12-14T10:00:00Z',
          unread_count: 2,
          can_send: true,
        },
        {
          id: 23,
          context_type: 'GENERAL',
          other_participant: {
            id: 24,
            role: 'CREATOR',
            display_name: 'Blake Creator',
            avatar_url: '',
          },
          last_message_preview: 'Can we discuss?',
          last_message_at: '2026-12-14T09:00:00Z',
          unread_count: 0,
          can_send: true,
        },
      ],
    })
    messagingMocks.getConversation.mockImplementation(async (conversationId) => {
      if (Number(conversationId) === 23) {
        return {
          id: 23,
          other_participant: {
            id: 24,
            role: 'CREATOR',
            display_name: 'Blake Creator',
            avatar_url: '',
          },
          context: null,
          can_send: true,
        }
      }
      return {
        id: 21,
        other_participant: {
          id: 22,
          role: 'CREATOR',
          display_name: 'Avery Creator',
          avatar_url: '',
        },
        context: null,
        can_send: true,
      }
    })
    messagingMocks.getMessages.mockImplementation(async (conversationId) => ({
      results: [
        {
          id: Number(conversationId) === 23 ? 41 : 31,
          sender_id: Number(conversationId) === 23 ? 24 : 22,
          sender_display_name: Number(conversationId) === 23 ? 'Blake Creator' : 'Avery Creator',
          body: Number(conversationId) === 23 ? 'Can we discuss?' : 'Hello from Avery',
          created_at: '2026-12-14T10:00:00Z',
        },
      ],
      next_cursor: null,
    }))
    messagingMocks.markRead.mockResolvedValue({ unread_count: 0 })
    messagingMocks.uploadAttachment.mockResolvedValue({
      id: 51,
      sender_id: 10,
      body: '',
      message_type: 'ATTACHMENT',
      attachments: [{
        id: 61,
        display_name: 'photo.png',
        content_type: 'image/png',
      }],
      created_at: '2026-12-14T10:02:00Z',
    })
    messagingMocks.uploadVoice.mockResolvedValue({
      id: 52,
      sender_id: 10,
      body: '',
      message_type: 'VOICE',
      attachments: [{
        id: 62,
        display_name: 'voice-message.webm',
        content_type: 'audio/webm',
      }],
      created_at: '2026-12-14T10:03:00Z',
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders the inbox and conversation search', async () => {
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByText('Avery Creator')).toBeInTheDocument()
    expect(screen.getByText('Hello from Avery')).toBeInTheDocument()

    await user.type(screen.getByRole('textbox', { name: 'Search conversations' }), 'missing')
    expect(screen.getByText('No conversations found')).toBeInTheDocument()
  })

  it('renders messages and submits text with the character counter', async () => {
    const user = userEvent.setup()
    messagingMocks.sendMessage.mockResolvedValue({
      id: 32,
      sender_id: 10,
      sender_display_name: 'You',
      body: 'A new message',
      created_at: '2026-12-14T10:01:00Z',
      client_message_id: '00000000-0000-4000-8000-000000000001',
    })
    renderPage('/advertiser/messages/21')

    expect((await screen.findAllByText('Hello from Avery')).length).toBeGreaterThan(0)
    const composer = screen.getByRole('textbox', { name: 'Message' })
    await user.type(composer, 'A new message')
    expect(screen.getByText('13/4000')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Send message' }))

    await waitFor(() => {
      expect(messagingMocks.sendMessage).toHaveBeenCalledWith(
        21,
        'A new message',
        expect.any(String),
      )
    })
    expect(await screen.findByText('A new message')).toBeInTheDocument()
  })

  it('keeps the draft and exposes an error when sending fails', async () => {
    const user = userEvent.setup()
    messagingMocks.sendMessage.mockRejectedValue({
      response: { status: 403, data: { detail: 'Messaging is unavailable.' } },
    })
    renderPage('/advertiser/messages/21')

    const composer = await screen.findByRole('textbox', { name: 'Message' })
    await user.type(composer, 'Keep this draft')
    await user.click(screen.getByRole('button', { name: 'Send message' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Messaging is unavailable.')
    expect(composer).toHaveValue('Keep this draft')
  })

  it('disables sending after disconnection', async () => {
    messagingMocks.getConversation.mockResolvedValue({
      id: 21,
      other_participant: {
        id: 22,
        role: 'CREATOR',
        display_name: 'Avery Creator',
        avatar_url: '',
      },
      context: null,
      can_send: false,
    })
    renderPage('/advertiser/messages/21')

    expect(await screen.findByText(/Messaging is unavailable after disconnection/)).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Message' })).toBeDisabled()
  })

  it('restores independent drafts when switching conversations', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: /Avery Creator/ }))
    await user.type(await screen.findByRole('textbox', { name: 'Message' }), 'Hello, I am interested in your campaign.')

    await user.click(screen.getByRole('button', { name: /Blake Creator/ }))
    expect(await screen.findByRole('textbox', { name: 'Message' })).toHaveValue('')
    await user.type(screen.getByRole('textbox', { name: 'Message' }), 'Can we discuss the collaboration?')

    await user.click(screen.getByRole('button', { name: /Avery Creator/ }))
    expect(await screen.findByRole('textbox', { name: 'Message' }))
      .toHaveValue('Hello, I am interested in your campaign.')
    await user.click(screen.getByRole('button', { name: /Blake Creator/ }))
    expect(await screen.findByRole('textbox', { name: 'Message' }))
      .toHaveValue('Can we discuss the collaboration?')
  })

  it('clears only the successfully sent conversation draft', async () => {
    const user = userEvent.setup()
    messagingMocks.sendMessage.mockResolvedValue({
      id: 32,
      sender_id: 10,
      body: 'Avery draft',
      created_at: '2026-12-14T10:01:00Z',
    })
    renderPage()

    await user.click(await screen.findByRole('button', { name: /Avery Creator/ }))
    await user.type(await screen.findByRole('textbox', { name: 'Message' }), 'Avery draft')
    await user.click(screen.getByRole('button', { name: 'Send message' }))
    await waitFor(() => expect(messagingMocks.sendMessage).toHaveBeenCalled())
    expect(await screen.findByRole('textbox', { name: 'Message' })).toHaveValue('')

    await user.click(screen.getByRole('button', { name: /Blake Creator/ }))
    await user.type(await screen.findByRole('textbox', { name: 'Message' }), 'Blake draft')
    await user.click(screen.getByRole('button', { name: /Avery Creator/ }))
    expect(await screen.findByRole('textbox', { name: 'Message' })).toHaveValue('')
    await user.click(screen.getByRole('button', { name: /Blake Creator/ }))
    expect(await screen.findByRole('textbox', { name: 'Message' })).toHaveValue('Blake draft')
  })

  it('failed sending preserves only the relevant draft', async () => {
    const user = userEvent.setup()
    messagingMocks.sendMessage.mockRejectedValue({
      response: { status: 403, data: { detail: 'Messaging is unavailable.' } },
    })
    renderPage('/advertiser/messages/21')

    const composer = await screen.findByRole('textbox', { name: 'Message' })
    await user.type(composer, 'Keep this Avery draft')
    await user.click(screen.getByRole('button', { name: 'Send message' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Messaging is unavailable.')
    expect(composer).toHaveValue('Keep this Avery draft')
  })

  it('polling does not erase the active draft', async () => {
    vi.useFakeTimers()
    renderPage('/advertiser/messages/21')

    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    const composer = screen.getByRole('textbox', { name: 'Message' })
    fireEvent.change(composer, { target: { value: 'Draft survives polling' } })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(12000)
    })
    expect(screen.getByRole('textbox', { name: 'Message' }))
      .toHaveValue('Draft survives polling')
  }, 15000)

  it('rapid switching does not mix drafts', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: /Avery Creator/ }))
    await user.type(await screen.findByRole('textbox', { name: 'Message' }), 'Draft A')
    await user.click(screen.getByRole('button', { name: /Blake Creator/ }))
    await user.type(await screen.findByRole('textbox', { name: 'Message' }), 'Draft B')
    await user.click(screen.getByRole('button', { name: /Avery Creator/ }))
    await user.click(screen.getByRole('button', { name: /Blake Creator/ }))
    expect(await screen.findByRole('textbox', { name: 'Message' }))
      .toHaveValue('Draft B')
    await user.click(screen.getByRole('button', { name: /Avery Creator/ }))
    expect(await screen.findByRole('textbox', { name: 'Message' }))
      .toHaveValue('Draft A')
  })

  it('persists a draft across remount', async () => {
    const user = userEvent.setup()
    const first = renderPage('/advertiser/messages/21')

    await user.type(await screen.findByRole('textbox', { name: 'Message' }), 'Persist this draft')
    first.unmount()

    renderPage('/advertiser/messages/21')
    expect(await screen.findByRole('textbox', { name: 'Message' }))
      .toHaveValue('Persist this draft')
  })

  it('falls back safely when draft storage is corrupted', async () => {
    window.localStorage.setItem(
      'brandora.messaging.drafts.v1:10',
      JSON.stringify({ 21: { invalid: true }, 23: 'Valid draft' }),
    )
    renderPage('/advertiser/messages/21')

    expect(await screen.findByRole('textbox', { name: 'Message' })).toHaveValue('')
  })

  it('does not expose another account draft', async () => {
    window.localStorage.setItem(
      'brandora.messaging.drafts.v1:999',
      JSON.stringify({ 21: 'Another account draft' }),
    )
    renderPage('/advertiser/messages/21')

    expect(await screen.findByRole('textbox', { name: 'Message' })).toHaveValue('')
  })

  it('polling traverses multiple incremental pages', async () => {
    vi.useFakeTimers()
    messagingMocks.getMessages.mockImplementation(async (_conversationId, params = {}) => {
      if (params.after_id && !params.before) {
        return {
          results: [{ id: 32, sender_id: 22, body: 'New 32', created_at: '2026-12-14T10:02:00Z' }],
          next_cursor: 'page-two',
        }
      }
      if (params.after_id && params.before === 'page-two') {
        return {
          results: [{ id: 33, sender_id: 22, body: 'New 33', created_at: '2026-12-14T10:03:00Z' }],
          next_cursor: null,
        }
      }
      return {
        results: [{ id: 31, sender_id: 22, body: 'Existing', created_at: '2026-12-14T10:01:00Z' }],
        next_cursor: null,
      }
    })
    renderPage('/advertiser/messages/21')
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(12000)
    })
    expect(messagingMocks.getMessages).toHaveBeenCalledWith(
      21,
      expect.objectContaining({ after_id: expect.any(Number) }),
    )
    expect(messagingMocks.getMessages).toHaveBeenCalledWith(
      21,
      expect.objectContaining({ after_id: expect.any(Number), before: 'page-two' }),
    )
  }, 15000)

  it('marks newly polled messages as read', async () => {
    vi.useFakeTimers()
    messagingMocks.getMessages.mockImplementation(async (_conversationId, params = {}) => ({
      results: params.after_id
        ? [{
            id: 32,
            sender_id: 22,
            body: 'New message from Avery',
            created_at: '2026-12-14T10:02:00Z',
          }]
        : [{
            id: 31,
            sender_id: 22,
            body: 'Hello from Avery',
            created_at: '2026-12-14T10:00:00Z',
          }],
      next_cursor: null,
    }))
    renderPage('/advertiser/messages/21')

    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    })
    messagingMocks.markRead.mockClear()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(12000)
    })

    expect(messagingMocks.getMessages).toHaveBeenCalledWith(
      21,
      expect.objectContaining({ after_id: 31 }),
    )
    expect(messagingMocks.markRead).toHaveBeenCalledWith(21, 32)
  }, 15000)

  it('ignores a polling response after switching conversations', async () => {
    vi.useFakeTimers()
    const defaultGetMessages = messagingMocks.getMessages.getMockImplementation()
    let resolvePendingPoll
    messagingMocks.getMessages.mockImplementation((conversationId, params = {}) => {
      if (params.after_id) {
        return new Promise((resolve) => {
          resolvePendingPoll = resolve
        })
      }
      return defaultGetMessages(conversationId, params)
    })
    renderPage('/advertiser/messages/21')

    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    })
    await act(async () => {
      vi.advanceTimersByTime(12000)
      await Promise.resolve()
    })
    expect(resolvePendingPoll).toBeTypeOf('function')

    fireEvent.click(screen.getByRole('button', { name: /Blake Creator/ }))
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(messagingMocks.getConversation).toHaveBeenCalledWith(23)

    await act(async () => {
      resolvePendingPoll({
        results: [{
          id: 32,
          sender_id: 22,
          body: 'Only in conversation Avery',
          created_at: '2026-12-14T10:02:00Z',
        }],
        next_cursor: null,
      })
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(screen.queryByText('Only in conversation Avery')).not.toBeInTheDocument()
  }, 15000)

  it('ignores a delayed conversation load after switching conversations', async () => {
    const defaultGetConversation = messagingMocks.getConversation.getMockImplementation()
    const defaultGetMessages = messagingMocks.getMessages.getMockImplementation()
    let resolveAveryConversation
    let resolveAveryMessages
    messagingMocks.getConversation.mockImplementation((conversationId) => (
      Number(conversationId) === 21
        ? new Promise((resolve) => {
            resolveAveryConversation = resolve
          })
        : defaultGetConversation(conversationId)
    ))
    messagingMocks.getMessages.mockImplementation((conversationId, params = {}) => (
      Number(conversationId) === 21 && !params.after_id
        ? new Promise((resolve) => {
            resolveAveryMessages = resolve
          })
        : defaultGetMessages(conversationId, params)
    ))
    renderPage('/advertiser/messages/21')

    await screen.findByRole('button', { name: /Blake Creator/ })
    fireEvent.click(screen.getByRole('button', { name: /Blake Creator/ }))
    await waitFor(() => {
      expect(messagingMocks.getMessages).toHaveBeenCalledWith(23, { page_size: 50 })
    })

    await act(async () => {
      resolveAveryConversation({
        id: 21,
        other_participant: {
          id: 22,
          role: 'CREATOR',
          display_name: 'Avery Creator',
          avatar_url: '',
        },
        context: null,
        can_send: true,
      })
      resolveAveryMessages({
        results: [{
          id: 31,
          sender_id: 22,
          body: 'Only in conversation Avery',
          created_at: '2026-12-14T10:00:00Z',
        }],
        next_cursor: null,
      })
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(screen.queryByText('Only in conversation Avery')).not.toBeInTheDocument()
    expect(screen.getAllByText('Can we discuss?').length).toBeGreaterThan(1)
  })

  it('uploads a valid image attachment', async () => {
    const user = userEvent.setup()
    renderPage('/advertiser/messages/21')

    await screen.findByRole('textbox', { name: 'Message' })
    const input = document.querySelector('#message-attachment')
    await user.upload(
      input,
      new File(['image-data'], 'photo.png', { type: 'image/png' }),
    )

    await waitFor(() => {
      expect(messagingMocks.uploadAttachment).toHaveBeenCalledWith(
        21,
        expect.any(File),
        expect.any(String),
        '',
      )
    })
  })

  it('shows unsupported browser voice recording error', async () => {
    const user = userEvent.setup()
    renderPage('/advertiser/messages/21')

    await user.click(await screen.findByRole('button', { name: 'Record voice message' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Voice recording is not supported',
    )
  })
})
