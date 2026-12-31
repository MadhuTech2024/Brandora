export function speechSynthesisSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

export function speakText({ text, language = 'en', onEnd, onError }) {
  if (!speechSynthesisSupported() || !text.trim()) return null
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = {
    en: 'en-US',
    te: 'te-IN',
    hi: 'hi-IN',
    ta: 'ta-IN',
    kn: 'kn-IN',
  }[language] || 'en-US'
  utterance.onend = () => onEnd?.()
  utterance.onerror = (event) => onError?.(event.error || 'speech-error')
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(utterance)
  return utterance
}

export function pauseSpeech() {
  if (speechSynthesisSupported()) window.speechSynthesis.pause()
}

export function resumeSpeech() {
  if (speechSynthesisSupported()) window.speechSynthesis.resume()
}

export function stopSpeech() {
  if (speechSynthesisSupported()) window.speechSynthesis.cancel()
}
