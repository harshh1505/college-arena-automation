import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { generateYouTubeMetadata } from './content/generateMetadata.js';
import { generateScript } from './content/generateScript.js';
import { hasPublishedToday } from './content/detectDuplicates.js';
import { validateContent } from './content/validateContent.js';
import { generatePoster } from './design/generatePoster.js';
import { discoverTopics } from './research/discoverTopics.js';
import { verifyTopicSources } from './research/verifySources.js';
import {
  PublishedTopicRecord,
  PublishedVideoRecord,
  VerifiedResearchDocument,
} from './types.js';
import { loadConfig, validateConfig } from './utils/config.js';
import {
  ensureDirectories,
  getTimestampSlug,
  getTodayIST,
  readJsonSafe,
  slugify,
  writeJsonAtomic,
} from './utils/fileManager.js';
import { logger } from './utils/logger.js';
import { generateVideo } from './video/generateVideo.js';
import { validateVideo } from './video/validateVideo.js';
import { authenticateYouTube } from './youtube/authenticate.js';
import { uploadVideoToYouTube } from './youtube/upload.js';
import { verifyYouTubeUpload } from './youtube/verifyUpload.js';

export async function runPipeline(): Promise<void> {
  const config = loadConfig();
  ensureDirectories([
    config.paths.assetsDir,
    config.paths.brandingDir,
    config.paths.musicDir,
    config.paths.fontsDir,
    config.paths.backgroundsDir,
    config.paths.postersDir,
    config.paths.videosDir,
    config.paths.metadataDir,
    config.paths.historyDir,
    config.paths.logsDir,
  ]);

  const runSlug = getTimestampSlug();
  logger.initLogFile(config.paths.logsDir, runSlug);
  logger.info('pipeline', 'Starting College Arena daily YouTube Shorts pipeline', {
    dryRun: config.dryRun,
    forceRun: config.forceRun,
    privacyStatus: config.youtubePrivacyStatus,
    todayIST: getTodayIST(),
  });

  // 1. Validate required configuration without printing secret values
  const envCheck = validateConfig(config, {
    requireGemini: true,
    requireSearch: true,
    requireYoutube: !config.dryRun,
  });
  if (!envCheck.valid) {
    throw new Error(
      `Missing required environment variables: ${envCheck.missing.join(', ')}`
    );
  }

  // 2. Load publishing history & enforce daily idempotency
  const publishedTopics = readJsonSafe<PublishedTopicRecord[]>(
    config.paths.publishedTopicsFile,
    []
  );
  const publishedVideos = readJsonSafe<PublishedVideoRecord[]>(
    config.paths.publishedVideosFile,
    []
  );

  const alreadyToday = hasPublishedToday(publishedTopics);
  if (alreadyToday && !config.forceRun) {
    logger.info(
      'pipeline',
      `Already published today (${alreadyToday.published_date}): "${alreadyToday.youtube_title}" (${alreadyToday.youtube_url}). Skipping duplicate run.`
    );
    return;
  }

  // 3. Discover & score candidate topics
  const candidates = await discoverTopics(config, publishedTopics);
  const viableCandidates = candidates.filter((c) => !c.rejected);

  if (viableCandidates.length === 0) {
    throw new Error(
      'No viable topic candidates passed scoring and duplicate checks today.'
    );
  }

  // 4. Fact-verify candidates until one passes the mandatory factual gate
  let verifiedResearch: VerifiedResearchDocument | null = null;
  for (const candidate of viableCandidates) {
    logger.info(
      'pipeline',
      `Evaluating candidate "${candidate.topic}" (score=${candidate.scores.weighted_total}, type=${candidate.content_type})`
    );
    const doc = await verifyTopicSources(candidate, config);
    if (doc.factual_gate_passed) {
      verifiedResearch = doc;
      break;
    }
    logger.warn(
      'pipeline',
      `Candidate rejected at factual gate: ${doc.factual_gate_reason}`
    );
  }

  if (!verifiedResearch) {
    throw new Error(
      'All topic candidates failed the mandatory factual verification gate.'
    );
  }

  // 5. Generate & validate script
  const script = await generateScript(verifiedResearch, config);
  const contentValidation = validateContent(script, publishedTopics);
  for (const w of contentValidation.warnings) {
    logger.warn('validateContent', w);
  }
  if (!contentValidation.passed) {
    throw new Error(
      `Content validation failed: ${contentValidation.errors.join('; ')}`
    );
  }

  const metadata = generateYouTubeMetadata(script);
  const fileSlug = `${getTodayIST()}-${slugify(script.topic, 32)}`;

  const metadataPath = path.join(config.paths.metadataDir, `${fileSlug}.json`);
  writeJsonAtomic(metadataPath, {
    generated_at: new Date().toISOString(),
    research: verifiedResearch,
    script,
    youtube_metadata: metadata,
  });

  // 6. Generate 1080x1920 infographic poster
  const posterPath = path.join(config.paths.postersDir, `${fileSlug}.png`);
  await generatePoster(script, posterPath, config, fileSlug);

  // 7. Render animated 1080x1920 MP4 video with licensed music & validate via FFprobe
  const videoPath = path.join(config.paths.videosDir, `${fileSlug}.mp4`);
  const { musicTrack } = await generateVideo(
    posterPath,
    script,
    videoPath,
    config,
    publishedVideos,
    fileSlug
  );

  const videoReport = await validateVideo(videoPath);
  if (!videoReport.passed) {
    throw new Error(
      `Video validation failed: ${videoReport.errors.join('; ')}`
    );
  }

  // 8. Upload to YouTube (or skip in DRY_RUN mode)
  if (config.dryRun) {
    logger.info(
      'pipeline',
      'DRY_RUN=true: Skipping YouTube upload and history commit. Local artifacts generated.',
      { posterPath, videoPath, metadataPath }
    );
    return;
  }

  const ytClient = await authenticateYouTube(config);
  const uploadResult = await uploadVideoToYouTube(
    ytClient.youtube,
    ytClient.channelId,
    videoPath,
    metadata,
    config.youtubePrivacyStatus,
    publishedVideos
  );

  const verification = await verifyYouTubeUpload(
    ytClient.youtube,
    uploadResult.videoId,
    config.youtubePrivacyStatus
  );
  for (const warning of verification.warnings) {
    logger.warn('verifyUpload', warning);
  }

  // 9. Atomically update publishing history ONLY AFTER verified upload
  const todayIST = getTodayIST();
  const nowISO = new Date().toISOString();

  const topicRecord: PublishedTopicRecord = {
    topic: script.topic,
    category: script.category,
    content_type: script.content_type,
    template_type: script.template_type,
    published_date: todayIST,
    published_timestamp_iso: nowISO,
    youtube_video_id: uploadResult.videoId,
    youtube_url: uploadResult.youtubeUrl,
    youtube_title: metadata.title,
    music_track: musicTrack,
  };

  const videoRecord: PublishedVideoRecord = {
    ...topicRecord,
    poster_path: path.relative(config.projectRoot, posterPath),
    video_path: path.relative(config.projectRoot, videoPath),
    privacy_status: uploadResult.privacyStatus,
    sources: script.sources,
  };

  publishedTopics.push(topicRecord);
  publishedVideos.push(videoRecord);

  writeJsonAtomic(config.paths.publishedTopicsFile, publishedTopics);
  writeJsonAtomic(config.paths.publishedVideosFile, publishedVideos);

  logger.info('pipeline', 'Pipeline completed successfully!', {
    youtubeUrl: uploadResult.youtubeUrl,
    privacyStatus: uploadResult.privacyStatus,
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runPipeline().catch((err) => {
    logger.error('pipeline', 'Pipeline execution failed', err);
    process.exitCode = 1;
  });
}
