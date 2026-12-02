import { Resvg } from '@resvg/resvg-js';
import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { promisify } from 'node:util';
import { GeneratedScript, PublishedVideoRecord } from '../types.js';
import {
  escapeXml,
  getThemePalette,
  ThemePalette,
  wrapText,
} from '../design/templates/shared.js';
import { AppConfig } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { withRetry } from '../utils/retry.js';
import { buildAudioFilter, selectLicensedMusicTrack } from './addMusic.js';
import { getFfmpegPath } from './ffmpegResolver.js';

const execFileAsync = promisify(execFile);

function renderOverlayBannerPng(
  badge: string,
  text: string,
  accentColor: string,
  outPath: string,
  fontFiles: string[],
  palette: ThemePalette
): void {
  const lines = wrapText(text, 34, 2);
  const svg = `<svg width="960" height="150" viewBox="0 0 960 150" xmlns="http://www.w3.org/2000/svg">
    <rect x="0" y="0" width="960" height="150" rx="22" fill="${palette.bgDeep}" fill-opacity="0.92" stroke="${accentColor}" stroke-width="3"/>
    <rect x="20" y="18" width="210" height="32" rx="8" fill="${accentColor}"/>
    <text x="125" y="40" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="900" fill="${palette.bgDeep}" text-anchor="middle">${escapeXml(badge.toUpperCase())}</text>
    ${lines
      .map(
        (line, idx) =>
          `<text x="24" y="${88 + idx * 36}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="28" font-weight="800" fill="${palette.white}">${escapeXml(line)}</text>`
      )
      .join('\n')}
  </svg>`;

  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 960 },
    font: { fontFiles, loadSystemFonts: true, defaultFontFamily: 'Inter' },
  });
  fs.writeFileSync(outPath, resvg.render().asPng());
}

export function calculateVideoDuration(script: GeneratedScript): number {
  const wordCount = [
    script.hook,
    script.opening,
    ...script.sections.flatMap((s) => [s.title, ...s.points]),
    script.takeaway,
    script.cta,
  ]
    .join(' ')
    .split(/\s+/).length;

  // Target 22-32 seconds based on content density
  const estimated = Math.round(18 + wordCount / 8);
  return Math.max(22, Math.min(32, estimated));
}

export async function generateVideo(
  posterPath: string,
  script: GeneratedScript,
  outputVideoPath: string,
  config: AppConfig,
  recentVideos: PublishedVideoRecord[],
  slug: string
): Promise<{ videoPath: string; musicTrack: string; durationSeconds: number }> {
  if (!fs.existsSync(posterPath)) {
    throw new Error(`Poster file not found: ${posterPath}`);
  }

  fs.mkdirSync(path.dirname(outputVideoPath), { recursive: true });
  const durationSeconds = calculateVideoDuration(script);
  const fps = 30;
  const totalFrames = durationSeconds * fps;

  const { filePath: musicPath, filename: musicTrack } = await selectLicensedMusicTrack(
    config.paths.musicDir,
    recentVideos
  );

  // Create timed motion overlay cards in a temporary folder inside logs/
  const tempDir = path.join(config.paths.logsDir, `overlays-${slug}`);
  fs.mkdirSync(tempDir, { recursive: true });

  const fontFiles = fs.existsSync(config.paths.fontsDir)
    ? fs
        .readdirSync(config.paths.fontsDir)
        .filter((f) => /\.(ttf|otf)$/i.test(f))
        .map((f) => path.join(config.paths.fontsDir, f))
    : [];

  const palette = getThemePalette(script.publish_category);
  const hookOverlay = path.join(tempDir, 'hook.png');
  const statOverlay = path.join(tempDir, 'stat.png');
  const ctaOverlay = path.join(tempDir, 'cta.png');

  renderOverlayBannerPng('01 • HOOK', script.hook, palette.highlight, hookOverlay, fontFiles, palette);
  const topStat = script.statistics[0];
  renderOverlayBannerPng(
    'KEY FACT',
    topStat ? `${topStat.label}: ${topStat.value}` : script.opening,
    palette.secondaryAccent,
    statOverlay,
    fontFiles,
    palette
  );
  const ctaLabel = script.contact_cta ? 'ADMISSION GUIDANCE' : 'COLLEGE ARENA';
  const ctaText = script.contact_cta || script.cta;
  renderOverlayBannerPng(ctaLabel, ctaText, palette.highlight, ctaOverlay, fontFiles, palette);

  const ffmpeg = getFfmpegPath();

  // Animated Ken Burns zoom + smooth progress bar + timed overlay cards + normalized audio
  const filterComplex = [
    // Subtle slow zoom (1.0 -> 1.07) on the 1080x1920 poster at 30fps
    `[0:v]scale=2160:3840,zoompan=z='min(1.07,1+0.07*on/${totalFrames})':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=1080x1920:fps=${fps},format=yuv420p[bg]`,
    // Timed overlays for storytelling rhythm (0-3s hook, 8-16s key stat, 21-end CTA)
    `[bg][2:v]overlay=x=60:y=1838:enable='between(t,0.3,3.2)'[v1]`,
    `[v1][3:v]overlay=x=60:y=1838:enable='between(t,8.0,15.5)'[v2]`,
    `[v2][4:v]overlay=x=60:y=1838:enable='between(t,${Math.max(16, durationSeconds - 6)},${durationSeconds})'[v3]`,
    // Animated bottom progress bar (theme border track + highlight progress)
    `[v3]drawbox=x=0:y=1906:w=1080:h=14:color=${palette.border}@0.75:t=fill[v4]`,
    `[v4]drawbox=x=0:y=1906:w='min(1080,trunc(1080*t/${durationSeconds}))':h=14:color=${palette.highlight}@0.95:t=fill[vout]`,
    // Audio normalization + fade-in/out
    `[1:a]${buildAudioFilter(durationSeconds, false)}[aout]`,
  ].join(';');

  await withRetry(
    async () => {
      logger.info(
        'generateVideo',
        `Rendering ${durationSeconds}s MP4 (1080x1920 @ ${fps}fps) with music "${musicTrack}"`
      );
      await execFileAsync(
        ffmpeg,
        [
          '-y',
          '-loop',
          '1',
          '-t',
          String(durationSeconds),
          '-i',
          posterPath,
          '-i',
          musicPath,
          '-i',
          hookOverlay,
          '-i',
          statOverlay,
          '-i',
          ctaOverlay,
          '-filter_complex',
          filterComplex,
          '-map',
          '[vout]',
          '-map',
          '[aout]',
          '-c:v',
          'libx264',
          '-preset',
          'medium',
          '-crf',
          '20',
          '-pix_fmt',
          'yuv420p',
          '-r',
          String(fps),
          '-c:a',
          'aac',
          '-b:a',
          '192k',
          '-movflags',
          '+faststart',
          '-t',
          String(durationSeconds),
          outputVideoPath,
        ],
        { maxBuffer: 20 * 1024 * 1024 }
      );
    },
    { maxAttempts: 3, stage: 'generateVideo' }
  );

  // Clean up temporary overlay PNGs
  try {
    fs.rmSync(tempDir, { recursive: true, force: true });
  } catch {
    // Non-fatal cleanup error
  }

  logger.info('generateVideo', `Rendered video saved to ${outputVideoPath}`);
  return {
    videoPath: outputVideoPath,
    musicTrack,
    durationSeconds,
  };
}
