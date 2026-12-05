export interface LandingChapter {
  id: string;
  roman: string;
  navLabel?: string;
  eyebrow: string;
  titleLead: string;
  titleItalic: string;
  description: string;
  footnote: string;
  align: 'left' | 'right';
  /** Scroll progress center where this chapter settles cleanly into view (0..1). */
  anchorProgress: number;
  /** Visibility window [fadeInStart, peakStart, peakEnd, fadeOutEnd] */
  window: [number, number, number, number];
}

export const LANDING_CHAPTERS: LandingChapter[] = [
  {
    id: 'campus',
    roman: 'I',
    navLabel: 'The Campus',
    eyebrow: 'Dayananda Sagar University · Harohalli',
    titleLead: 'One campus.',
    titleItalic: 'Infinite possibilities.',
    description:
      'DSU Agentic ERP — the connected university gateway uniting student readiness, placement operations, and the NVIDIA AI Factory.',
    footnote: 'One sign-in for students, placement officers, and invited recruiters.',
    align: 'left',
    anchorProgress: 0.0,
    window: [0.0, 0.0, 0.11, 0.19],
  },
  {
    id: 'gateway',
    roman: 'II',
    navLabel: 'The Gateway',
    eyebrow: 'Chapter II · The Portico',
    titleLead: 'Verified entry,',
    titleItalic: 'built for one campus.',
    description:
      'Students verify their university record and connect GitHub, LeetCode, and Hugging Face profiles to unlock their personalized workspace.',
    footnote:
      'One unified sign-in routes students, placement officers, and invited recruiters directly to the workspace their role permits.',
    align: 'right',
    anchorProgress: 0.27,
    window: [0.16, 0.22, 0.34, 0.42],
  },
  {
    id: 'courtyard',
    roman: 'III',
    eyebrow: 'Chapter III · The Courtyard',
    titleLead: 'A space built to',
    titleItalic: 'sharpen readiness.',
    description:
      'Practice with live AI mock interviews, adaptive assessments, competency rubrics, and Haki — your context-aware campus intelligence.',
    footnote:
      'Every session evaluates domain depth, clarity, and growth evidence transparently without invented scores.',
    align: 'left',
    anchorProgress: 0.51,
    window: [0.39, 0.46, 0.57, 0.65],
  },
  {
    id: 'colonnade',
    roman: 'IV',
    navLabel: 'AI Factory',
    eyebrow: 'Chapter IV · The Colonnade',
    titleLead: 'Intelligence at',
    titleItalic: 'campus scale.',
    description:
      'Powered by the NVIDIA AI Factory at Harohalli, cohort-wide ranking and F.R.I.D.A.Y. match prepared students to live campus recruitment drives.',
    footnote:
      'Placement officers oversee batches, shortlist candidates cleanly, and coordinate hiring partners in real time.',
    align: 'right',
    anchorProgress: 0.74,
    window: [0.62, 0.69, 0.79, 0.87],
  },
  {
    id: 'terrace',
    roman: 'V',
    eyebrow: 'Chapter V · The Horizon',
    titleLead: 'Step inside',
    titleItalic: 'before the drive begins.',
    description:
      'Access DSU’s live placement ecosystem — from daily practice to final offers — all from one sign-in.',
    footnote: 'Bengaluru · Harohalli Campus',
    align: 'left',
    anchorProgress: 1.0,
    window: [0.84, 0.91, 1.0, 1.0],
  },
];
