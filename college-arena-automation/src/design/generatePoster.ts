import { Resvg } from '@resvg/resvg-js';
import * as fs from 'node:fs';
import * as path from 'node:path';
import sharp from 'sharp';
import { GeneratedScript } from '../types.js';
import { AppConfig } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { generateBackground } from './generateBackground.js';
import { renderPosterSvg } from './templates/index.js';
import { CANVAS_HEIGHT, CANVAS_WIDTH, getThemePalette } from './templates/shared.js';

function findCustomLogo(brandingDir: string): string | null {
  if (!fs.existsSync(brandingDir)) return null;
  const candidates = ['logo.png', 'college-arena-logo.png', 'logo.webp'];
  for (const name of candidates) {
    const p = path.join(brandingDir, name);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function collectFontFiles(fontsDir: string): string[] {
  if (!fs.existsSync(fontsDir)) return [];
  return fs
    .readdirSync(fontsDir)
    .filter((f) => /\.(ttf|otf)$/i.test(f))
    .map((f) => path.join(fontsDir, f));
}

export async function generatePoster(
  script: GeneratedScript,
  outputPath: string,
  config: AppConfig,
  slug: string
): Promise<string> {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });

  const bgPath = path.join(config.paths.backgroundsDir, `generated-${slug}.png`);
  await generateBackground(
    script.template_type,
    script.topic,
    bgPath,
    config,
    script.publish_category
  );

  const logoPath = findCustomLogo(config.paths.brandingDir);
  const svgString = renderPosterSvg(script, Boolean(logoPath));

  const fontFiles = collectFontFiles(config.paths.fontsDir);
  const resvg = new Resvg(svgString, {
    fitTo: { mode: 'width', value: CANVAS_WIDTH },
    font: {
      fontFiles,
      loadSystemFonts: true,
      defaultFontFamily: 'Inter',
    },
  });

  const renderedOverlay = resvg.render().asPng();

  const palette = getThemePalette(script.publish_category);

  // Crop/fit the hero image into the upper brochure hero band (y=136..536)
  const heroBand = await sharp(bgPath)
    .resize(CANVAS_WIDTH, 400, { fit: 'cover', position: 'center' })
    .png()
    .toBuffer();

  const composites: sharp.OverlayOptions[] = [
    { input: heroBand, top: 136, left: 0 },
    { input: renderedOverlay, top: 0, left: 0 },
  ];

  if (logoPath) {
    const resizedLogo = await sharp(logoPath)
      .resize(70, 70, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
    composites.push({ input: resizedLogo, top: 34, left: 44 });
  }

  await sharp({
    create: {
      width: CANVAS_WIDTH,
      height: CANVAS_HEIGHT,
      channels: 4,
      background: palette.canvasBg,
    },
  })
    .composite(composites)
    .png({ quality: 95 })
    .toFile(outputPath);

  const meta = await sharp(outputPath).metadata();
  if (meta.width !== CANVAS_WIDTH || meta.height !== CANVAS_HEIGHT) {
    throw new Error(
      `Poster dimension mismatch: expected ${CANVAS_WIDTH}x${CANVAS_HEIGHT}, got ${meta.width}x${meta.height}`
    );
  }

  logger.info('generatePoster', `Poster generated at ${outputPath} (${meta.width}x${meta.height})`);
  return outputPath;
}
