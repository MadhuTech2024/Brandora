import { Mic, Square, Volume2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { useLocale } from '../../i18n/useLocale'
import {
  browserSpeechRecognitionSupported,
  cancelSpeechRecognition,
  startSpeechRecognition,
  stopSpeechRecognition,
} from '../../services/speechService'
import { speakText, stopSpeech } from '../../services/textToSpeechService'

export function VoiceCampaignAssistant({ values, onUpdate }) {
  const { language } = useLocale()
  const [recording, setRecording] = useState(false)
  const [transcript, setTranscript] = useState(() => {
    try {
      return window.localStorage.getItem('brandora.voiceCampaignTranscript')?.slice(0, 4000) || ''
    } catch {
      return ''
    }
  })
  const [interim, setInterim] = useState('')
  const [error, setError] = useState('')
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const recognitionRef = useRef(null)
  const timerRef = useRef(null)
  const draftKey = 'brandora.voiceCampaignTranscript'

  useEffect(() => {
    return () => {
      cancelSpeechRecognition(recognitionRef.current)
      stopSpeech()
      if (timerRef.current) window.clearInterval(timerRef.current)
    }
  }, [])

  const start = () => {
    setError('')
    if (!browserSpeechRecognitionSupported()) {
      setError('Browser speech recognition is unavailable. You can continue by typing your campaign brief.')
      return
    }
    const recognition = startSpeechRecognition({
      language,
      onResult: ({ finalText, interimText }) => {
        if (finalText) {
          setTranscript((current) => {
            const next = `${current}${current ? ' ' : ''}${finalText}`.trim().slice(0, 4000)
            try {
              window.localStorage.setItem(draftKey, next)
            } catch {
              // Storage may be unavailable.
            }
            return next
          })
        }
        setInterim(interimText)
      },
      onError: (code) => {
        setRecording(false)
        setError(code === 'not-allowed'
          ? 'Microphone permission was denied. Allow microphone access and try again.'
          : 'Speech recognition failed or the browser lost network access.')
      },
      onEnd: () => setRecording(false),
    })
    if (!recognition) {
      setError('Speech recognition could not start.')
      return
    }
    recognitionRef.current = recognition
    setRecording(true)
    setRecordingSeconds(0)
    timerRef.current = window.setInterval(() => {
      setRecordingSeconds((seconds) => {
        const next = seconds + 1
        if (next >= 120) {
          stopSpeechRecognition(recognitionRef.current)
          setRecording(false)
          if (timerRef.current) window.clearInterval(timerRef.current)
        }
        return next
      })
    }, 1000)
  }

  const stop = () => {
    stopSpeechRecognition(recognitionRef.current)
    setRecording(false)
    if (timerRef.current) window.clearInterval(timerRef.current)
  }

  const cancel = () => {
    cancelSpeechRecognition(recognitionRef.current)
    setRecording(false)
    setInterim('')
    if (timerRef.current) window.clearInterval(timerRef.current)
  }

  const applyDraft = () => {
    const text = transcript.trim()
    if (!text) {
      setError('No transcript is available. Record a brief or type the description.')
      return
    }
    const firstSentence = text.split(/[.!?]/).find((sentence) => sentence.trim())?.trim() || ''
    if (!values.title && firstSentence) onUpdate('title', firstSentence.slice(0, 180))
    if (!values.description) onUpdate('description', text)
  }

  return (
    <Card className="p-5 sm:p-6" aria-labelledby="voice-campaign-heading">
      <h3 id="voice-campaign-heading" className="font-bold text-[var(--color-ink)]">Voice-first campaign draft</h3>
      <p className="mt-2 text-sm leading-6 text-[var(--color-muted)]">
        Voice recognition uses your browser. Audio is not uploaded here. Review every captured field before saving or publishing.
      </p>
      {error && <p role="alert" className="mt-4 text-sm text-[var(--color-danger)]">{error}</p>}
      <div className="mt-5 flex flex-wrap gap-3">
        <Button type="button" onClick={recording ? stop : start} aria-pressed={recording}>
          {recording ? <Square size={17} /> : <Mic size={17} />}
          {recording ? 'Stop recording' : 'Start voice input'}
        </Button>
        {recording && (
          <Button type="button" variant="secondary" onClick={cancel}>Cancel</Button>
        )}
      </div>
      {recording && (
        <p role="status" className="mt-3 text-sm font-semibold text-[var(--color-action)]">
          Listening… {recordingSeconds}s / 120s
        </p>
      )}
      <label className="mt-5 block">
        <span className="mb-2 block text-sm font-semibold">Original transcript</span>
        <textarea
          id="voice-campaign-transcript"
          aria-label="Original transcript"
          aria-describedby="transcript-status"
          rows={5}
          value={`${transcript}${interim ? `${transcript ? ' ' : ''}${interim}` : ''}`}
          onChange={(event) => {
            const next = event.target.value.slice(0, 4000)
            setTranscript(next)
            try {
              window.localStorage.setItem(draftKey, next)
            } catch {
              // Storage may be unavailable; the component draft remains in memory.
            }
          }}
          className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] px-3.5 py-3 text-sm"
        />
        <span id="transcript-status" className="mt-1 block text-xs text-[var(--color-muted)]">
          Review and edit this transcript. Missing campaign fields will remain blank.
        </span>
      </label>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button type="button" variant="secondary" onClick={applyDraft}>Use transcript as draft</Button>
        <Button
          type="button"
          variant="secondary"
          onClick={() => speakText({ text: transcript, language })}
          disabled={!transcript.trim()}
        >
          <Volume2 size={17} /> Read transcript aloud
        </Button>
      </div>
    </Card>
  )
}
