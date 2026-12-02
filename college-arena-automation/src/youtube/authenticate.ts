import { google, youtube_v3 } from 'googleapis';
import { AppConfig } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { PermanentError } from '../utils/retry.js';

export interface AuthenticatedYouTubeClient {
  oauth2Client: InstanceType<typeof google.auth.OAuth2>;
  youtube: youtube_v3.Youtube;
  channelId: string;
  channelTitle: string;
}

export async function authenticateYouTube(
  config: AppConfig
): Promise<AuthenticatedYouTubeClient> {
  if (
    !config.youtubeClientId ||
    !config.youtubeClientSecret ||
    !config.youtubeRefreshToken ||
    !config.youtubeChannelId
  ) {
    throw new PermanentError('Missing required YouTube OAuth environment variables');
  }

  const oauth2Client = new google.auth.OAuth2(
    config.youtubeClientId,
    config.youtubeClientSecret
  );

  oauth2Client.setCredentials({
    refresh_token: config.youtubeRefreshToken,
  });

  try {
    // Explicitly refresh access token to fail fast on invalid credentials
    const tokenRes = await oauth2Client.getAccessToken();
    if (!tokenRes.token) {
      throw new PermanentError('Failed to obtain YouTube OAuth access token');
    }
  } catch (err) {
    throw new PermanentError(
      `YouTube OAuth refresh failed: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const youtube = google.youtube({
    version: 'v3',
    auth: oauth2Client,
  });

  const channelResp = await youtube.channels.list({
    part: ['snippet', 'status'],
    mine: true,
  });

  const channels = channelResp.data.items || [];
  if (channels.length === 0) {
    throw new PermanentError('No YouTube channel associated with the authorized OAuth account');
  }

  const matched = channels.find((c) => c.id === config.youtubeChannelId);
  if (!matched) {
    const foundIds = channels.map((c) => `${c.id} (${c.snippet?.title})`).join(', ');
    throw new PermanentError(
      `CHANNEL_MISMATCH: Expected "${config.youtubeChannelId}", but authorized account owns: ${foundIds}`
    );
  }

  const channelTitle = matched.snippet?.title || 'College Arena';
  logger.info('authenticateYouTube', `Verified channel identity: ${channelTitle} (${matched.id})`);

  return {
    oauth2Client,
    youtube,
    channelId: matched.id!,
    channelTitle,
  };
}
