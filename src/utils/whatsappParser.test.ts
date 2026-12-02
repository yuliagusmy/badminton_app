import { describe, expect, it } from 'vitest'
import { parseWhatsAppRoster } from './whatsappParser'

describe('parseWhatsAppRoster', () => {
  it('parses real WhatsApp group list from screenshot', () => {
    const rawWaChat = `List bulutangkis JB Hari kamis (22/10/2026)
📌 GORO ARENA
https://maps.app.goo.gl/on3yc7fiv1s5yqJ27?g_st=ic

💸 25K (3jam)
⌚: 19:00 - :2200
1. Caca✅
2. Dhika✅
3. Amell✅
4. payyad✅
5. Rimaa✅
6. Rie✅
7. Kandi✅
8. Misnaww✅
9. liyya✅
10. aii✅
11. vhita✅
12. aguss✅
13. Peye✅
14. Mitha✅`

    const result = parseWhatsAppRoster(rawWaChat, 2)

    expect(result.players).toHaveLength(14)
    expect(result.players.map((p) => p.cleanName)).toEqual([
      'Caca',
      'Dhika',
      'Amell',
      'payyad',
      'Rimaa',
      'Rie',
      'Kandi',
      'Misnaww',
      'liyya',
      'aii',
      'vhita',
      'aguss',
      'Peye',
      'Mitha',
    ])
    // Semua default skill 2
    expect(result.players.every((p) => p.skill === 2)).toBe(true)
  })

  it('detects skill and mode hints if present in text', () => {
    const text = `
1. Kevin Sanjaya (jago) (serius)
2. Marcus Gideon (3) - serius
3. Fajar Alfian (menengah) (fun)
4. Rian Ardianto [pemula]
5. Siti Fadia - fun
`
    const result = parseWhatsAppRoster(text, 2)
    expect(result.players).toHaveLength(5)
    expect(result.players[0]).toMatchObject({ cleanName: 'Kevin Sanjaya', skill: 3, hintMode: 'serious' })
    expect(result.players[1]).toMatchObject({ cleanName: 'Marcus Gideon', skill: 3, hintMode: 'serious' })
    expect(result.players[2]).toMatchObject({ cleanName: 'Fajar Alfian', skill: 2, hintMode: 'fun' })
    expect(result.players[3]).toMatchObject({ cleanName: 'Rian Ardianto', skill: 1 })
    expect(result.players[4]).toMatchObject({ cleanName: 'Siti Fadia', skill: 2, hintMode: 'fun' })
  })

  it('filters out duplicates and invalid lines', () => {
    const text = `
1. Budi
2. Budi
3. ---
4. https://google.com
5. Andi
`
    const result = parseWhatsAppRoster(text)
    expect(result.players.map((p) => p.cleanName)).toEqual(['Budi', 'Andi'])
  })
})
