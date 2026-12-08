import type {
  BrandProfileConfig,
  BrandProfileId,
  BuiltInVisual,
  CourseTemplate,
  MusicPresetId,
  SceneItem,
  VoiceId,
} from '../types/studio';

export const DEFAULT_PIXABAY_API_KEY = '59063247-e349310588e31297229311d73';

export interface PixabayQuickChip {
  id: string;
  label: string;
  query: string;
  fallbackQueries: string[];
}

export const PIXABAY_QUICK_CHIPS: PixabayQuickChip[] = [
  {
    id: 'terapia-camilla',
    label: 'Terapia Camilla',
    query: 'massage therapy',
    fallbackQueries: ['physical therapy', 'wellness clinic', 'holistic healing'],
  },
  {
    id: 'consulta-salud',
    label: 'Consulta Salud',
    query: 'medical consultation',
    fallbackQueries: ['wellness clinic', 'health therapy', 'calm therapy'],
  },
  {
    id: 'esencias-gotas',
    label: 'Esencias / Gotas',
    query: 'essential oils',
    fallbackQueries: ['dropper bottle', 'herbal medicine', 'aromatherapy spa'],
  },
  {
    id: 'bienestar-zen',
    label: 'Bienestar Zen',
    query: 'meditation calm',
    fallbackQueries: ['holistic healing', 'wellness spa', 'nature relax'],
  },
  {
    id: 'clase-online',
    label: 'Clase Online',
    query: 'online learning',
    fallbackQueries: ['student laptop', 'study notebook', 'medical consultation'],
  },
];

export const BRAND_PROFILES: Record<BrandProfileId, BrandProfileConfig> = {
  'inc-blue': {
    id: 'inc-blue',
    institution: 'inc',
    label: 'INC · Terapias y Salud (Azul)',
    shortCode: 'INC',
    subtitle: 'Instituto Nacional del Conocimiento',
    accentColor: '#2563EB',
    accentLight: '#EFF6FF',
  },
  'inc-sage': {
    id: 'inc-sage',
    institution: 'inc',
    label: 'INC · Terapias y Salud (Verde Salvia)',
    shortCode: 'INC',
    subtitle: 'Instituto Nacional del Conocimiento',
    accentColor: '#0D9488',
    accentLight: '#F0FDFA',
  },
  'ida-orange': {
    id: 'ida-orange',
    institution: 'ida',
    label: 'IDA · Música y Artes (Naranja)',
    shortCode: 'IDA',
    subtitle: 'Instituto de las Artes de Chile',
    accentColor: '#EA580C',
    accentLight: '#FFF7ED',
  },
};

export const VOICE_OPTIONS: Array<{
  id: VoiceId;
  label: string;
  detail: string;
}> = [
  {
    id: 'Aoede',
    label: 'Femenina Cálida Latina',
    detail: 'Voz neuronal Aoede · Empática y cercana',
  },
  {
    id: 'Kore',
    label: 'Femenina Clara Institucional',
    detail: 'Voz neuronal Kore · Articulación académica',
  },
  {
    id: 'Orus',
    label: 'Masculina Profesional Latina',
    detail: 'Voz neuronal Orus · Sereno y confiable',
  },
];

export const MUSIC_OPTIONS: Array<{
  id: MusicPresetId;
  label: string;
  detail: string;
}> = [
  {
    id: 'zen-432',
    label: 'Zen & Terapias (Pad cálido 432Hz)',
    detail: 'Síntesis orgánica relajante libre de derechos',
  },
  {
    id: 'acoustic-bright',
    label: 'Acústico Luminoso',
    detail: 'Armonía suave e inspiradora para cursos',
  },
  {
    id: 'none',
    label: 'Sin música',
    detail: 'Solo locución neuronal limpia',
  },
];

export const BUILT_IN_VISUALS: BuiltInVisual[] = [
  {
    id: 'biomagnetism',
    label: 'Estudio Biomagnetismo y Bienestar',
    institution: 'inc',
    imageUrl: '/src/assets/images/broll_biomagnetism_1796757313578.jpg',
    keywords: [
      'magnet',
      'biomagnet',
      'bioenerg',
      'therapy',
      'holistic',
      'balance',
      'wellness',
      'clinic',
      'linen',
      'energy',
    ],
  },
  {
    id: 'bach-flowers',
    label: 'Esencias Florales de Bach',
    institution: 'inc',
    imageUrl: '/src/assets/images/broll_bach_flowers_1796757310962.jpg',
    keywords: [
      'flower',
      'floral',
      'bach',
      'botanical',
      'essential',
      'oil',
      'aroma',
      'dropper',
      'herb',
      'emotion',
      'nature',
      'chamomile',
    ],
  },
  {
    id: 'auriculotherapy',
    label: 'Auriculoterapia y Medicina Tradicional',
    institution: 'inc',
    imageUrl: '/src/assets/images/broll_auriculotherapy_1796757312533.jpg',
    keywords: [
      'auriculo',
      'acupressure',
      'acupuncture',
      'traditional',
      'stone',
      'tea',
      'spa',
      'bamboo',
      'massage',
      'relax',
      'zen',
      'calm',
    ],
  },
  {
    id: 'classroom',
    label: 'Aula Académica y Certificación',
    institution: 'both',
    imageUrl: '/src/assets/images/broll_meditation_wellness_1796757311670.jpg',
    keywords: [
      'class',
      'study',
      'course',
      'student',
      'teacher',
      'certificate',
      'diploma',
      'notebook',
      'learn',
      'academy',
      'school',
      'meditation',
    ],
  },
  {
    id: 'music-academy',
    label: 'Conservatorio de Música IDA',
    institution: 'ida',
    imageUrl: '/src/assets/images/broll_music_academy_1796757316594.jpg',
    keywords: [
      'music',
      'guitar',
      'piano',
      'instrument',
      'conservatory',
      'acoustic',
      'melody',
      'song',
      'voice',
      'sing',
      'concert',
    ],
  },
  {
    id: 'fine-arts',
    label: 'Taller de Artes Visuales IDA',
    institution: 'ida',
    imageUrl: '/src/assets/images/broll_fine_arts_1796757313658.jpg',
    keywords: [
      'art',
      'paint',
      'brush',
      'canvas',
      'atelier',
      'draw',
      'creative',
      'studio',
      'color',
      'palette',
      'sculpture',
    ],
  },
];

export const COURSE_TEMPLATES: CourseTemplate[] = [
  {
    id: 'biomagnetismo',
    label: 'Curso de Biomagnetismo y Bioenergética Integral',
    institution: 'inc',
    courseName: 'Curso de Biomagnetismo y Bioenergética Integral',
    description:
      'Aprende los fundamentos del par biomagnético, rastreo bioenergético completo, protocolos de equilibrio del pH corporal y acompañamiento terapéutico ético con práctica guiada y casos reales.',
    targetDuration: 45,
    cta: 'Matrículas abiertas · Certificación Oficial INC',
    defaultBrandProfile: 'inc-sage',
  },
  {
    id: 'flores-bach',
    label: 'Diplomado en Terapia Floral de Bach y Gestión Emocional',
    institution: 'inc',
    courseName: 'Diplomado en Terapia Floral de Bach y Gestión Emocional',
    description:
      'Domina las 38 esencias florales del Dr. Edward Bach, entrevista terapéutica empática, formulación personalizada para ansiedad, estrés y procesos de cambio, con supervisión docente continua.',
    targetDuration: 45,
    cta: 'Postula hoy · Certificación Oficial INC',
    defaultBrandProfile: 'inc-blue',
  },
  {
    id: 'auriculoterapia',
    label: 'Curso de Auriculoterapia y Medicina Tradicional',
    institution: 'inc',
    courseName: 'Curso de Auriculoterapia y Medicina Tradicional',
    description:
      'Conoce la cartografía auricular, principios energéticos de la medicina tradicional china, estimulación con semillas e imanes para bienestar físico y emocional, con protocolos claros desde la primera clase.',
    targetDuration: 45,
    cta: 'Inscripciones abiertas · Certificación Oficial INC',
    defaultBrandProfile: 'inc-sage',
  },
  {
    id: 'personalizado',
    label: 'Curso Personalizado (Escribir desde cero)',
    institution: 'ida',
    courseName: '',
    description: '',
    targetDuration: 45,
    cta: 'Matrículas abiertas · Instituto de las Artes IDA',
    defaultBrandProfile: 'ida-orange',
  },
];

export function pickBuiltInVisualId(
  visualQuery: string,
  brandProfileId: BrandProfileId,
  sceneIndex: number
): string {
  const q = (visualQuery || '').toLowerCase();
  const institution = BRAND_PROFILES[brandProfileId].institution;

  let bestId: string | null = null;
  let bestScore = 0;

  for (const vis of BUILT_IN_VISUALS) {
    let score = 0;
    for (const kw of vis.keywords) {
      if (q.includes(kw)) score += 3;
    }
    if (vis.institution === institution) score += 0.5;
    if (score > bestScore) {
      bestScore = score;
      bestId = vis.id;
    }
  }

  if (bestId && bestScore >= 3) {
    return bestId;
  }

  // Fallback rotation tailored to institution
  const incOrder = ['biomagnetism', 'bach-flowers', 'auriculotherapy', 'classroom'];
  const idaOrder = ['music-academy', 'fine-arts', 'classroom', 'music-academy'];
  const pool = institution === 'ida' ? idaOrder : incOrder;
  return pool[sceneIndex % pool.length];
}

export function getBuiltInVisualById(id: string): BuiltInVisual {
  return BUILT_IN_VISUALS.find((v) => v.id === id) || BUILT_IN_VISUALS[0];
}

export function createInitialPreviewScenes(): SceneItem[] {
  return [
    {
      id: 'scene-init-1',
      sceneNumber: 1,
      badge: 'BIENESTAR INTEGRAL',
      onScreenTitle: 'Acompaña la salud desde el equilibrio bioenergético',
      narration:
        'El biomagnetismo integral ofrece una mirada respetuosa y estructurada para acompañar el bienestar físico y emocional de cada persona.',
      visualQuery: 'wellness clinic',
      fallbackQueries: ['physical therapy', 'holistic healing', 'wellness spa'],
      estimatedSeconds: 8,
      durationSeconds: 8,
      audioStatus: 'idle',
      builtInVisualId: 'biomagnetism',
      pixabayClips: [],
      kenBurnsVariant: 0,
    },
    {
      id: 'scene-init-2',
      sceneNumber: 2,
      badge: 'MÓDULO DESTACADO',
      onScreenTitle: 'Rastreo bioenergético y par biomagnético paso a paso',
      narration:
        'Aprenderás los fundamentos del par biomagnético, la lectura de puntos clave y protocolos claros aplicados con rigor terapéutico.',
      visualQuery: 'massage therapy',
      fallbackQueries: ['physical therapy', 'spa treatment', 'holistic healing'],
      estimatedSeconds: 9,
      durationSeconds: 9,
      audioStatus: 'idle',
      builtInVisualId: 'auriculotherapy',
      pixabayClips: [],
      kenBurnsVariant: 1,
    },
    {
      id: 'scene-init-3',
      sceneNumber: 3,
      badge: 'METODOLOGÍA INC',
      onScreenTitle: 'Formación práctica con acompañamiento docente real',
      narration:
        'Estudia a tu ritmo con clases claras, guías descargables y análisis de casos reales guiados por docentes con amplia experiencia clínica.',
      visualQuery: 'online learning',
      fallbackQueries: ['student laptop', 'study notebook', 'medical consultation'],
      estimatedSeconds: 9,
      durationSeconds: 9,
      audioStatus: 'idle',
      builtInVisualId: 'classroom',
      pixabayClips: [],
      kenBurnsVariant: 2,
    },
    {
      id: 'scene-init-4',
      sceneNumber: 4,
      badge: 'IMPACTO TERAPÉUTICO',
      onScreenTitle: 'Integra terapias complementarias con ética y criterio',
      narration:
        'Desarrolla una práctica profesional consciente, incorporando herramientas complementarias que potencian la armonía integral de tus consultantes.',
      visualQuery: 'essential oils',
      fallbackQueries: ['dropper bottle', 'herbal medicine', 'calm therapy'],
      estimatedSeconds: 9,
      durationSeconds: 9,
      audioStatus: 'idle',
      builtInVisualId: 'bach-flowers',
      pixabayClips: [],
      kenBurnsVariant: 3,
    },
    {
      id: 'scene-init-5',
      sceneNumber: 5,
      badge: 'CERTIFICACIÓN OFICIAL',
      onScreenTitle: 'Matrículas abiertas · Certificación Oficial INC',
      narration:
        'Da el siguiente paso en tu vocación terapéutica. Matrículas abiertas con Certificación Oficial del Instituto Nacional del Conocimiento.',
      visualQuery: 'meditation calm',
      fallbackQueries: ['holistic healing', 'wellness spa', 'nature relax'],
      estimatedSeconds: 8,
      durationSeconds: 8,
      audioStatus: 'idle',
      builtInVisualId: 'biomagnetism',
      pixabayClips: [],
      kenBurnsVariant: 4,
    },
  ];
}
