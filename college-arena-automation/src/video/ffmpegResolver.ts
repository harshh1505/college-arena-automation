import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

function findInPath(binary: string): string | null {
  try {
    const cmd = process.platform === 'win32' ? 'where' : 'which';
    const out = execFileSync(cmd, [binary], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return out.split(/\r?\n/)[0] || null;
  } catch {
    return null;
  }
}

export function getFfmpegPath(): string {
  const systemFfmpeg = findInPath('ffmpeg');
  if (systemFfmpeg) return systemFfmpeg;

  const staticPath = require('ffmpeg-static') as string | null;
  if (!staticPath) {
    throw new Error('FFmpeg binary not found in PATH or via ffmpeg-static');
  }
  return staticPath;
}

export function getFfprobePath(): string {
  const systemFfprobe = findInPath('ffprobe');
  if (systemFfprobe) return systemFfprobe;

  const ffprobePkg = require('ffprobe-static') as { path?: string };
  if (!ffprobePkg?.path) {
    throw new Error('FFprobe binary not found in PATH or via ffprobe-static');
  }
  return ffprobePkg.path;
}
