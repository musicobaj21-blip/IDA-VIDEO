import { useRef } from 'react';
import {
  AlertCircle,
  Check,
  Film,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  BUILT_IN_VISUALS,
  PIXABAY_QUICK_CHIPS,
  getBuiltInVisualById,
  type PixabayQuickChip,
} from '../data/presets';
import type { SceneItem } from '../types/studio';

interface SceneTimelinePanelProps {
  scenes: SceneItem[];
  activeSceneIndex: number;
  hasPixabayKey: boolean;
  isGeneratingAll: boolean;
  isExporting: boolean;
  onSelectScene: (index: number) => void;
  onUpdateScene: (sceneId: string, patch: Partial<SceneItem>) => void;
  onRegenerateSceneTts: (sceneId: string) => void;
  onSearchScenePixabay: (
    sceneId: string,
    overrideQuery?: string,
    overrideFallbacks?: string[]
  ) => void;
  onUploadSceneMedia: (sceneId: string, file: File) => void;
  onClearSceneMedia: (sceneId: string) => void;
  onRegenerateAllVoices: () => void;
}

export function SceneTimelinePanel({
  scenes,
  activeSceneIndex,
  hasPixabayKey,
  isGeneratingAll,
  isExporting,
  onSelectScene,
  onUpdateScene,
  onRegenerateSceneTts,
  onSearchScenePixabay,
  onUploadSceneMedia,
  onClearSceneMedia,
  onRegenerateAllVoices,
}: SceneTimelinePanelProps) {
  const uploadInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const totalSeconds = scenes.reduce((sum, s) => sum + s.durationSeconds, 0);
  const readyVoicesCount = scenes.filter((s) => s.audioStatus === 'ready').length;

  const handleChipClick = (sceneId: string, chip: PixabayQuickChip) => {
    onUpdateScene(sceneId, {
      visualQuery: chip.query,
      fallbackQueries: chip.fallbackQueries,
      customMediaUrl: undefined,
      customMediaType: undefined,
      customMediaName: undefined,
    });
    onSearchScenePixabay(sceneId, chip.query, chip.fallbackQueries);
  };

  return (
    <aside className="w-full xl:w-[376px] shrink-0 bg-[#FFFFFF] border-t xl:border-t-0 xl:border-l border-[#E2E8F0] flex flex-col xl:h-full overflow-hidden">
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <h2 className="text-xs font-semibold text-[#0F172A]">
            Línea de tiempo editable
          </h2>
          <div className="flex items-center gap-1.5 text-[11px] text-[#64748B] mt-0.5 font-mono tabular-nums">
            <span>{scenes.length} escenas</span>
            <span aria-hidden="true">·</span>
            <span>{totalSeconds.toFixed(1)}s</span>
            <span aria-hidden="true">·</span>
            <span className="font-sans">
              {readyVoicesCount}/{scenes.length} voces
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onRegenerateAllVoices}
          disabled={isGeneratingAll || isExporting || scenes.length === 0}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] hover:bg-[#FFF7ED] hover:border-[#EA580C] hover:text-[#EA580C] text-[11px] font-medium text-[#475569] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
          title="Generar o actualizar locución neuronal para todas las escenas"
        >
          <Volume2 className="w-3.5 h-3.5" />
          <span>Generar voces</span>
        </button>
      </div>

      {/* Scrollable Scene Cards */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F8FAFC]/50">
        {scenes.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
            <Film className="w-8 h-8 text-[#CBD5E1] mb-3" />
            <p className="text-xs font-medium text-[#0F172A]">Sin escenas todavía</p>
            <p className="text-[11px] text-[#64748B] mt-1">
              Configura un curso a la izquierda y genera tu guion institucional con IA.
            </p>
          </div>
        ) : (
          scenes.map((scene, idx) => {
            const isActive = idx === activeSceneIndex;
            const builtIn = getBuiltInVisualById(scene.builtInVisualId);
            const selectedClip = scene.pixabayClips.find(
              (c) => c.id === scene.selectedPixabayClipId
            );
            const hasCustomMedia = Boolean(scene.customMediaUrl);

            return (
              <div
                key={scene.id}
                className={`rounded-xl border transition-colors bg-[#FFFFFF] ${
                  isActive ? 'border-[#EA580C] ring-2 ring-[#FFF7ED]' : 'border-[#E2E8F0]'
                }`}
              >
                {/* Card Header (click to seek) */}
                <div
                  onClick={() => onSelectScene(idx)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectScene(idx);
                    }
                  }}
                  className={`px-3.5 py-2.5 border-b flex items-center justify-between gap-2 cursor-pointer rounded-t-xl transition-colors ${
                    isActive
                      ? 'bg-[#FFF7ED]/70 border-[#FED7AA]'
                      : 'bg-[#FFFFFF] border-[#E2E8F0] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-md text-[11px] font-bold font-mono tabular-nums flex items-center justify-center shrink-0 ${
                        isActive
                          ? 'bg-[#EA580C] text-white'
                          : 'bg-[#F1F5F9] text-[#475569]'
                      }`}
                    >
                      0{scene.sceneNumber}
                    </span>
                    <span className="text-xs font-semibold text-[#0F172A] truncate">
                      Escena {scene.sceneNumber}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-[11px] shrink-0">
                    {scene.audioStatus === 'generating' && (
                      <span className="flex items-center gap-1 text-[#EA580C] font-medium">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        Voz...
                      </span>
                    )}
                    {scene.audioStatus === 'ready' && (
                      <span className="flex items-center gap-1 text-[#15803D] font-medium">
                        <Check className="w-3 h-3" />
                        Voz IA
                      </span>
                    )}
                    {scene.audioStatus === 'error' && (
                      <span
                        className="flex items-center gap-1 text-[#DC2626] font-medium"
                        title={scene.audioError}
                      >
                        <AlertCircle className="w-3 h-3" />
                        Error voz
                      </span>
                    )}
                    {scene.audioStatus === 'idle' && (
                      <span className="text-[#64748B]">Sin audio</span>
                    )}
                    <span className="text-[#CBD5E1]" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono tabular-nums font-medium text-[#475569]">
                      {scene.durationSeconds.toFixed(1)}s
                    </span>
                  </div>
                </div>

                {/* Editable Fields */}
                <div className="p-3.5 space-y-3">
                  {/* Badge + On-Screen Title */}
                  <div className="grid grid-cols-1 gap-2">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[#64748B]">
                        Cintillo superior (Badge)
                      </label>
                      <input
                        type="text"
                        value={scene.badge}
                        disabled={isExporting}
                        onChange={(e) => onUpdateScene(scene.id, { badge: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#0F172A] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg focus:outline-none focus:bg-[#FFFFFF] focus:border-[#EA580C]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[#64748B]">
                        Titular en pantalla (Lower-Third)
                      </label>
                      <input
                        type="text"
                        value={scene.onScreenTitle}
                        disabled={isExporting}
                        onChange={(e) =>
                          onUpdateScene(scene.id, { onScreenTitle: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-medium text-[#0F172A] bg-[#FFFFFF] border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#EA580C]"
                      />
                    </div>
                  </div>

                  {/* Narration + Individual TTS Regenerate */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-medium text-[#64748B]">
                        Locución neuronal y subtítulos
                      </label>
                      <button
                        type="button"
                        onClick={() => onRegenerateSceneTts(scene.id)}
                        disabled={
                          scene.audioStatus === 'generating' ||
                          isGeneratingAll ||
                          isExporting ||
                          !scene.narration.trim()
                        }
                        className="flex items-center gap-1 text-[11px] font-medium text-[#EA580C] hover:text-[#C2410C] transition-colors cursor-pointer disabled:opacity-45"
                      >
                        {scene.audioStatus === 'generating' ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3 h-3" />
                        )}
                        <span>Regenerar voz</span>
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      value={scene.narration}
                      disabled={isExporting}
                      onChange={(e) =>
                        onUpdateScene(scene.id, {
                          narration: e.target.value,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs text-[#0F172A] bg-[#FFFFFF] border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#EA580C] resize-none leading-relaxed"
                    />
                  </div>

                  {/* Visual B-Roll Query, Quick Therapy Chips, Custom Upload & Pixabay HD Switcher */}
                  <div className="space-y-2.5 pt-2 border-t border-[#F1F5F9]">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-medium text-[#64748B]">
                        Búsqueda visual Pixabay HD (inglés)
                      </label>
                      <span className="text-[10px] text-[#64748B]">
                        {hasCustomMedia
                          ? scene.customMediaType === 'video'
                            ? 'Video propio'
                            : 'Foto propia + Ken Burns'
                          : scene.pixabayLoading
                          ? 'Buscando HD...'
                          : selectedClip
                          ? 'Video MP4 Pixabay HD'
                          : 'Foto HD + Ken Burns'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={scene.visualQuery}
                        disabled={isExporting}
                        onChange={(e) =>
                          onUpdateScene(scene.id, { visualQuery: e.target.value })
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && hasPixabayKey && scene.visualQuery.trim()) {
                            e.preventDefault();
                            onSearchScenePixabay(scene.id);
                          }
                        }}
                        placeholder="physical therapy"
                        className="flex-1 min-w-0 px-2.5 py-1.5 text-xs text-[#0F172A] bg-[#FFFFFF] border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#EA580C]"
                      />
                      {hasPixabayKey && (
                        <button
                          type="button"
                          onClick={() => onSearchScenePixabay(scene.id)}
                          disabled={
                            scene.pixabayLoading || isExporting || !scene.visualQuery.trim()
                          }
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] hover:bg-[#FFF7ED] border border-[#E2E8F0] hover:border-[#EA580C] text-[11px] font-medium text-[#0F172A] hover:text-[#EA580C] transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                          title="Buscar clips HD en Pixabay"
                        >
                          {scene.pixabayLoading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Search className="w-3.5 h-3.5" />
                          )}
                          <span>Buscar</span>
                        </button>
                      )}
                    </div>

                    {/* 1-Click Quick Visual Search Chips */}
                    {hasPixabayKey && (
                      <div className="flex flex-wrap gap-1">
                        {PIXABAY_QUICK_CHIPS.map((chip) => {
                          const isSelectedChip =
                            scene.visualQuery.trim().toLowerCase() === chip.query.toLowerCase();
                          return (
                            <button
                              key={chip.id}
                              type="button"
                              disabled={scene.pixabayLoading || isExporting}
                              onClick={() => handleChipClick(scene.id, chip)}
                              className={`px-2 py-1 rounded-md text-[10px] font-medium border transition-colors cursor-pointer disabled:opacity-45 ${
                                isSelectedChip
                                  ? 'bg-[#FFF7ED] border-[#FED7AA] text-[#EA580C]'
                                  : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:border-[#EA580C] hover:text-[#EA580C]'
                              }`}
                            >
                              {chip.label}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Custom Per-Scene Video/Photo Upload */}
                    <div>
                      <input
                        ref={(el) => {
                          uploadInputRefs.current[scene.id] = el;
                        }}
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime,image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            onUploadSceneMedia(scene.id, file);
                            onSelectScene(idx);
                          }
                          e.target.value = '';
                        }}
                      />
                      {hasCustomMedia ? (
                        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#FFF7ED] border border-[#FED7AA] text-[11px]">
                          <span className="font-medium text-[#9A3412] truncate">
                            Archivo propio: {scene.customMediaName || 'Media cargada'}
                          </span>
                          <button
                            type="button"
                            disabled={isExporting}
                            onClick={() => onClearSceneMedia(scene.id)}
                            className="flex items-center gap-1 text-[#DC2626] hover:underline shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Quitar</span>
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isExporting}
                          onClick={() => uploadInputRefs.current[scene.id]?.click()}
                          className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#FFF7ED] hover:border-[#EA580C] text-[11px] font-medium text-[#475569] hover:text-[#EA580C] transition-colors cursor-pointer disabled:opacity-45"
                        >
                          <Upload className="w-3 h-3" />
                          <span>Subir mi propio video/foto</span>
                        </button>
                      )}
                    </div>

                    {/* Pixabay HD Alternatives Strip (up to 10 unique clips) */}
                    {!hasCustomMedia && hasPixabayKey && scene.pixabayClips.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] text-[#64748B]">
                          <span>Clips HD en Pixabay ({scene.pixabayClips.length})</span>
                          {selectedClip && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateScene(scene.id, { selectedPixabayClipId: undefined })
                              }
                              className="text-[#EA580C] hover:underline cursor-pointer"
                            >
                              Usar respaldo Ken Burns
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 max-h-[144px] overflow-y-auto pr-0.5">
                          {scene.pixabayClips.slice(0, 10).map((clip) => {
                            const picked = scene.selectedPixabayClipId === clip.id;
                            return (
                              <button
                                key={clip.id}
                                type="button"
                                disabled={isExporting}
                                onClick={() => {
                                  onUpdateScene(scene.id, { selectedPixabayClipId: clip.id });
                                  onSelectScene(idx);
                                }}
                                className={`relative aspect-video rounded-md overflow-hidden border-2 bg-[#0F172A] transition-all cursor-pointer ${
                                  picked
                                    ? 'border-[#EA580C] ring-1 ring-[#EA580C]'
                                    : 'border-[#E2E8F0] hover:border-[#94A3B8]'
                                }`}
                                title={`Pixabay HD · ${clip.photographer} (${clip.duration}s)`}
                              >
                                {clip.thumbnail ? (
                                  <img
                                    src={clip.thumbnail}
                                    alt={`Clip HD de ${clip.photographer}`}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-[10px] text-white/80">
                                    MP4 HD
                                  </div>
                                )}
                                <span className="absolute bottom-1 right-1 bg-[#0F172A]/80 text-white text-[9px] font-mono px-1 rounded">
                                  {clip.duration}s
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Built-in Visual Fallback / Selector */}
                    {!hasCustomMedia && !selectedClip && (
                      <div className="flex items-center gap-2 pt-0.5">
                        <img
                          src={builtIn.imageUrl}
                          alt={builtIn.label}
                          className="w-12 h-7 rounded object-cover border border-[#E2E8F0] shrink-0"
                        />
                        <select
                          value={scene.builtInVisualId}
                          disabled={isExporting}
                          onChange={(e) =>
                            onUpdateScene(scene.id, { builtInVisualId: e.target.value })
                          }
                          className="flex-1 min-w-0 px-2 py-1 text-[11px] text-[#334155] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#EA580C]"
                        >
                          {BUILT_IN_VISUALS.map((vis) => (
                            <option key={vis.id} value={vis.id}>
                              {vis.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
