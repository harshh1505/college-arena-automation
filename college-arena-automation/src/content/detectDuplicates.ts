import * as crypto from 'node:crypto';
import { PublishCategory, PublishedTopicRecord } from '../types.js';
import { getTodayIST } from '../utils/fileManager.js';

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'in', 'of', 'for', 'to', 'and', 'or', 'on', 'with',
  'by', 'is', 'are', 'vs', 'versus', 'india', 'indian', 'college', 'colleges',
  'best', 'top', 'guide', 'latest', 'update', 'updates', 'news', '2025', '2026', '2027',
  'btech', 'mba', 'pgdm', 'admission', 'admissions', 'overview', 'campus', 'main',
  'institute', 'technology', 'engineering', 'management', 'school', 'university',
]);

export function normalizeTopicTokens(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
  return new Set(tokens);
}

export function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export interface DuplicateCheckResult {
  isDuplicate: boolean;
  matchedTopic?: string;
  similarity: number;
  reason?: string;
}

export function detectDuplicateTopic(
  candidateTopic: string,
  history: PublishedTopicRecord[],
  similarityThreshold = 0.55,
  candidateCollegeId?: string
): DuplicateCheckResult {
  const normalizedCandidate = candidateTopic.trim().toLowerCase();
  const candidateTokens = normalizeTopicTokens(candidateTopic);

  let highestSim = 0;
  let bestMatch: string | undefined;

  for (const record of history) {
    // Different colleges should never be treated as semantic duplicates of each other
    if (
      candidateCollegeId &&
      record.college_id &&
      record.college_id !== candidateCollegeId
    ) {
      continue;
    }
    const normalizedExisting = record.topic.trim().toLowerCase();
    if (normalizedCandidate === normalizedExisting) {
      return {
        isDuplicate: true,
        matchedTopic: record.topic,
        similarity: 1,
        reason: 'Exact topic match in publishing history',
      };
    }

    const existingTokens = normalizeTopicTokens(record.topic);
    const sim = jaccardSimilarity(candidateTokens, existingTokens);
    if (sim > highestSim) {
      highestSim = sim;
      bestMatch = record.topic;
    }

    if (sim >= similarityThreshold) {
      return {
        isDuplicate: true,
        matchedTopic: record.topic,
        similarity: Number(sim.toFixed(2)),
        reason: `High semantic token overlap (${(sim * 100).toFixed(0)}%)`,
      };
    }
  }

  return {
    isDuplicate: false,
    matchedTopic: bestMatch,
    similarity: Number(highestSim.toFixed(2)),
  };
}

export function hasPublishedToday(
  history: PublishedTopicRecord[],
  referenceDate: Date = new Date()
): PublishedTopicRecord | undefined {
  const todayIST = getTodayIST(referenceDate);
  return history.find((record) => record.published_date === todayIST);
}

export function hasPublishedTodayForCategory(
  history: PublishedTopicRecord[],
  category: PublishCategory,
  referenceDate: Date = new Date()
): PublishedTopicRecord | undefined {
  const todayIST = getTodayIST(referenceDate);
  return history.find((record) => {
    if (record.published_date !== todayIST) return false;
    if (record.publish_category) {
      return record.publish_category === category;
    }
    // Legacy record compatibility before publish_category was introduced
    if (category === 'news') return record.content_type === 'news';
    if (category === 'mba') return record.category.toLowerCase().includes('mba');
    return record.category.toLowerCase().includes('btech') || record.category.toLowerCase().includes('engineering');
  });
}

export function computeContentHash(parts: string[]): string {
  const normalized = parts
    .map((p) => p.trim().toLowerCase().replace(/\s+/g, ' '))
    .filter(Boolean)
    .join('|');
  return crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 16);
}

export function isContentHashDuplicate(
  contentHash: string,
  history: PublishedTopicRecord[]
): PublishedTopicRecord | undefined {
  return history.find((r) => r.content_hash && r.content_hash === contentHash);
}
