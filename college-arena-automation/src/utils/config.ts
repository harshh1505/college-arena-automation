import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PROJECT_ROOT = path.resolve(__dirname, '..', '..');

dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });

export interface AppConfig {
  projectRoot: string;
  geminiApiKey: string;
  searchApiKey: string;
  searchProvider: 'tavily' | 'serper' | 'auto';
  youtubeClientId: string;
  youtubeClientSecret: string;
  youtubeRefreshToken: string;
  youtubeChannelId: string;
  geminiTextModel: string;
  geminiImageModel: string;
  youtubePrivacyStatus: 'public' | 'unlisted' | 'private';
  dryRun: boolean;
  forceRun: boolean;
  paths: {
    assetsDir: string;
    brandingDir: string;
    musicDir: string;
    fontsDir: string;
    backgroundsDir: string;
    outputDir: string;
    postersDir: string;
    videosDir: string;
    metadataDir: string;
    historyDir: string;
    publishedTopicsFile: string;
    publishedVideosFile: string;
    analyticsFile: string;
    logsDir: string;
  };
}

export function loadConfig(): AppConfig {
  const privacyRaw = (process.env.YOUTUBE_PRIVACY_STATUS || 'public').toLowerCase();
  const youtubePrivacyStatus: 'public' | 'unlisted' | 'private' =
    privacyRaw === 'unlisted' || privacyRaw === 'private' ? privacyRaw : 'public';

  const providerRaw = (process.env.SEARCH_PROVIDER || 'auto').toLowerCase();
  const searchProvider: 'tavily' | 'serper' | 'auto' =
    providerRaw === 'tavily' || providerRaw === 'serper' ? providerRaw : 'auto';

  return {
    projectRoot: PROJECT_ROOT,
    geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
    searchApiKey: process.env.SEARCH_API_KEY?.trim() || '',
    searchProvider,
    youtubeClientId: process.env.YOUTUBE_CLIENT_ID?.trim() || '',
    youtubeClientSecret: process.env.YOUTUBE_CLIENT_SECRET?.trim() || '',
    youtubeRefreshToken: process.env.YOUTUBE_REFRESH_TOKEN?.trim() || '',
    youtubeChannelId: process.env.YOUTUBE_CHANNEL_ID?.trim() || '',
    geminiTextModel: process.env.GEMINI_TEXT_MODEL?.trim() || 'gemini-2.5-flash',
    geminiImageModel: process.env.GEMINI_IMAGE_MODEL?.trim() || 'gemini-3.1-flash-image',
    youtubePrivacyStatus,
    dryRun: process.env.DRY_RUN === 'true',
    forceRun: process.env.FORCE_RUN === 'true',
    paths: {
      assetsDir: path.join(PROJECT_ROOT, 'assets'),
      brandingDir: path.join(PROJECT_ROOT, 'assets', 'branding'),
      musicDir: path.join(PROJECT_ROOT, 'assets', 'music'),
      fontsDir: path.join(PROJECT_ROOT, 'assets', 'fonts'),
      backgroundsDir: path.join(PROJECT_ROOT, 'assets', 'backgrounds'),
      outputDir: path.join(PROJECT_ROOT, 'output'),
      postersDir: path.join(PROJECT_ROOT, 'output', 'posters'),
      videosDir: path.join(PROJECT_ROOT, 'output', 'videos'),
      metadataDir: path.join(PROJECT_ROOT, 'output', 'metadata'),
      historyDir: path.join(PROJECT_ROOT, 'history'),
      publishedTopicsFile: path.join(PROJECT_ROOT, 'history', 'published_topics.json'),
      publishedVideosFile: path.join(PROJECT_ROOT, 'history', 'published_videos.json'),
      analyticsFile: path.join(PROJECT_ROOT, 'history', 'analytics.json'),
      logsDir: path.join(PROJECT_ROOT, 'logs'),
    },
  };
}

export interface ConfigValidationOptions {
  requireGemini?: boolean;
  requireSearch?: boolean;
  requireYoutube?: boolean;
}

/**
 * Validates required environment variables and reports ONLY missing variable names,
 * never printing any secret values.
 */
export function validateConfig(
  config: AppConfig,
  options: ConfigValidationOptions = {
    requireGemini: true,
    requireSearch: true,
    requireYoutube: true,
  }
): { valid: boolean; missing: string[] } {
  const missing: string[] = [];

  if (options.requireGemini !== false && !config.geminiApiKey) {
    missing.push('GEMINI_API_KEY');
  }
  if (options.requireSearch !== false && !config.searchApiKey) {
    missing.push('SEARCH_API_KEY');
  }
  if (options.requireYoutube !== false) {
    if (!config.youtubeClientId) missing.push('YOUTUBE_CLIENT_ID');
    if (!config.youtubeClientSecret) missing.push('YOUTUBE_CLIENT_SECRET');
    if (!config.youtubeRefreshToken) missing.push('YOUTUBE_REFRESH_TOKEN');
    if (!config.youtubeChannelId) missing.push('YOUTUBE_CHANNEL_ID');
  }

  return {
    valid: missing.length === 0,
    missing,
  };
}
