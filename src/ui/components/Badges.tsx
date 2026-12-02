import type { Gender, Mode, Skill } from '../../state/types'

interface SkillBadgeProps {
  skill: Skill
}

const SKILL_LABEL: Record<Skill, string> = {
  1: 'Pemula',
  2: 'Menengah',
  3: 'Jago',
}

export function SkillBadge({ skill }: SkillBadgeProps) {
  return (
    <span
      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-semibold tracking-wide border border-line/30 bg-surface text-ink"
      title={`Level: ${SKILL_LABEL[skill]}`}
    >
      <span className="flex gap-0.5 items-center" aria-hidden="true">
        <span className={`w-1.5 h-1.5 rounded-full ${skill >= 1 ? 'bg-court' : 'bg-line/20'}`} />
        <span className={`w-1.5 h-1.5 rounded-full ${skill >= 2 ? 'bg-court' : 'bg-line/20'}`} />
        <span className={`w-1.5 h-1.5 rounded-full ${skill >= 3 ? 'bg-court' : 'bg-line/20'}`} />
      </span>
      <span>{SKILL_LABEL[skill]}</span>
    </span>
  )
}

interface ModeBadgeProps {
  mode: Mode | null
}

export function ModeBadge({ mode }: ModeBadgeProps) {
  if (!mode) return null
  const isSerious = mode === 'serious'
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-bold uppercase tracking-wider border ${
        isSerious
          ? 'bg-ink text-paper border-ink'
          : 'bg-surface text-ink border-line'
      }`}
    >
      {isSerious ? 'Serius' : 'Have Fun'}
    </span>
  )
}

interface GenderBadgeProps {
  gender?: Gender | null
}

export function GenderBadge({ gender }: GenderBadgeProps) {
  if (!gender) return null
  const isMale = gender === 'M'
  return (
    <span
      className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-xs font-black leading-none shrink-0 border ${
        isMale
          ? 'bg-[#2563EB] text-white border-[#1D4ED8]'
          : 'bg-[#DB2777] text-white border-[#BE185D]'
      }`}
      title={isMale ? 'Putra (♂)' : 'Putri (♀)'}
      aria-label={isMale ? 'Putra' : 'Putri'}
    >
      {isMale ? '♂' : '♀'}
    </span>
  )
}

interface GenderToggleProps {
  gender?: Gender | null
  playerName: string
  onChange: (next: Gender | null) => void
}

/** Dua tombol simbol Biru (♂) & Pink (♀) 1-ketuk langsung di baris pemain. */
export function GenderToggle({ gender, playerName, onChange }: GenderToggleProps) {
  const isMale = gender === 'M'
  const isFemale = gender === 'F'

  return (
    <div className="inline-flex items-center gap-1 shrink-0" role="group" aria-label={`Gender ${playerName}`}>
      <button
        type="button"
        onClick={() => onChange(isMale ? null : 'M')}
        aria-pressed={isMale}
        aria-label={`Set ${playerName} Putra`}
        title={isMale ? 'Putra (ketuk lagi untuk hapus)' : 'Tandai Putra (Biru)'}
        className={`w-7 h-7 rounded-full text-sm font-black leading-none flex items-center justify-center border-2 transition active:scale-90 cursor-pointer ${
          isMale
            ? 'bg-[#2563EB] text-white border-[#1D4ED8] shadow-xs'
            : 'bg-[#EFF6FF] text-[#2563EB] border-[#93C5FD] hover:border-[#2563EB]'
        }`}
      >
        ♂
      </button>
      <button
        type="button"
        onClick={() => onChange(isFemale ? null : 'F')}
        aria-pressed={isFemale}
        aria-label={`Set ${playerName} Putri`}
        title={isFemale ? 'Putri (ketuk lagi untuk hapus)' : 'Tandai Putri (Pink)'}
        className={`w-7 h-7 rounded-full text-sm font-black leading-none flex items-center justify-center border-2 transition active:scale-90 cursor-pointer ${
          isFemale
            ? 'bg-[#DB2777] text-white border-[#BE185D] shadow-xs'
            : 'bg-[#FDF2F8] text-[#DB2777] border-[#F9A8D4] hover:border-[#DB2777]'
        }`}
      >
        ♀
      </button>
    </div>
  )
}
