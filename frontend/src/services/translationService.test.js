import { afterEach, describe, expect, it, vi } from 'vitest'

import { translateText } from './translationService'

describe('translationService', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('preserves original text and provider languages separately', async () => {
    vi.stubEnv('VITE_TRANSLATION_API_URL', 'https://translation.test/translate')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ translated_text: 'నమస్కారం' }),
    }))

    await expect(translateText({
      text: 'Hello',
      sourceLanguage: 'en',
      targetLanguage: 'te',
    })).resolves.toEqual({
      original_text: 'Hello',
      original_language: 'en',
      translated_text: 'నమస్కారం',
      translated_language: 'te',
    })
  })

  it('reports a provider configuration failure honestly', async () => {
    vi.stubEnv('VITE_TRANSLATION_API_URL', '')
    await expect(translateText({
      text: 'Hello',
      sourceLanguage: 'en',
      targetLanguage: 'hi',
    })).rejects.toThrow('Translation is not configured')
  })

  it('times out a stalled provider request', async () => {
    vi.stubEnv('VITE_TRANSLATION_API_URL', 'https://translation.test/translate')
    vi.stubGlobal('fetch', vi.fn((_endpoint, options) => new Promise((resolve, reject) => {
      options.signal.addEventListener('abort', () => {
        reject(new DOMException('Aborted', 'AbortError'))
      })
    })))
    vi.useFakeTimers()

    const request = translateText({
      text: 'Hello',
      sourceLanguage: 'en',
      targetLanguage: 'te',
    })
    const failure = expect(request).rejects.toThrow('Translation request timed out')
    await vi.advanceTimersByTimeAsync(10000)
    await failure
  })

  it('cancels a provider request when the caller aborts', async () => {
    vi.stubEnv('VITE_TRANSLATION_API_URL', 'https://translation.test/translate')
    vi.stubGlobal('fetch', vi.fn((_endpoint, options) => new Promise((resolve, reject) => {
      options.signal.addEventListener('abort', () => {
        reject(new DOMException('Aborted', 'AbortError'))
      })
    })))
    const cancellation = new AbortController()

    const request = translateText({
      text: 'Hello',
      sourceLanguage: 'en',
      targetLanguage: 'te',
      signal: cancellation.signal,
    })
    const failure = expect(request).rejects.toThrow('Translation request was canceled')
    cancellation.abort()
    await failure
  })
})
