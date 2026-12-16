export interface DestinationMood {
  id: 'alpine' | 'heritage' | 'nature' | 'coastal';
  badgeGradient: string;
  borderGlow: string;
  accentText: string;
}

const MOODS: Record<DestinationMood['id'], DestinationMood> = {
  alpine: {
    id: 'alpine',
    badgeGradient: 'from-sky-500/25 to-cyan-500/15 border-sky-400/30 text-sky-200',
    borderGlow: 'border-sky-400/25',
    accentText: 'text-sky-300',
  },
  heritage: {
    id: 'heritage',
    badgeGradient: 'from-amber-500/25 to-orange-500/15 border-amber-400/30 text-amber-200',
    borderGlow: 'border-amber-400/25',
    accentText: 'text-amber-300',
  },
  nature: {
    id: 'nature',
    badgeGradient: 'from-emerald-500/25 to-teal-500/15 border-emerald-400/30 text-emerald-200',
    borderGlow: 'border-emerald-400/25',
    accentText: 'text-emerald-300',
  },
  coastal: {
    id: 'coastal',
    badgeGradient: 'from-indigo-500/25 to-sky-500/15 border-indigo-400/30 text-indigo-200',
    borderGlow: 'border-indigo-400/25',
    accentText: 'text-indigo-300',
  },
};

export function inferDestinationMood(
  famousFor: string[],
  summary: string
): DestinationMood {
  const combined = `${famousFor.join(' ')} ${summary}`.toLowerCase();
  if (/beach|coast|island|aegean|ocean|lagoon|sea/.test(combined)) {
    return MOODS.coastal;
  }
  if (/himalaya|alpine|snow|glacier|mountain|peak|iceland/.test(combined)) {
    return MOODS.alpine;
  }
  if (/heritage|temple|ancient|palace|desert|colonial|historic|kyoto/.test(combined)) {
    return MOODS.heritage;
  }
  return MOODS.nature;
}
