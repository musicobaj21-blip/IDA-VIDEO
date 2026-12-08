import { useRef } from 'react';
import {
  ImagePlus,
  Loader2,
  Mic,
  Music,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  BRAND_PROFILES,
  COURSE_TEMPLATES,
  MUSIC_OPTIONS,
  VOICE_OPTIONS,
} from '../data/presets';
import type {
  AspectFormat,
  BrandProfileId,
  LogoPosition,
  MusicPresetId,
  ProjectConfig,
  TargetDuration,
  VoiceId,
} from '../types/studio';

interface ConfigSidebarProps {
  config: ProjectConfig;
  onChangeConfig: (patch: Partial<ProjectConfig>) => void;
  onSelectTemplate: (templateId: string) => void;
  onGenerateAll: () => void;
  isGenerating: boolean;
  generationStepLabel: string;
  isExporting: boolean;
}

export function ConfigSidebar({
  config,
  onChangeConfig,
  onSelectTemplate,
  onGenerateAll,
  isGenerating,
  generationStepLabel,
  isExporting,
}: ConfigSidebarProps) {
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChangeConfig({ customLogoDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const isIncBrand = config.brandProfileId.startsWith('inc');

  return (
    <aside className="w-full lg:w-[340px] shrink-0 bg-[#FFFFFF] border-b lg:border-b-0 lg:border-r border-[#E2E8F0] flex flex-col lg:h-full overflow-hidden">
      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
        {/* Mobile format selector (visible below md) */}
        <div className="md:hidden space-y-2">
          <label className="block text-xs font-semibold text-[#0F172A]">
            Formato de video
          </label>
          <div className="grid grid-cols-2 gap-2">
            {(['16:9', '9:16'] as AspectFormat[]).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => onChangeConfig({ aspectFormat: fmt })}
                disabled={isExporting}
                className={`py-2 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  config.aspectFormat === fmt
                    ? 'bg-[#FFF7ED] border-[#EA580C] text-[#EA580C]'
                    : 'bg-[#FFFFFF] border-[#E2E8F0] text-[#64748B]'
                }`}
              >
                {fmt === '16:9' ? '16:9 Horizontal' : '9:16 Vertical'}
              </button>
            ))}
          </div>
        </div>

        {/* Section 1: Quick Templates */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-[#0F172A]">
              Plantillas rápidas de cursos
            </h2>
            <span className="text-[11px] text-[#64748B]">1 clic</span>
          </div>
          <div className="space-y-1.5">
            {COURSE_TEMPLATES.map((tpl) => {
              const active = config.templateId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  disabled={isGenerating || isExporting}
                  onClick={() => onSelectTemplate(tpl.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg border text-xs transition-colors cursor-pointer disabled:opacity-50 ${
                    active
                      ? 'bg-[#FFF7ED] border-[#EA580C] text-[#0F172A] font-semibold'
                      : 'bg-[#FFFFFF] border-[#E2E8F0] text-[#334155] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate">{tpl.label}</span>
                    <span
                      className={`text-[10px] font-semibold shrink-0 ${
                        active ? 'text-[#EA580C]' : 'text-[#64748B]'
                      }`}
                    >
                      {tpl.id === 'personalizado' ? 'Libre' : tpl.institution.toUpperCase()}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <hr className="border-[#E2E8F0]" />

        {/* Section 2: Course Details */}
        <section className="space-y-3.5">
          <h2 className="text-xs font-semibold text-[#0F172A]">
            Configuración del curso y guionista IA
          </h2>

          <div className="space-y-1.5">
            <label htmlFor="course-name" className="block text-xs font-medium text-[#475569]">
              Nombre del curso
            </label>
            <input
              id="course-name"
              type="text"
              value={config.courseName}
              onChange={(e) => onChangeConfig({ courseName: e.target.value })}
              placeholder="Ej. Curso de Biomagnetismo Integral"
              disabled={isGenerating || isExporting}
              className="w-full px-3 py-2 text-xs text-[#0F172A] bg-[#FFFFFF] border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-[#FFF7ED] transition-colors placeholder:text-[#94A3B8]"
            />
          </div>

          <div className="space-y-2">
            {/* 2-Tab Script Mode Selector */}
            <div
              className="grid grid-cols-2 gap-1 bg-[#F8FAFC] p-1 rounded-lg border border-[#E2E8F0]"
              role="tablist"
              aria-label="Modo de guion"
            >
              <button
                type="button"
                role="tab"
                aria-selected={config.scriptMode === 'ai'}
                disabled={isGenerating || isExporting}
                onClick={() => onChangeConfig({ scriptMode: 'ai' })}
                className={`py-1.5 px-2 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                  config.scriptMode === 'ai'
                    ? 'bg-[#FFFFFF] text-[#EA580C] shadow-xs border border-[#E2E8F0]'
                    : 'text-[#64748B] hover:text-[#0F172A] border border-transparent'
                }`}
              >
                Crear guion con IA
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={config.scriptMode === 'custom'}
                disabled={isGenerating || isExporting}
                onClick={() => onChangeConfig({ scriptMode: 'custom' })}
                className={`py-1.5 px-2 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                  config.scriptMode === 'custom'
                    ? 'bg-[#FFFFFF] text-[#EA580C] shadow-xs border border-[#E2E8F0]'
                    : 'text-[#64748B] hover:text-[#0F172A] border border-transparent'
                }`}
              >
                Usar mi guion exacto
              </button>
            </div>

            {config.scriptMode === 'ai' ? (
              <div className="space-y-1.5">
                <label htmlFor="course-desc" className="block text-xs font-medium text-[#475569]">
                  Descripción y módulos clave
                </label>
                <textarea
                  id="course-desc"
                  rows={3}
                  value={config.description}
                  onChange={(e) => onChangeConfig({ description: e.target.value })}
                  placeholder="Describe los módulos, metodología práctica y beneficios para los estudiantes..."
                  disabled={isGenerating || isExporting}
                  className="w-full px-3 py-2 text-xs text-[#0F172A] bg-[#FFFFFF] border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-[#FFF7ED] transition-colors resize-none leading-relaxed placeholder:text-[#94A3B8]"
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="custom-script" className="block text-xs font-medium text-[#475569]">
                    Pega tu guion o locución exacta
                  </label>
                  <span className="text-[10px] font-mono tabular-nums text-[#64748B]">
                    {config.customScript.trim()
                      ? `${config.customScript.trim().split(/\s+/).length} palabras`
                      : '4–6 escenas'}
                  </span>
                </div>
                <textarea
                  id="custom-script"
                  rows={6}
                  value={config.customScript}
                  onChange={(e) => onChangeConfig({ customScript: e.target.value })}
                  placeholder="Pega aquí tu guion completo. Limpiaremos automáticamente acotaciones entre paréntesis o indicaciones como 'Presentador virtual:' y dividiremos tu texto en 4 a 6 escenas con clips HD y locución..."
                  disabled={isGenerating || isExporting}
                  className="w-full px-3 py-2 text-xs text-[#0F172A] bg-[#FFFFFF] border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-[#FFF7ED] transition-colors resize-y leading-relaxed placeholder:text-[#94A3B8]"
                />
                <p className="text-[11px] text-[#64748B] leading-snug">
                  Se respeta tu texto hablado, se omiten notas técnicas y la IA genera cintillos,
                  titulares, videos HD de Pixabay y voces TTS.
                </p>
              </div>
            )}
          </div>

          {config.scriptMode === 'ai' && (
            <>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#475569]">
                  Duración objetivo
                </label>
                <div className="grid grid-cols-3 gap-1.5 bg-[#F8FAFC] p-1 rounded-lg border border-[#E2E8F0]">
                  {([30, 45, 60] as TargetDuration[]).map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      disabled={isGenerating || isExporting}
                      onClick={() => onChangeConfig({ targetDuration: sec })}
                      className={`py-1.5 rounded-md text-xs font-semibold font-mono tabular-nums transition-colors cursor-pointer ${
                        config.targetDuration === sec
                          ? 'bg-[#FFFFFF] text-[#EA580C] shadow-xs border border-[#E2E8F0]'
                          : 'text-[#64748B] hover:text-[#0F172A] border border-transparent'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="course-cta" className="block text-xs font-medium text-[#475569]">
                  Llamado a la acción final
                </label>
                <input
                  id="course-cta"
                  type="text"
                  value={config.cta}
                  onChange={(e) => onChangeConfig({ cta: e.target.value })}
                  placeholder="Matrículas abiertas · Certificación Oficial INC"
                  disabled={isGenerating || isExporting}
                  className="w-full px-3 py-2 text-xs text-[#0F172A] bg-[#FFFFFF] border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-[#FFF7ED] transition-colors placeholder:text-[#94A3B8]"
                />
              </div>
            </>
          )}
        </section>

        <hr className="border-[#E2E8F0]" />

        {/* Section 3: Brand Profile INSIDE the Rendered Video */}
        <section className="space-y-3">
          <div>
            <h2 className="text-xs font-semibold text-[#0F172A]">
              Perfil de marca del video
            </h2>
            <p className="text-[11px] text-[#64748B] mt-0.5">
              Define el color de los cintillos, badges y sello dentro del video.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={isExporting}
              onClick={() =>
                onChangeConfig({
                  brandProfileId: isIncBrand ? config.brandProfileId : 'inc-sage',
                })
              }
              className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                isIncBrand
                  ? 'bg-[#FFF7ED] border-[#EA580C] text-[#0F172A]'
                  : 'bg-[#FFFFFF] border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC]'
              }`}
            >
              <div className="text-xs font-semibold">INC · Terapias</div>
              <div className="text-[11px] text-[#64748B]">Terapias y Salud</div>
            </button>

            <button
              type="button"
              disabled={isExporting}
              onClick={() => onChangeConfig({ brandProfileId: 'ida-orange' })}
              className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                config.brandProfileId === 'ida-orange'
                  ? 'bg-[#FFF7ED] border-[#EA580C] text-[#0F172A]'
                  : 'bg-[#FFFFFF] border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC]'
              }`}
            >
              <div className="text-xs font-semibold">IDA · Artes</div>
              <div className="text-[11px] text-[#64748B]">Música y Artes</div>
            </button>
          </div>

          {/* INC graphic accent choice (Blue #2563EB or Sage #0D9488) */}
          {isIncBrand && (
            <div className="flex items-center justify-between gap-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2">
              <span className="text-[11px] font-medium text-[#475569]">
                Acento gráfico INC
              </span>
              <div className="flex items-center gap-1.5">
                {(['inc-blue', 'inc-sage'] as BrandProfileId[]).map((id) => {
                  const prof = BRAND_PROFILES[id];
                  const selected = config.brandProfileId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={isExporting}
                      onClick={() => onChangeConfig({ brandProfileId: id })}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#FFFFFF] border-[#0F172A] text-[#0F172A]'
                          : 'bg-transparent border-transparent text-[#64748B] hover:text-[#0F172A]'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: prof.accentColor }}
                      />
                      <span>{id === 'inc-blue' ? 'Azul' : 'Salvia'}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Custom Institutional Transparent PNG Logo Block */}
          <div className="space-y-3 pt-2 border-t border-[#F1F5F9]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#0F172A]">
                Logo Institucional Transparente
              </span>
              {config.customLogoDataUrl && (
                <button
                  type="button"
                  onClick={() => onChangeConfig({ customLogoDataUrl: null })}
                  disabled={isExporting}
                  className="flex items-center gap-1 text-[11px] font-medium text-[#DC2626] hover:underline cursor-pointer disabled:opacity-45"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Quitar logo</span>
                </button>
              )}
            </div>

            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/webp,image/svg+xml"
              onChange={handleLogoUpload}
              className="hidden"
            />

            {config.customLogoDataUrl ? (
              <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="h-9 w-16 rounded border border-[#E2E8F0] flex items-center justify-center p-1 shrink-0"
                    style={{
                      backgroundImage:
                        'linear-gradient(45deg, #E2E8F0 25%, transparent 25%), linear-gradient(-45deg, #E2E8F0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #E2E8F0 75%), linear-gradient(-45deg, transparent 75%, #E2E8F0 75%)',
                      backgroundSize: '10px 10px',
                      backgroundPosition: '0 0, 0 5px, 5px -5px, -5px 0px',
                      backgroundColor: '#FFFFFF',
                    }}
                  >
                    <img
                      src={config.customLogoDataUrl}
                      alt="Logo institucional"
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-[#0F172A] truncate">
                      Logo guardado
                    </div>
                    <div className="text-[10px] text-[#64748B]">Recordado en este navegador</div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => logoInputRef.current?.click()}
                  className="px-2.5 py-1 rounded-md border border-[#E2E8F0] bg-[#FFFFFF] hover:bg-[#FFF7ED] hover:border-[#EA580C] text-[11px] font-medium text-[#475569] hover:text-[#EA580C] transition-colors shrink-0 cursor-pointer"
                >
                  Cambiar
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={isExporting}
                onClick={() => logoInputRef.current?.click()}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#FFF7ED] hover:border-[#EA580C] text-xs font-medium text-[#475569] hover:text-[#EA580C] transition-colors cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>Subir logo (.png, .webp o .svg)</span>
              </button>
            )}

            {/* Compact Logo Placement, Size, Opacity & Transparency Controls */}
            {config.customLogoDataUrl && (
              <div className="space-y-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3">
                {/* Corner selector */}
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-medium text-[#475569]">
                    Esquina en el video
                  </span>
                  <div className="grid grid-cols-3 gap-1 bg-[#FFFFFF] p-0.5 rounded-md border border-[#E2E8F0]">
                    {(
                      [
                        { id: 'top-right', label: 'Arriba Der.' },
                        { id: 'top-left', label: 'Arriba Izq.' },
                        { id: 'bottom-right', label: 'Abajo Der.' },
                      ] as Array<{ id: LogoPosition; label: string }>
                    ).map((pos) => (
                      <button
                        key={pos.id}
                        type="button"
                        disabled={isExporting}
                        onClick={() => onChangeConfig({ logoPosition: pos.id })}
                        className={`py-1 px-1 rounded text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          config.logoPosition === pos.id
                            ? 'bg-[#FFF7ED] text-[#EA580C] border border-[#FED7AA]'
                            : 'text-[#64748B] hover:text-[#0F172A] border border-transparent'
                        }`}
                      >
                        {pos.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Width slider 60px - 220px */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#475569] font-medium">Tamaño del logo</span>
                    <span className="font-mono tabular-nums font-semibold text-[#0F172A]">
                      {config.logoWidth}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={60}
                    max={220}
                    step={2}
                    disabled={isExporting}
                    value={config.logoWidth}
                    onChange={(e) => onChangeConfig({ logoWidth: Number(e.target.value) })}
                    className="w-full accent-[#EA580C] cursor-pointer"
                  />
                </div>

                {/* Opacity slider 60% - 100% */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#475569] font-medium">Opacidad</span>
                    <span className="font-mono tabular-nums font-semibold text-[#0F172A]">
                      {Math.round(config.logoOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.6}
                    max={1}
                    step={0.02}
                    disabled={isExporting}
                    value={config.logoOpacity}
                    onChange={(e) => onChangeConfig({ logoOpacity: Number(e.target.value) })}
                    className="w-full accent-[#EA580C] cursor-pointer"
                  />
                </div>

                {/* Background Checkboxes */}
                <div className="space-y-2 pt-1 border-t border-[#E2E8F0]">
                  <label className="flex items-center gap-2 text-[11px] text-[#334155] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={config.logoNoBackground}
                      disabled={isExporting}
                      onChange={(e) => onChangeConfig({ logoNoBackground: e.target.checked })}
                      className="rounded border-[#CBD5E1] accent-[#EA580C] cursor-pointer"
                    />
                    <span>Sin fondo detrás del logo</span>
                  </label>

                  <label className="flex items-center gap-2 text-[11px] text-[#334155] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={config.logoRemoveWhiteBg}
                      disabled={isExporting}
                      onChange={(e) => onChangeConfig({ logoRemoveWhiteBg: e.target.checked })}
                      className="rounded border-[#CBD5E1] accent-[#EA580C] cursor-pointer"
                    />
                    <span>Quitar fondo blanco automático</span>
                  </label>
                </div>
              </div>
            )}
          </div>
        </section>

        <hr className="border-[#E2E8F0]" />

        {/* Section 4: Neural Voice & Background Music */}
        <section className="space-y-3.5">
          <div className="space-y-1.5">
            <label
              htmlFor="voice-select"
              className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]"
            >
              <Mic className="w-3.5 h-3.5 text-[#EA580C]" />
              <span>Locución neuronal (Español Latino)</span>
            </label>
            <select
              id="voice-select"
              value={config.voiceId}
              disabled={isGenerating || isExporting}
              onChange={(e) => onChangeConfig({ voiceId: e.target.value as VoiceId })}
              className="w-full px-3 py-2 text-xs font-medium text-[#0F172A] bg-[#FFFFFF] border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#EA580C] transition-colors"
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label} ({v.id})
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[#64748B]">
              {VOICE_OPTIONS.find((v) => v.id === config.voiceId)?.detail}
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="music-select"
              className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]"
            >
              <Music className="w-3.5 h-3.5 text-[#EA580C]" />
              <span>Música ambiental (Web Audio sin copyright)</span>
            </label>
            <select
              id="music-select"
              value={config.musicPreset}
              disabled={isExporting}
              onChange={(e) => onChangeConfig({ musicPreset: e.target.value as MusicPresetId })}
              className="w-full px-3 py-2 text-xs font-medium text-[#0F172A] bg-[#FFFFFF] border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#EA580C] transition-colors"
            >
              {MUSIC_OPTIONS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          {config.musicPreset !== 'none' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-[#475569] font-medium">
                  <Volume2 className="w-3.5 h-3.5 text-[#64748B]" />
                  Volumen de música
                </span>
                <span className="font-mono tabular-nums text-[11px] font-semibold text-[#0F172A]">
                  {Math.round(config.musicVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={0.5}
                step={0.01}
                value={config.musicVolume}
                onChange={(e) => onChangeConfig({ musicVolume: Number(e.target.value) })}
                className="w-full accent-[#EA580C] cursor-pointer"
              />
            </div>
          )}
        </section>
      </div>

      {/* Primary Action Footer */}
      <div className="p-4 border-t border-[#E2E8F0] bg-[#FFFFFF] shrink-0 space-y-2">
        <button
          type="button"
          onClick={onGenerateAll}
          disabled={
            isGenerating ||
            isExporting ||
            (config.scriptMode === 'custom'
              ? !config.customScript.trim()
              : !config.courseName.trim())
          }
          className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-[#EA580C] hover:bg-[#F97316] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-55"
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span className="truncate">{generationStepLabel || 'Generando con IA...'}</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>
                {config.scriptMode === 'custom'
                  ? '1. Dividir Guion, Escenas y Locución con IA'
                  : '1. Generar Guion, Escenas y Locución con IA'}
              </span>
            </>
          )}
        </button>
        {isGenerating && (
          <p className="text-[11px] text-center text-[#64748B]">
            {config.scriptMode === 'custom'
              ? 'Dividiendo tu guion, buscando clips HD y sintetizando voces...'
              : 'Generando guion académico y locución neuronal escena por escena...'}
          </p>
        )}
      </div>
    </aside>
  );
}
