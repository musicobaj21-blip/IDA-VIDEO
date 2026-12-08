import { BRAND_PROFILES } from '../data/presets';
import type {
  AspectFormat,
  BrandProfileId,
  LogoPosition,
  SceneItem,
} from '../types/studio';

export interface RenderFrameParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  aspectFormat: AspectFormat;
  scene: SceneItem;
  sceneElapsed: number;
  sceneDuration: number;
  totalElapsed: number;
  totalDuration: number;
  brandProfileId: BrandProfileId;
  showSubtitles: boolean;
  mediaSource: HTMLVideoElement | HTMLImageElement | null;
  prevMediaSource?: HTMLVideoElement | HTMLImageElement | null;
  prevKenBurnsVariant?: number;
  logoSource: HTMLImageElement | HTMLCanvasElement | null;
  logoPosition: LogoPosition;
  logoWidth: number;
  logoOpacity: number;
  logoNoBackground: boolean;
}

function easeOutCubic(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - clamped, 3);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const test = `${current} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const remaining = words.slice(i).join(' ');
        let clipped = remaining;
        while (clipped.length > 4 && ctx.measureText(clipped).width > maxWidth) {
          clipped = `${clipped.slice(0, -4).trim()}…`;
        }
        lines.push(clipped);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines;
}

function getActiveSubtitleChunk(
  narration: string,
  sceneElapsed: number,
  sceneDuration: number,
  voiceBufferDuration: number | undefined,
  isVertical: boolean
): string {
  const clean = narration.trim();
  if (!clean) return '';

  const words = clean.split(/\s+/);
  const wordsPerChunk = isVertical ? 6 : 9;
  const chunks: string[] = [];

  for (let i = 0; i < words.length; i += wordsPerChunk) {
    chunks.push(words.slice(i, i + wordsPerChunk).join(' '));
  }
  if (chunks.length === 0) return '';

  // Account for 0.15s lead silence and 0.45s tail silence inside the mastered voice buffer
  const leadSilence = 0.15;
  const speechWindow = voiceBufferDuration
    ? Math.max(0.8, voiceBufferDuration - 0.6)
    : Math.max(1.2, sceneDuration - 0.6);
  const progress = Math.min(0.999, Math.max(0, (sceneElapsed - leadSilence) / speechWindow));

  const totalChars = chunks.reduce((sum, c) => sum + c.length, 0) || 1;
  let acc = 0;
  for (const chunk of chunks) {
    acc += chunk.length / totalChars;
    if (progress <= acc) return chunk;
  }
  return chunks[chunks.length - 1];
}

function drawCoverMediaWithKenBurns(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLImageElement,
  canvasW: number,
  canvasH: number,
  progress: number,
  variant: number
) {
  const isVideo = source instanceof HTMLVideoElement;
  const srcW = isVideo ? source.videoWidth : source.naturalWidth;
  const srcH = isVideo ? source.videoHeight : source.naturalHeight;

  if (!srcW || !srcH) return;

  // Compute cover dimensions
  const canvasRatio = canvasW / canvasH;
  const srcRatio = srcW / srcH;

  let baseDrawW: number;
  let baseDrawH: number;
  if (srcRatio > canvasRatio) {
    baseDrawH = canvasH;
    baseDrawW = canvasH * srcRatio;
  } else {
    baseDrawW = canvasW;
    baseDrawH = canvasW / srcRatio;
  }

  // Smooth Ken Burns trajectories (gentler on video, fuller on stills)
  const motionIntensity = isVideo ? 0.035 : 0.11;
  const p = Math.min(1, Math.max(0, progress));
  let scale = 1.0 + motionIntensity * p;
  let panXRatio = 0;
  let panYRatio = 0;

  switch (variant % 6) {
    case 0: // Slow zoom in, gentle drift right
      scale = 1.02 + motionIntensity * p;
      panXRatio = -0.02 + 0.04 * p;
      break;
    case 1: // Slow zoom out, gentle drift left
      scale = 1.02 + motionIntensity * (1 - p);
      panXRatio = 0.025 - 0.05 * p;
      break;
    case 2: // Zoom in + gentle upward pan
      scale = 1.03 + motionIntensity * p;
      panYRatio = 0.02 - 0.04 * p;
      break;
    case 3: // Drift right-to-left with subtle zoom
      scale = 1.06 + motionIntensity * 0.6 * p;
      panXRatio = 0.03 - 0.06 * p;
      break;
    case 4: // Gentle zoom in center-top
      scale = 1.01 + motionIntensity * p;
      panYRatio = -0.015 + 0.03 * p;
      break;
    default: // Gentle zoom out + drift right
      scale = 1.02 + motionIntensity * (1 - p);
      panXRatio = -0.025 + 0.05 * p;
      break;
  }

  const drawW = baseDrawW * scale;
  const drawH = baseDrawH * scale;
  const extraW = drawW - canvasW;
  const extraH = drawH - canvasH;
  const x = (canvasW - drawW) / 2 + panXRatio * Math.min(canvasW, extraW * 3 + 40);
  const y = (canvasH - drawH) / 2 + panYRatio * Math.min(canvasH, extraH * 3 + 40);

  ctx.drawImage(source, x, y, drawW, drawH);
}

export function renderVideoFrame(params: RenderFrameParams) {
  const {
    ctx,
    width,
    height,
    aspectFormat,
    scene,
    sceneElapsed,
    sceneDuration,
    totalElapsed,
    totalDuration,
    brandProfileId,
    showSubtitles,
    mediaSource,
    prevMediaSource,
    prevKenBurnsVariant,
    logoSource,
    logoPosition,
    logoWidth,
    logoOpacity,
    logoNoBackground,
  } = params;

  const isVertical = aspectFormat === '9:16';
  const brand = BRAND_PROFILES[brandProfileId];
  const progress = Math.min(1, Math.max(0, sceneElapsed / Math.max(0.1, sceneDuration)));

  ctx.save();

  // 1. Clean warm architectural fallback backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#1E293B');
  bgGrad.addColorStop(1, '#0F172A');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Render Pixabay HD MP4 video or high-res local B-Roll with smooth 0.35s crossfade between clips
  const isSourceReady = (src: HTMLVideoElement | HTMLImageElement | null | undefined) => {
    if (!src) return false;
    return src instanceof HTMLVideoElement
      ? src.readyState >= 2 && src.videoWidth > 0
      : src.complete && src.naturalWidth > 0;
  };

  const CROSSFADE_SEC = 0.35;
  const isCrossfading = scene.sceneNumber > 1 && sceneElapsed < CROSSFADE_SEC;
  const crossfadeAlpha = isCrossfading ? easeOutCubic(sceneElapsed / CROSSFADE_SEC) : 1;

  if (isCrossfading && isSourceReady(prevMediaSource) && prevMediaSource) {
    drawCoverMediaWithKenBurns(
      ctx,
      prevMediaSource,
      width,
      height,
      1.0,
      prevKenBurnsVariant ?? Math.max(0, scene.kenBurnsVariant - 1)
    );
  }

  if (isSourceReady(mediaSource) && mediaSource) {
    ctx.save();
    if (isCrossfading && isSourceReady(prevMediaSource)) {
      ctx.globalAlpha = crossfadeAlpha;
    }
    drawCoverMediaWithKenBurns(ctx, mediaSource, width, height, progress, scene.kenBurnsVariant);
    ctx.restore();
  }

  // Fallback subtle fade if no previous clip was available during crossfade
  if (isCrossfading && !isSourceReady(prevMediaSource)) {
    const fadeAlpha = 1 - crossfadeAlpha;
    ctx.fillStyle = `rgba(15, 23, 42, ${fadeAlpha * 0.45})`;
    ctx.fillRect(0, 0, width, height);
  }

  // 3. Elegant editorial gradient scrims for crisp legibility
  const bottomScrim = ctx.createLinearGradient(0, height * 0.32, 0, height);
  bottomScrim.addColorStop(0, 'rgba(15, 23, 42, 0.0)');
  bottomScrim.addColorStop(0.42, 'rgba(15, 23, 42, 0.28)');
  bottomScrim.addColorStop(0.75, 'rgba(15, 23, 42, 0.68)');
  bottomScrim.addColorStop(1, 'rgba(15, 23, 42, 0.88)');
  ctx.fillStyle = bottomScrim;
  ctx.fillRect(0, height * 0.32, width, height * 0.68);

  // Subtle top vignette for logo contrast
  const topScrim = ctx.createLinearGradient(0, 0, 0, height * 0.22);
  topScrim.addColorStop(0, 'rgba(15, 23, 42, 0.42)');
  topScrim.addColorStop(1, 'rgba(15, 23, 42, 0.0)');
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, width, height * 0.22);

  // 4. Institutional Logo / Typographic Seal (Configurable Corner, Exact Aspect Ratio & Opacity)
  const padX = isVertical ? 44 : 56;
  const padTop = isVertical ? 48 : 38;
  const padBottom = isVertical ? 48 : 34;

  const hasValidLogo =
    logoSource instanceof HTMLCanvasElement
      ? logoSource.width > 0 && logoSource.height > 0
      : Boolean(logoSource && logoSource.complete && logoSource.naturalWidth > 0);

  if (hasValidLogo && logoSource) {
    const natW =
      logoSource instanceof HTMLCanvasElement ? logoSource.width : logoSource.naturalWidth;
    const natH =
      logoSource instanceof HTMLCanvasElement ? logoSource.height : logoSource.naturalHeight;

    // Preserve exact original proportion (naturalWidth / naturalHeight) without any distortion
    const lw = Math.min(220, Math.max(60, logoWidth));
    const lh = lw * (natH / natW);

    let lx = width - padX - lw;
    let ly = padTop;
    if (logoPosition === 'top-left') {
      lx = padX;
      ly = padTop;
    } else if (logoPosition === 'bottom-right') {
      lx = width - padX - lw;
      ly = height - padBottom - lh;
    }

    ctx.save();
    ctx.globalAlpha = Math.min(1, Math.max(0.6, logoOpacity));

    if (!logoNoBackground) {
      const boxPadX = 14;
      const boxPadY = 10;
      drawRoundedRect(ctx, lx - boxPadX, ly - boxPadY, lw + boxPadX * 2, lh + boxPadY * 2, 12);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.shadowColor = 'rgba(15, 23, 42, 0.25)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 4;
      ctx.fill();
      ctx.shadowColor = 'transparent';
    } else {
      ctx.shadowColor = 'rgba(15, 23, 42, 0.35)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 2;
    }

    ctx.drawImage(logoSource, lx, ly, lw, lh);
    ctx.restore();
  } else {
    // Crisp typographic institutional seal ("INC" / "IDA")
    const sealH = isVertical ? 54 : 50;
    const sealW = isVertical ? 164 : 178;
    const sx = width - padX - sealW;
    const sy = padTop;

    ctx.save();
    drawRoundedRect(ctx, sx, sy, sealW, sealH, 10);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 4;
    ctx.fill();
    ctx.restore();

    // Accent square mark inside seal
    const markSize = sealH - 16;
    drawRoundedRect(ctx, sx + 8, sy + 8, markSize, markSize, 7);
    ctx.fillStyle = brand.accentColor;
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${isVertical ? 15 : 14}px "Plus Jakarta Sans", Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(brand.shortCode, sx + 8 + markSize / 2, sy + 8 + markSize / 2 + 0.5);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F172A';
    ctx.font = `700 ${isVertical ? 13 : 13}px "Plus Jakarta Sans", Inter, sans-serif`;
    ctx.fillText(
      brand.institution === 'ida' ? 'IDA CHILE' : 'INC CHILE',
      sx + 16 + markSize,
      sy + sealH / 2 - 7
    );
    ctx.fillStyle = '#64748B';
    ctx.font = `500 ${isVertical ? 10 : 10}px Inter, sans-serif`;
    ctx.fillText(
      brand.institution === 'ida' ? 'Música y Artes' : 'Terapias y Salud',
      sx + 16 + markSize,
      sy + sealH / 2 + 8
    );
  }

  // 5. Scene Counter Micro-Indicator (auto-moves to Top-Right if custom logo is in Top-Left)
  const counterOnRight = hasValidLogo && logoPosition === 'top-left';
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.font = `600 ${isVertical ? 14 : 13}px "JetBrains Mono", monospace`;
  ctx.textBaseline = 'middle';
  if (counterOnRight) {
    ctx.textAlign = 'right';
    ctx.fillText(`0${scene.sceneNumber}`, width - padX, padTop + 14);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.fillRect(width - padX - 50, padTop + 13, 24, 2);
  } else {
    ctx.textAlign = 'left';
    ctx.fillText(`0${scene.sceneNumber}`, padX, padTop + 14);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.fillRect(padX + 26, padTop + 13, 24, 2);
  }
  ctx.restore();

  // 6. Animated Lower-Third Institutional Card
  const introT = easeOutCubic(Math.min(1, sceneElapsed / 0.55));
  const slideOffset = (1 - introT) * 20;

  const titleFontSize = isVertical ? 36 : 38;
  const badgeFontSize = isVertical ? 13 : 13;
  const maxTitleWidth = isVertical ? width - padX * 2 - 44 : Math.min(780, width - padX * 2 - 48);

  ctx.font = `700 ${titleFontSize}px "Plus Jakarta Sans", Inter, sans-serif`;
  const titleLines = wrapLines(ctx, scene.onScreenTitle || 'Formación Institucional', maxTitleWidth, 3);
  const titleLineHeight = titleFontSize * 1.24;

  const cardPadX = isVertical ? 24 : 28;
  const cardPadY = isVertical ? 20 : 20;
  const badgeH = 26;
  const cardH = cardPadY * 2 + badgeH + 12 + titleLines.length * titleLineHeight + 8;

  // Compute exact card width tightly fitting content with min width
  let widestTitle = 280;
  for (const line of titleLines) {
    widestTitle = Math.max(widestTitle, ctx.measureText(line).width);
  }
  const cardW = isVertical
    ? width - padX * 2
    : Math.min(width - padX * 2, Math.max(460, widestTitle + cardPadX * 2 + 12));

  // Position Lower-Third above subtitles
  const subtitleReserve = showSubtitles ? (isVertical ? 190 : 124) : isVertical ? 84 : 56;
  const cardX = padX;
  const cardY = height - subtitleReserve - cardH + slideOffset;

  ctx.save();
  ctx.globalAlpha = introT;

  // Frosted dark glass card with crisp subtle white border
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 14);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.76)';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.34)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1.25;
  ctx.stroke();

  // Brand accent badge inside Lower-Third
  const badgeText = (scene.badge || 'MÓDULO DESTACADO').toUpperCase();
  ctx.font = `700 ${badgeFontSize}px Inter, sans-serif`;
  const badgeW = Math.min(cardW - cardPadX * 2, ctx.measureText(badgeText).width + 24);
  const bx = cardX + cardPadX;
  const by = cardY + cardPadY;

  drawRoundedRect(ctx, bx, by, badgeW, badgeH, 6);
  ctx.fillStyle = brand.accentColor;
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, bx + 12, by + badgeH / 2 + 0.5);

  // On-Screen Title lines
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${titleFontSize}px "Plus Jakarta Sans", Inter, sans-serif`;
  ctx.textBaseline = 'top';
  const titleStartY = by + badgeH + 12;
  titleLines.forEach((line, i) => {
    ctx.fillText(line, bx, titleStartY + i * titleLineHeight);
  });

  // Subtle scene progress line at bottom of Lower-Third card
  const barY = cardY + cardH - 6;
  const barW = cardW - cardPadX * 2;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  drawRoundedRect(ctx, bx, barY, barW, 3, 2);
  ctx.fill();

  ctx.fillStyle = brand.accentColor;
  drawRoundedRect(ctx, bx, barY, Math.max(8, barW * progress), 3, 2);
  ctx.fill();

  ctx.restore();

  // 7. Synchronized Dynamic Subtitles
  if (showSubtitles && scene.narration.trim()) {
    const activeChunk = getActiveSubtitleChunk(
      scene.narration,
      sceneElapsed,
      sceneDuration,
      scene.audioBuffer?.duration,
      isVertical
    );

    if (activeChunk) {
      const subFontSize = isVertical ? 26 : 24;
      ctx.font = `600 ${subFontSize}px Inter, sans-serif`;
      const maxSubW = isVertical ? width - 92 : Math.min(920, width - 160);
      const subLines = wrapLines(ctx, activeChunk, maxSubW, 2);
      const subLineH = subFontSize * 1.32;

      let widestSub = 0;
      for (const line of subLines) {
        widestSub = Math.max(widestSub, ctx.measureText(line).width);
      }

      const pillPadX = 24;
      const pillPadY = 12;
      const pillW = widestSub + pillPadX * 2;
      const pillH = subLines.length * subLineH + pillPadY * 2 - 4;
      const pillX = (width - pillW) / 2;
      const pillY = height - (isVertical ? 142 : 90) - pillH / 2 + 12;

      ctx.save();
      drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 10);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#F8FAFC';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      subLines.forEach((line, idx) => {
        ctx.fillText(line, width / 2, pillY + pillPadY + idx * subLineH);
      });
      ctx.restore();
    }
  }

  // 8. Global Video Progress Hairline at Very Bottom Edge
  const globalProg = totalDuration > 0 ? Math.min(1, Math.max(0, totalElapsed / totalDuration)) : 0;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(0, height - 4, width, 4);
  ctx.fillStyle = brand.accentColor;
  ctx.fillRect(0, height - 4, width * globalProg, 4);

  ctx.restore();
}
