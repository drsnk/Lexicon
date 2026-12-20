export function isTtsSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

function scoreVoice(v: SpeechSynthesisVoice): number {
  const name = v.name.toLowerCase();
  let score = 0;
  if (name.includes('natural') || name.includes('neural')) score += 60;
  if (name.includes('online')) score += 25;
  if (name.includes('enhanced') || name.includes('premium') || name.includes('siri')) score += 45;
  if (name.includes('google')) score += 30;
  if (name.includes('aria') || name.includes('jenny') || name.includes('guy') || name.includes('ava')) score += 25;
  if (name.includes('samantha') || name.includes('daniel') || name.includes('karen')) score += 15;
  if (v.lang.toLowerCase().startsWith('en')) score += 10;
  if (v.default) score += 5;
  if (v.localService) score += 2;
  return score;
}

export function listRankedVoices(): SpeechSynthesisVoice[] {
  if (!isTtsSupported()) return [];
  const voices = window.speechSynthesis.getVoices();
  return [...voices].sort((a, b) => scoreVoice(b) - scoreVoice(a) || a.name.localeCompare(b.name));
}

export function stopSpeaking(): void {
  if (!isTtsSupported()) return;
  window.speechSynthesis.cancel();
}

export function pauseSpeaking(): void {
  if (!isTtsSupported()) return;
  window.speechSynthesis.pause();
}

export function resumeSpeaking(): void {
  if (!isTtsSupported()) return;
  window.speechSynthesis.resume();
}

export function speakSentence(options: {
  text: string;
  rate: number;
  voiceURI?: string;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}): void {
  if (!isTtsSupported()) return;
  const clean = options.text.trim();
  if (!clean) {
    options.onEnd?.();
    return;
  }

  const utter = new SpeechSynthesisUtterance(clean);
  utter.rate = options.rate;
  const match = options.voiceURI
    ? window.speechSynthesis.getVoices().find((v) => v.voiceURI === options.voiceURI)
    : listRankedVoices()[0];
  if (match) utter.voice = match;
  utter.onstart = () => options.onStart?.();
  utter.onend = () => options.onEnd?.();
  utter.onerror = (e) => {
    // Ignore deliberate cancel/interrupt errors caused by skip/stop
    if (e.error === 'canceled' || e.error === 'interrupted') return;
    options.onError?.();
  };
  window.speechSynthesis.speak(utter);
}
