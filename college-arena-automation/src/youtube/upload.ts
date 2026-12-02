import { youtube_v3 } from 'googleapis';
import * as fs from 'node:fs';
import { YouTubeUploadMetadata } from '../content/generateMetadata.js';
import { PublishedVideoRecord } from '../types.js';
import { logger } from '../utils/logger.js';
import { isPermanentAuthOrQuotaError } from '../utils/retry.js';

export interface UploadResult {
  videoId: string;
  youtubeUrl: string;
  privacyStatus: 'public' | 'unlisted' | 'private';
  reconciledFromExisting: boolean;
}

/**
 * Checks the channel's recent uploads to reconcile if an upload succeeded
 * despite a network timeout or interrupted response.
 */
async function findExistingUploadByTitle(
  youtube: youtube_v3.Youtube,
  channelId: string,
  title: string
): Promise<string | null> {
  try {
    const channelRes = await youtube.channels.list({
      part: ['contentDetails'],
      id: [channelId],
    });
    const uploadsPlaylistId =
      channelRes.data.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
    if (!uploadsPlaylistId) return null;

    const playlistRes = await youtube.playlistItems.list({
      part: ['snippet'],
      playlistId: uploadsPlaylistId,
      maxResults: 10,
    });

    const normalizedTarget = title.trim().toLowerCase();
    for (const item of playlistRes.data.items || []) {
      const itemTitle = item.snippet?.title?.trim().toLowerCase();
      const videoId = item.snippet?.resourceId?.videoId;
      if (itemTitle === normalizedTarget && videoId) {
        return videoId;
      }
    }
  } catch (err) {
    logger.warn('upload', 'Could not query recent uploads for reconciliation', err);
  }
  return null;
}

export async function uploadVideoToYouTube(
  youtube: youtube_v3.Youtube,
  channelId: string,
  videoPath: string,
  metadata: YouTubeUploadMetadata,
  privacyStatus: 'public' | 'unlisted' | 'private',
  existingHistory: PublishedVideoRecord[]
): Promise<UploadResult> {
  if (!fs.existsSync(videoPath)) {
    throw new Error(`Video file not found for upload: ${videoPath}`);
  }

  // Local duplicate title guard
  const localMatch = existingHistory.find(
    (v) => v.youtube_title.trim().toLowerCase() === metadata.title.trim().toLowerCase()
  );
  if (localMatch) {
    logger.warn(
      'upload',
      `Video title already exists in local history (${localMatch.youtube_video_id}); skipping duplicate upload.`
    );
    return {
      videoId: localMatch.youtube_video_id,
      youtubeUrl: localMatch.youtube_url,
      privacyStatus: localMatch.privacy_status,
      reconciledFromExisting: true,
    };
  }

  const fileSize = fs.statSync(videoPath).size;
  let lastLoggedPct = -1;
  const maxAttempts = 2;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      logger.info(
        'upload',
        `Starting YouTube upload (attempt ${attempt}/${maxAttempts}, privacy=${privacyStatus}, size=${fileSize} bytes)`
      );

      const response = await youtube.videos.insert(
        {
          part: ['snippet', 'status'],
          requestBody: {
            snippet: {
              title: metadata.title,
              description: metadata.description,
              tags: metadata.tags,
              categoryId: metadata.categoryId,
              defaultLanguage: 'en',
            },
            status: {
              privacyStatus,
              selfDeclaredMadeForKids: false,
            },
          },
          media: {
            mimeType: 'video/mp4',
            body: fs.createReadStream(videoPath),
          },
        },
        {
          onUploadProgress: (evt) => {
            const pct = Math.floor((evt.bytesRead / fileSize) * 100);
            if (pct >= lastLoggedPct + 20 || pct === 100) {
              lastLoggedPct = pct;
              logger.info('upload', `Upload progress: ${pct}% (${evt.bytesRead}/${fileSize} bytes)`);
            }
          },
        }
      );

      const videoId = response.data.id;
      if (!videoId) {
        throw new Error('YouTube videos.insert returned no video ID');
      }

      const youtubeUrl = `https://www.youtube.com/watch?v=${videoId}`;
      logger.info('upload', `Upload succeeded: ${youtubeUrl}`);

      return {
        videoId,
        youtubeUrl,
        privacyStatus,
        reconciledFromExisting: false,
      };
    } catch (err) {
      if (isPermanentAuthOrQuotaError(err)) {
        throw err;
      }

      logger.warn('upload', `Upload attempt ${attempt} interrupted; reconciling channel uploads`, err);
      const existingId = await findExistingUploadByTitle(youtube, channelId, metadata.title);
      if (existingId) {
        const youtubeUrl = `https://www.youtube.com/watch?v=${existingId}`;
        logger.info('upload', `Reconciled existing upload after timeout: ${youtubeUrl}`);
        return {
          videoId: existingId,
          youtubeUrl,
          privacyStatus,
          reconciledFromExisting: true,
        };
      }

      if (attempt >= maxAttempts) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 3000));
    }
  }

  throw new Error('Unexpected upload loop termination');
}
