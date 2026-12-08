export type AspectFormat = '16:9' | '9:16';

export type BrandProfileId = 'inc-blue' | 'inc-sage' | 'ida-orange';

export type VoiceId = 'Aoede' | 'Kore' | 'Orus';

export type MusicPresetId = 'zen-432' | 'acoustic-bright' | 'none';

export type TargetDuration = 30 | 45 | 60;

export type ScriptMode = 'ai' | 'custom';

export type LogoPosition = 'top-right' | 'top-left' | 'bottom-right';

export interface BrandProfileConfig {
  id: BrandProfileId;
  institution: 'inc' | 'ida';
  label: string;
  shortCode: string;
  subtitle: string;
  accentColor: string;
  accentLight: string;
}

export interface PixabayClip {
  id: number;
  duration: number;
  thumbnail: string;
  videoUrl: string;
  proxiedVideoUrl: string;
  width: number;
  height: number;
  photographer: string;
  pixabayUrl: string;
  tags?: string;
}

export interface BuiltInVisual {
  id: string;
  label: string;
  institution: 'inc' | 'ida' | 'both';
  imageUrl: string;
  keywords: string[];
}

export interface SceneItem {
  id: string;
  sceneNumber: number;
  badge: string;
  onScreenTitle: string;
  narration: string;
  visualQuery: string;
  fallbackQueries?: string[];
  estimatedSeconds: number;
  durationSeconds: number;
  audioBase64?: string;
  audioMimeType?: string;
  audioBuffer?: AudioBuffer | null;
  audioStatus: 'idle' | 'generating' | 'ready' | 'error';
  audioError?: string;
  builtInVisualId: string;
  pixabayClips: PixabayClip[];
  selectedPixabayClipId?: number;
  pixabayLoading?: boolean;
  customMediaUrl?: string;
  customMediaType?: 'video' | 'image';
  customMediaName?: string;
  kenBurnsVariant: number;
}

export interface CourseTemplate {
  id: string;
  label: string;
  institution: 'inc' | 'ida';
  courseName: string;
  description: string;
  targetDuration: TargetDuration;
  cta: string;
  defaultBrandProfile: BrandProfileId;
}

export interface ProjectConfig {
  templateId: string;
  scriptMode: ScriptMode;
  courseName: string;
  description: string;
  customScript: string;
  targetDuration: TargetDuration;
  cta: string;
  brandProfileId: BrandProfileId;
  voiceId: VoiceId;
  musicPreset: MusicPresetId;
  musicVolume: number; // 0 to 1
  aspectFormat: AspectFormat;
  showSubtitles: boolean;
  customLogoDataUrl: string | null;
  logoPosition: LogoPosition;
  logoWidth: number; // 60..220 px
  logoOpacity: number; // 0.6..1.0
  logoNoBackground: boolean;
  logoRemoveWhiteBg: boolean;
}

export interface RawGeneratedScene {
  sceneNumber: number;
  badge: string;
  onScreenTitle: string;
  narration: string;
  visualQuery: string;
  fallbackQueries?: string[];
  estimatedSeconds: number;
}
