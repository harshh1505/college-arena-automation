import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { promisify } from 'node:util';
import { PublishedVideoRecord } from '../types.js';
import { writeJsonAtomic, readJsonSafe } from '../utils/fileManager.js';
import { logger } from '../utils/logger.js';
import { getFfmpegPath } from './ffmpegResolver.js';

const execFileAsync = promisify(execFile);

export interface MusicLicenseEntry {
  filename: string;
  title: string;
  artist: string;
  license: string;
  source_url: string;
}

const SUPPORTED_AUDIO_EXTS = new Set(['.mp3', '.wav', '.m4a', '.aac', '.ogg']);

/**
 * Generates an original, royalty-free ambient chord pad WAV using FFmpeg synthesis
 * so the pipeline always has a legally safe audio track even on a fresh checkout.
 */
async function synthesizeDefaultAmbientTrack(outputPath: string): Promise<void> {
  const ffmpeg = getFfmpegPath();
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });

  // Soft Cmaj9 ambient pad (C4 + E4 + G4 + B4 + D5) with gentle low-pass
  const filter = [
    'sine=frequency=261.63:duration=36[s1]',
    'sine=frequency=329.63:duration=36[s2]',
    'sine=frequency=392.00:duration=36[s3]',
    'sine=frequency=493.88:duration=36[s4]',
    '[s1][s2][s3][s4]amix=inputs=4:duration=longest,lowpass=f=900,volume=0.35[out]',
  ].join(';');

  await execFileAsync(ffmpeg, [
    '-y',
    '-filter_complex',
    filter,
    '-map',
    '[out]',
    '-ar',
    '44100',
    '-ac',
    '2',
    outputPath,
  ]);
}

export async function selectLicensedMusicTrack(
  musicDir: string,
  recentVideos: PublishedVideoRecord[]
): Promise<{ filePath: string; filename: string; licenseInfo: MusicLicenseEntry }> {
  fs.mkdirSync(musicDir, { recursive: true });
  const licensesPath = path.join(musicDir, 'licenses.json');
  const licenses = readJsonSafe<MusicLicenseEntry[]>(licensesPath, []);

  let audioFiles = fs
    .readdirSync(musicDir)
    .filter((f) => SUPPORTED_AUDIO_EXTS.has(path.extname(f).toLowerCase()));

  if (audioFiles.length === 0) {
    const defaultTrack = 'college-arena-ambient-01.wav';
    const defaultPath = path.join(musicDir, defaultTrack);
    logger.info('addMusic', 'No tracks in assets/music/; synthesizing original CC0 ambient track');
    await synthesizeDefaultAmbientTrack(defaultPath);

    const entry: MusicLicenseEntry = {
      filename: defaultTrack,
      title: 'College Arena Ambient Pad 01',
      artist: 'College Arena Pipeline (FFmpeg Synthesized)',
      license: 'CC0 1.0 Universal (Original Synthesis)',
      source_url: 'local://synthesized',
    };
    licenses.push(entry);
    writeJsonAtomic(licensesPath, licenses);
    audioFiles = [defaultTrack];
  }

  // Filter to tracks that have documented license entries
  const licensedMap = new Map(licenses.map((l) => [l.filename, l]));
  const licensedFiles = audioFiles.filter((f) => licensedMap.has(f));

  if (licensedFiles.length === 0) {
    throw new Error(
      'Audio tracks exist in assets/music/ but none are documented in assets/music/licenses.json. Refusing to use unlicensed audio.'
    );
  }

  // Avoid recently used tracks (last 5 videos)
  const recentTracks = new Set(
    recentVideos
      .slice(-5)
      .map((v) => v.music_track)
      .filter((t): t is string => Boolean(t))
  );

  const freshPool = licensedFiles.filter((f) => !recentTracks.has(f));
  const pool = freshPool.length > 0 ? freshPool : licensedFiles;
  const chosen = pool[Math.floor(Math.random() * pool.length)];

  return {
    filePath: path.join(musicDir, chosen),
    filename: chosen,
    licenseInfo: licensedMap.get(chosen)!,
  };
}

export function buildAudioFilter(durationSeconds: number, hasVoiceover = false): string {
  const fadeOutStart = Math.max(1, Number((durationSeconds - 1.5).toFixed(2)));
  const targetVolume = hasVoiceover ? 0.12 : 0.25;
  return `aloop=loop=-1:size=2e+09,atrim=0:${durationSeconds},asetpts=PTS-STARTPTS,loudnorm=I=-16:TP=-1.5:LRA=11,volume=${targetVolume},afade=t=in:st=0:d=1.2,afade=t=out:st=${fadeOutStart}:d=1.5`;
}
