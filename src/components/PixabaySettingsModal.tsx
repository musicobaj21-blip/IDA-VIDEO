import { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Loader2, RotateCcw, Trash2, X } from 'lucide-react';
import { DEFAULT_PIXABAY_API_KEY } from '../data/presets';
import { searchPixabayClipsApi } from '../lib/apiClient';

interface PixabaySettingsModalProps {
  isOpen: boolean;
  currentKey: string;
  onSaveKey: (key: string) => void;
  onClose: () => void;
}

export function PixabaySettingsModal({
  isOpen,
  currentKey,
  onSaveKey,
  onClose,
}: PixabaySettingsModalProps) {
  const [draftKey, setDraftKey] = useState(currentKey);
  const [testing, setTesting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'ok' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraftKey(currentKey);
      setStatusMessage(null);
    }
  }, [isOpen, currentKey]);

  if (!isOpen) return null;

  const handleValidateAndSave = async () => {
    const trimmed = draftKey.trim();
    if (!trimmed) {
      onSaveKey('');
      setStatusMessage(null);
      onClose();
      return;
    }

    setTesting(true);
    setStatusMessage(null);
    try {
      const clips = await searchPixabayClipsApi({
        query: 'wellness spa',
        pixabayApiKey: trimmed,
        perPage: 3,
      });
      if (clips.length === 0) {
        setStatusMessage({
          type: 'error',
          text: 'La clave respondió sin resultados. Verifica tu Pixabay API Key.',
        });
      } else {
        onSaveKey(trimmed);
        setStatusMessage({
          type: 'ok',
          text: 'Conexión verificada con Pixabay HD. Guardada localmente.',
        });
        setTimeout(() => {
          onClose();
        }, 650);
      }
    } catch (err: unknown) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo validar la Pixabay API Key.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleClear = () => {
    setDraftKey('');
    onSaveKey('');
    setStatusMessage({
      type: 'ok',
      text: 'Clave desconectada. Activado Modo Visual Integrado con Ken Burns.',
    });
  };

  const handleRestoreDefault = () => {
    setDraftKey(DEFAULT_PIXABAY_API_KEY);
    setStatusMessage(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/40 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pixabay-modal-title"
    >
      <div className="bg-[#FFFFFF] border border-[#E2E8F0] rounded-xl shadow-xl w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#EA580C]" />
            <h2 id="pixabay-modal-title" className="text-sm font-semibold text-[#0F172A]">
              Fuente visual B-Roll (Pixabay Video HD)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-[#475569] leading-relaxed">
            IDA Video Studio viene preconfigurado con <strong>Pixabay Video HD</strong> para
            cargar clips MP4 reales por escena. Puedes cambiar la API Key aquí o desconectarla
            para usar el <strong>Modo Visual Integrado</strong> con efecto Ken Burns.
          </p>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="pixabay-api-key" className="block text-xs font-medium text-[#0F172A]">
                Pixabay API Key (guardada en tu navegador)
              </label>
              {draftKey !== DEFAULT_PIXABAY_API_KEY && (
                <button
                  type="button"
                  onClick={handleRestoreDefault}
                  className="flex items-center gap-1 text-[11px] font-medium text-[#EA580C] hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Restaurar clave inicial</span>
                </button>
              )}
            </div>
            <input
              id="pixabay-api-key"
              type="text"
              value={draftKey}
              onChange={(e) => setDraftKey(e.target.value)}
              placeholder="Ingresa tu clave gratuita de pixabay.com/api/docs"
              className="w-full px-3 py-2 text-xs font-mono text-[#0F172A] bg-[#FFFFFF] border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-[#FFF7ED]"
            />
          </div>

          {statusMessage && (
            <div
              className={`px-3 py-2 rounded-lg text-xs flex items-center gap-2 border ${
                statusMessage.type === 'ok'
                  ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                  : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
              }`}
            >
              {statusMessage.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
              <span>{statusMessage.text}</span>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-between gap-2">
          {currentKey ? (
            <button
              type="button"
              onClick={handleClear}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Desconectar</span>
            </button>
          ) : (
            <span className="text-[11px] text-[#64748B]">Modo integrado activo</span>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] text-xs font-medium text-[#475569] hover:text-[#0F172A] transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleValidateAndSave}
              disabled={testing}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#EA580C] hover:bg-[#F97316] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-55"
            >
              {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Guardar y verificar</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
