import { GoogleGenAI } from '@google/genai';
import * as fs from 'node:fs';
import * as path from 'node:path';
import sharp from 'sharp';
import { PublishCategory, TemplateType } from '../types.js';
import { AppConfig } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { withRetry } from '../utils/retry.js';
import { getThemePalette } from './templates/shared.js';

const TEMPLATE_VISUAL_THEMES: Record<TemplateType, string> = {
  college_ranking: 'modern university campus architecture silhouette with subtle glowing geometric grid lines',
  college_comparison: 'abstract split-tone architectural symmetry with subtle light beams',
  placement_statistics: 'sleek corporate glass skyline and upward geometric data light trails',
  admission_announcement: 'prestigious university gate and academic hall in soft atmospheric lighting',
  exam_deadline: 'minimalist modern study desk and abstract clockwork geometry in deep navy tones',
  breaking_education_news: 'modern broadcast studio abstract light waves in deep navy and electric blue',
  educational_timeline: 'flowing upward light path through abstract academic arches',
  myth_versus_fact: 'clean architectural contrast light and shadow minimal geometry',
  step_by_step_guide: 'ascending minimal geometric stairs in deep navy and electric blue',
  college_fee_infographic: 'modern university library atrium with subtle gold and blue ambient glow',
};

/**
 * Selects a curated 1080x1920 wallpaper from assets/backgrounds/wallpapers/
 * matching the category when possible, or falls back to deterministic SVG generation.
 */
export async function generateFallbackBackground(
  outputPath: string,
  publishCategory?: PublishCategory,
  topic = ''
): Promise<string> {
  const wallpapersDir = path.join(path.dirname(outputPath), 'wallpapers');
  const defaultWallpapersDir = path.resolve(
    path.dirname(outputPath),
    '..',
    '..',
    'assets',
    'backgrounds',
    'wallpapers'
  );
  const candidateDir = fs.existsSync(wallpapersDir)
    ? wallpapersDir
    : fs.existsSync(defaultWallpapersDir)
    ? defaultWallpapersDir
    : null;

  if (candidateDir) {
    const allFiles = fs
      .readdirSync(candidateDir)
      .filter((f) => /\.(png|jpg|jpeg|webp)$/i.test(f))
      .sort();
    if (allFiles.length > 0) {
      const catMatches = publishCategory
        ? allFiles.filter((f) => f.includes(publishCategory))
        : [];
      const pool = catMatches.length > 0 ? catMatches : allFiles;
      let hash = 0;
      for (let i = 0; i < topic.length; i++) {
        hash = (hash * 31 + topic.charCodeAt(i)) >>> 0;
      }
      const chosen = pool[hash % pool.length];
      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.copyFileSync(path.join(candidateDir, chosen), outputPath);
      return outputPath;
    }
  }

  const palette = getThemePalette(publishCategory);
  const svg = `<svg width="1080" height="1920" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${palette.bgDeep}"/>
        <stop offset="50%" stop-color="${palette.cardBg}"/>
        <stop offset="100%" stop-color="${palette.bgDeep}"/>
      </linearGradient>
      <radialGradient id="glow1" cx="20%" cy="22%" r="45%">
        <stop offset="0%" stop-color="${palette.primaryAccent}" stop-opacity="0.28"/>
        <stop offset="100%" stop-color="${palette.primaryAccent}" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="glow2" cx="85%" cy="78%" r="40%">
        <stop offset="0%" stop-color="${palette.highlight}" stop-opacity="0.16"/>
        <stop offset="100%" stop-color="${palette.highlight}" stop-opacity="0"/>
      </radialGradient>
      <pattern id="grid" width="60" height="60" patternUnits="userSpaceOnUse">
        <path d="M 60 0 L 0 0 0 60" fill="none" stroke="${palette.secondaryAccent}" stroke-opacity="0.06" stroke-width="1"/>
      </pattern>
    </defs>
    <rect width="1080" height="1920" fill="url(#bgGrad)"/>
    <rect width="1080" height="1920" fill="url(#grid)"/>
    <rect width="1080" height="1920" fill="url(#glow1)"/>
    <rect width="1080" height="1920" fill="url(#glow2)"/>
  </svg>`;

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  await sharp(Buffer.from(svg)).png().toFile(outputPath);
  return outputPath;
}

/**
 * Generates a 1080x1920 category-themed background using Gemini image generation,
 * darkened with a legibility scrim so programmatic SVG text remains crisp.
 */
export async function generateBackground(
  templateType: TemplateType,
  topic: string,
  outputPath: string,
  config: AppConfig,
  publishCategory?: PublishCategory
): Promise<string> {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });

  if (!config.geminiApiKey) {
    logger.warn('generateBackground', 'No GEMINI_API_KEY configured; using curated wallpaper background');
    return generateFallbackBackground(outputPath, publishCategory, topic);
  }

  const theme = TEMPLATE_VISUAL_THEMES[templateType];
  const palettePrompt =
    publishCategory === 'mba'
      ? 'Color palette: premium navy (#071426), rich teal (#0D9488) corporate accents, and subtle warm gold (#F59E0B) highlights. Theme: modern business school / corporate skyline.'
      : publishCategory === 'news'
      ? 'Color palette: deep editorial slate-navy (#090D16), subtle crimson (#E11D48) and amber (#F59E0B) broadcast light waves. Theme: modern education news studio.'
      : 'Color palette: deep navy blue (#060F22), electric blue (#2563EB) engineering accents, and subtle yellow (#FACC15) highlights. Theme: modern engineering campus / technology.';

  const prompt = `Create a vertical 9:16 atmospheric background illustration for an educational infographic about "${topic}".
Visual theme: ${theme}.
${palettePrompt}
CRITICAL CONSTRAINTS:
- NO text, NO letters, NO numbers, NO words, NO logos, NO watermarks anywhere in the image.
- Keep the center area dark, clean, and low-clutter so white and bright typography placed on top will be highly readable.`;

  try {
    const rawBuffer = await withRetry(
      async () => {
        const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });
        const response = await ai.models.generateContent({
          model: config.geminiImageModel,
          contents: prompt,
          config: {
            responseModalities: ['IMAGE'],
            imageConfig: {
              aspectRatio: '9:16',
            },
          },
        });

        const candidate = response.candidates?.[0];
        const parts = candidate?.content?.parts || [];
        for (const part of parts) {
          if (part.inlineData?.data) {
            return Buffer.from(part.inlineData.data, 'base64');
          }
        }
        throw new Error('Gemini image response did not contain inlineData');
      },
      { maxAttempts: 3, stage: 'generateBackground' }
    );

    // Resize to exact 1080x1920 and composite a subtle dark navy scrim for guaranteed contrast
    const scrimSvg = Buffer.from(
      `<svg width="1080" height="1920" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="scrim" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#050B18" stop-opacity="0.82"/>
            <stop offset="50%" stop-color="#07132A" stop-opacity="0.72"/>
            <stop offset="100%" stop-color="#050B18" stop-opacity="0.88"/>
          </linearGradient>
        </defs>
        <rect width="1080" height="1920" fill="url(#scrim)"/>
      </svg>`
    );

    await sharp(rawBuffer)
      .resize(1080, 1920, { fit: 'cover', position: 'center' })
      .composite([{ input: scrimSvg, top: 0, left: 0 }])
      .png()
      .toFile(outputPath);

    logger.info('generateBackground', `Generated Gemini background at ${outputPath}`);
    return outputPath;
  } catch (err) {
    logger.warn(
      'generateBackground',
      'Gemini image generation failed; falling back to deterministic SVG background',
      err
    );
    return generateFallbackBackground(outputPath, publishCategory, topic);
  }
}
