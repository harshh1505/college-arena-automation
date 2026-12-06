import { GeneratedScript, PublishedTopicRecord, ValidationResult } from '../types.js';
import {
  computeContentHash,
  detectDuplicateTopic,
  isContentHashDuplicate,
} from './detectDuplicates.js';

const BANNED_FILLER_PHRASES = [
  'in this fast-paced world',
  'let us dive in',
  "let's dive in",
  'without further ado',
  'smash that like button',
  'guarantee 100% placement',
];

export function validateContent(
  script: GeneratedScript,
  history: PublishedTopicRecord[]
): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!script.sources || script.sources.length === 0) {
    errors.push('Factual validation failed: No source URLs attached to script.');
  }

  const verifiedClaims = script.claims.filter((c) => c.verified);
  if (verifiedClaims.length < 2) {
    errors.push(
      `Factual validation failed: At least 2 verified claims required (found ${verifiedClaims.length}).`
    );
  }

  const dup = detectDuplicateTopic(script.topic, history, 0.55, script.college_id);
  if (dup.isDuplicate) {
    errors.push(`Content validation failed: Duplicate topic (${dup.reason}).`);
  }

  const contentHash = computeContentHash([
    script.topic,
    script.headline,
    script.takeaway,
    ...script.sections.map((s) => s.title),
  ]);
  const hashDup = isContentHashDuplicate(contentHash, history);
  if (hashDup) {
    errors.push(
      `Content validation failed: Duplicate content hash matching "${hashDup.topic}".`
    );
  }

  if (script.publish_category === 'btech' || script.publish_category === 'mba') {
    const cycleText = `${script.topic} ${script.headline} ${script.opening} ${script.youtube_title}`;
    if (!cycleText.includes('2027')) {
      errors.push(
        `Admission validation failed: ${script.publish_category.toUpperCase()} script must clearly reference the 2027 admission cycle.`
      );
    }
  }

  if (!script.headline || script.headline.trim().length < 5) {
    errors.push('Content validation failed: Missing or too-short headline.');
  }
  if (!script.hook || script.hook.trim().length < 5) {
    errors.push('Content validation failed: Missing opening hook.');
  }
  if (!script.takeaway || script.takeaway.trim().length < 10) {
    errors.push('Content validation failed: Missing educational takeaway.');
  }
  if (!script.cta || script.cta.trim().length < 5) {
    errors.push('Content validation failed: Missing CTA.');
  }
  if (script.sections.length < 2) {
    errors.push('Content validation failed: At least 2 content sections required.');
  }
  if (script.statistics.length < 1) {
    errors.push('Content validation failed: At least 1 verified statistic required.');
  }

  const combinedText = [
    script.headline,
    script.hook,
    script.opening,
    script.takeaway,
    script.cta,
    ...script.sections.flatMap((s) => [s.title, ...s.points]),
  ]
    .join(' ')
    .toLowerCase();

  for (const phrase of BANNED_FILLER_PHRASES) {
    if (combinedText.includes(phrase)) {
      warnings.push(`Detected repetitive/filler phrase: "${phrase}"`);
    }
  }

  return {
    passed: errors.length === 0,
    errors,
    warnings,
  };
}
