/** Mengumumkan pemain masuk lapangan lewat Web Speech API (100% offline). */
export function announceMatch(
  courtLabel: string,
  teamANames: string[],
  teamBNames: string[],
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false
  }
  try {
    const synth = window.speechSynthesis
    synth.cancel()
    const teamA = teamANames.join(' dan ')
    const teamB = teamBNames.join(' dan ')
    const utterance = new SpeechSynthesisUtterance(
      `${courtLabel}. ${teamA}, melawan ${teamB}.`,
    )
    utterance.lang = 'id-ID'
    utterance.rate = 0.95
    synth.speak(utterance)
    return true
  } catch {
    return false
  }
}
