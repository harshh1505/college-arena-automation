import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import {
  AdmissionContactConfig,
  AutomationConfig,
  CollegeProfile,
  PublishCategory,
} from '../types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PROJECT_ROOT = path.resolve(__dirname, '..', '..');

dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });

export type PublishCategoryOption = PublishCategory | 'all';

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
  publishCategory: PublishCategoryOption;
  admissionContact: AdmissionContactConfig;
  automation: AutomationConfig;
  paths: {
    configDir: string;
    admissionContactFile: string;
    automationConfigFile: string;
    dataDir: string;
    btechDataDir: string;
    mbaDataDir: string;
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
    btechRotationFile: string;
    mbaRotationFile: string;
    newsHistoryFile: string;
    analyticsFile: string;
    logsDir: string;
  };
}

const DEFAULT_ADMISSION_CONTACT: AdmissionContactConfig = {
  contact_number: '',
  display_text: 'For admission guidance, contact:',
  enabled: false,
};

const DEFAULT_AUTOMATION_CONFIG: AutomationConfig = {
  timezone: 'Asia/Kolkata',
  admission_cycle_year: 2027,
  schedule_ist: {
    btech: { time_ist: '11:00', cron_utc: '30 5 * * *', label: 'BTech Admission 2027' },
    mba: { time_ist: '15:00', cron_utc: '30 9 * * *', label: 'MBA Admission 2027' },
    news: { time_ist: '19:00', cron_utc: '30 13 * * *', label: 'Latest Education News' },
  },
  daily_allocation: { btech: 1, mba: 1, news: 1, total_daily: 3 },
  rotation: { college_cooldown_days: 7, topic_cooldown_cycles: 1 },
  branding: { channel_name: 'COLLEGE ARENA', handle: '@college.arena01' },
  video: {
    width: 1080,
    height: 1920,
    fps: 30,
    min_duration_seconds: 20,
    max_duration_seconds: 35,
  },
  hashtags: {
    btech: ['#Shorts', '#CollegeArena', '#Admission2027', '#BTechAdmission'],
    mba: ['#Shorts', '#CollegeArena', '#Admission2027', '#MBAAdmission', '#PGDMAdmission'],
    news: ['#Shorts', '#CollegeArena', '#EducationNews', '#Admission2027'],
  },
};

function readConfigJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8').trim();
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function resolvePublishCategory(raw?: string): PublishCategoryOption {
  const val = (raw || process.env.PUBLISH_CATEGORY || 'all').trim().toLowerCase();
  if (val === 'btech' || val === 'mba' || val === 'news' || val === 'all') {
    return val;
  }
  return 'all';
}

export function resolveContactCta(
  contact: AdmissionContactConfig,
  college?: CollegeProfile
): string | undefined {
  const cleanNum = contact.contact_number.trim();
  if (contact.enabled && cleanNum.length > 0) {
    const prefix = contact.display_text.trim() || 'For admission guidance, contact:';
    return `${prefix} ${cleanNum}`;
  }
  if (college?.official_contact?.permitted_for_display && college.official_contact.phone?.trim()) {
    return `Official Admission Office: ${college.official_contact.phone.trim()}`;
  }
  return undefined;
}

export function loadConfig(categoryOverride?: PublishCategoryOption): AppConfig {
  const privacyRaw = (process.env.YOUTUBE_PRIVACY_STATUS || 'public').toLowerCase();
  const youtubePrivacyStatus: 'public' | 'unlisted' | 'private' =
    privacyRaw === 'unlisted' || privacyRaw === 'private' ? privacyRaw : 'public';

  const providerRaw = (process.env.SEARCH_PROVIDER || 'auto').toLowerCase();
  const searchProvider: 'tavily' | 'serper' | 'auto' =
    providerRaw === 'tavily' || providerRaw === 'serper' ? providerRaw : 'auto';

  const configDir = path.join(PROJECT_ROOT, 'config');
  const admissionContactFile = path.join(configDir, 'admission-contact.json');
  const automationConfigFile = path.join(configDir, 'automation-config.json');

  const admissionContact = {
    ...DEFAULT_ADMISSION_CONTACT,
    ...readConfigJson<Partial<AdmissionContactConfig>>(admissionContactFile, {}),
  };
  const automation = {
    ...DEFAULT_AUTOMATION_CONFIG,
    ...readConfigJson<Partial<AutomationConfig>>(automationConfigFile, {}),
  };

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
    publishCategory: categoryOverride ?? resolvePublishCategory(),
    admissionContact,
    automation,
    paths: {
      configDir,
      admissionContactFile,
      automationConfigFile,
      dataDir: path.join(PROJECT_ROOT, 'data'),
      btechDataDir: path.join(PROJECT_ROOT, 'data', 'colleges', 'btech'),
      mbaDataDir: path.join(PROJECT_ROOT, 'data', 'colleges', 'mba'),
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
      btechRotationFile: path.join(PROJECT_ROOT, 'history', 'btech_college_rotation.json'),
      mbaRotationFile: path.join(PROJECT_ROOT, 'history', 'mba_college_rotation.json'),
      newsHistoryFile: path.join(PROJECT_ROOT, 'history', 'news_history.json'),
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
