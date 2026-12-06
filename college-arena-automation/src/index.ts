import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  computeContentHash,
  detectDuplicateTopic,
  hasPublishedTodayForCategory,
} from './content/detectDuplicates.js';
import { generateYouTubeMetadata } from './content/generateMetadata.js';
import { generateScript } from './content/generateScript.js';
import { validateContent } from './content/validateContent.js';
import { generatePoster } from './design/generatePoster.js';
import {
  computeWeightedTopicScore,
  discoverNewsCandidates,
} from './research/discoverTopics.js';
import {
  recordCollegeRotationPublish,
  RotationSelection,
  selectCollegeRotationOrder,
} from './research/rotation.js';
import { verifyTopicSources } from './research/verifySources.js';
import {
  CollegeProfile,
  NewsHistoryEntry,
  PublishCategory,
  PublishedTopicRecord,
  PublishedVideoRecord,
  ScoredTopic,
  VerifiedResearchDocument,
} from './types.js';
import {
  AppConfig,
  loadConfig,
  PublishCategoryOption,
  resolvePublishCategory,
  validateConfig,
} from './utils/config.js';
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

function parseCliCategory(argv: string[]): PublishCategoryOption | undefined {
  const idx = argv.findIndex((a) => a === '--category' || a === '-c');
  if (idx !== -1 && argv[idx + 1]) {
    return resolvePublishCategory(argv[idx + 1]);
  }
  const eqArg = argv.find((a) => a.startsWith('--category='));
  if (eqArg) {
    return resolvePublishCategory(eqArg.split('=')[1]);
  }
  return undefined;
}

export async function runCategoryPipeline(
  category: PublishCategory,
  config: AppConfig
): Promise<void> {
  const todayIST = getTodayIST();
  const publishedTopics = readJsonSafe<PublishedTopicRecord[]>(
    config.paths.publishedTopicsFile,
    []
  );
  const publishedVideos = readJsonSafe<PublishedVideoRecord[]>(
    config.paths.publishedVideosFile,
    []
  );

  // Category-level daily idempotency (catch-up safe)
  const alreadyToday = hasPublishedTodayForCategory(publishedTopics, category);
  if (alreadyToday && !config.forceRun) {
    logger.info(
      'pipeline',
      `[${category.toUpperCase()}] Already published today (${alreadyToday.published_date}): "${alreadyToday.youtube_title}" (${alreadyToday.youtube_url}). Skipping duplicate run.`
    );
    return;
  }

  let verifiedResearch: VerifiedResearchDocument | null = null;
  let selectedCollege: CollegeProfile | undefined;
  let selectedRotation: RotationSelection | undefined;

  if (category === 'btech' || category === 'mba') {
    const rotationOrder = selectCollegeRotationOrder(category, config, publishedTopics);
    for (const item of rotationOrder) {
      const dupCheck = detectDuplicateTopic(
        item.candidate.topic,
        publishedTopics,
        0.55,
        item.college.id
      );
      if (dupCheck.isDuplicate) {
        logger.warn(
          'pipeline',
          `[${category.toUpperCase()}] Skipping "${item.candidate.topic}" (${dupCheck.reason})`
        );
        continue;
      }

      const scored: ScoredTopic = {
        ...item.candidate,
        scores: computeWeightedTopicScore({
          audience_relevance: 90,
          freshness: 85,
          evidence_quality: 85,
          originality: 85,
          audience_interest: 85,
        }),
        rejected: false,
      };

      logger.info(
        'pipeline',
        `[${category.toUpperCase()}] Evaluating ${item.college.short_name} (${item.campusName}) — ${item.topicFormat.label}`
      );
      const doc = await verifyTopicSources(scored, config, item.college);
      if (doc.factual_gate_passed) {
        verifiedResearch = doc;
        selectedCollege = item.college;
        selectedRotation = item;
        break;
      }
      logger.warn(
        'pipeline',
        `[${category.toUpperCase()}] Rejected at factual gate: ${doc.factual_gate_reason}`
      );
    }
  } else {
    const newsHistory = readJsonSafe<NewsHistoryEntry[]>(
      config.paths.newsHistoryFile,
      []
    );
    const candidates = await discoverNewsCandidates(
      config,
      newsHistory,
      publishedTopics
    );
    const viable = candidates.filter((c) => !c.rejected);

    for (const candidate of viable) {
      logger.info(
        'pipeline',
        `[NEWS] Evaluating candidate "${candidate.topic}" (score=${candidate.scores.weighted_total})`
      );
      const doc = await verifyTopicSources(candidate, config);
      if (doc.factual_gate_passed) {
        verifiedResearch = doc;
        break;
      }
      logger.warn('pipeline', `[NEWS] Candidate rejected at factual gate: ${doc.factual_gate_reason}`);
    }
  }

  if (!verifiedResearch) {
    throw new Error(
      `[${category.toUpperCase()}] All candidates failed factual verification gate.`
    );
  }

  // Generate & validate script
  const script = await generateScript(verifiedResearch, config, selectedCollege);
  const contentValidation = validateContent(script, publishedTopics);
  for (const w of contentValidation.warnings) {
    logger.warn('validateContent', w);
  }
  if (!contentValidation.passed) {
    throw new Error(
      `[${category.toUpperCase()}] Content validation failed: ${contentValidation.errors.join('; ')}`
    );
  }

  const metadata = generateYouTubeMetadata(script, config);
  const contentHash = computeContentHash([
    script.topic,
    script.headline,
    script.takeaway,
    ...script.sections.map((s) => s.title),
  ]);
  const fileSlug = `${todayIST}-${category}-${slugify(script.topic, 28)}`;

  const metadataPath = path.join(config.paths.metadataDir, `${fileSlug}.json`);
  writeJsonAtomic(metadataPath, {
    generated_at: new Date().toISOString(),
    publish_category: category,
    content_hash: contentHash,
    research: verifiedResearch,
    script,
    youtube_metadata: metadata,
  });

  // Generate 1080x1920 infographic poster
  const posterPath = path.join(config.paths.postersDir, `${fileSlug}.png`);
  await generatePoster(script, posterPath, config, fileSlug);

  // Render animated 1080x1920 MP4 video with licensed music & validate via FFprobe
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
      `[${category.toUpperCase()}] Video validation failed: ${videoReport.errors.join('; ')}`
    );
  }

  if (config.dryRun) {
    logger.info(
      'pipeline',
      `[${category.toUpperCase()}] DRY_RUN=true: Skipping YouTube upload and history commit. Local artifacts generated.`,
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

  // Atomically update publishing history ONLY AFTER verified upload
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
    publish_category: category,
    college_id: script.college_id,
    college_name: script.college_name,
    campus: script.campus,
    topic_format: script.topic_format,
    content_hash: contentHash,
    admission_year:
      category === 'btech' || category === 'mba'
        ? config.automation.admission_cycle_year
        : undefined,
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

  if ((category === 'btech' || category === 'mba') && selectedRotation) {
    recordCollegeRotationPublish(category, config, {
      collegeId: selectedRotation.college.id,
      campus: selectedRotation.campusName,
      topicFormatId: selectedRotation.topicFormat.id,
      hook: selectedRotation.hook,
      publishedDateIST: todayIST,
      youtubeVideoId: uploadResult.videoId,
    });
  } else if (category === 'news') {
    const newsHistory = readJsonSafe<NewsHistoryEntry[]>(
      config.paths.newsHistoryFile,
      []
    );
    const primarySource = verifiedResearch.sources[0];
    newsHistory.push({
      topic: script.topic,
      headline: script.headline,
      source_url: primarySource?.url || script.sources[0] || '',
      source_name: primarySource?.source_domain || 'Official Portal',
      publication_date: script.news_publication_date,
      published_date: todayIST,
      published_timestamp_iso: nowISO,
      youtube_video_id: uploadResult.videoId,
      content_hash: contentHash,
    });
    writeJsonAtomic(config.paths.newsHistoryFile, newsHistory);
  }

  logger.info('pipeline', `[${category.toUpperCase()}] Pipeline completed successfully!`, {
    youtubeUrl: uploadResult.youtubeUrl,
    privacyStatus: uploadResult.privacyStatus,
  });
}

export async function runPipeline(categoryOverride?: PublishCategoryOption): Promise<void> {
  const cliCategory = parseCliCategory(process.argv);
  const config = loadConfig(categoryOverride ?? cliCategory);

  ensureDirectories([
    config.paths.configDir,
    config.paths.btechDataDir,
    config.paths.mbaDataDir,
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

  const runSlug = `${getTimestampSlug()}-${config.publishCategory}`;
  logger.initLogFile(config.paths.logsDir, runSlug);
  logger.info('pipeline', 'Starting College Arena YouTube Shorts pipeline', {
    publishCategory: config.publishCategory,
    dryRun: config.dryRun,
    forceRun: config.forceRun,
    privacyStatus: config.youtubePrivacyStatus,
    todayIST: getTodayIST(),
  });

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

  const categories: PublishCategory[] =
    config.publishCategory === 'all'
      ? ['btech', 'mba', 'news']
      : [config.publishCategory];

  const failures: { category: PublishCategory; error: unknown }[] = [];
  for (const cat of categories) {
    try {
      await runCategoryPipeline(cat, config);
    } catch (err) {
      logger.error('pipeline', `[${cat.toUpperCase()}] Category job failed`, err);
      failures.push({ category: cat, error: err });
    }
  }

  if (failures.length > 0) {
    const failedList = failures.map((f) => f.category).join(', ');
    throw new Error(`One or more category jobs failed: ${failedList}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runPipeline().catch((err) => {
    logger.error('pipeline', 'Pipeline execution failed', err);
    process.exitCode = 1;
  });
}
