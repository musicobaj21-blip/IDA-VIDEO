import {
  Download,
  FileJson,
  Film,
  Loader2,
  Monitor,
  Settings,
  Smartphone,
} from 'lucide-react';
import type { AspectFormat } from '../types/studio';

interface TopHeaderProps {
  aspectFormat: AspectFormat;
  onChangeAspect: (format: AspectFormat) => void;
  hasPixabayKey: boolean;
  onOpenSettings: () => void;
  onExportJson: () => void;
  onExportVideo: () => void;
  isExporting: boolean;
  exportProgress: number;
  canExport: boolean;
}

export function TopHeader({
  aspectFormat,
  onChangeAspect,
  hasPixabayKey,
  onOpenSettings,
  onExportJson,
  onExportVideo,
  isExporting,
  exportProgress,
  canExport,
}: TopHeaderProps) {
  return (
    <header className="h-16 shrink-0 bg-[#FFFFFF] border-b border-[#E2E8F0] px-4 lg:px-6 flex items-center justify-between gap-4 z-20">
      {/* Left: Brand Lockup */}
      <div className="flex items-center gap-3 shrink-0 min-w-0">
        <div className="w-9 h-9 rounded-lg bg-[#EA580C] text-white flex items-center justify-center shrink-0">
          <Film className="w-5 h-5" strokeWidth={2.2} />
        </div>
        <div className="flex items-baseline gap-2.5 min-w-0">
          <span
            className="text-[15px] font-extrabold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            IDA VIDEO STUDIO
          </span>
          <span className="hidden sm:inline-block text-[11px] font-semibold text-[#EA580C] bg-[#FFF7ED] border border-[#FED7AA] rounded px-2 py-0.5 whitespace-nowrap shrink-0">
            IA · Sin Avatar
          </span>
        </div>
      </div>

      {/* Center: Output Format Selector */}
      <div
        className="hidden md:flex items-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-1 gap-1 shrink-0"
        role="group"
        aria-label="Formato de salida del video"
      >
        <button
          type="button"
          onClick={() => onChangeAspect('16:9')}
          disabled={isExporting}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
            aspectFormat === '16:9'
              ? 'bg-[#FFFFFF] text-[#0F172A] shadow-xs border border-[#E2E8F0]'
              : 'text-[#64748B] hover:text-[#0F172A] border border-transparent'
          }`}
        >
          <Monitor className="w-3.5 h-3.5 text-[#EA580C]" />
          <span>16:9 Horizontal (Web / Aula)</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeAspect('9:16')}
          disabled={isExporting}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
            aspectFormat === '9:16'
              ? 'bg-[#FFFFFF] text-[#0F172A] shadow-xs border border-[#E2E8F0]'
              : 'text-[#64748B] hover:text-[#0F172A] border border-transparent'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5 text-[#EA580C]" />
          <span>9:16 Vertical (Reels / TikTok / Ads)</span>
        </button>
      </div>

      {/* Right: Pixabay Settings + Export Actions */}
      <div className="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onOpenSettings}
          disabled={isExporting}
          title="Configurar Pixabay API Key"
          className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
            hasPixabayKey
              ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D] hover:bg-[#DCFCE7]'
              : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
          }`}
        >
          <Settings className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden lg:inline">
            {hasPixabayKey ? 'Pixabay HD Conectado' : 'Modo Visual Integrado'}
          </span>
        </button>

        <button
          type="button"
          onClick={onExportJson}
          disabled={!canExport || isExporting}
          className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] text-[#0F172A] hover:bg-[#F8FAFC] text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
        >
          <FileJson className="w-3.5 h-3.5 text-[#64748B]" />
          <span>Exportar JSON para VPS</span>
        </button>

        <button
          type="button"
          onClick={onExportVideo}
          disabled={!canExport || isExporting}
          className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#EA580C] hover:bg-[#F97316] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-55"
        >
          {isExporting ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span className="font-mono tabular-nums">Renderizando {Math.round(exportProgress)}%</span>
            </>
          ) : (
            <>
              <Download className="w-3.5 h-3.5" />
              <span>Exportar Video (.webm)</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
}
