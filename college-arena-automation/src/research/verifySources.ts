import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import {
  CollegeProfile,
  ScoredTopic,
  SearchResult,
  VerifiedResearchDocument,
} from '../types.js';
import { AppConfig } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { withRetry } from '../utils/retry.js';
import { searchSources } from './searchSources.js';

const optStr = z
  .string()
  .nullish()
  .transform((v) => v ?? undefined);

const VerificationOutputSchema = z.object({
  verified_claims: z.array(
    z.object({
      claim: z.string(),
      source_url: z.string().url(),
      source_name: z.string(),
      publication_date: optStr,
      retrieval_date: z.string(),
      verified: z.boolean(),
      is_estimate: z.boolean(),
      notes: optStr,
    })
  ),
  verified_statistics: z.array(
    z.object({
      label: z.string(),
      value: z.string(),
      unit: optStr,
      is_expected_range: z.boolean(),
      source_url: z.string().url(),
      notes: optStr,
    })
  ),
  contradictions_found: z.array(z.string()),
  factual_gate_passed: z.boolean(),
  factual_gate_reason: z.string(),
  summary: z.string(),
  admission_status_2027: z
    .enum([
      'officially_announced_open',
      'officially_announced_upcoming',
      'expected_to_open',
      'tentative_timeline',
      'previous_year_reference',
      'not_yet_announced',
    ])
    .nullish()
    .transform((v) => v ?? undefined),
  news_publication_date: optStr,
  news_event_date: optStr,
});

export async function verifyTopicSources(
  candidate: ScoredTopic,
  config: AppConfig,
  collegeProfile?: CollegeProfile
): Promise<VerifiedResearchDocument> {
  logger.info('verifySources', `Researching and verifying topic: "${candidate.topic}"`);

  const allResults: SearchResult[] = [];
  const seenUrls = new Set<string>();

  for (const query of candidate.search_queries.slice(0, 3)) {
    const results = await searchSources(query, config, {
      maxResults: 5,
      topic: candidate.content_type === 'news' ? 'news' : 'general',
    });
    for (const r of results) {
      if (!seenUrls.has(r.url)) {
        seenUrls.add(r.url);
        allResults.push(r);
      }
    }
  }

  const retrievalDate = new Date().toISOString();

  if (allResults.length === 0) {
    return {
      topic: candidate.topic,
      category: candidate.category,
      content_type: candidate.content_type,
      suggested_template: candidate.suggested_template,
      retrieval_date: retrievalDate,
      sources: [],
      verified_claims: [],
      verified_statistics: [],
      contradictions_found: [],
      factual_gate_passed: false,
      factual_gate_reason: 'No web sources found for topic.',
      summary: '',
    };
  }

  const sourcesText = allResults
    .slice(0, 12)
    .map(
      (s, idx) =>
        `[${idx + 1}] Title: ${s.title}
Domain: ${s.source_domain} (Primary Official Source: ${s.is_primary_source})
URL: ${s.url}
Published Date: ${s.published_date || 'Not specified'}
Retrieval Date: ${s.retrieval_date}
Excerpt: ${s.snippet}`
    )
    .join('\n\n');

  const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });

  const collegeContextBlock = collegeProfile
    ? `
INSTITUTION REFERENCE PROFILE (Verify against live sources above; DO NOT mix campuses):
- Official Name: ${collegeProfile.official_name}
- Target Campus: ${candidate.campus || collegeProfile.primary_campus}
- Official Website: ${collegeProfile.official_website}
- Official Admission Portal: ${collegeProfile.official_admission_website}
- Known Entrance Exams: ${collegeProfile.entrance_exams.join(', ')}
- Last Verified Profile Date: ${collegeProfile.last_verified_date}
`
    : '';

  const prompt = `You are a strict fact-checker for "College Arena", an Indian higher-education channel.
Analyze the following retrieved sources for the topic: "${candidate.topic}" (Category: ${candidate.category}, Type: ${candidate.content_type}, Publish Category: ${candidate.publish_category || 'general'}).
${collegeContextBlock}
CRITICAL FACT-VERIFICATION RULES:
1. Only extract facts and numerical statistics directly supported by the provided sources.
2. Every claim MUST cite one of the exact source URLs provided below.
3. Compare sources for contradictions. If major facts contradict without resolution, list them in "contradictions_found" and set "factual_gate_passed": false.
4. ADMISSION 2027 ACCURACY RULE (for BTech / MBA):
   - NEVER claim 2027 applications are open unless an official portal/source confirms it.
   - Classify "admission_status_2027" accurately: "officially_announced_open", "officially_announced_upcoming", "expected_to_open", "tentative_timeline", "previous_year_reference", or "not_yet_announced".
   - If using previous-year dates/fees/placements, explicitly note the year (e.g. "2025-26 cycle") and label timelines as "Expected timeline based on previous admission cycles."
   - For multi-campus groups (SRM, VIT, IMI, IMT, Great Lakes), keep facts strictly scoped to the target campus (${candidate.campus || 'primary'}).
5. SPECIAL RULE FOR COLLEGE PLACEMENT INFORMATION:
   - If actual average or highest placement figures are NOT explicitly reported in the sources, NEVER invent actual figures.
   - Only provide an expected range if sufficient evidence exists, and set "is_expected_range": true and include "Expected, not actual" in the value or notes, along with the placement year.
   - Prefer omitting unsupported numbers over misleading viewers.
6. For "news" topics, verify the publication date and event date, and ensure the announcement is current and not an outdated article from previous years. If outdated, set "factual_gate_passed": false.
7. Set "factual_gate_passed": true ONLY if there are at least 2 verified claims from credible sources and no unresolved contradictions.

Retrieved Sources:
${sourcesText}

Return strictly valid JSON matching:
{
  "verified_claims": [
    {
      "claim": "string",
      "source_url": "exact URL from sources",
      "source_name": "domain or institution name",
      "publication_date": "optional date string",
      "retrieval_date": "${retrievalDate}",
      "verified": true,
      "is_estimate": false,
      "notes": "optional"
    }
  ],
  "verified_statistics": [
    {
      "label": "short metric label",
      "value": "exact number or range",
      "unit": "optional unit e.g. LPA, %, INR",
      "is_expected_range": false,
      "source_url": "exact URL from sources",
      "notes": "optional"
    }
  ],
  "contradictions_found": ["string"],
  "factual_gate_passed": true | false,
  "factual_gate_reason": "clear explanation",
  "summary": "concise factual summary",
  "admission_status_2027": "officially_announced_open" | "officially_announced_upcoming" | "expected_to_open" | "tentative_timeline" | "previous_year_reference" | "not_yet_announced",
  "news_publication_date": "optional YYYY-MM-DD",
  "news_event_date": "optional YYYY-MM-DD or date range"
}`;

  const verified = await withRetry(
    async () => {
      const response = await ai.models.generateContent({
        model: config.geminiTextModel,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          temperature: 0.1,
        },
      });
      const text = response.text?.trim();
      if (!text) {
        throw new Error('Empty response from Gemini during fact verification');
      }
      return VerificationOutputSchema.parse(JSON.parse(text));
    },
    { maxAttempts: 3, stage: 'verifySources' }
  );

  // Enforce deterministic gate checks in code as well
  const validSourceUrls = new Set(allResults.map((r) => r.url));
  const groundedClaims = verified.verified_claims.filter(
    (c) => c.verified && validSourceUrls.has(c.source_url)
  );
  const groundedStats = verified.verified_statistics.filter((s) =>
    validSourceUrls.has(s.source_url)
  );

  const gatePassed =
    verified.factual_gate_passed &&
    groundedClaims.length >= 2 &&
    verified.contradictions_found.length === 0;

  const gateReason = !gatePassed
    ? verified.factual_gate_reason ||
      `Insufficient grounded claims (${groundedClaims.length}) or unresolved contradictions (${verified.contradictions_found.length}).`
    : verified.factual_gate_reason;

  return {
    topic: candidate.topic,
    category: candidate.category,
    content_type: candidate.content_type,
    suggested_template: candidate.suggested_template,
    retrieval_date: retrievalDate,
    sources: allResults,
    verified_claims: groundedClaims,
    verified_statistics: groundedStats,
    contradictions_found: verified.contradictions_found,
    factual_gate_passed: gatePassed,
    factual_gate_reason: gateReason,
    summary: verified.summary,
    publish_category: candidate.publish_category,
    college_id: candidate.college_id,
    college_name: candidate.college_name,
    campus: candidate.campus,
    topic_format: candidate.topic_format,
    suggested_hook: candidate.suggested_hook,
    admission_status_2027: verified.admission_status_2027,
    news_publication_date: verified.news_publication_date,
    news_event_date: verified.news_event_date,
  };
}
