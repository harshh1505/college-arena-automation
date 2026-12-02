import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import {
  ContentType,
  PublishedTopicRecord,
  ScoredTopic,
  SearchResult,
  TopicCandidate,
  TopicScoreBreakdown,
} from '../types.js';
import { AppConfig } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { withRetry } from '../utils/retry.js';
import { detectDuplicateTopic } from '../content/detectDuplicates.js';
import { searchSources } from './searchSources.js';

const CandidateSchema = z.object({
  topic: z.string().min(5),
  category: z.string().min(2),
  content_type: z.enum(['evergreen', 'news']),
  suggested_template: z.enum([
    'college_ranking',
    'college_comparison',
    'placement_statistics',
    'admission_announcement',
    'exam_deadline',
    'breaking_education_news',
    'educational_timeline',
    'myth_versus_fact',
    'step_by_step_guide',
    'college_fee_infographic',
  ]),
  search_queries: z.array(z.string()).min(1).max(4),
  rationale: z.string().min(5),
  initial_publication_date: z.string().optional(),
  scores: z.object({
    audience_relevance: z.number().min(0).max(100),
    freshness: z.number().min(0).max(100),
    evidence_quality: z.number().min(0).max(100),
    originality: z.number().min(0).max(100),
    audience_interest: z.number().min(0).max(100),
  }),
});

const DiscoveryResponseSchema = z.object({
  candidates: z.array(CandidateSchema).min(1),
});

export function computeWeightedTopicScore(
  scores: Omit<TopicScoreBreakdown, 'weighted_total'>
): TopicScoreBreakdown {
  const weighted_total = Number(
    (
      scores.audience_relevance * 0.25 +
      scores.freshness * 0.25 +
      scores.evidence_quality * 0.2 +
      scores.originality * 0.15 +
      scores.audience_interest * 0.15
    ).toFixed(2)
  );
  return {
    ...scores,
    weighted_total,
  };
}

/**
 * Computes rolling 30-day content allocation and decides whether today's target
 * should be 'news' (40% target) or 'evergreen' (60% target).
 */
export function determineTargetContentType(
  history: PublishedTopicRecord[],
  referenceDate: Date = new Date()
): { targetType: ContentType; evergreenCount: number; newsCount: number } {
  const thirtyDaysAgoMs = referenceDate.getTime() - 30 * 24 * 60 * 60 * 1000;
  const recent = history.filter((record) => {
    const ts = Date.parse(record.published_timestamp_iso || record.published_date);
    return !Number.isNaN(ts) && ts >= thirtyDaysAgoMs;
  });

  const evergreenCount = recent.filter((r) => r.content_type === 'evergreen').length;
  const newsCount = recent.filter((r) => r.content_type === 'news').length;
  const total = evergreenCount + newsCount;

  if (total === 0) {
    return { targetType: 'evergreen', evergreenCount: 0, newsCount: 0 };
  }

  const newsShare = newsCount / total;
  const targetType: ContentType = newsShare < 0.4 ? 'news' : 'evergreen';
  return { targetType, evergreenCount, newsCount };
}

export async function discoverTopics(
  config: AppConfig,
  history: PublishedTopicRecord[]
): Promise<ScoredTopic[]> {
  const { targetType, evergreenCount, newsCount } = determineTargetContentType(history);
  logger.info('discoverTopics', 'Rolling 30-day allocation check', {
    targetType,
    evergreenCount,
    newsCount,
  });

  const currentYear = new Date().getFullYear();
  const newsSnippets: SearchResult[] = [];

  if (targetType === 'news' || newsCount < 2) {
    const newsQueries = [
      `NTA JEE Main NEET CUET latest notification ${currentYear} site:nta.ac.in OR site:jeemain.nta.nic.in`,
      `JoSAA CSAB WBJEE counselling admission dates ${currentYear}`,
      `CAT XAT MAT UGC AICTE NIRF latest education news India ${currentYear}`,
    ];
    for (const q of newsQueries) {
      try {
        const res = await searchSources(q, config, { maxResults: 4, topic: 'news' });
        newsSnippets.push(...res);
      } catch (err) {
        logger.warn('discoverTopics', `News search query failed: ${q}`, err);
      }
    }
  }

  const recentTopicsList = history
    .slice(-30)
    .map((h) => `- ${h.topic} (${h.content_type}, ${h.published_date})`)
    .join('\n');

  const newsContext =
    newsSnippets.length > 0
      ? newsSnippets
          .slice(0, 10)
          .map(
            (s, i) =>
              `[${i + 1}] ${s.title} | URL: ${s.url} | Date: ${s.published_date || 'unknown'} | Primary: ${s.is_primary_source}\nSnippet: ${s.snippet.slice(0, 240)}`
          )
          .join('\n\n')
      : 'No live news results retrieved.';

  const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });

  const prompt = `You are the editorial strategist for "College Arena", an Indian higher-education YouTube Shorts channel.
Today's date: ${new Date().toISOString().slice(0, 10)}.
Preferred content type today based on 60/40 rolling 30-day allocation: "${targetType}".

Rules:
1. Propose 5 distinct, high-value YouTube Short topic candidates for Indian students and parents.
2. Include at least 3 candidates of type "${targetType}" and at least 2 strong "evergreen" backup candidates.
3. For "news" candidates, ONLY use announcements grounded in the Live News Context below (with verifiable official sources like NTA, JoSAA, WBJEEB, UGC, AICTE, NIRF, or official university portals). NEVER invent news.
4. For "evergreen" candidates, choose concrete, high-utility topics (e.g., Top Engineering/MBA Colleges, Fees & ROI, College Comparisons, Placement Insights, Entrance Exam Guides, Scholarships, Career Paths after Class 12, Myth vs Fact).
5. Avoid repeating or closely overlapping any recently published topics listed below.
6. Score each candidate from 0-100 on: audience_relevance, freshness, evidence_quality, originality, audience_interest.

Recently published topics (DO NOT REPEAT):
${recentTopicsList || 'None yet.'}

Live News Context:
${newsContext}

Return strictly valid JSON matching:
{
  "candidates": [
    {
      "topic": "string",
      "category": "string",
      "content_type": "evergreen" | "news",
      "suggested_template": "college_ranking" | "college_comparison" | "placement_statistics" | "admission_announcement" | "exam_deadline" | "breaking_education_news" | "educational_timeline" | "myth_versus_fact" | "step_by_step_guide" | "college_fee_infographic",
      "search_queries": ["query 1", "query 2"],
      "rationale": "string",
      "initial_publication_date": "optional YYYY-MM-DD",
      "scores": {
        "audience_relevance": 0-100,
        "freshness": 0-100,
        "evidence_quality": 0-100,
        "originality": 0-100,
        "audience_interest": 0-100
      }
    }
  ]
}`;

  const parsed = await withRetry(
    async () => {
      const response = await ai.models.generateContent({
        model: config.geminiTextModel,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          temperature: 0.4,
        },
      });
      const text = response.text?.trim();
      if (!text) {
        throw new Error('Empty response from Gemini during topic discovery');
      }
      return DiscoveryResponseSchema.parse(JSON.parse(text));
    },
    { maxAttempts: 3, stage: 'discoverTopics' }
  );

  const scored: ScoredTopic[] = parsed.candidates.map((cand: TopicCandidate & { scores: Omit<TopicScoreBreakdown, 'weighted_total'> }) => {
    const scoreBreakdown = computeWeightedTopicScore(cand.scores);
    const dupCheck = detectDuplicateTopic(cand.topic, history);

    let rejected = false;
    let rejection_reason: string | undefined;

    if (dupCheck.isDuplicate) {
      rejected = true;
      rejection_reason = `Duplicate or too similar to "${dupCheck.matchedTopic}" (${dupCheck.reason})`;
    } else if (scoreBreakdown.evidence_quality < 55) {
      rejected = true;
      rejection_reason = `Insufficient evidence quality score (${scoreBreakdown.evidence_quality})`;
    } else if (scoreBreakdown.weighted_total < 60) {
      rejected = true;
      rejection_reason = `Weighted score below threshold (${scoreBreakdown.weighted_total})`;
    }

    return {
      ...cand,
      scores: scoreBreakdown,
      rejected,
      rejection_reason,
    };
  });

  // Sort: non-rejected first, then preferred targetType boost, then weighted_total descending
  return scored.sort((a, b) => {
    if (a.rejected !== b.rejected) return a.rejected ? 1 : -1;
    const aBoost = a.content_type === targetType ? 5 : 0;
    const bBoost = b.content_type === targetType ? 5 : 0;
    return b.scores.weighted_total + bBoost - (a.scores.weighted_total + aBoost);
  });
}
