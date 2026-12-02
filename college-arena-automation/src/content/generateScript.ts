import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { GeneratedScript, VerifiedResearchDocument } from '../types.js';
import { AppConfig } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { withRetry } from '../utils/retry.js';

export const GeneratedScriptSchema = z.object({
  topic: z.string().min(3),
  category: z.string().min(2),
  content_type: z.enum(['evergreen', 'news']),
  template_type: z.enum([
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
  headline: z.string().min(5).max(90),
  hook: z.string().min(5).max(140),
  opening: z.string().min(10).max(260),
  sections: z
    .array(
      z.object({
        title: z.string().min(2).max(60),
        points: z.array(z.string().min(4).max(140)).min(1).max(4),
        highlight_stat: z.string().max(50).optional(),
      })
    )
    .min(2)
    .max(5),
  statistics: z
    .array(
      z.object({
        label: z.string().min(2).max(45),
        value: z.string().min(1).max(45),
        note: z.string().max(80).optional(),
      })
    )
    .min(1)
    .max(5),
  supporting_facts: z.array(z.string().min(5)).min(2).max(6),
  takeaway: z.string().min(10).max(200),
  cta: z.string().min(5).max(140),
  youtube_title: z.string().min(5).max(100),
  youtube_description: z.string().min(20).max(4000),
  hashtags: z.array(z.string().min(2)).min(3).max(8),
  tags: z.array(z.string().min(2)).min(3).max(15),
  sources: z.array(z.string().url()).min(1),
  claims: z.array(
    z.object({
      claim: z.string(),
      source_url: z.string().url(),
      source_name: z.string(),
      publication_date: z.string().optional(),
      retrieval_date: z.string(),
      verified: z.boolean(),
      is_estimate: z.boolean(),
      notes: z.string().optional(),
    })
  ),
});

export async function generateScript(
  research: VerifiedResearchDocument,
  config: AppConfig
): Promise<GeneratedScript> {
  if (!research.factual_gate_passed) {
    throw new Error(
      `Cannot generate script: factual verification gate failed (${research.factual_gate_reason})`
    );
  }

  logger.info('generateScript', `Generating structured script for "${research.topic}"`);

  const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });

  const prompt = `You are the lead scriptwriter & infographic editor for "College Arena", an Indian higher-education YouTube Shorts channel (@college.arena01).

Create a crisp, high-retention 20–35 second vertical YouTube Short infographic script strictly grounded in the verified research below.

Topic: ${research.topic}
Category: ${research.category}
Content Type: ${research.content_type}
Recommended Visual Template: ${research.suggested_template}

Verified Summary:
${research.summary}

Verified Claims:
${JSON.stringify(research.verified_claims, null, 2)}

Verified Statistics:
${JSON.stringify(research.verified_statistics, null, 2)}

STRICT RULES:
1. Every number, ranking, fee, date, or placement figure MUST come strictly from Verified Claims or Verified Statistics above.
2. If any statistic is marked "is_expected_range": true, you MUST keep the label/note "Expected, not actual". Never present estimates as official reported figures.
3. Short, punchy, readable sentences for mobile screens (even without sound).
4. Powerful opening hook (no generic filler like "In today's fast-paced world" or "Let's dive in").
5. Headline <= 65 characters for clean poster typography.
6. 3 to 4 concise sections (each with 1–3 short bullet points) + 2 to 4 key statistics for visual cards.
7. Meaningful CTA asking viewers to subscribe to College Arena or check official portals.
8. Include #Shorts in hashtags and youtube_title if helpful (keep youtube_title <= 95 chars).

Return strictly valid JSON matching this exact structure:
{
  "topic": "${research.topic}",
  "category": "${research.category}",
  "content_type": "${research.content_type}",
  "template_type": "${research.suggested_template}",
  "headline": "Bold infographic headline (<= 65 chars)",
  "hook": "0-2s punchy hook",
  "opening": "2-8s topic intro",
  "sections": [
    {
      "title": "Short section header",
      "points": ["Short crisp point 1", "Short crisp point 2"],
      "highlight_stat": "optional short stat"
    }
  ],
  "statistics": [
    {
      "label": "Short label",
      "value": "Exact value",
      "note": "optional e.g. Expected, not actual"
    }
  ],
  "supporting_facts": ["Fact 1", "Fact 2"],
  "takeaway": "Key 20-30s takeaway",
  "cta": "Final CTA for College Arena",
  "youtube_title": "Engaging YouTube Shorts title <= 95 chars",
  "youtube_description": "Helpful summary + key points + source links",
  "hashtags": ["#Shorts", "#CollegeArena", "#Education"],
  "tags": ["College Arena", "Indian Colleges"],
  "sources": ${JSON.stringify(research.sources.slice(0, 5).map((s) => s.url))},
  "claims": ${JSON.stringify(research.verified_claims)}
}`;

  return withRetry(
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
        throw new Error('Empty response from Gemini during script generation');
      }
      const parsed = GeneratedScriptSchema.parse(JSON.parse(text));
      // Ensure verified claims and sources are preserved from the research document
      return {
        ...parsed,
        sources:
          parsed.sources.length > 0
            ? parsed.sources
            : research.sources.slice(0, 5).map((s) => s.url),
        claims: research.verified_claims,
      };
    },
    { maxAttempts: 3, stage: 'generateScript' }
  );
}
