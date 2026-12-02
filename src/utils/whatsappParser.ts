import type { Skill } from '../state/types'

export interface ParsedWhatsAppPlayer {
  originalLine: string
  cleanName: string
  skill: Skill
  hintMode?: 'fun' | 'serious'
}

export interface ParseWhatsAppResult {
  players: ParsedWhatsAppPlayer[]
  skippedLines: string[]
}

/**
 * Pola kata-kata yang menandakan baris header / informasi non-pemain
 */
const NON_PLAYER_KEYWORDS = [
  'list bulutangkis',
  'list badminton',
  'list main',
  'jadwal',
  'lokasi',
  'gor',
  'arena',
  'lapangan',
  'court',
  'goro',
  'htm',
  'biaya',
  'iuran',
  'transfer',
  'rekening',
  'bca',
  'mandiri',
  'bri',
  'bni',
  'dana',
  'gopay',
  'ovo',
  'shopeepay',
  'raket',
  'shuttlecock',
  'kok',
  'waktu',
  'jam',
  'pukul',
  'wib',
  'wita',
  'wit',
  'tgl',
  'tanggal',
  'hari',
  'rules',
  'aturan',
  'catatan',
  'note',
  'nb:',
  'bawa raket',
  'total',
  'peserta',
]

/**
 * Membersihkan emoji umum (termasuk checkmark WA, raket, pin, dll)
 */
function stripEmojis(text: string): string {
  return text
    .replace(/[\u{1F300}-\u{1F9FF}]/gu, '') // Emoticons & symbols
    .replace(/[\u{2600}-\u{26FF}]/gu, '')   // Misc symbols
    .replace(/[\u{2700}-\u{27BF}]/gu, '')   // Dingbats (✅, ✔, ✟, dll)
    .replace(/[\u{FE00}-\u{FE0F}]/gu, '')   // Variation selectors
    .replace(/[\u{1F1E6}-\u{1F1FF}]/gu, '') // Flag indicators
    .trim()
}

/**
 * Mendeteksi apakah baris adalah metadata/informasi sesi bukan nama pemain
 */
function isHeaderOrInfoLine(line: string): boolean {
  const lower = line.toLowerCase().trim()
  if (!lower) return true

  // URL / Tautan Google Maps
  if (lower.includes('http://') || lower.includes('https://') || lower.includes('maps.app.goo.gl')) {
    return true
  }

  // Baris berformat uang / jam (contoh: "25K (3jam)", "19:00 - :2200", "Rp 25.000")
  if (/(\d+k\b|\brp\.?\s*\d+|\d{1,2}[:.]\d{2}\s*[-–—]\s*[:.]?\d{1,2}[:.]?\d{2})/i.test(lower)) {
    return true
  }

  // Mengandung kata kunci header jika baris tidak dimulai dengan penomoran jelas (seperti 1. atau 2))
  const startsWithNumbering = /^\s*(?:\d+[\.\)\-\:\s]|[\-\*•\+]\s+)/.test(line)
  if (!startsWithNumbering) {
    if (NON_PLAYER_KEYWORDS.some((kw) => lower.includes(kw))) {
      return true
    }
  }

  return false
}

/**
 * Parser pintar untuk daftar nama pemain dari pesan WhatsApp grup.
 * Menangani format:
 * 1. Caca✅
 * 2. Dhika✅
 * 3. Amell (fun)
 * 4. payyad [serius]
 * 5. Budi - pemula
 */
export function parseWhatsAppRoster(
  rawText: string,
  defaultSkill: Skill = 2
): ParseWhatsAppResult {
  const lines = rawText.split(/\r?\n/)
  const players: ParsedWhatsAppPlayer[] = []
  const skippedLines: string[] = []
  const seenNames = new Set<string>()

  for (const rawLine of lines) {
    const trimmed = rawLine.trim()
    if (!trimmed) continue

    // Lewati jika jelas baris info/header
    if (isHeaderOrInfoLine(trimmed)) {
      skippedLines.push(trimmed)
      continue
    }

    // 1. Buang penomoran awal: "1. ", "2) ", "3 - ", "• ", "- ", "[1] "
    let namePart = trimmed
      .replace(/^\s*(?:\[?\d+[\.\)\-\:\s\]]+|[\-\*•\+]\s*)+/g, '')
      .trim()

    // 2. Cek apakah ada hint skill / mode di dalam kurung atau tanda pisah
    let detectedSkill: Skill = defaultSkill
    let detectedMode: 'fun' | 'serious' | undefined

    // Deteksi mode (fun / santai / have fun vs serius / kompetitif)
    if (/\b(fun|have\s*fun|santai)\b/i.test(namePart)) {
      detectedMode = 'fun'
    } else if (/\b(serius|serious|kompetitif)\b/i.test(namePart)) {
      detectedMode = 'serious'
    }

    // Deteksi skill (pemula=1, menengah=2, jago/pro/advance=3, atau (1), (2), (3))
    if (/\b(pemula|beginner|novice|level\s*1)\b/i.test(namePart) || /[\(\[\{]\s*1\s*[\)\]\}]/.test(namePart)) {
      detectedSkill = 1
    } else if (/\b(jago|pro|advance|mahir|level\s*3)\b/i.test(namePart) || /[\(\[\{]\s*3\s*[\)\]\}]/.test(namePart)) {
      detectedSkill = 3
    } else if (/\b(menengah|intermediate|sedang|level\s*2)\b/i.test(namePart) || /[\(\[\{]\s*2\s*[\)\]\}]/.test(namePart)) {
      detectedSkill = 2
    }

    // 3. Bersihkan kurung penanda hint mode/skill dari nama
    namePart = namePart
      .replace(/\s*[\(\[\{](?:fun|have\s*fun|santai|serius|serious|kompetitif|pemula|menengah|jago|pro|advance|mahir|level\s*\d|[123])[\)\]\}]/gi, '')
      .replace(/\s*[-–—]\s*(?:fun|have\s*fun|santai|serius|serious|kompetitif|pemula|menengah|jago|pro|advance|mahir|[123])\b/gi, '')

    // 4. Buang emoji (seperti ✅, 🏸, 🔥, dll)
    namePart = stripEmojis(namePart)

    // 5. Bersihkan sisa tanda baca di akhir (seperti titik, koma, strip)
    namePart = namePart.replace(/[.,\-_:;]+$/, '').trim()

    // Validasi panjang nama
    if (namePart.length < 2 || namePart.length > 40) {
      skippedLines.push(trimmed)
      continue
    }

    // Validasi apakah nama hanya berisi angka atau simbol aneh
    if (/^[\d\W]+$/.test(namePart)) {
      skippedLines.push(trimmed)
      continue
    }

    const key = namePart.toLowerCase()
    if (seenNames.has(key)) {
      // Duplikat dalam teks yang sama diabaikan
      continue
    }
    seenNames.add(key)

    players.push({
      originalLine: trimmed,
      cleanName: namePart,
      skill: detectedSkill,
      hintMode: detectedMode,
    })
  }

  return { players, skippedLines }
}
