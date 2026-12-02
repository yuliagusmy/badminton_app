import type { Mode, Skill } from '../../state/types'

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
