const REQUEST_TIMEOUT_MS = 10000

export async function translateText({ text, sourceLanguage, targetLanguage, signal }) {
  const endpoint = import.meta.env.VITE_TRANSLATION_API_URL
  if (!endpoint) {
    throw new Error('Translation is not configured for this deployment.')
  }
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort('timeout'), REQUEST_TIMEOUT_MS)
  const abortFromCaller = () => controller.abort('cancelled')
  if (signal?.aborted) abortFromCaller()
  else signal?.addEventListener('abort', abortFromCaller, { once: true })

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        source_language: sourceLanguage,
        target_language: targetLanguage,
      }),
      signal: controller.signal,
    })
    if (!response.ok) throw new Error('Translation request failed.')
    const data = await response.json()
    if (!data.translated_text) throw new Error('The translation provider returned no text.')
    return {
      original_text: text,
      original_language: sourceLanguage,
      translated_text: data.translated_text,
      translated_language: targetLanguage,
    }
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error(
        controller.signal.reason === 'timeout'
          ? 'Translation request timed out.'
          : 'Translation request was canceled.',
      )
    }
    throw error
  } finally {
    clearTimeout(timeoutId)
    signal?.removeEventListener('abort', abortFromCaller)
  }
}
