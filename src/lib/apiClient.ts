import { BRAND_PROFILES, getBuiltInVisualById } from '../data/presets';
import type {
  PixabayClip,
  ProjectConfig,
  RawGeneratedScene,
  SceneItem,
  ScriptMode,
  VoiceId,
} from '../types/studio';

export async function generateStoryboardApi(params: {
  scriptMode: ScriptMode;
  courseName: string;
  description: string;
  customScript: string;
  targetDuration: number;
  cta: string;
  brandProfile: 'inc' | 'ida';
}): Promise<RawGeneratedScene[]> {
  const res = await fetch('/api/storyboard', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo generar el guion con Gemini.');
  }
  return data.scenes as RawGeneratedScene[];
}

export interface ApiRequestError extends Error {
  status?: number;
  code?: string;
}

export async function generateTtsApi(params: {
  text: string;
  voiceName: VoiceId;
}): Promise<{ audioBase64: string; mimeType: string; sampleRate: number }> {
  const res = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err: ApiRequestError = new Error(
      data.error || 'No se pudo generar la locución neuronal.'
    );
    err.status = res.status;
    err.code = data.code;
    throw err;
  }
  return {
    audioBase64: data.audioBase64,
    mimeType: data.mimeType || 'audio/L16;codec=pcm;rate=24000',
    sampleRate: data.sampleRate || 24000,
  };
}

export async function searchPixabayClipsApi(params: {
  query: string;
  fallbackQueries?: string[];
  pixabayApiKey: string;
  perPage?: number;
}): Promise<PixabayClip[]> {
  const res = await fetch('/api/pixabay/search', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-pixabay-api-key': params.pixabayApiKey,
    },
    body: JSON.stringify({
      query: params.query,
      fallbackQueries: params.fallbackQueries ?? [],
      perPage: params.perPage ?? 6,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'No se pudieron obtener clips HD de Pixabay.');
  }
  return (data.clips ?? []) as PixabayClip[];
}

export function downloadVpsJsonManifest(config: ProjectConfig, scenes: SceneItem[]) {
  const brand = BRAND_PROFILES[config.brandProfileId];
  const dimensions =
    config.aspectFormat === '9:16' ? { width: 720, height: 1280 } : { width: 1280, height: 720 };

  let cursor = 0;
  const timelineScenes = scenes.map((scene) => {
    const startSec = Number(cursor.toFixed(2));
    const endSec = Number((cursor + scene.durationSeconds).toFixed(2));
    cursor = endSec;
    const selectedClip = scene.pixabayClips.find((c) => c.id === scene.selectedPixabayClipId);
    const builtIn = getBuiltInVisualById(scene.builtInVisualId);

    return {
      sceneNumber: scene.sceneNumber,
      startTimeSec: startSec,
      endTimeSec: endSec,
      durationSec: Number(scene.durationSeconds.toFixed(2)),
      badge: scene.badge,
      onScreenTitle: scene.onScreenTitle,
      narration: scene.narration,
      visualQuery: scene.visualQuery,
      mediaSource: selectedClip
        ? {
            provider: 'pixabay',
            pixabayVideoId: selectedClip.id,
            mp4Url: selectedClip.videoUrl,
            photographer: selectedClip.photographer,
            pixabayPageUrl: selectedClip.pixabayUrl,
          }
        : {
            provider: 'integrated-broll',
            assetId: builtIn.id,
            assetLabel: builtIn.label,
            motionEffect: 'ken-burns',
          },
      hasGeneratedAudio: scene.audioStatus === 'ready',
      audioFormat: scene.audioStatus === 'ready' ? 'pcm_s16le_24000hz_mono' : null,
    };
  });

  const payload = {
    schemaVersion: '1.0',
    generator: 'IDA Video Studio',
    exportedAt: new Date().toISOString(),
    renderProfile: {
      aspectRatio: config.aspectFormat,
      width: dimensions.width,
      height: dimensions.height,
      fps: 30,
      showSubtitles: config.showSubtitles,
      totalDurationSec: Number(cursor.toFixed(2)),
    },
    branding: {
      profileId: brand.id,
      institution: brand.institution.toUpperCase(),
      label: brand.label,
      shortCode: brand.shortCode,
      subtitle: brand.subtitle,
      accentColor: brand.accentColor,
      hasCustomLogoPng: Boolean(config.customLogoDataUrl),
    },
    course: {
      name: config.courseName,
      description: config.description,
      targetDurationSec: config.targetDuration,
      cta: config.cta,
    },
    audio: {
      ttsModel: 'gemini-2.5-flash-preview-tts',
      voiceName: config.voiceId,
      language: 'es-CL',
      backgroundMusicPreset: config.musicPreset,
      backgroundMusicVolume: Number(config.musicVolume.toFixed(2)),
    },
    scenes: timelineScenes,
  };

  const slug =
    config.courseName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'video-institucional';

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}-vps-manifest.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
