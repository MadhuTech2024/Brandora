import {
  ChevronLeft,
  Mic,
  Paperclip,
  Square,
  LoaderCircle,
  MessageCircle,
  Search,
  Send,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import { useAuth } from '../hooks/useAuth'
import { getApiErrorMessage } from '../utils/authHelpers'
import { messagingService } from '../services/messagingService'
import { useLocale } from '../i18n/useLocale'
import { translateText } from '../services/translationService'
import {
  pauseSpeech,
  resumeSpeech,
  speakText,
  speechSynthesisSupported,
  stopSpeech,
} from '../services/textToSpeechService'

const MAX_MESSAGE_LENGTH = 4000
const DRAFT_STORAGE_PREFIX = 'brandora.messaging.drafts.v1'

function readDraftStore(accountId) {
  if (!accountId) return { accountId: null, byConversation: {} }
  try {
    const value = window.localStorage.getItem(`${DRAFT_STORAGE_PREFIX}:${accountId}`)
    const byConversation = value ? JSON.parse(value) : {}
    if (!byConversation || typeof byConversation !== 'object' || Array.isArray(byConversation)) {
      return { accountId, byConversation: {} }
    }
    const sanitized = {}
    Object.entries(byConversation).forEach(([conversationId, text]) => {
      if (/^\d+$/.test(conversationId) && typeof text === "string") {
        sanitized[conversationId] = text.slice(0, 4000)
      }
    })
    return { accountId, byConversation: sanitized }
  } catch {
    return { accountId, byConversation: {} }
  }
}

function writeDraftStore(accountId, byConversation) {
  if (!accountId) return
  try {
    window.localStorage.setItem(
      `${DRAFT_STORAGE_PREFIX}:${accountId}`,
      JSON.stringify(byConversation),
    )
  } catch {
    // Storage may be unavailable; in-memory drafts remain functional.
  }
}

function conversationList(response) {
  return response?.results ?? response ?? []
}

function formatTimestamp(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const now = new Date()
  const isToday = date.toDateString() === now.toDateString()
  return isToday
    ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

function createClientId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function getErrorMessage(error, fallback) {
  return getApiErrorMessage(error, fallback)
}

export function MessagingPage() {
  const { conversationId } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { language } = useLocale()
  const [conversations, setConversations] = useState([])
  const [selectedId, setSelectedId] = useState(conversationId ? Number(conversationId) : null)
  const [selected, setSelected] = useState(null)
  const [messages, setMessages] = useState([])
  const [draftStore, setDraftStore] = useState(() =>
    readDraftStore(user?.id ?? null),
  )
  const [search, setSearch] = useState('')
  const [inboxLoading, setInboxLoading] = useState(true)
  const [chatLoading, setChatLoading] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [inboxError, setInboxError] = useState('')
  const [chatError, setChatError] = useState('')
  const [sendError, setSendError] = useState('')
  const [sending, setSending] = useState(false)
  const [nextCursor, setNextCursor] = useState(null)
  const [mobileChatOpen, setMobileChatOpen] = useState(Boolean(conversationId))
  const [attachmentError, setAttachmentError] = useState('')
  const [attachmentUploading, setAttachmentUploading] = useState(false)
  const [attachmentPreview, setAttachmentPreview] = useState(null)
  const [recording, setRecording] = useState(false)
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const [voiceError, setVoiceError] = useState('')
  const [voiceUploading, setVoiceUploading] = useState(false)
  const [voiceProgress, setVoiceProgress] = useState(0)
  const [voicePlaybackUrl, setVoicePlaybackUrl] = useState('')
  const [translations, setTranslations] = useState({})
  const [translationError, setTranslationError] = useState({})
  const scrollRef = useRef(null)
  const pollingRef = useRef(false)
  const lastReadRef = useRef(null)
  const sendClientIdRef = useRef(null)
  const selectedIdRef = useRef(selectedId)
  const translationControllersRef = useRef(new Map())
  const mediaRecorderRef = useRef(null)
  const mediaStreamRef = useRef(null)
  const voiceChunksRef = useRef([])
  const recordingTimerRef = useRef(null)
  const basePath = user?.role === 'ADVERTISER' ? '/advertiser/messages' : '/creator/messages'
  const accountId = user?.id ?? null
  const drafts =
    draftStore.accountId === accountId ? draftStore.byConversation : {}
  const draft = selectedId == null ? '' : drafts[selectedId] || ''

  useEffect(() => {
    selectedIdRef.current = selectedId
  }, [selectedId])

  useEffect(() => () => {
    translationControllersRef.current.forEach((controller) => controller.abort('cancelled'))
    translationControllersRef.current.clear()
  }, [conversationId])

  const updateDraft = (value) => {
    if (selectedId == null) return
    setDraftStore((current) => {
      const byConversation =
        current.accountId === accountId ? current.byConversation : {}
      const next = {
        accountId,
        byConversation: { ...byConversation, [selectedId]: value },
      }
      writeDraftStore(accountId, next.byConversation)
      return next
    })
  }

  const loadInbox = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setInboxLoading(true)
    setInboxError('')
    try {
      const response = await messagingService.getConversations({ page_size: 50 })
      setConversations(conversationList(response))
    } catch (error) {
      setInboxError(getErrorMessage(error, 'Conversations could not be loaded.'))
    } finally {
      if (!silent) setInboxLoading(false)
    }
  }, [])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    loadInbox()
  }, [loadInbox])

  useEffect(() => {
    const timer = window.setInterval(() => loadInbox({ silent: true }), 12000)
    return () => window.clearInterval(timer)
  }, [loadInbox])

  const mergeMessages = useCallback((incoming) => {
    setMessages((current) => {
      const byId = new Map(current.map((message) => [message.id, message]))
      incoming.forEach((message) => byId.set(message.id, message))
      return [...byId.values()].sort((a, b) => {
        const timeDifference = new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        if (timeDifference !== 0) return timeDifference
        return a.id - b.id
      })
    })
  }, [])

  const markLatestRead = useCallback(async (conversation, messageList) => {
    if (!conversation || !messageList.length) return
    const latestIncoming = [...messageList]
      .reverse()
      .find((message) => message.sender_id !== user?.id)
    if (!latestIncoming) return
    if (lastReadRef.current === latestIncoming.id) return
    lastReadRef.current = latestIncoming.id
    try {
      await messagingService.markRead(conversation.id, latestIncoming.id)
    } catch {
      lastReadRef.current = null
    }
  }, [user?.id])

  const translateMessage = async (message) => {
    setTranslationError((current) => ({ ...current, [message.id]: '' }))
    translationControllersRef.current.get(message.id)?.abort('cancelled')
    const controller = new AbortController()
    translationControllersRef.current.set(message.id, controller)
    try {
      const translated = await translateText({
        text: message.body,
        sourceLanguage: 'auto',
        targetLanguage: language,
        signal: controller.signal,
      })
      setTranslations((current) => ({ ...current, [message.id]: translated }))
    } catch (error) {
      if (controller.signal.aborted) return
      setTranslationError((current) => ({
        ...current,
        [message.id]: error.message || 'Translation is unavailable.',
      }))
    } finally {
      if (translationControllersRef.current.get(message.id) === controller) {
        translationControllersRef.current.delete(message.id)
      }
    }
  }

  const loadConversation = useCallback(async (id) => {
    if (!id) return
    setChatLoading(true)
    setChatError('')
    setSendError('')
    setNextCursor(null)
    try {
      const [conversation, history] = await Promise.all([
        messagingService.getConversation(id),
        messagingService.getMessages(id, { page_size: 50 }),
      ])
      if (selectedIdRef.current !== id) return
      const chronological = [...history.results].sort((a, b) => {
        const timeDifference = new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        if (timeDifference !== 0) return timeDifference
        return a.id - b.id
      })
      setSelected(conversation)
      setMessages(chronological)
      setNextCursor(history.next_cursor)
      await markLatestRead(conversation, chronological)
      if (selectedIdRef.current !== id) return
      window.requestAnimationFrame(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
      })
    } catch (error) {
      if (selectedIdRef.current === id) {
        setChatError(getErrorMessage(error, 'This conversation could not be loaded.'))
      }
    } finally {
      if (selectedIdRef.current === id) setChatLoading(false)
    }
  }, [markLatestRead])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    if (selectedId) loadConversation(selectedId)
  }, [selectedId, loadConversation])

  useEffect(() => {
    if (!selectedId) return undefined
    const poll = async () => {
      const targetConversationId = selectedId
      if (document.visibilityState === 'hidden') return
      if (pollingRef.current) return
      pollingRef.current = true
      try {
        const numericMessageIds = messages
          .map((message) => message.id)
          .filter((id) => Number.isInteger(id))
        const afterId = numericMessageIds.length
          ? Math.max(...numericMessageIds)
          : undefined
        const incoming = []
        let pollParams = afterId
          ? { page_size: 50, after_id: afterId }
          : { page_size: 50 }
        let pollCursor = null
        do {
          const history = await messagingService.getMessages(
            targetConversationId,
            pollCursor ? { ...pollParams, before: pollCursor } : pollParams,
          )
          incoming.push(...(history.results || []))
          pollCursor = history.next_cursor
        } while (pollCursor)
        if (selectedIdRef.current !== targetConversationId) return
        mergeMessages(incoming)
        const detail = await messagingService.getConversation(targetConversationId)
        if (selectedIdRef.current !== targetConversationId) return
        setSelected(detail)
        const merged = [...messages, ...incoming]
        const unique = [...new Map(merged.map((message) => [message.id, message])).values()]
          .sort((a, b) => {
            const timeDifference =
              new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
            if (timeDifference !== 0) return timeDifference
            return a.id - b.id
          })
        await markLatestRead(detail, unique)
        if (selectedIdRef.current === targetConversationId) {
          await loadInbox({ silent: true })
        }
      } catch (error) {
        if (error.response?.status === 401) {
          window.dispatchEvent(new Event('adconnect:session-expired'))
        }
      } finally {
        pollingRef.current = false
      }
    }
    const timer = window.setInterval(poll, 12000)
    return () => window.clearInterval(timer)
  }, [selectedId, messages, mergeMessages, markLatestRead, loadInbox])

  const selectConversation = (conversation) => {
    selectedIdRef.current = conversation.id
    setSelectedId(conversation.id)
    setSelected(null)
    setMessages([])
    setNextCursor(null)
    setMobileChatOpen(true)
    navigate(`${basePath}/${conversation.id}`)
  }

  const loadOlder = async () => {
    if (!selectedId || !nextCursor || loadingOlder) return
    const targetConversationId = selectedId
    setLoadingOlder(true)
    const container = scrollRef.current
    const previousHeight = container?.scrollHeight ?? 0
    try {
      const history = await messagingService.getMessages(targetConversationId, {
        page_size: 50,
        before: nextCursor,
      })
      if (selectedIdRef.current !== targetConversationId) return
      const older = [...history.results].sort((a, b) => {
        const timeDifference = new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        if (timeDifference !== 0) return timeDifference
        return a.id - b.id
      })
      setMessages((current) => {
        const byId = new Map(older.map((message) => [message.id, message]))
        current.forEach((message) => byId.set(message.id, message))
        return [...byId.values()].sort((a, b) => {
          const timeDifference = new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
          if (timeDifference !== 0) return timeDifference
          return a.id - b.id
        })
      })
      setNextCursor(history.next_cursor)
      window.requestAnimationFrame(() => {
        if (container) container.scrollTop = container.scrollHeight - previousHeight
      })
    } catch (error) {
      if (selectedIdRef.current === targetConversationId) {
        setChatError(getErrorMessage(error, 'Older messages could not be loaded.'))
      }
    } finally {
      setLoadingOlder(false)
    }
  }

  const sendMessage = async () => {
    const body = draft.trim()
    if (!body || sending || !selected?.can_send) return
    if (body.length > MAX_MESSAGE_LENGTH) return
    const targetConversationId = selected.id
    setSending(true)
    setSendError('')
    if (!sendClientIdRef.current) sendClientIdRef.current = createClientId()
    const optimistic = {
      id: `pending-${sendClientIdRef.current}`,
      body,
      sender_id: user?.id,
      sender_display_name: 'You',
      sender_role: user?.role,
      created_at: new Date().toISOString(),
      client_message_id: sendClientIdRef.current,
      status: 'sending',
    }
    if (selectedIdRef.current === targetConversationId) {
      setMessages((current) => [...current, optimistic])
      window.requestAnimationFrame(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
      })
    }
    try {
      const saved = await messagingService.sendMessage(
        targetConversationId,
        body,
        sendClientIdRef.current,
      )
      if (selectedIdRef.current === targetConversationId) {
        setMessages((current) =>
          current.map((message) =>
            message.id === optimistic.id ? { ...saved, status: 'sent' } : message,
          ),
        )
      }
      setDraftStore((current) => {
        if (current.accountId !== accountId) return current
        if (!Object.prototype.hasOwnProperty.call(current.byConversation, targetConversationId)) {
          return current
        }
        const next = { ...current.byConversation }
        delete next[targetConversationId]
        writeDraftStore(accountId, next)
        return { ...current, byConversation: next }
      })
      sendClientIdRef.current = null
      await loadInbox({ silent: true })
    } catch (error) {
      if (selectedIdRef.current === targetConversationId) {
        setMessages((current) =>
          current.map((message) =>
            message.id === optimistic.id ? { ...message, status: 'failed' } : message,
          ),
        )
        setSendError(getErrorMessage(error, 'The message could not be sent. Your draft was kept.'))
      }
    } finally {
      setSending(false)
    }
  }

  const handleComposerKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      sendMessage()
    }
  }

  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) window.clearInterval(recordingTimerRef.current)
      if (mediaRecorderRef.current?.state === 'recording') {
        mediaRecorderRef.current.onstop = null
        mediaRecorderRef.current.stop()
      }
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  const handleAttachmentSelect = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !selected?.can_send) return
    const allowedTypes = new Set([
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf',
    ])
    if (!allowedTypes.has(file.type)) {
      setAttachmentError('Choose a JPEG, PNG, WebP, or PDF file.')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setAttachmentError('Attachments must be 10 MB or smaller.')
      return
    }
    setAttachmentError('')
    setAttachmentUploading(true)
    try {
      const targetConversationId = selected.id
      const previewUrl =
        file.type.startsWith('image/') ? URL.createObjectURL(file) : null
      setAttachmentPreview(previewUrl ? { url: previewUrl, name: file.name } : { name: file.name })
      const saved = await messagingService.uploadAttachment(
        targetConversationId,
        file,
        createClientId(),
        draft.trim(),
      )
      if (selectedIdRef.current === targetConversationId) {
        setMessages((current) => [...current, { ...saved, status: 'sent' }])
      }
      setDraftStore((current) => {
        if (current.accountId !== accountId) return current
        const next = { ...current.byConversation }
        delete next[targetConversationId]
        writeDraftStore(accountId, next)
        return { ...current, byConversation: next }
      })
      await loadInbox({ silent: true })
      if (previewUrl) {
        window.setTimeout(() => URL.revokeObjectURL(previewUrl), 30000)
      }
    } catch (error) {
      setAttachmentError(getErrorMessage(error, 'The attachment could not be uploaded.'))
    } finally {
      setAttachmentUploading(false)
      setAttachmentPreview(null)
    }
  }

  const startVoiceRecording = async () => {
    setVoiceError('')
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setVoiceError('Voice recording is not supported by this browser.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      mediaStreamRef.current = stream
      const preferred = [
        'audio/webm',
        'audio/ogg',
        'audio/mp4',
      ].find((type) => window.MediaRecorder.isTypeSupported?.(type))
      const recorder = preferred
        ? new window.MediaRecorder(stream, { mimeType: preferred })
        : new window.MediaRecorder(stream)
      voiceChunksRef.current = []
      recorder.ondataavailable = (event) => {
        if (event.data?.size) voiceChunksRef.current.push(event.data)
      }
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop())
        const mimeType = recorder.mimeType || preferred || 'audio/webm'
        const blob = new Blob(voiceChunksRef.current, { type: mimeType })
        voiceChunksRef.current = []
        uploadVoiceRecording(blob)
      }
      mediaRecorderRef.current = recorder
      recorder.start()
      setRecording(true)
      setRecordingSeconds(0)
      recordingTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((seconds) => {
          if (seconds >= 119) {
            recorder.stop()
            setRecording(false)
            if (recordingTimerRef.current) window.clearInterval(recordingTimerRef.current)
            return 120
          }
          return seconds + 1
        })
      }, 1000)
    } catch (error) {
      setVoiceError(
        error?.name === 'NotAllowedError'
          ? 'Microphone permission was denied.'
          : 'The microphone could not be started.',
      )
    }
  }

  const stopVoiceRecording = (cancel = false) => {
    const recorder = mediaRecorderRef.current
    if (!recorder) return
    if (recordingTimerRef.current) {
      window.clearInterval(recordingTimerRef.current)
      recordingTimerRef.current = null
    }
    setRecording(false)
    if (cancel) {
      recorder.onstop = null
      recorder.stop()
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop())
      mediaStreamRef.current = null
      voiceChunksRef.current = []
      mediaRecorderRef.current = null
      setRecordingSeconds(0)
      return
    }
    recorder.stop()
  }

  const uploadVoiceRecording = async (blob) => {
    const targetConversationId = selected?.id
    if (!blob.size || !selected?.can_send || !targetConversationId) {
      setVoiceError('The recording could not be uploaded.')
      return
    }
    const extension =
      blob.type.includes('ogg') ? 'ogg'
      : blob.type.includes('mp4') ? 'm4a'
      : 'webm'
    const file = new File([blob], `voice-message.${extension}`, { type: blob.type })
    setVoiceUploading(true)
    setVoiceProgress(0)
    setVoiceError('')
    try {
      const saved = await messagingService.uploadVoice(
        targetConversationId,
        file,
        createClientId(),
        recordingSeconds,
        (event) => {
          if (event.total) setVoiceProgress(Math.round((event.loaded / event.total) * 100))
        },
      )
      if (selectedIdRef.current === targetConversationId) {
        setMessages((current) => [...current, { ...saved, status: 'sent' }])
      }
      await loadInbox({ silent: true })
    } catch (error) {
      setVoiceError(getErrorMessage(error, 'The voice message could not be uploaded.'))
    } finally {
      setVoiceUploading(false)
      setVoiceProgress(0)
      setRecordingSeconds(0)
      mediaRecorderRef.current = null
      mediaStreamRef.current = null
    }
  }

  const openAttachment = async (message, attachment) => {
    try {
      const blob = await messagingService.fetchAttachment(message.conversation_id ?? selected.id, attachment.id)
      const url = URL.createObjectURL(blob)
      if (attachment.content_type?.startsWith('audio/')) {
        if (voicePlaybackUrl) URL.revokeObjectURL(voicePlaybackUrl)
        setVoicePlaybackUrl(url)
      } else {
        window.open(url, '_blank', 'noopener,noreferrer')
        window.setTimeout(() => URL.revokeObjectURL(url), 60000)
      }
    } catch (error) {
      setAttachmentError(getErrorMessage(error, 'The attachment could not be opened.'))
    }
  }

  const filteredConversations = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return conversations
    return conversations.filter((conversation) => {
      const participant = conversation.other_participant?.display_name || ''
      const preview = conversation.last_message_preview || ''
      return `${participant} ${preview}`.toLowerCase().includes(term)
    })
  }, [conversations, search])

  const closeMobileChat = () => {
    setMobileChatOpen(false)
    navigate(basePath)
  }

  return (
    <div className="mx-auto max-w-7xl">
      <div className="grid min-h-[calc(100vh-9rem)] overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white shadow-[var(--shadow-card)] md:grid-cols-[320px_minmax(0,1fr)]">
        <aside className={`${mobileChatOpen ? 'hidden md:flex' : 'flex'} min-h-[500px] flex-col border-r border-[var(--color-border)] md:min-h-0`}>
          <div className="border-b border-[var(--color-border)] p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--color-accent)]">Workspace</p>
            <h2 className="mt-1 text-xl font-bold text-[var(--color-ink)]">Messages</h2>
            <label className="relative mt-4 block">
              <span className="sr-only">Search conversations</span>
              <Search size={17} className="pointer-events-none absolute left-3 top-3 text-[var(--color-subtle)]" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search conversations"
                className="h-10 w-full rounded-[var(--radius-md)] border border-[var(--color-border)] pl-9 pr-3 text-sm focus:border-[var(--color-action)] focus:outline-none"
              />
            </label>
          </div>
          <div className="flex-1 overflow-y-auto">
            {inboxLoading ? (
              <div className="space-y-2 p-3" aria-label="Loading conversations">
                {[1, 2, 3].map((item) => (
                  <div key={item} className="h-20 animate-pulse rounded-[var(--radius-md)] bg-[var(--color-brand-soft)]" />
                ))}
              </div>
            ) : inboxError ? (
              <div className="p-5 text-center" role="alert">
                <p className="text-sm text-[var(--color-danger)]">{inboxError}</p>
                <button type="button" onClick={() => loadInbox()} className="mt-3 text-sm font-semibold text-[var(--color-action)]">
                  Try again
                </button>
              </div>
            ) : filteredConversations.length ? (
              filteredConversations.map((conversation) => (
                <button
                  key={conversation.id}
                  type="button"
                  onClick={() => selectConversation(conversation)}
                  className={`flex w-full gap-3 border-b border-[var(--color-border)] px-4 py-4 text-left transition-colors ${
                    selectedId === conversation.id
                      ? 'border-l-2 border-l-[var(--color-action)] bg-[var(--color-action-soft)]'
                      : 'hover:bg-[var(--color-surface-subtle)]'
                  }`}
                >
                  {conversation.other_participant?.avatar_url ? (
                    <img
                      src={conversation.other_participant.avatar_url}
                      alt=""
                      className="h-11 w-11 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--color-brand-soft)] text-sm font-bold text-[var(--color-brand)]">
                      {conversation.other_participant?.display_name?.charAt(0) || '?'}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-2">
                      <span className="truncate font-bold text-[var(--color-ink)]">
                        {conversation.other_participant?.display_name || 'Conversation'}
                      </span>
                      {conversation.unread_count > 0 && (
                        <span className="grid min-w-5 h-5 place-items-center rounded-full bg-[var(--color-action)] px-1.5 text-xs font-bold text-white">
                          {conversation.unread_count}
                        </span>
                      )}
                    </span>
                    <span className="mt-1 block truncate text-sm text-[var(--color-muted)]">
                      {conversation.last_message_preview || 'No messages yet'}
                    </span>
                    <span className="mt-1 block text-xs text-[var(--color-subtle)]">
                      {formatTimestamp(conversation.last_message_at)}
                    </span>
                  </span>
                </button>
              ))
            ) : (
              <div className="p-8 text-center">
                <MessageCircle className="mx-auto text-[var(--color-subtle)]" size={28} />
                <h3 className="mt-3 font-bold text-[var(--color-ink)]">No conversations found</h3>
                <p className="mt-2 text-sm text-[var(--color-muted)]">
                  {search ? 'Try another search.' : 'Start a conversation from an eligible profile or collaboration.'}
                </p>
              </div>
            )}
          </div>
        </aside>

        <section className={`${mobileChatOpen ? 'flex' : 'hidden md:flex'} min-h-[500px] flex-col md:min-h-0`}>
          {!selectedId ? (
            <div className="grid flex-1 place-items-center p-8 text-center">
              <div>
                <MessageCircle className="mx-auto text-[var(--color-subtle)]" size={36} />
                <h3 className="mt-4 text-lg font-bold text-[var(--color-ink)]">Select a conversation</h3>
                <p className="mt-2 text-sm text-[var(--color-muted)]">Choose a conversation to view messages.</p>
              </div>
            </div>
          ) : (
            <>
              <header className="flex h-[73px] items-center gap-3 border-b border-[var(--color-border)] px-4">
                <button
                  type="button"
                  onClick={closeMobileChat}
                  className="grid h-9 w-9 place-items-center rounded-[var(--radius-md)] text-[var(--color-muted)] hover:bg-[var(--color-brand-soft)] md:hidden"
                  aria-label="Back to conversations"
                >
                  <ChevronLeft size={20} />
                </button>
                {selected?.other_participant?.avatar_url ? (
                  <img
                    src={selected.other_participant.avatar_url}
                    alt=""
                    className="h-10 w-10 rounded-full object-cover"
                  />
                ) : (
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-[var(--color-brand-soft)] text-sm font-bold text-[var(--color-brand)]">
                    {selected?.other_participant?.display_name?.charAt(0) || '?'}
                  </span>
                )}
                <div className="min-w-0">
                  <h3 className="truncate font-bold text-[var(--color-ink)]">
                    {selected?.other_participant?.display_name || 'Conversation'}
                  </h3>
                  <p className="truncate text-xs text-[var(--color-muted)]">
                    {selected?.context?.type
                      ? `${selected.context.type.toLowerCase()} context`
                      : 'Direct conversation'}
                    {selected?.context?.campaign_title ? ` · ${selected.context.campaign_title}` : ''}
                  </p>
                </div>
              </header>

              {chatLoading ? (
                <div className="flex flex-1 items-center justify-center">
                  <LoaderCircle className="animate-spin text-[var(--color-action)]" size={24} />
                </div>
              ) : chatError ? (
                <div className="flex flex-1 items-center justify-center p-6 text-center" role="alert">
                  <div>
                    <p className="text-sm text-[var(--color-danger)]">{chatError}</p>
                    <button type="button" onClick={() => loadConversation(selectedId)} className="mt-3 text-sm font-semibold text-[var(--color-action)]">
                      Try again
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
                    {nextCursor && (
                      <button
                        type="button"
                        onClick={loadOlder}
                        disabled={loadingOlder}
                        className="mx-auto mb-5 block text-sm font-semibold text-[var(--color-action)] disabled:opacity-50"
                      >
                        {loadingOlder ? 'Loading older messages…' : 'Load older messages'}
                      </button>
                    )}
                    {messages.length ? (
                      <div className="space-y-3">
                        {messages.map((message) => {
                          const outgoing = message.sender_id === user?.id
                          return (
                            <div key={message.id} className={`flex ${outgoing ? 'justify-end' : 'justify-start'}`}>
                              <div className={`max-w-[82%] sm:max-w-[70%] ${outgoing ? 'items-end' : 'items-start'} flex flex-col`}>
                                <span className="mb-1 px-1 text-[11px] font-semibold text-[var(--color-muted)]">
                                  {outgoing
                                    ? 'You'
                                    : selected?.other_participant?.display_name || 'Participant'}
                                </span>
                                <div
                                  className={`whitespace-pre-wrap break-words rounded-[var(--radius-lg)] px-4 py-3 text-sm leading-6 shadow-xs ${
                                    outgoing
                                      ? 'bg-[var(--color-action)] text-white'
                                      : 'border border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-[var(--color-ink)]'
                                  }`}
                                >
                                  {message.body}
                                </div>
                                {message.body && (
                                  <div className="mt-2 max-w-full">
                                    <button
                                      type="button"
                                      onClick={() => translateMessage(message)}
                                      className="text-xs font-semibold text-[var(--color-action)]"
                                    >
                                      Translate
                                    </button>
                                    {translations[message.id] && (
                                      <div
                                        className="mt-2 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white px-3 py-2 text-xs leading-5"
                                        aria-label="Translated message"
                                      >
                                        <p className="font-semibold text-[var(--color-muted)]">
                                          {translations[message.id].translated_language} translation
                                        </p>
                                        <p className="mt-1 whitespace-pre-wrap text-[var(--color-ink)]">
                                          {translations[message.id].translated_text}
                                        </p>
                                        {speechSynthesisSupported() && (
                                          <div className="mt-2 flex flex-wrap gap-3">
                                            <button
                                              type="button"
                                              onClick={() =>
                                                speakText({
                                                  text: translations[message.id].translated_text,
                                                  language,
                                                })
                                              }
                                              className="text-xs font-semibold text-[var(--color-action)]"
                                            >
                                              Read aloud
                                            </button>
                                            <button type="button" onClick={pauseSpeech} className="text-xs font-semibold">Pause</button>
                                            <button type="button" onClick={resumeSpeech} className="text-xs font-semibold">Resume</button>
                                            <button type="button" onClick={stopSpeech} className="text-xs font-semibold">Stop</button>
                                          </div>
                                        )}
                                      </div>
                                    )}
                                    {translationError[message.id] && (
                                      <p role="alert" className="mt-2 text-xs text-[var(--color-danger)]">
                                        {translationError[message.id]}
                                      </p>
                                    )}
                                  </div>
                                )}
                                {message.attachments?.length > 0 && (
                                  <div className="mt-2 space-y-2">
                                    {message.attachments.map((attachment) => (
                                      <button
                                        key={attachment.id}
                                        type="button"
                                        onClick={() => openAttachment(message, attachment)}
                                        className="max-w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white px-3 py-2 text-xs font-semibold text-[var(--color-action)]"
                                      >
                                        {attachment.content_type?.startsWith('audio/')
                                          ? 'Play voice message'
                                          : attachment.content_type === 'application/pdf'
                                            ? `Open PDF · ${attachment.display_name}`
                                            : `Open image · ${attachment.display_name}`}
                                      </button>
                                    ))}
                                  </div>
                                )}
                                <p className="mt-1 text-[11px] text-[var(--color-subtle)]">
                                  {formatTimestamp(message.created_at)}
                                  {outgoing && message.status === 'sending' ? ' · Sending…' : ''}
                                  {outgoing && message.status === 'failed' ? ' · Failed' : ''}
                                  {outgoing && message.status === 'sent' ? ' · Sent' : ''}
                                </p>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <div className="grid h-full place-items-center text-center">
                        <div>
                          <MessageCircle className="mx-auto text-[var(--color-subtle)]" size={28} />
                          <p className="mt-3 font-semibold text-[var(--color-ink)]">Start the conversation</p>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="border-t border-[var(--color-border)] p-3 sm:p-4">
                    {selected && !selected.can_send && (
                      <p className="mb-2 text-sm font-medium text-[var(--color-muted)]">
                        Messaging is unavailable after disconnection. Your previous messages remain readable.
                      </p>
                    )}
                    {sendError && (
                      <p role="alert" className="mb-2 text-sm text-[var(--color-danger)]">{sendError}</p>
                    )}
                    {attachmentError && (
                      <p role="alert" className="mb-2 text-sm text-[var(--color-danger)]">{attachmentError}</p>
                    )}
                    {voiceError && (
                      <p role="alert" className="mb-2 text-sm text-[var(--color-danger)]">{voiceError}</p>
                    )}
                    {voicePlaybackUrl && (
                      <audio
                        controls
                        src={voicePlaybackUrl}
                        className="mb-2 h-10 w-full"
                        aria-label="Voice message playback"
                      />
                    )}
                    {attachmentPreview && (
                      <div className="mb-2 flex items-center gap-3 rounded-[var(--radius-md)] border border-[var(--color-border)] p-2">
                        {attachmentPreview.url && (
                          <img src={attachmentPreview.url} alt="" className="h-12 w-12 rounded object-cover" />
                        )}
                        <span className="min-w-0 truncate text-xs text-[var(--color-muted)]">
                          {attachmentUploading ? 'Uploading…' : attachmentPreview.name}
                        </span>
                      </div>
                    )}
                    {recording && (
                      <div className="mb-2 flex items-center justify-between rounded-[var(--radius-md)] bg-[var(--color-danger-soft)] px-3 py-2">
                        <span className="text-sm font-semibold text-[var(--color-danger)]">
                          Recording 0:{String(recordingSeconds).padStart(2, '0')}
                        </span>
                        <div className="flex gap-2">
                          <button type="button" onClick={() => stopVoiceRecording(true)} className="text-xs font-semibold text-[var(--color-muted)]">
                            Cancel
                          </button>
                          <button type="button" onClick={() => stopVoiceRecording(false)} className="text-xs font-semibold text-[var(--color-danger)]">
                            Stop
                          </button>
                        </div>
                      </div>
                    )}
                    {voiceUploading && (
                      <p className="mb-2 text-xs text-[var(--color-muted)]">Uploading voice message… {voiceProgress}%</p>
                    )}
                    <div className="flex items-end gap-2">
                      <label
                        htmlFor="message-attachment"
                        className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-[var(--radius-md)] border border-[var(--color-border)] text-[var(--color-muted)]"
                        aria-label="Add attachment"
                      >
                        <Paperclip size={18} />
                      </label>
                      <input
                        id="message-attachment"
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        onChange={handleAttachmentSelect}
                        className="hidden"
                        disabled={!selected?.can_send || attachmentUploading}
                        aria-label="Add attachment"
                      />
                      <button
                        type="button"
                        onClick={() => recording ? stopVoiceRecording(true) : startVoiceRecording()}
                        disabled={!selected?.can_send || voiceUploading}
                        aria-label={recording ? 'Cancel voice recording' : 'Record voice message'}
                        className="grid h-11 w-11 shrink-0 place-items-center rounded-[var(--radius-md)] border border-[var(--color-border)] text-[var(--color-muted)] disabled:opacity-50"
                      >
                        {recording ? <Square size={16} /> : <Mic size={18} />}
                      </button>
                      <label className="sr-only" htmlFor="message-draft">Message</label>
                      <textarea
                        id="message-draft"
                        value={draft}
                        onChange={(event) => updateDraft(event.target.value)}
                        onKeyDown={handleComposerKeyDown}
                        maxLength={MAX_MESSAGE_LENGTH}
                        disabled={!selected?.can_send}
                        rows={2}
                        placeholder={selected?.can_send ? 'Write a message…' : 'Messaging unavailable'}
                        className="min-h-11 flex-1 resize-none rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 py-2.5 text-sm focus:border-[var(--color-action)] focus:outline-none disabled:bg-[var(--color-surface-subtle)]"
                      />
                      <button
                        type="button"
                        onClick={sendMessage}
                        disabled={!selected?.can_send || !draft.trim() || sending || draft.length > MAX_MESSAGE_LENGTH}
                        aria-label="Send message"
                        className="grid h-11 w-11 shrink-0 place-items-center rounded-[var(--radius-md)] bg-[var(--color-action)] text-white disabled:opacity-50"
                      >
                        {sending ? <LoaderCircle size={18} className="animate-spin" /> : <Send size={18} />}
                      </button>
                    </div>
                    <p className="mt-1.5 text-right text-xs text-[var(--color-subtle)]">{draft.length}/{MAX_MESSAGE_LENGTH}</p>
                  </div>
                </>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  )
}
