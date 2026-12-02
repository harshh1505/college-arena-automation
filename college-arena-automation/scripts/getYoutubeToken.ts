import { google } from 'googleapis';
import * as http from 'node:http';
import * as readline from 'node:readline';
import { loadConfig } from '../src/utils/config.js';

const SCOPES = [
  'https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/yt-analytics.readonly',
];

async function main(): Promise<void> {
  const config = loadConfig();
  if (!config.youtubeClientId || !config.youtubeClientSecret) {
    console.error('Missing YOUTUBE_CLIENT_ID or YOUTUBE_CLIENT_SECRET in .env');
    process.exit(1);
  }

  const redirectUri = 'http://localhost:8765/oauth2callback';
  const oauth2Client = new google.auth.OAuth2(
    config.youtubeClientId,
    config.youtubeClientSecret,
    redirectUri
  );

  // Also support manual copy-paste if user uses http://localhost
  const authUrl = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: SCOPES,
  });

  console.log('\n1. Open this URL in your browser and sign in with the College Arena Google account:\n');
  console.log(authUrl);
  console.log('\n2. Waiting for redirect on http://localhost:8765/oauth2callback ...');
  console.log('   (If your OAuth client only allows http://localhost without port, paste the ?code=... value here and press Enter.)\n');

  const code = await new Promise<string>((resolve) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url || '/', 'http://localhost:8765');
      const authCode = url.searchParams.get('code');
      if (authCode) {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<h2>Authorization successful! You can close this tab and return to the terminal.</h2>');
        server.close();
        resolve(authCode);
      } else {
        res.writeHead(400);
        res.end('Missing code parameter.');
      }
    });

    server.listen(8765);

    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.on('line', (line) => {
      const trimmed = line.trim();
      if (trimmed) {
        rl.close();
        server.close();
        resolve(trimmed);
      }
    });
  });

  const { tokens } = await oauth2Client.getToken(code);
  oauth2Client.setCredentials(tokens);

  const youtube = google.youtube({ version: 'v3', auth: oauth2Client });
  const chRes = await youtube.channels.list({ part: ['snippet'], mine: true });
  const channel = chRes.data.items?.[0];

  console.log('\n=== Add these values to your .env and GitHub Secrets ===');
  console.log(`YOUTUBE_REFRESH_TOKEN=${tokens.refresh_token || '<MISSING - re-run with prompt=consent>'}`);
  console.log(`YOUTUBE_CHANNEL_ID=${channel?.id || '<NOT FOUND>'}`);
  if (channel?.snippet?.title) {
    console.log(`Verified Channel Title: ${channel.snippet.title}`);
  }
}

main().catch((err) => {
  console.error('OAuth helper failed:', err);
  process.exit(1);
});
