import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Shared server-side Gemini SDK clients
function createGenAIClient(apiVersion?: string) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const ai = createGenAIClient();
const ttsAi = createGenAIClient('v1beta');

const ALLOWED_VOICES = new Set(['Aoede', 'Kore', 'Orus']);
const TTS_38_FALLBACK_VOICE: Record<string, string> = {
  Aoede: 'Zephyr',
  Kore: 'Kore',
  Orus: 'Charon',
};

// Track models that hit a daily quota limit so subsequent scenes skip straight to fallback
const modelQuotaCooldownUntil = new Map<string, number>();

function isQuotaExhaustedError(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  const message = err instanceof Error ? err.message : String(err);
  return (
    status === 429 ||
    message.includes('RESOURCE_EXHAUSTED') ||
    message.includes('GenerateRequestsPerDay') ||
    message.includes('quota')
  );
}

function isDailyQuotaError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return (
    message.includes('PerDay') ||
    message.includes('per day') ||
    message.includes('GenerateRequestsPerDay')
  );
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      // Never retry daily quota exhaustion; fail fast to trigger model fallback
      if (isDailyQuotaError(err)) {
        throw err;
      }
      const status = (err as { status?: number })?.status;
      const message = err instanceof Error ? err.message : String(err);
      const isRetryable =
        status === 429 ||
        status === 503 ||
        status === 500 ||
        message.includes('503') ||
        message.includes('UNAVAILABLE');
      if (!isRetryable || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
    }
  }
  throw lastError;
}

function isAllowedMediaUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'cdn.pixabay.com' ||
      host === 'pixabay.com' ||
      host.endsWith('.pixabay.com') ||
      host === 'i.vimeocdn.com' ||
      host === 'player.vimeo.com'
    );
  } catch {
    return false;
  }
}

interface PixabayVideoVariant {
  url?: string;
  width?: number;
  height?: number;
  size?: number;
  thumbnail?: string;
}

interface PixabayVideoHit {
  id: number;
  pageURL?: string;
  tags?: string;
  duration?: number;
  user?: string;
  picture_id?: string;
  videos?: {
    large?: PixabayVideoVariant;
    medium?: PixabayVideoVariant;
    small?: PixabayVideoVariant;
    tiny?: PixabayVideoVariant;
  };
}

async function fetchPixabayHits(apiKey: string, query: string, perPage: number) {
  const url = `https://pixabay.com/api/videos/?key=${encodeURIComponent(
    apiKey
  )}&q=${encodeURIComponent(query)}&per_page=${perPage}&safesearch=true`;

  const res = await fetch(url);
  if (res.status === 400 || res.status === 401 || res.status === 403) {
    const text = await res.text().catch(() => '');
    throw Object.assign(
      new Error(
        text.includes('API key')
          ? 'La Pixabay API Key es inválida o fue rechazada por Pixabay.'
          : `Error al consultar Pixabay (${res.status}).`
      ),
      { status: res.status }
    );
  }
  if (!res.ok) {
    throw Object.assign(new Error(`Error al consultar Pixabay (${res.status}).`), {
      status: res.status,
    });
  }
  const data = (await res.json()) as { hits?: PixabayVideoHit[] };
  return data.hits ?? [];
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // 1. Storyboard Generation via Gemini 3.5 Flash Lite (with automatic fallback to Gemini 3.6 Flash)
  app.post('/api/storyboard', async (req, res) => {
    try {
      if (!ai) {
        res.status(500).json({
          error:
            'No se encontró la clave de Gemini en el servidor. Configura GEMINI_API_KEY en el panel de secretos.',
        });
        return;
      }

      const {
        scriptMode = 'ai',
        courseName = '',
        description = '',
        customScript = '',
        targetDuration = 45,
        cta = 'Matrículas abiertas · Certificación Oficial INC',
        brandProfile = 'inc',
      } = req.body ?? {};

      const isCustomScript = scriptMode === 'custom';

      if (isCustomScript) {
        if (!customScript || typeof customScript !== 'string' || !customScript.trim()) {
          res.status(400).json({
            error: 'Pega tu guion o narración exacta para dividirla en escenas.',
          });
          return;
        }
      } else if (!courseName || typeof courseName !== 'string' || !courseName.trim()) {
        res.status(400).json({ error: 'Debes indicar el nombre del curso.' });
        return;
      }

      const durationNum = Number(targetDuration) || 45;
      const sceneCount = durationNum <= 30 ? 4 : durationNum <= 45 ? 5 : 6;
      const institutionContext =
        brandProfile === 'ida'
          ? 'Instituto de las Artes de Chile (IDA), enfocado en formación artística, musical, creatividad escénica y expresión estética.'
          : 'Instituto Nacional del Conocimiento (INC), enfocado en formación profesional seria en terapias complementarias, medicina natural y bienestar integral.';

      const systemInstruction = isCustomScript
        ? `Eres un director audiovisual y editor de guiones senior para el ${institutionContext}
El usuario te entregará su PROPIO GUION EXACTO. Tu tarea es convertirlo en un storyboard estructurado de 4 a 6 escenas fluidas SIN cambiar ni reescribir el sentido de su texto hablado.

Reglas estrictas para el modo "Usar mi guion exacto":
1. FIDELIDAD AL GUION: Conserva fielmente la narración hablada del usuario, dividiéndola de forma natural por pausas, frases u oraciones completas en 4 a 6 escenas equilibradas (no inventes párrafos nuevos ni cortes frases a la mitad).
2. LIMPIEZA DE ACOTACIONES TÉCNICAS: Elimina exclusivamente indicaciones de producción, nombres de rol o notas que NO deben leerse en voz alta, tales como:
   - Textos entre paréntesis o corchetes: "(música suave)", "(pausa)", "[B-Roll]", "(sonríe)", "(toma abierta)".
   - Prefijos de escena o hablante: "Presentador virtual:", "Avatar:", "Locutor:", "Voz en off:", "Narrador:", "Escena 1:", "Plano 2:", "CTA:", marcas de tiempo como "00:05 -".
   - El campo "narration" de cada escena debe contener SOLO el texto limpio en español que se leerá en voz alta.
3. METADATOS VISUALES PARA PIXABAY HD (REGLA CRÍTICA):
   - PROHIBIDO usar nombres técnicos raros en inglés en visualQuery o fallbackQueries (como "biomagnetism", "auriculotherapy", "bioenergetics", "bach flowers").
   - Usa SOLO términos visuales universales de 2 palabras que abundan en Pixabay Video HD.
   - Ejemplos recomendados:
     * Para Biomagnetismo / terapias en camilla: visualQuery "physical therapy", fallbackQueries ["massage therapy", "wellness clinic", "holistic healing"]
     * Para Flores de Bach / esencias: visualQuery "essential oils", fallbackQueries ["dropper bottle", "herbal medicine", "calm therapy"]
     * Para Auriculoterapia / medicina tradicional: visualQuery "acupuncture spa", fallbackQueries ["massage therapy", "relaxing tea", "holistic healing"]
     * Para clases / certificación: visualQuery "online learning", fallbackQueries ["student laptop", "medical consultation", "study notebook"]
   - Para cada escena entrega: sceneNumber, badge (2-3 palabras mayúsculas), onScreenTitle (máx. 7 palabras), narration (fragmento exacto limpio), visualQuery (2 palabras universales en inglés), fallbackQueries (exactamente 3 alternativas de 2 palabras en inglés) y estimatedSeconds.`
        : `Eres un guionista audiovisual senior especializado en videos institucionales educativos y promocionales para el ${institutionContext}
Reglas estrictas de redacción:
1. Redacta exclusivamente en español latinoamericano neutro/chileno muy natural, cálido, empático, claro y académico.
2. Evita frases robóticas, clichés exagerados de telemarketing ("¡compra ya!", "¡increíble oferta!") o anglicismos innecesarios.
3. Diseña exactamente ${sceneCount} escenas coherentes para un video cinematográfico B-Roll SIN avatares con duración total aproximada de ${durationNum} segundos.
4. Estructura narrativa recomendada:
   - Escena 1: Apertura inspiradora que conecta con el propósito humano del curso.
   - Escenas intermedias: Módulos clave, metodología práctica, rigor docente y transformación del estudiante.
   - Última escena: Cierre cálido que integra de forma orgánica el llamado a la acción institucional: "${cta}".
5. BÚSQUEDAS VISUALES UNIVERSALES PARA PIXABAY HD (REGLA CRÍTICA):
   - PROHIBIDO usar nombres técnicos poco comunes en inglés (como "biomagnetism", "auriculotherapy", "bioenergetics", "bach flowers") en visualQuery o fallbackQueries.
   - Entrega en visualQuery un término visual universal de 2 palabras que abunde en Pixabay y en fallbackQueries exactamente 3 alternativas visuales distintas de 2 palabras:
     * Biomagnetismo / terapias corporales: ["physical therapy", "massage therapy", "wellness clinic", "holistic healing"]
     * Flores de Bach / fitoterapia: ["essential oils", "dropper bottle", "herbal medicine", "calm therapy"]
     * Clases / estudio / certificación: ["online learning", "student laptop", "medical consultation"]
     * Música / Artes IDA: ["acoustic guitar", "piano music", "painting studio", "art brush"]
6. Cada escena debe tener:
   - sceneNumber: número entero secuencial desde 1.
   - badge: etiqueta institucional breve en mayúsculas (2 a 3 palabras, ej. "FORMACIÓN INTEGRAL", "MÓDULO PRÁCTICO", "METODOLOGÍA INC", "CERTIFICACIÓN OFICIAL").
   - onScreenTitle: titular limpio en pantalla, máximo 7 palabras, alto impacto visual y claridad académica.
   - narration: locución hablada de 18 a 28 palabras fluidas, pensada para ser leída en voz alta con pausas naturales (usa comas y puntos para buena cadencia).
   - visualQuery: término visual universal de 2 palabras en inglés abundante en Pixabay.
   - fallbackQueries: arreglo de exactamente 3 términos visuales alternativos de 2 palabras en inglés.
   - estimatedSeconds: duración estimada realista en segundos (entre 6 y 10 segundos).`;

      const prompt = isCustomScript
        ? `Divide fielmente el siguiente guion propio en 4 a 6 escenas fluidas (limpiando únicamente acotaciones técnicas, referencias a presentador virtual o indicaciones entre paréntesis) y genera badge, onScreenTitle, visualQuery universal (2 palabras en inglés) y 3 fallbackQueries para cada escena.
- Contexto / Nombre del curso (opcional): ${
            typeof courseName === 'string' && courseName.trim()
              ? courseName.trim()
              : 'Programa institucional'
          }
- Perfil institucional: ${brandProfile === 'ida' ? 'IDA · Música y Artes' : 'INC · Terapias y Salud'}
- Guion exacto del usuario:
"""
${customScript.trim()}
"""`
        : `Genera el storyboard institucional completo para el siguiente programa académico:
- Nombre del curso: ${courseName.trim()}
- Descripción y módulos clave: ${
            typeof description === 'string' && description.trim()
              ? description.trim()
              : 'Formación teórica y práctica con acompañamiento docente personalizado y certificación institucional.'
          }
- Duración objetivo: ${durationNum} segundos (${sceneCount} escenas)
- Llamado a la acción final: ${cta}
- Perfil institucional: ${brandProfile === 'ida' ? 'IDA · Música y Artes' : 'INC · Terapias y Salud'}`;

      const storyboardConfig = {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            scenes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  sceneNumber: { type: Type.INTEGER },
                  badge: { type: Type.STRING },
                  onScreenTitle: { type: Type.STRING },
                  narration: { type: Type.STRING },
                  visualQuery: { type: Type.STRING },
                  fallbackQueries: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  estimatedSeconds: { type: Type.NUMBER },
                },
                required: [
                  'sceneNumber',
                  'badge',
                  'onScreenTitle',
                  'narration',
                  'visualQuery',
                  'fallbackQueries',
                  'estimatedSeconds',
                ],
              },
            },
          },
          required: ['scenes'],
        },
      };

      const candidateModels = ['gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-4-hydrogen'];
      let response = null;
      let lastModelError: unknown = null;

      for (const modelName of candidateModels) {
        try {
          response = await withRetry(
            () =>
              ai.models.generateContent({
                model: modelName,
                contents: prompt,
                config: storyboardConfig,
              }),
            2
          );
          break;
        } catch (err: unknown) {
          lastModelError = err;
          console.warn(`[POST /api/storyboard] Model ${modelName} failed, trying fallback:`, err);
        }
      }

      if (!response) {
        throw lastModelError || new Error('No se pudo generar el guion con los modelos disponibles.');
      }

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new Error('Gemini devolvió una respuesta vacía al generar el storyboard.');
      }

      const parsed = JSON.parse(rawText);
      if (!Array.isArray(parsed.scenes) || parsed.scenes.length === 0) {
        throw new Error('El formato del storyboard generado no contiene escenas válidas.');
      }

      res.json({ scenes: parsed.scenes });
    } catch (err: unknown) {
      console.error('[POST /api/storyboard] Error:', err);
      const message = err instanceof Error ? err.message : 'Error al generar el storyboard con Gemini.';
      res.status(500).json({ error: message });
    }
  });

  // 2. Neural TTS Generation with automatic quota-aware fallback cascade
  app.post('/api/tts', async (req, res) => {
    try {
      if (!ttsAi) {
        res.status(500).json({
          error:
            'No se encontró la clave de Gemini en el servidor. Configura GEMINI_API_KEY en el panel de secretos.',
        });
        return;
      }

      const { text, voiceName = 'Aoede' } = req.body ?? {};
      if (!text || typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'Se requiere el texto de locución para generar audio.' });
        return;
      }

      const safeVoice = ALLOWED_VOICES.has(voiceName) ? voiceName : 'Aoede';
      const cleanText = text.trim();

      const ttsCandidates = [
        'gemini-3.8-flash-lite-tts',
        'gemini-3.8-flash-tts',
        'gemini-2.5-flash-preview-tts',
      ];

      const now = Date.now();
      let response = null;
      let usedModel = '';
      let lastError: unknown = null;

      for (const modelName of ttsCandidates) {
        const cooldownUntil = modelQuotaCooldownUntil.get(modelName) ?? 0;
        if (cooldownUntil > now) {
          continue;
        }

        const isV38 = modelName.startsWith('gemini-3.8-');
        const fixedAcousticDirective =
          'Actúa como el mismo locutor institucional profesional en español latinoamericano. Mantén exactamente el mismo timbre, cercanía, velocidad pausada y proyección constante de principio a fin. Lee únicamente este texto: ';

        const callTts = async (voiceToUse: string) =>
          withRetry(
            () =>
              ttsAi.models.generateContent({
                model: modelName,
                contents: [
                  {
                    role: 'user',
                    parts: isV38
                      ? [
                          {
                            text: cleanText,
                            speechMetadata: {
                              style:
                                'Mismo locutor institucional profesional en español latinoamericano, timbre constante, cercanía, velocidad pausada y proyección pareja de principio a fin',
                            },
                          },
                        ]
                      : [
                          {
                            text: `${fixedAcousticDirective}${cleanText}`,
                          },
                        ],
                  },
                ],
                config: {
                  ...(isV38 ? {} : { temperature: 0.15 }),
                  responseModalities: ['AUDIO'],
                  speechConfig: {
                    voiceConfig: {
                      prebuiltVoiceConfig: {
                        voiceName: voiceToUse,
                      },
                    },
                  },
                },
              }),
            2
          );

        try {
          response = await callTts(safeVoice);
          usedModel = modelName;
          break;
        } catch (err: unknown) {
          // If a 3.8 TTS model rejects a specific voice alias, retry once with mapped standard voice
          const msg = err instanceof Error ? err.message : String(err);
          const mappedVoice = TTS_38_FALLBACK_VOICE[safeVoice];
          if (
            isV38 &&
            mappedVoice &&
            mappedVoice !== safeVoice &&
            (msg.includes('voice') || msg.includes('INVALID_ARGUMENT') || msg.includes('400'))
          ) {
            try {
              response = await callTts(mappedVoice);
              usedModel = modelName;
              break;
            } catch (voiceRetryErr: unknown) {
              lastError = voiceRetryErr;
              if (isDailyQuotaError(voiceRetryErr)) {
                modelQuotaCooldownUntil.set(modelName, Date.now() + 60 * 60 * 1000);
              }
              continue;
            }
          }

          lastError = err;
          if (isDailyQuotaError(err)) {
            modelQuotaCooldownUntil.set(modelName, Date.now() + 60 * 60 * 1000);
          }
        }
      }

      if (!response) {
        if (isQuotaExhaustedError(lastError)) {
          res.status(429).json({
            code: 'QUOTA_EXHAUSTED',
            error:
              'Se alcanzó el límite diario gratuito de locución neuronal (Gemini TTS). Puedes seleccionar una clave API con facturación habilitada en Settings > Secrets para ampliar la cuota.',
          });
          return;
        }
        throw lastError || new Error('No se pudo generar la locución neuronal con los modelos TTS.');
      }

      const parts = response.candidates?.[0]?.content?.parts ?? [];
      const audioPart = parts.find((p) => p.inlineData?.data);
      const audioBase64 = audioPart?.inlineData?.data;
      const mimeType =
        audioPart?.inlineData?.mimeType ||
        (usedModel.startsWith('gemini-3.8-') ? 'audio/wav' : 'audio/L16;codec=pcm;rate=24000');

      if (!audioBase64) {
        throw new Error('Gemini TTS no devolvió datos de audio para esta escena.');
      }

      res.json({
        audioBase64,
        mimeType,
        sampleRate: 24000,
        model: usedModel,
      });
    } catch (err: unknown) {
      console.error('[POST /api/tts] Error:', err);
      const message = err instanceof Error ? err.message : 'Error al generar la locución neuronal.';
      res.status(isQuotaExhaustedError(err) ? 429 : 500).json({
        code: isQuotaExhaustedError(err) ? 'QUOTA_EXHAUSTED' : 'TTS_ERROR',
        error: message,
      });
    }
  });

  // 3. Pixabay HD Video Search Proxy with Smart Cascading Fallbacks (up to 10 unique HD clips)
  app.post('/api/pixabay/search', async (req, res) => {
    try {
      const apiKey = req.header('x-pixabay-api-key')?.trim();
      if (!apiKey) {
        res.status(400).json({ error: 'Se requiere una Pixabay API Key válida.' });
        return;
      }

      const { query, fallbackQueries = [], perPage = 6 } = req.body ?? {};
      if (!query || typeof query !== 'string' || !query.trim()) {
        res.status(400).json({ error: 'Se requiere un término de búsqueda visual.' });
        return;
      }

      const safePerPage = Math.min(Math.max(Number(perPage) || 6, 3), 10);
      const cleanQuery = query.trim().slice(0, 100);
      const cleanFallbacks: string[] = Array.isArray(fallbackQueries)
        ? fallbackQueries
            .filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
            .map((q) => q.trim().slice(0, 100))
        : [];

      const seenIds = new Set<number>();
      const combinedHits: PixabayVideoHit[] = [];

      const appendUniqueHits = (hits: PixabayVideoHit[]) => {
        for (const hit of hits) {
          if (!seenIds.has(hit.id)) {
            seenIds.add(hit.id);
            combinedHits.push(hit);
            if (combinedHits.length >= 10) break;
          }
        }
      };

      // Primary query search
      const primaryHits = await fetchPixabayHits(apiKey, cleanQuery, safePerPage);
      appendUniqueHits(primaryHits);

      // If primary query returned < 4 results, cascade through fallbackQueries up to 10 unique clips
      if (combinedHits.length < 4) {
        const extraQueue = [...cleanFallbacks];
        // Also broaden multi-word primary query if needed
        const words = cleanQuery.split(/\s+/).filter((w) => w.length > 2);
        if (words.length > 2) {
          extraQueue.push(words.slice(0, 2).join(' '));
        }
        if (words.length > 1) {
          extraQueue.push(words[0]);
        }

        const queriedLower = new Set<string>([cleanQuery.toLowerCase()]);
        for (const fb of extraQueue) {
          if (combinedHits.length >= 10) break;
          const lower = fb.toLowerCase();
          if (queriedLower.has(lower)) continue;
          queriedLower.add(lower);

          try {
            const fbHits = await fetchPixabayHits(apiKey, fb, 6);
            appendUniqueHits(fbHits);
          } catch {
            // Continue cascading on non-fatal fallback search error
          }
        }
      }

      const clips = combinedHits
        .slice(0, 10)
        .map((hit) => {
          const preferred =
            (hit.videos?.medium?.url ? hit.videos.medium : null) ||
            (hit.videos?.large?.url ? hit.videos.large : null) ||
            (hit.videos?.small?.url ? hit.videos.small : null);
          if (!preferred?.url) return null;

          const thumbnail =
            hit.videos?.medium?.thumbnail ||
            hit.videos?.small?.thumbnail ||
            hit.videos?.tiny?.thumbnail ||
            hit.videos?.large?.thumbnail ||
            (hit.picture_id ? `https://i.vimeocdn.com/video/${hit.picture_id}_640x360.jpg` : '');

          return {
            id: hit.id,
            duration: hit.duration || 10,
            thumbnail,
            videoUrl: preferred.url,
            proxiedVideoUrl: `/api/media-proxy?url=${encodeURIComponent(preferred.url)}`,
            width: preferred.width || 1280,
            height: preferred.height || 720,
            photographer: hit.user || 'Pixabay Creator',
            pixabayUrl: hit.pageURL || `https://pixabay.com/videos/id-${hit.id}/`,
            tags: hit.tags || '',
          };
        })
        .filter(Boolean);

      res.json({ clips });
    } catch (err: unknown) {
      console.error('[POST /api/pixabay/search] Error:', err);
      const status = (err as { status?: number })?.status || 500;
      const message =
        err instanceof Error ? err.message : 'No se pudo conectar con la API de Pixabay.';
      res.status(status).json({ error: message });
    }
  });

  // 4. CORS-Safe Media Proxy for Pixabay Video Streams (prevents tainted canvas during MediaRecorder export)
  app.get('/api/media-proxy', async (req, res) => {
    try {
      const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
      if (!rawUrl || !isAllowedMediaUrl(rawUrl)) {
        res.status(400).send('URL de media no permitida.');
        return;
      }

      const upstreamHeaders: Record<string, string> = {};
      if (req.headers.range) {
        upstreamHeaders['Range'] = req.headers.range;
      }

      const upstream = await fetch(rawUrl, { headers: upstreamHeaders });
      if (!upstream.ok && upstream.status !== 206) {
        res.status(upstream.status).send('No se pudo cargar el clip de video.');
        return;
      }

      res.status(upstream.status);
      const contentType = upstream.headers.get('content-type') || 'video/mp4';
      res.setHeader('Content-Type', contentType);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=3600');

      const contentLength = upstream.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      const acceptRanges = upstream.headers.get('accept-ranges');
      if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);

      if (!upstream.body) {
        res.end();
        return;
      }

      const reader = upstream.body.getReader();
      req.on('close', () => {
        reader.cancel().catch(() => {});
      });

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!res.write(Buffer.from(value))) {
          await new Promise<void>((resolve) => res.once('drain', resolve));
        }
      }
      res.end();
    } catch (err) {
      console.error('[GET /api/media-proxy] Error:', err);
      if (!res.headersSent) {
        res.status(502).send('Error al transmitir el video.');
      } else {
        res.end();
      }
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`IDA Video Studio server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start IDA Video Studio server:', err);
  process.exit(1);
});
