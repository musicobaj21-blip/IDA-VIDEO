import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Captions,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BUILT_IN_VISUALS, getBuiltInVisualById } from '../data/presets';
import { AmbientMusicSynth, computeSceneDuration } from '../lib/audioEngine';
import { renderVideoFrame } from '../lib/canvasRenderer';
import type { ProjectConfig, SceneItem } from '../types/studio';

export interface VideoCanvasStageHandle {
  seekToScene: (sceneIndex: number) => void;
  exportWebmVideo: () => Promise<void>;
  stopPlayback: () => void;
}

interface VideoCanvasStageProps {
  config: ProjectConfig;
  scenes: SceneItem[];
  activeSceneIndex: number;
  onActiveSceneChange: (index: number) => void;
  onToggleSubtitles: () => void;
  audioContextRef: React.MutableRefObject<AudioContext | null>;
  isExporting: boolean;
  exportProgress: number;
  onExportStateChange: (exporting: boolean, progress: number) => void;
  onError: (message: string) => void;
}

interface TimelineSegment {
  index: number;
  scene: SceneItem;
  start: number;
  end: number;
  duration: number;
}

interface PersistentAudioGraph {
  ctx: AudioContext;
  voiceBus: GainNode;
  voiceCompressor: DynamicsCompressorNode;
  musicBus: GainNode;
  masterGain: GainNode;
  musicSynth: AmbientMusicSynth;
}

function buildTimelineSegments(sceneList: SceneItem[]): {
  segments: TimelineSegment[];
  totalDuration: number;
} {
  const segments: TimelineSegment[] = [];
  let acc = 0;
  for (let i = 0; i < sceneList.length; i++) {
    const scene = sceneList[i];
    const duration = scene.audioBuffer
      ? Math.max(scene.durationSeconds, computeSceneDuration(scene.audioBuffer))
      : Math.max(scene.durationSeconds, 4.0);
    const start = acc;
    const end = acc + duration;
    segments.push({ index: i, scene, start, end, duration });
    acc = end;
  }
  return { segments, totalDuration: acc };
}

function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const VideoCanvasStage = forwardRef<VideoCanvasStageHandle, VideoCanvasStageProps>(
  function VideoCanvasStage(
    {
      config,
      scenes,
      activeSceneIndex,
      onActiveSceneChange,
      onToggleSubtitles,
      audioContextRef,
      isExporting,
      exportProgress,
      onExportStateChange,
      onError,
    },
    ref
  ) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [mutedPreview, setMutedPreview] = useState(false);

    // Media asset caches
    const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
    const videoCacheRef = useRef<Map<string, HTMLVideoElement>>(new Map());
    const logoSourceRef = useRef<HTMLImageElement | HTMLCanvasElement | null>(null);

    // Sample-Accurate DAW Master Clock & Playback Refs (never driven by React state)
    const isPlayingRef = useRef(false);
    const isExportingRef = useRef(false);
    const playheadRef = useRef(0);
    const seekOffsetRef = useRef(0);
    const ctxStartTimeRef = useRef(0);
    const playbackSegmentsRef = useRef<TimelineSegment[]>([]);
    const playbackTotalDurationRef = useRef(0);
    const rafRef = useRef<number | null>(null);

    // Persistent DAW Audio Graph + Scheduled Active Sources (stopped ONLY on Pause/Restart/End)
    const audioGraphRef = useRef<PersistentAudioGraph | null>(null);
    const activeVoiceSourcesRef = useRef<AudioBufferSourceNode[]>([]);
    const recordingDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);

    // Keep latest props in refs for smooth 30fps loop without recreating closures
    const configRef = useRef(config);
    configRef.current = config;
    const scenesRef = useRef(scenes);
    scenesRef.current = scenes;
    const activeSceneIndexRef = useRef(activeSceneIndex);
    activeSceneIndexRef.current = activeSceneIndex;
    const mutedPreviewRef = useRef(mutedPreview);
    mutedPreviewRef.current = mutedPreview;

    const { segments: timelineSegments, totalDuration } = useMemo(
      () => buildTimelineSegments(scenes),
      [scenes]
    );

    const sceneStarts = useMemo(
      () => timelineSegments.map((seg) => seg.start),
      [timelineSegments]
    );

    const dimensions = useMemo(
      () =>
        config.aspectFormat === '9:16'
          ? { width: 720, height: 1280 }
          : { width: 1280, height: 720 },
      [config.aspectFormat]
    );

    // Single persistent AudioContext instance (never closed; resumed on Play/Export)
    const getOrCreateAudioContext = useCallback(async () => {
      if (!audioContextRef.current) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioContextRef.current = new AudioCtx();
      }
      if (audioContextRef.current.state === 'suspended') {
        await audioContextRef.current.resume();
      }
      return audioContextRef.current;
    }, [audioContextRef]);

    // Persistent DAW bus graph:
    // voiceBus -> DynamicsCompressorNode -> masterGain -> ctx.destination (+ recordingDest when exporting)
    // musicBus -> masterGain
    const ensureAudioGraph = useCallback((ctx: AudioContext): PersistentAudioGraph => {
      if (audioGraphRef.current && audioGraphRef.current.ctx === ctx) {
        return audioGraphRef.current;
      }

      const voiceBus = ctx.createGain();
      voiceBus.gain.value = 1;

      const voiceCompressor = ctx.createDynamicsCompressor();
      voiceCompressor.threshold.value = -20;
      voiceCompressor.knee.value = 12;
      voiceCompressor.ratio.value = 3;
      voiceCompressor.attack.value = 0.005;
      voiceCompressor.release.value = 0.15;

      const musicBus = ctx.createGain();
      musicBus.gain.value = 1;

      const masterGain = ctx.createGain();
      masterGain.gain.value = mutedPreviewRef.current && !isExportingRef.current ? 0 : 1;

      voiceBus.connect(voiceCompressor);
      voiceCompressor.connect(masterGain);
      musicBus.connect(masterGain);
      masterGain.connect(ctx.destination);

      const musicSynth = new AmbientMusicSynth(ctx, musicBus);

      const graph: PersistentAudioGraph = {
        ctx,
        voiceBus,
        voiceCompressor,
        musicBus,
        masterGain,
        musicSynth,
      };
      audioGraphRef.current = graph;
      return graph;
    }, []);

    const detachRecordingDestination = useCallback(() => {
      if (recordingDestRef.current && audioGraphRef.current) {
        try {
          audioGraphRef.current.masterGain.disconnect(recordingDestRef.current);
        } catch {
          // ignore already disconnected
        }
      }
      recordingDestRef.current = null;
    }, []);

    // Stop all pre-scheduled voice nodes & parallel music bus (called ONLY on Pause, Restart, Seek, Cancel, or End)
    const stopScheduledAudio = useCallback(() => {
      const nodes = activeVoiceSourcesRef.current;
      activeVoiceSourcesRef.current = [];
      for (const source of nodes) {
        try {
          source.stop();
          source.disconnect();
        } catch {
          // ignore already stopped/ended nodes
        }
      }
      if (audioGraphRef.current) {
        audioGraphRef.current.musicSynth.stop();
      }
    }, []);

    const pauseAllVideos = useCallback(() => {
      for (const vid of videoCacheRef.current.values()) {
        if (!vid.paused) vid.pause();
      }
    }, []);

    // Preload all built-in B-Roll images once
    useEffect(() => {
      for (const vis of BUILT_IN_VISUALS) {
        if (!imageCacheRef.current.has(vis.imageUrl)) {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.src = vis.imageUrl;
          imageCacheRef.current.set(vis.imageUrl, img);
        }
      }
    }, []);

    // Load custom institutional logo PNG & optionally strip near-white pixels (R>240, G>240, B>240)
    useEffect(() => {
      if (!config.customLogoDataUrl) {
        logoSourceRef.current = null;
        return;
      }
      let cancelled = false;
      const img = new Image();
      img.onload = () => {
        if (cancelled) return;
        if (!config.logoRemoveWhiteBg) {
          logoSourceRef.current = img;
          return;
        }
        try {
          const w = img.naturalWidth || img.width;
          const h = img.naturalHeight || img.height;
          if (!w || !h) {
            logoSourceRef.current = img;
            return;
          }
          const auxCanvas = document.createElement('canvas');
          auxCanvas.width = w;
          auxCanvas.height = h;
          const auxCtx = auxCanvas.getContext('2d');
          if (!auxCtx) {
            logoSourceRef.current = img;
            return;
          }
          auxCtx.drawImage(img, 0, 0, w, h);
          const imageData = auxCtx.getImageData(0, 0, w, h);
          const data = imageData.data;
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            if (r > 240 && g > 240 && b > 240) {
              data[i + 3] = 0;
            }
          }
          auxCtx.putImageData(imageData, 0, 0);
          logoSourceRef.current = auxCanvas;
        } catch {
          logoSourceRef.current = img;
        }
      };
      img.src = config.customLogoDataUrl;
      return () => {
        cancelled = true;
      };
    }, [config.customLogoDataUrl, config.logoRemoveWhiteBg]);

    // Preload selected Pixabay HD videos & user-uploaded custom scene media
    useEffect(() => {
      const neededVideoUrls = new Set<string>();
      for (const s of scenes) {
        if (s.customMediaUrl) {
          if (s.customMediaType === 'video') {
            neededVideoUrls.add(s.customMediaUrl);
            if (!videoCacheRef.current.has(s.customMediaUrl)) {
              const vid = document.createElement('video');
              vid.crossOrigin = 'anonymous';
              vid.muted = true;
              vid.loop = true;
              vid.playsInline = true;
              vid.preload = 'auto';
              vid.addEventListener(
                'loadeddata',
                () => {
                  if (!isPlayingRef.current && vid.duration > 0.2) {
                    try {
                      vid.currentTime = 0.1;
                    } catch {
                      // ignore
                    }
                  }
                },
                { once: true }
              );
              vid.src = s.customMediaUrl;
              vid.load();
              videoCacheRef.current.set(s.customMediaUrl, vid);
            }
          } else if (s.customMediaType === 'image') {
            if (!imageCacheRef.current.has(s.customMediaUrl)) {
              const img = new Image();
              img.src = s.customMediaUrl;
              imageCacheRef.current.set(s.customMediaUrl, img);
            }
          }
          continue;
        }

        const clip = s.pixabayClips.find((c) => c.id === s.selectedPixabayClipId);
        if (clip) {
          neededVideoUrls.add(clip.proxiedVideoUrl);
          if (!videoCacheRef.current.has(clip.proxiedVideoUrl)) {
            const vid = document.createElement('video');
            vid.crossOrigin = 'anonymous';
            vid.muted = true;
            vid.loop = true;
            vid.playsInline = true;
            vid.preload = 'auto';
            let triedDirectFallback = false;
            vid.onerror = () => {
              if (!triedDirectFallback && clip.videoUrl) {
                triedDirectFallback = true;
                vid.src = clip.videoUrl;
                vid.load();
              }
            };
            vid.addEventListener(
              'loadeddata',
              () => {
                if (!isPlayingRef.current && vid.duration > 0.2) {
                  try {
                    vid.currentTime = 0.1;
                  } catch {
                    // ignore seek while buffering
                  }
                }
              },
              { once: true }
            );
            vid.src = clip.proxiedVideoUrl;
            vid.load();
            videoCacheRef.current.set(clip.proxiedVideoUrl, vid);
          }
        }
      }

      // Pause videos no longer referenced
      for (const [url, vid] of videoCacheRef.current.entries()) {
        if (!neededVideoUrls.has(url)) {
          vid.pause();
        }
      }
    }, [scenes]);

    const getVideoUrlForScene = useCallback((scene: SceneItem): string | null => {
      if (scene.customMediaUrl && scene.customMediaType === 'video') {
        return scene.customMediaUrl;
      }
      const clip = scene.pixabayClips.find((c) => c.id === scene.selectedPixabayClipId);
      return clip ? clip.proxiedVideoUrl : null;
    }, []);

    const getMediaSourceForScene = useCallback(
      (scene: SceneItem): HTMLVideoElement | HTMLImageElement | null => {
        if (scene.customMediaUrl) {
          if (scene.customMediaType === 'video') {
            const vid = videoCacheRef.current.get(scene.customMediaUrl);
            if (vid && vid.readyState >= 2) return vid;
          } else if (scene.customMediaType === 'image') {
            const img = imageCacheRef.current.get(scene.customMediaUrl);
            if (img) return img;
          }
        }
        const clip = scene.pixabayClips.find((c) => c.id === scene.selectedPixabayClipId);
        if (clip) {
          const vid = videoCacheRef.current.get(clip.proxiedVideoUrl);
          if (vid && vid.readyState >= 2) {
            return vid;
          }
        }
        const builtIn = getBuiltInVisualById(scene.builtInVisualId);
        return imageCacheRef.current.get(builtIn.imageUrl) || null;
      },
      []
    );

    // Resolve which [sceneStart[i], sceneEnd[i]) range a given elapsed timestamp falls into
    const resolveSegmentAtTime = useCallback(
      (timeSec: number, segmentsOverride?: TimelineSegment[]) => {
        const segments =
          segmentsOverride && segmentsOverride.length > 0
            ? segmentsOverride
            : buildTimelineSegments(scenesRef.current).segments;

        if (segments.length === 0) {
          return { index: 0, sceneElapsed: 0, segment: null as TimelineSegment | null, segments };
        }

        for (let i = 0; i < segments.length; i++) {
          const seg = segments[i];
          if (timeSec < seg.end || i === segments.length - 1) {
            return {
              index: i,
              sceneElapsed: Math.max(0, Math.min(seg.duration, timeSec - seg.start)),
              segment: seg,
              segments,
            };
          }
        }

        const last = segments[segments.length - 1];
        return { index: last.index, sceneElapsed: last.duration, segment: last, segments };
      },
      []
    );

    // Manage muted B-Roll <video> elements smoothly across crossfades & pre-roll (never touches Web Audio)
    const syncVideoElements = useCallback(
      (
        segments: TimelineSegment[],
        activeIdx: number,
        sceneElapsed: number,
        playing: boolean
      ) => {
        const latestScenes = scenesRef.current;
        const activeScene = latestScenes[activeIdx] || segments[activeIdx]?.scene;
        if (!activeScene) return;

        const activeUrl = getVideoUrlForScene(activeScene);
        const keepPlayingUrls = new Set<string>();

        if (playing) {
          if (activeUrl) keepPlayingUrls.add(activeUrl);

          // Keep previous scene video playing during the 0.35s visual crossfade
          if (activeIdx > 0 && sceneElapsed < 0.45) {
            const prevScene = latestScenes[activeIdx - 1] || segments[activeIdx - 1]?.scene;
            const prevUrl = prevScene ? getVideoUrlForScene(prevScene) : null;
            if (prevUrl) keepPlayingUrls.add(prevUrl);
          }

          // Pre-roll upcoming scene video 0.6s before boundary so cut is instant & stutter-free
          const activeSeg = segments[activeIdx];
          if (
            activeSeg &&
            activeIdx + 1 < segments.length &&
            activeSeg.duration - sceneElapsed < 0.65
          ) {
            const nextScene = latestScenes[activeIdx + 1] || segments[activeIdx + 1]?.scene;
            const nextUrl = nextScene ? getVideoUrlForScene(nextScene) : null;
            if (nextUrl) keepPlayingUrls.add(nextUrl);
          }
        }

        for (const [url, vid] of videoCacheRef.current.entries()) {
          if (playing) {
            if (keepPlayingUrls.has(url)) {
              if (vid.paused) {
                vid.play().catch(() => {});
              }
            } else if (!vid.paused) {
              vid.pause();
            }
          } else {
            if (!vid.paused) vid.pause();
            if (activeUrl && url === activeUrl && vid.readyState >= 1 && vid.duration) {
              const targetT = sceneElapsed % vid.duration;
              if (Math.abs(vid.currentTime - targetT) > 0.25) {
                try {
                  vid.currentTime = targetT;
                } catch {
                  // ignore seek while loading
                }
              }
            }
          }
        }
      },
      [getVideoUrlForScene]
    );

    // Draw a single frame at the exact timestamp with smooth 0.35s crossfade between clips
    const drawFrameAt = useCallback(
      (timeSec: number, segmentsOverride?: TimelineSegment[], totalOverride?: number) => {
        const canvas = canvasRef.current;
        const latestScenes = scenesRef.current;
        if (!canvas || latestScenes.length === 0) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const { index, sceneElapsed, segment, segments } = resolveSegmentAtTime(
          timeSec,
          segmentsOverride
        );
        const scene = latestScenes[index] || segment?.scene;
        if (!scene || !segment) return;

        const total =
          totalOverride ??
          (segments.length > 0 ? segments[segments.length - 1].end : segment.duration);

        const mediaSource = getMediaSourceForScene(scene);
        const prevScene = index > 0 ? latestScenes[index - 1] || segments[index - 1]?.scene : null;
        const prevMediaSource =
          prevScene && sceneElapsed < 0.35 ? getMediaSourceForScene(prevScene) : null;

        renderVideoFrame({
          ctx,
          width: canvas.width,
          height: canvas.height,
          aspectFormat: configRef.current.aspectFormat,
          scene,
          sceneElapsed,
          sceneDuration: segment.duration,
          totalElapsed: timeSec,
          totalDuration: total,
          brandProfileId: configRef.current.brandProfileId,
          showSubtitles: configRef.current.showSubtitles,
          mediaSource,
          prevMediaSource,
          prevKenBurnsVariant: prevScene?.kenBurnsVariant,
          logoSource: logoSourceRef.current,
          logoPosition: configRef.current.logoPosition,
          logoWidth: configRef.current.logoWidth,
          logoOpacity: configRef.current.logoOpacity,
          logoNoBackground: configRef.current.logoNoBackground,
        });
      },
      [getMediaSourceForScene, resolveSegmentAtTime]
    );

    // Live music volume adjustment (smooth gain ramp only — never restarts music or voices)
    useEffect(() => {
      if (audioGraphRef.current) {
        audioGraphRef.current.musicSynth.setVolume(config.musicVolume);
      }
    }, [config.musicVolume]);

    // Live preview mute toggle (smooth masterGain ramp — unmuted automatically during export)
    useEffect(() => {
      const graph = audioGraphRef.current;
      if (graph) {
        const targetGain = mutedPreview && !isExporting ? 0 : 1;
        graph.masterGain.gain.setTargetAtTime(targetGain, graph.ctx.currentTime, 0.04);
      }
    }, [mutedPreview, isExporting]);

    // Live music preset switch while previewing (updates ONLY musicBus without touching voiceBus)
    useEffect(() => {
      const graph = audioGraphRef.current;
      if (isPlayingRef.current && !isExportingRef.current && graph) {
        const currentElapsed = Math.max(
          seekOffsetRef.current,
          seekOffsetRef.current + (graph.ctx.currentTime - ctxStartTimeRef.current)
        );
        graph.musicSynth.start(
          config.musicPreset,
          configRef.current.musicVolume,
          graph.ctx.currentTime + 0.02,
          currentElapsed,
          playbackTotalDurationRef.current
        );
      }
    }, [config.musicPreset]);

    // Master Video Render Loop synchronized EXCLUSIVELY to audioCtx.currentTime hardware clock
    useEffect(() => {
      let active = true;
      const FRAME_INTERVAL = 1000 / 30;
      let lastDrawTime = 0;

      const tick = (now: number) => {
        if (!active) return;

        if (isPlayingRef.current) {
          const audioCtx = audioContextRef.current;
          const total = playbackTotalDurationRef.current;
          const segments = playbackSegmentsRef.current;

          // Master clock: exclusively read from hardware AudioContext clock
          const elapsed = audioCtx
            ? Math.max(
                seekOffsetRef.current,
                seekOffsetRef.current + (audioCtx.currentTime - ctxStartTimeRef.current)
              )
            : playheadRef.current;

          if (elapsed >= total) {
            playheadRef.current = total;
            setCurrentTime(total);
            drawFrameAt(total, segments, total);

            // End of full video playback or export
            isPlayingRef.current = false;
            setIsPlaying(false);
            stopScheduledAudio();
            pauseAllVideos();

            if (isExportingRef.current && mediaRecorderRef.current) {
              onExportStateChange(true, 100);
              const recorder = mediaRecorderRef.current;
              window.setTimeout(() => {
                if (recorder.state !== 'inactive') {
                  recorder.stop();
                }
              }, 180);
            }
          } else {
            playheadRef.current = elapsed;
            const { index, sceneElapsed } = resolveSegmentAtTime(elapsed, segments);

            // Update React visual indicator ONLY when scene index changes (never controls audio)
            if (index !== activeSceneIndexRef.current) {
              activeSceneIndexRef.current = index;
              onActiveSceneChange(index);
            }

            syncVideoElements(segments, index, sceneElapsed, true);

            if (now - lastDrawTime >= FRAME_INTERVAL * 0.85) {
              lastDrawTime = now;
              drawFrameAt(elapsed, segments, total);
              setCurrentTime(elapsed);
              if (isExportingRef.current && total > 0) {
                onExportStateChange(true, Math.min(99, (elapsed / total) * 100));
              }
            }
          }
        } else {
          // Idle refresh (~10fps) so live text/logo/brand edits reflect immediately while paused
          if (now - lastDrawTime >= 100) {
            lastDrawTime = now;
            drawFrameAt(playheadRef.current);
          }
        }

        rafRef.current = window.requestAnimationFrame(tick);
      };

      rafRef.current = window.requestAnimationFrame(tick);
      return () => {
        active = false;
        if (rafRef.current !== null) {
          window.cancelAnimationFrame(rafRef.current);
        }
      };
    }, [
      audioContextRef,
      drawFrameAt,
      onActiveSceneChange,
      onExportStateChange,
      pauseAllVideos,
      resolveSegmentAtTime,
      stopScheduledAudio,
      syncVideoElements,
    ]);

    // Cleanup scheduled playback nodes on unmount (never closes persistent AudioContext)
    useEffect(() => {
      return () => {
        isPlayingRef.current = false;
        stopScheduledAudio();
        detachRecordingDestination();
        pauseAllVideos();
      };
    }, [detachRecordingDestination, pauseAllVideos, stopScheduledAudio]);

    const stopPlayback = useCallback(() => {
      isPlayingRef.current = false;
      setIsPlaying(false);
      stopScheduledAudio();
      pauseAllVideos();
    }, [pauseAllVideos, stopScheduledAudio]);

    // Sample-accurate DAW pre-scheduler: schedules ALL pending scene voices & uninterrupted musicBus ONCE
    const startPlaybackFrom = useCallback(
      async (startSec: number, recordingAudioDest?: MediaStreamAudioDestinationNode) => {
        const currentScenes = scenesRef.current;
        if (currentScenes.length === 0) return;

        const ctx = await getOrCreateAudioContext();
        const graph = ensureAudioGraph(ctx);

        // Cleanly stop any prior scheduled sources before creating the new timeline pass
        stopScheduledAudio();
        detachRecordingDestination();

        if (recordingAudioDest) {
          graph.masterGain.connect(recordingAudioDest);
          recordingDestRef.current = recordingAudioDest;
          graph.masterGain.gain.cancelScheduledValues(ctx.currentTime);
          graph.masterGain.gain.setValueAtTime(1, ctx.currentTime);
        } else {
          const targetGain = mutedPreviewRef.current ? 0 : 1;
          graph.masterGain.gain.cancelScheduledValues(ctx.currentTime);
          graph.masterGain.gain.setValueAtTime(targetGain, ctx.currentTime);
        }

        // a) Compute exact accumulated [sceneStart[i], sceneEnd[i]) timeline
        const { segments, totalDuration: computedTotal } = buildTimelineSegments(currentScenes);
        if (computedTotal <= 0) return;

        const seekOffset = Math.max(0, Math.min(Math.max(0, computedTotal - 0.05), startSec));

        // Hardware clock anchor with 50ms lookahead so every voice & music node locks sample-accurately
        const LOOKAHEAD_SEC = 0.05;
        const ctxStartTime = ctx.currentTime + LOOKAHEAD_SEC;

        ctxStartTimeRef.current = ctxStartTime;
        seekOffsetRef.current = seekOffset;
        playbackSegmentsRef.current = segments;
        playbackTotalDurationRef.current = computedTotal;

        // b) Pre-schedule ALL pending scene AudioBufferSourceNodes once onto voiceBus -> Compressor -> masterGain
        const scheduledSources: AudioBufferSourceNode[] = [];
        for (const seg of segments) {
          const buf = seg.scene.audioBuffer;
          if (!buf) continue;
          if (seg.end <= seekOffset) continue;

          const delay = Math.max(0, seg.start - seekOffset);
          const bufferOffset = Math.max(0, seekOffset - seg.start);
          if (bufferOffset >= buf.duration - 0.01) continue;

          const source = ctx.createBufferSource();
          source.buffer = buf;
          source.connect(graph.voiceBus);
          source.start(ctxStartTime + delay, bufferOffset);
          scheduledSources.push(source);
        }
        // c) Keep references ONLY to stop cleanly on Pause, Restart, Seek, or End
        activeVoiceSourcesRef.current = scheduledSources;

        // Start parallel uninterrupted musicBus from seekOffset to computedTotal (1.0s fade-in, 1.5s fade-out)
        graph.musicSynth.start(
          configRef.current.musicPreset,
          configRef.current.musicVolume,
          ctxStartTime,
          seekOffset,
          computedTotal
        );

        playheadRef.current = seekOffset;
        setCurrentTime(seekOffset);

        const { index, sceneElapsed } = resolveSegmentAtTime(seekOffset, segments);
        activeSceneIndexRef.current = index;
        onActiveSceneChange(index);
        syncVideoElements(segments, index, sceneElapsed, true);
        drawFrameAt(seekOffset, segments, computedTotal);

        isPlayingRef.current = true;
        setIsPlaying(true);
      },
      [
        detachRecordingDestination,
        drawFrameAt,
        ensureAudioGraph,
        getOrCreateAudioContext,
        onActiveSceneChange,
        resolveSegmentAtTime,
        stopScheduledAudio,
        syncVideoElements,
      ]
    );

    const handleTogglePlay = async () => {
      if (isExporting) return;
      if (isPlaying) {
        stopPlayback();
      } else {
        const restartFrom = playheadRef.current >= totalDuration - 0.15 ? 0 : playheadRef.current;
        await startPlaybackFrom(restartFrom);
      }
    };

    const handleRestart = async () => {
      if (isExporting) return;
      playheadRef.current = 0;
      setCurrentTime(0);
      activeSceneIndexRef.current = 0;
      onActiveSceneChange(0);
      drawFrameAt(0);
      if (isPlayingRef.current) {
        await startPlaybackFrom(0);
      }
    };

    const handleScrub = (e: React.MouseEvent<HTMLDivElement>) => {
      if (isExporting || totalDuration <= 0) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      const targetSec = ratio * totalDuration;
      playheadRef.current = targetSec;
      setCurrentTime(targetSec);
      const { index, sceneElapsed, segments } = resolveSegmentAtTime(targetSec);
      activeSceneIndexRef.current = index;
      onActiveSceneChange(index);
      syncVideoElements(segments, index, sceneElapsed, isPlayingRef.current);
      drawFrameAt(targetSec, segments, totalDuration);
      if (isPlayingRef.current) {
        startPlaybackFrom(targetSec).catch(() => {});
      }
    };

    const seekToScene = useCallback(
      (sceneIndex: number) => {
        if (isExporting) return;
        const { segments, totalDuration: computedTotal } = buildTimelineSegments(scenesRef.current);
        const startSec = segments[sceneIndex]?.start ?? 0;
        playheadRef.current = startSec;
        setCurrentTime(startSec);
        activeSceneIndexRef.current = sceneIndex;
        onActiveSceneChange(sceneIndex);
        syncVideoElements(segments, sceneIndex, 0, isPlayingRef.current);
        drawFrameAt(startSec, segments, computedTotal);
        if (isPlayingRef.current) {
          startPlaybackFrom(startSec).catch(() => {});
        }
      },
      [drawFrameAt, isExporting, onActiveSceneChange, startPlaybackFrom, syncVideoElements]
    );

    const cancelExport = () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.ondataavailable = null;
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      }
      mediaRecorderRef.current = null;
      isExportingRef.current = false;
      stopPlayback();
      detachRecordingDestination();
      onExportStateChange(false, 0);
    };

    const exportWebmVideo = useCallback(async () => {
      const canvas = canvasRef.current;
      if (!canvas || scenesRef.current.length === 0) return;
      if (typeof MediaRecorder === 'undefined') {
        onError('Tu navegador no soporta MediaRecorder para grabar video .webm.');
        return;
      }

      try {
        stopPlayback();
        isExportingRef.current = true;
        onExportStateChange(true, 1);

        const ctx = await getOrCreateAudioContext();
        const audioDest = ctx.createMediaStreamDestination();

        // Draw frame 0 cleanly before starting stream capture
        playheadRef.current = 0;
        drawFrameAt(0);

        const canvasStream = canvas.captureStream(30);
        const combinedTracks: MediaStreamTrack[] = [
          ...canvasStream.getVideoTracks(),
          ...audioDest.stream.getAudioTracks(),
        ];
        const combinedStream = new MediaStream(combinedTracks);

        const preferredMimeTypes = [
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm',
        ];
        const mimeType =
          preferredMimeTypes.find((type) => MediaRecorder.isTypeSupported(type)) || 'video/webm';

        const chunks: Blob[] = [];
        const recorder = new MediaRecorder(combinedStream, {
          mimeType,
          videoBitsPerSecond: 4_500_000,
          audioBitsPerSecond: 128_000,
        });
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            chunks.push(ev.data);
          }
        };

        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: mimeType });
          if (blob.size > 0) {
            const slug =
              configRef.current.courseName
                .toLowerCase()
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '') || 'ida-video-institucional';
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${slug}-${configRef.current.aspectFormat.replace(':', 'x')}.webm`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
          }
          combinedTracks.forEach((t) => t.stop());
          mediaRecorderRef.current = null;
          isExportingRef.current = false;
          detachRecordingDestination();
          onExportStateChange(false, 0);
        };

        recorder.onerror = () => {
          isExportingRef.current = false;
          stopPlayback();
          detachRecordingDestination();
          onExportStateChange(false, 0);
          onError('Ocurrió un error durante la codificación del archivo .webm.');
        };

        recorder.start(250);
        await startPlaybackFrom(0, audioDest);
      } catch (err: unknown) {
        isExportingRef.current = false;
        stopPlayback();
        detachRecordingDestination();
        onExportStateChange(false, 0);
        onError(
          err instanceof Error
            ? err.message
            : 'No se pudo iniciar la grabación del video .webm.'
        );
      }
    }, [
      detachRecordingDestination,
      drawFrameAt,
      getOrCreateAudioContext,
      onError,
      onExportStateChange,
      startPlaybackFrom,
      stopPlayback,
    ]);

    useImperativeHandle(
      ref,
      () => ({
        seekToScene,
        exportWebmVideo,
        stopPlayback,
      }),
      [seekToScene, exportWebmVideo, stopPlayback]
    );

    const progressPct = totalDuration > 0 ? Math.min(100, (currentTime / totalDuration) * 100) : 0;
    const isVertical = config.aspectFormat === '9:16';

    return (
      <main className="flex-1 min-w-0 bg-[#F8FAFC] flex flex-col items-center justify-between p-4 lg:p-6 overflow-hidden relative">
        {/* Top Stage Bar */}
        <div className="w-full max-w-4xl flex items-center justify-between gap-3 shrink-0 mb-3">
          <div className="flex items-center gap-2 text-xs text-[#64748B] min-w-0">
            <span className="font-semibold text-[#0F172A] truncate">
              {config.courseName || 'Proyecto sin título'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums shrink-0">
              {dimensions.width}×{dimensions.height} · 30 FPS
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleSubtitles}
            disabled={isExporting}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
              config.showSubtitles
                ? 'bg-[#FFF7ED] border-[#FED7AA] text-[#EA580C]'
                : 'bg-[#FFFFFF] border-[#E2E8F0] text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            <Captions className="w-3.5 h-3.5" />
            <span>Subtítulos {config.showSubtitles ? 'Activos' : 'Ocultos'}</span>
          </button>
        </div>

        {/* Recording Progress Banner */}
        {isExporting && (
          <div className="w-full max-w-2xl mb-3 bg-[#FFFFFF] border border-[#FED7AA] rounded-xl px-4 py-3 shadow-xs shrink-0">
            <div className="flex items-center justify-between gap-3 mb-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                <Loader2 className="w-4 h-4 text-[#EA580C] animate-spin" />
                <span>Grabando video institucional (.webm) en tiempo real...</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs font-mono tabular-nums font-bold text-[#EA580C]">
                  {Math.round(exportProgress)}%
                </span>
                <button
                  type="button"
                  onClick={cancelExport}
                  className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                >
                  <Square className="w-3 h-3 fill-current" />
                  Cancelar
                </button>
              </div>
            </div>
            <div className="w-full h-1.5 bg-[#FFF7ED] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#EA580C] transition-all duration-150"
                style={{ width: `${exportProgress}%` }}
              />
            </div>
          </div>
        )}

        {/* Responsive Real-Time Canvas Viewport */}
        <div className="flex-1 w-full flex items-center justify-center min-h-0 py-1">
          <div
            className={`relative bg-[#0F172A] rounded-xl overflow-hidden border border-[#E2E8F0] shadow-[0_14px_40px_-14px_rgba(15,23,42,0.22)] ${
              isVertical
                ? 'h-full max-h-[640px] aspect-[9/16]'
                : 'w-full max-w-[860px] aspect-[16/9]'
            }`}
          >
            <canvas
              ref={canvasRef}
              width={dimensions.width}
              height={dimensions.height}
              className="w-full h-full block object-contain"
            />
          </div>
        </div>

        {/* Bottom Playback Controls + Timeline Scrubber */}
        <div className="w-full max-w-4xl bg-[#FFFFFF] border border-[#E2E8F0] rounded-xl px-4 py-3 mt-3 shrink-0 space-y-2.5">
          {/* Interactive Scene Progress Bar */}
          <div
            onClick={handleScrub}
            role="slider"
            aria-label="Progreso de reproducción del video"
            aria-valuemin={0}
            aria-valuemax={Math.round(totalDuration)}
            aria-valuenow={Math.round(currentTime)}
            tabIndex={0}
            className="relative h-2.5 bg-[#F1F5F9] rounded-full overflow-hidden cursor-pointer group"
          >
            <div
              className="h-full bg-[#EA580C] rounded-full transition-[width] duration-75"
              style={{ width: `${progressPct}%` }}
            />
            {/* Scene Boundary Markers */}
            {totalDuration > 0 &&
              sceneStarts.slice(1).map((startSec, i) => (
                <div
                  key={i}
                  className="absolute top-0 bottom-0 w-[2px] bg-[#FFFFFF]"
                  style={{ left: `${(startSec / totalDuration) * 100}%` }}
                />
              ))}
          </div>

          {/* Transport Buttons & Timecode */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTogglePlay}
                disabled={isExporting || scenes.length === 0}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#EA580C] hover:bg-[#F97316] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                {isPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5 fill-current" />
                    <span>Pausar</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Reproducir</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleRestart}
                disabled={isExporting || scenes.length === 0}
                title="Reiniciar desde 00:00"
                className="p-2 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] transition-colors cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setMutedPreview((m) => !m)}
                disabled={isExporting}
                title={mutedPreview ? 'Activar sonido de vista previa' : 'Silenciar vista previa'}
                className="p-2 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] transition-colors cursor-pointer disabled:opacity-50"
              >
                {mutedPreview ? (
                  <VolumeX className="w-3.5 h-3.5 text-[#DC2626]" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <div className="flex items-center gap-3 text-xs">
              <span className="hidden sm:inline text-[#64748B]">
                Escena{' '}
                <strong className="text-[#0F172A] font-mono tabular-nums">
                  {scenes.length > 0 ? activeSceneIndex + 1 : 0}/{scenes.length}
                </strong>
              </span>
              <span className="font-mono tabular-nums font-semibold text-[#0F172A] bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1 rounded-md">
                {formatTimecode(currentTime)} / {formatTimecode(totalDuration)}
              </span>
            </div>
          </div>
        </div>
      </main>
    );
  }
);
