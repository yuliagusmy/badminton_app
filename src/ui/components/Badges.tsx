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
          ? 'bg-male text-white border-male'
          : 'bg-female text-white border-female'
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

/** Dua tombol simbol Biru (♂) & Pink (♀) 1-ketuk ukuran ramah jempol (36px). */
export function GenderToggle({ gender, playerName, onChange }: GenderToggleProps) {
  const isMale = gender === 'M'
  const isFemale = gender === 'F'

  return (
    <div className="inline-flex items-center gap-1.5 shrink-0" role="group" aria-label={`Gender ${playerName}`}>
      <button
        type="button"
        onClick={() => onChange(isMale ? null : 'M')}
        aria-pressed={isMale}
        aria-label={`Set ${playerName} Putra`}
        title={isMale ? 'Putra (ketuk lagi untuk hapus)' : 'Tandai Putra (Biru)'}
        className={`w-9 h-9 rounded-full text-base font-black leading-none flex items-center justify-center border-2 transition active:scale-90 cursor-pointer ${
          isMale
            ? 'bg-male text-white border-male shadow-xs'
            : 'bg-male-soft text-male border-male/40 hover:border-male'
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
        className={`w-9 h-9 rounded-full text-base font-black leading-none flex items-center justify-center border-2 transition active:scale-90 cursor-pointer ${
          isFemale
            ? 'bg-female text-white border-female shadow-xs'
            : 'bg-female-soft text-female border-female/40 hover:border-female'
        }`}
      >
        ♀
      </button>
    </div>
  )
}
