import { MANDATORY_PHONE_CTA } from '../design/templates/shared.js';
import { GeneratedScript } from '../types.js';

export interface YouTubeUploadMetadata {
  title: string;
  description: string;
  tags: string[];
  categoryId: string; // '27' = Education
}

export function generateYouTubeMetadata(script: GeneratedScript): YouTubeUploadMetadata {
  // Ensure #Shorts is present for Shorts discovery while staying <= 100 chars
  let title = script.youtube_title.trim();
  if (!title.toLowerCase().includes('#shorts')) {
    const candidate = `${title} #Shorts`;
    title = candidate.length <= 100 ? candidate : title.slice(0, 92).trim() + ' #Shorts';
  }
  if (title.length > 100) {
    title = title.slice(0, 100).trim();
  }

  const normalizedHashtags = Array.from(
    new Set([
      '#Shorts',
      '#CollegeArena',
      ...script.hashtags.map((h) => (h.startsWith('#') ? h : `#${h.replace(/\s+/g, '')}`)),
    ])
  ).slice(0, 8);

  const sourcesBlock = script.sources
    .slice(0, 5)
    .map((url, idx) => `${idx + 1}. ${url}`)
    .join('\n');

  const descriptionParts = [
    script.youtube_description.trim(),
    '',
    `Key Takeaway: ${script.takeaway}`,
    `Direct Admission Guidance: ${MANDATORY_PHONE_CTA}`,
    '',
    'Sources & Official References:',
    sourcesBlock,
    '',
    normalizedHashtags.join(' '),
  ];

  let description = descriptionParts.join('\n').trim();
  if (description.length > 4900) {
    description = description.slice(0, 4900).trim();
  }

  // YouTube limits total tags character length to 500 chars
  const dedupedTags = Array.from(
    new Set(['College Arena', 'YouTube Shorts', 'Education India', ...script.tags])
  );
  const finalTags: string[] = [];
  let charBudget = 0;
  for (const tag of dedupedTags) {
    const clean = tag.trim();
    if (!clean) continue;
    const cost = clean.length + (finalTags.length > 0 ? 1 : 0);
    if (charBudget + cost > 450) break;
    finalTags.push(clean);
    charBudget += cost;
  }

  return {
    title,
    description,
    tags: finalTags,
    categoryId: '27', // Education
  };
}
