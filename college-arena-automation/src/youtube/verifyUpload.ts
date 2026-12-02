import { youtube_v3 } from 'googleapis';
import { logger } from '../utils/logger.js';

export interface UploadVerificationResult {
  verified: boolean;
  videoId: string;
  uploadStatus: string;
  privacyStatus: string;
  processingStatus: string;
  warnings: string[];
}

export async function verifyYouTubeUpload(
  youtube: youtube_v3.Youtube,
  videoId: string,
  expectedPrivacy: 'public' | 'unlisted' | 'private'
): Promise<UploadVerificationResult> {
  const warnings: string[] = [];

  // Brief wait to let YouTube register the newly inserted video
  await new Promise((r) => setTimeout(r, 2500));

  const res = await youtube.videos.list({
    part: ['status', 'processingDetails', 'snippet'],
    id: [videoId],
  });

  const item = res.data.items?.[0];
  if (!item) {
    throw new Error(`Uploaded video ${videoId} not found via videos.list`);
  }

  const uploadStatus = item.status?.uploadStatus || 'unknown';
  const actualPrivacy = item.status?.privacyStatus || 'unknown';
  const processingStatus = item.processingDetails?.processingStatus || 'unknown';

  if (uploadStatus === 'rejected' || uploadStatus === 'failed') {
    throw new Error(
      `YouTube rejected or failed video ${videoId} (uploadStatus=${uploadStatus}, reason=${item.status?.rejectionReason || 'none'})`
    );
  }

  if (expectedPrivacy === 'public' && actualPrivacy === 'private') {
    warnings.push(
      'Video was uploaded as "private" instead of "public". Unverified Google Cloud OAuth projects restrict API uploads to private until audited by Google.'
    );
  }

  logger.info('verifyUpload', `Verified YouTube video ${videoId}`, {
    uploadStatus,
    actualPrivacy,
    processingStatus,
  });

  return {
    verified: true,
    videoId,
    uploadStatus,
    privacyStatus: actualPrivacy,
    processingStatus,
    warnings,
  };
}
