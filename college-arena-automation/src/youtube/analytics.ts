import { google } from 'googleapis';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { AnalyticsSnapshot, PublishedVideoRecord } from '../types.js';
import { loadConfig } from '../utils/config.js';
import { readJsonSafe, writeJsonAtomic } from '../utils/fileManager.js';
import { logger } from '../utils/logger.js';
import { authenticateYouTube } from './authenticate.js';

function determineDueCheckpoints(
  publishedIso: string,
  existing: AnalyticsSnapshot[],
  videoId: string
): Array<'24h' | '7d' | '30d'> {
  const ageHours = (Date.now() - Date.parse(publishedIso)) / (1000 * 60 * 60);
  if (Number.isNaN(ageHours)) return [];

  const recorded = new Set(
    existing.filter((e) => e.youtube_video_id === videoId).map((e) => e.checkpoint)
  );

  const due: Array<'24h' | '7d' | '30d'> = [];
  if (ageHours >= 24 && !recorded.has('24h')) due.push('24h');
  if (ageHours >= 24 * 7 && !recorded.has('7d')) due.push('7d');
  if (ageHours >= 24 * 30 && !recorded.has('30d')) due.push('30d');
  return due;
}

export async function collectAnalytics(): Promise<void> {
  const config = loadConfig();
  logger.initLogFile(config.paths.logsDir, 'analytics');

  const videos = readJsonSafe<PublishedVideoRecord[]>(config.paths.publishedVideosFile, []);
  if (videos.length === 0) {
    logger.info('analytics', 'No published videos yet; skipping analytics collection.');
    return;
  }

  const snapshots = readJsonSafe<AnalyticsSnapshot[]>(config.paths.analyticsFile, []);
  const auth = await authenticateYouTube(config);
  const youtubeAnalytics = google.youtubeAnalytics({ version: 'v2', auth: auth.oauth2Client });

  const today = new Date().toISOString().slice(0, 10);
  let added = 0;

  for (const video of videos) {
    const due = determineDueCheckpoints(video.published_timestamp_iso, snapshots, video.youtube_video_id);
    if (due.length === 0) continue;

    for (const checkpoint of due) {
      try {
        const res = await youtubeAnalytics.reports.query({
          ids: `channel==${auth.channelId}`,
          startDate: video.published_date,
          endDate: today,
          metrics: 'views,likes,comments,shares,averageViewDuration,averageViewPercentage,subscribersGained',
          filters: `video==${video.youtube_video_id}`,
        });

        const row = res.data.rows?.[0] || [];
        const headers = (res.data.columnHeaders || []).map((h) => h.name);
        const val = (name: string): number | undefined => {
          const idx = headers.indexOf(name);
          return idx >= 0 && typeof row[idx] === 'number' ? (row[idx] as number) : undefined;
        };

        snapshots.push({
          youtube_video_id: video.youtube_video_id,
          youtube_title: video.youtube_title,
          published_date: video.published_date,
          checkpoint,
          collected_at_iso: new Date().toISOString(),
          views: val('views'),
          likes: val('likes'),
          comments: val('comments'),
          shares: val('shares'),
          average_view_duration_seconds: val('averageViewDuration'),
          average_view_percentage: val('averageViewPercentage'),
          subscribers_gained: val('subscribersGained'),
        });
        added++;
      } catch (err) {
        logger.warn(
          'analytics',
          `Analytics query skipped for ${video.youtube_video_id} (${checkpoint})`,
          err instanceof Error ? err.message : String(err)
        );
      }
    }
  }

  if (added > 0) {
    writeJsonAtomic(config.paths.analyticsFile, snapshots);
    logger.info('analytics', `Recorded ${added} new analytics snapshots.`);
  }

  // Generate lightweight Markdown report
  const reportLines = [
    '# College Arena — YouTube Shorts Analytics Report',
    `Generated: ${new Date().toISOString()}`,
    '',
    '| Date | Video Title | Checkpoint | Views | Likes | Avg View % | Subs Gained |',
    '|---|---|---|---:|---:|---:|---:|',
    ...snapshots.slice(-30).map(
      (s) =>
        `| ${s.published_date} | ${s.youtube_title.replace(/\|/g, '/')} | ${s.checkpoint} | ${s.views ?? '-'} | ${s.likes ?? '-'} | ${s.average_view_percentage !== undefined ? s.average_view_percentage.toFixed(1) + '%' : '-'} | ${s.subscribers_gained ?? '-'} |`
    ),
  ];

  fs.mkdirSync(config.paths.logsDir, { recursive: true });
  fs.writeFileSync(
    path.join(config.paths.logsDir, 'analytics-report.md'),
    reportLines.join('\n') + '\n',
    'utf8'
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  collectAnalytics().catch((err) => {
    logger.error('analytics', 'Analytics collection failed', err);
    process.exitCode = 1;
  });
}
