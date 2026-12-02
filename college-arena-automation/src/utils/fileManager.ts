import * as fs from 'node:fs';
import * as path from 'node:path';

/**
 * Returns current date in Asia/Kolkata (IST) formatted as YYYY-MM-DD.
 */
export function getTodayIST(referenceDate: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(referenceDate);
}

/**
 * Returns a filesystem-safe timestamp string in IST, e.g. 2026-12-02_190000.
 */
export function getTimestampSlug(referenceDate: Date = new Date()): string {
  return referenceDate.toISOString().replace(/[:.]/g, '-').slice(0, 19);
}

/**
 * Atomically writes JSON to disk by writing to a temp file and renaming.
 */
export function writeJsonAtomic(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  const payload = JSON.stringify(data, null, 2) + '\n';
  fs.writeFileSync(tmpPath, payload, 'utf8');
  fs.renameSync(tmpPath, filePath);
}

/**
 * Safely reads a JSON file, returning fallbackValue if missing or empty.
 */
export function readJsonSafe<T>(filePath: string, fallbackValue: T): T {
  if (!fs.existsSync(filePath)) {
    return fallbackValue;
  }
  const raw = fs.readFileSync(filePath, 'utf8').trim();
  if (!raw) {
    return fallbackValue;
  }
  return JSON.parse(raw) as T;
}

export function ensureDirectories(dirs: string[]): void {
  for (const dir of dirs) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function slugify(input: string, maxLength = 48): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength) || 'short';
}
