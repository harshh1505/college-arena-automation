import { loadConfig, validateConfig } from '../src/utils/config.js';
import { getFfmpegPath, getFfprobePath } from '../src/video/ffmpegResolver.js';

function main(): void {
  const config = loadConfig();
  const requireYoutube = !config.dryRun;

  const envResult = validateConfig(config, {
    requireGemini: true,
    requireSearch: true,
    requireYoutube,
  });

  if (!envResult.valid) {
    console.error(
      `[validateEnvironment] Missing required environment variables: ${envResult.missing.join(', ')}`
    );
    process.exit(1);
  }

  const ffmpegPath = getFfmpegPath();
  const ffprobePath = getFfprobePath();

  console.log('[validateEnvironment] Configuration valid.');
  console.log(`[validateEnvironment] DRY_RUN=${config.dryRun}`);
  console.log(`[validateEnvironment] YOUTUBE_PRIVACY_STATUS=${config.youtubePrivacyStatus}`);
  console.log(`[validateEnvironment] FFmpeg resolved: ${ffmpegPath}`);
  console.log(`[validateEnvironment] FFprobe resolved: ${ffprobePath}`);
}

main();
