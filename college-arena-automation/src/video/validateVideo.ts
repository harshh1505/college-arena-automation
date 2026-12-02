import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import { promisify } from 'node:util';
import { VideoValidationReport } from '../types.js';
import { logger } from '../utils/logger.js';
import { getFfmpegPath, getFfprobePath } from './ffmpegResolver.js';

const execFileAsync = promisify(execFile);

interface FfprobeStream {
  codec_type?: string;
  codec_name?: string;
  width?: number;
  height?: number;
  r_frame_rate?: string;
  avg_frame_rate?: string;
}

interface FfprobeOutput {
  streams?: FfprobeStream[];
  format?: {
    format_name?: string;
    duration?: string;
    size?: string;
  };
}

function parseFrameRate(rateStr?: string): number {
  if (!rateStr) return 0;
  const parts = rateStr.split('/');
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    return den > 0 ? Number((num / den).toFixed(2)) : 0;
  }
  return Number(rateStr) || 0;
}

function parseDurationToSeconds(hms: string): number {
  const parts = hms.split(':').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return 0;
  return Number((parts[0] * 3600 + parts[1] * 60 + parts[2]).toFixed(2));
}

async function probeWithFfmpegFallback(videoPath: string): Promise<FfprobeOutput> {
  const ffmpeg = getFfmpegPath();
  let stderr = '';
  try {
    await execFileAsync(ffmpeg, ['-i', videoPath]);
  } catch (err) {
    stderr = (err as { stderr?: string }).stderr || '';
  }

  const durationMatch = stderr.match(/Duration:\s*(\d{2}:\d{2}:\d{2}\.\d+)/);
  const videoMatch = stderr.match(/Stream #\d+:\d+.*?: Video:\s*([a-zA-Z0-9_]+).*?,\s*(\d+)x(\d+).*?,\s*([\d.]+)\s*fps/);
  const audioMatch = stderr.match(/Stream #\d+:\d+.*?: Audio:\s*([a-zA-Z0-9_]+)/);

  const streams: FfprobeStream[] = [];
  if (videoMatch) {
    streams.push({
      codec_type: 'video',
      codec_name: videoMatch[1].toLowerCase(),
      width: Number(videoMatch[2]),
      height: Number(videoMatch[3]),
      r_frame_rate: videoMatch[4],
    });
  }
  if (audioMatch) {
    streams.push({
      codec_type: 'audio',
      codec_name: audioMatch[1].toLowerCase(),
    });
  }

  return {
    streams,
    format: {
      duration: durationMatch ? String(parseDurationToSeconds(durationMatch[1])) : '0',
    },
  };
}

export async function validateVideo(videoPath: string): Promise<VideoValidationReport> {
  const errors: string[] = [];

  if (!fs.existsSync(videoPath)) {
    return {
      passed: false,
      filePath: videoPath,
      width: 0,
      height: 0,
      fps: 0,
      durationSeconds: 0,
      videoCodec: '',
      audioCodec: '',
      fileSizeBytes: 0,
      errors: [`Video file does not exist: ${videoPath}`],
    };
  }

  const fileSizeBytes = fs.statSync(videoPath).size;
  if (fileSizeBytes < 50_000) {
    errors.push(`Video file too small (${fileSizeBytes} bytes)`);
  }

  let probe: FfprobeOutput;
  try {
    const ffprobe = getFfprobePath();
    const { stdout } = await execFileAsync(ffprobe, [
      '-v',
      'quiet',
      '-print_format',
      'json',
      '-show_format',
      '-show_streams',
      videoPath,
    ]);
    probe = JSON.parse(stdout) as FfprobeOutput;
  } catch {
    logger.warn('validateVideo', 'ffprobe binary unavailable for host arch; using ffmpeg -i fallback');
    probe = await probeWithFfmpegFallback(videoPath);
  }
  const streams = probe.streams || [];
  const videoStream = streams.find((s) => s.codec_type === 'video');
  const audioStream = streams.find((s) => s.codec_type === 'audio');

  const width = videoStream?.width ?? 0;
  const height = videoStream?.height ?? 0;
  const fps = parseFrameRate(videoStream?.r_frame_rate || videoStream?.avg_frame_rate);
  const durationSeconds = Number(Number(probe.format?.duration || 0).toFixed(2));
  const videoCodec = videoStream?.codec_name || '';
  const audioCodec = audioStream?.codec_name || '';

  if (!videoStream) errors.push('Missing video stream');
  if (videoCodec !== 'h264') errors.push(`Expected H.264 video codec, got "${videoCodec}"`);
  if (width !== 1080 || height !== 1920) {
    errors.push(`Expected 1080x1920 resolution, got ${width}x${height}`);
  }
  if (Math.abs(fps - 30) > 1) {
    errors.push(`Expected ~30 FPS, got ${fps}`);
  }

  if (!audioStream) errors.push('Missing audio stream');
  if (audioCodec !== 'aac') errors.push(`Expected AAC audio codec, got "${audioCodec}"`);

  if (durationSeconds < 18 || durationSeconds > 40) {
    errors.push(`Duration ${durationSeconds}s outside allowed 18s-40s Shorts range`);
  }

  const report: VideoValidationReport = {
    passed: errors.length === 0,
    filePath: videoPath,
    width,
    height,
    fps,
    durationSeconds,
    videoCodec,
    audioCodec,
    fileSizeBytes,
    errors,
  };

  if (report.passed) {
    logger.info('validateVideo', 'FFprobe validation passed', report);
  } else {
    logger.error('validateVideo', 'FFprobe validation failed', report);
  }

  return report;
}
