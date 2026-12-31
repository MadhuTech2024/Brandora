export const speechLocales = {
  en: 'en-US',
  te: 'te-IN',
  hi: 'hi-IN',
  ta: 'ta-IN',
  kn: 'kn-IN',
}

export function browserSpeechRecognitionSupported() {
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)
}

export function startSpeechRecognition({ language = 'en', onResult, onError, onEnd }) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
  if (!Recognition) return null
  const recognition = new Recognition()
  recognition.lang = speechLocales[language] || speechLocales.en
  recognition.continuous = false
  recognition.interimResults = true
  recognition.maxAlternatives = 1
  recognition.onresult = (event) => {
    let finalText = ''
    let interimText = ''
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      const text = event.results[index][0]?.transcript || ''
      if (event.results[index].isFinal) finalText += text
      else interimText += text
    }
    onResult?.({ finalText, interimText })
  }
  recognition.onerror = (event) => onError?.(event.error || 'recognition-error')
  recognition.onend = () => onEnd?.()
  recognition.start()
  return recognition
}

export function stopSpeechRecognition(recognition) {
  if (!recognition) return
  try {
    recognition.stop()
  } catch {
    // The recognition session may already have ended.
  }
}

export function cancelSpeechRecognition(recognition) {
  if (!recognition) return
  try {
    recognition.abort()
  } catch {
    // The recognition session may already have ended.
  }
}
