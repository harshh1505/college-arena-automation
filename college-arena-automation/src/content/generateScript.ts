import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { CollegeProfile, GeneratedScript, VerifiedResearchDocument } from '../types.js';
import { AppConfig, resolveContactCta } from '../utils/config.js';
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
        highlight_stat: z
          .string()
          .max(50)
          .nullish()
          .transform((v) => v ?? undefined),
      })
    )
    .min(2)
    .max(5),
  statistics: z
    .array(
      z.object({
        label: z.string().min(2).max(45),
        value: z.string().min(1).max(45),
        note: z
          .string()
          .max(80)
          .nullish()
          .transform((v) => v ?? undefined),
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
      publication_date: z
        .string()
        .nullish()
        .transform((v) => v ?? undefined),
      retrieval_date: z.string(),
      verified: z.boolean(),
      is_estimate: z.boolean(),
      notes: z
        .string()
        .nullish()
        .transform((v) => v ?? undefined),
    })
  ),
});

export async function generateScript(
  research: VerifiedResearchDocument,
  config: AppConfig,
  collegeProfile?: CollegeProfile
): Promise<GeneratedScript> {
  if (!research.factual_gate_passed) {
    throw new Error(
      `Cannot generate script: factual verification gate failed (${research.factual_gate_reason})`
    );
  }

  logger.info('generateScript', `Generating structured script for "${research.topic}"`);

  const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });
  const isAdmission = research.publish_category === 'btech' || research.publish_category === 'mba';
  const contactCta = isAdmission
    ? resolveContactCta(config.admissionContact, collegeProfile)
    : undefined;

  const admissionRules = isAdmission
    ? `
ADMISSION 2027 RULES:
- Category: ${research.publish_category?.toUpperCase()} Admission 2027
- Target Institution: ${research.college_name || research.topic}
- Target Campus: ${research.campus || 'Primary Campus'} (NEVER mix data from other campuses)
- Verified 2027 Admission Status: ${research.admission_status_2027 || 'tentative_timeline'}
- If status is NOT "officially_announced_open", NEVER claim applications are open. Use wording like "Admission 2027 — Important Information and Expected Timeline" or "Expected timeline based on previous admission cycles."
- Never present historical fees, eligibility, or placement figures as confirmed 2027 data without noting the cycle/year.
${research.suggested_hook ? `- Preferred Opening Hook (adapt naturally if needed): "${research.suggested_hook}"` : ''}
${contactCta ? `- Include a clear CTA referencing: "${contactCta}"` : ''}`
    : `
EDUCATION NEWS RULES:
- Verified News Publication Date: ${research.news_publication_date || 'Verify from sources'}
- Verified Event Date: ${research.news_event_date || 'See official notice'}
- Display the date clearly in opening or supporting facts where useful.
- Never invent breaking news or present old news as breaking.`;

  const prompt = `You are the lead scriptwriter & infographic editor for "College Arena", an Indian higher-education YouTube Shorts channel (@college.arena01).

Create a crisp, high-retention 20–35 second vertical YouTube Short infographic script strictly grounded in the verified research below.

Topic: ${research.topic}
Category: ${research.category}
Content Type: ${research.content_type}
Publish Category: ${research.publish_category || 'general'}
Recommended Visual Template: ${research.suggested_template}
${admissionRules}

Verified Summary:
${research.summary}

Verified Claims:
${JSON.stringify(research.verified_claims, null, 2)}

Verified Statistics:
${JSON.stringify(research.verified_statistics, null, 2)}

STRICT RULES:
1. Every number, ranking, fee, date, or placement figure MUST come strictly from Verified Claims or Verified Statistics above.
2. If any statistic is marked "is_expected_range": true, you MUST keep the label/note "Expected, not actual" and include the placement year if known. Never present estimates as official reported figures.
3. Short, punchy, readable sentences for mobile screens (even without sound).
4. Powerful opening hook (no generic filler like "In today's fast-paced world" or "Let's dive in").
5. Headline <= 65 characters for clean poster typography.
6. 3 to 4 concise sections (each with 1–3 short bullet points) + 2 to 4 key statistics for visual cards.
7. Meaningful CTA asking viewers to subscribe to College Arena or check official portals${contactCta ? ` (and contact guidance: ${contactCta})` : ''}.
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
  "hashtags": ["#Shorts", "#CollegeArena", "#Admission2027"],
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
      // Ensure verified claims, sources, and category metadata are preserved from the research document
      return {
        ...parsed,
        sources:
          parsed.sources.length > 0
            ? parsed.sources
            : research.sources.slice(0, 5).map((s) => s.url),
        claims: research.verified_claims,
        publish_category: research.publish_category,
        college_id: research.college_id,
        college_name: research.college_name,
        campus: research.campus,
        topic_format: research.topic_format,
        admission_status_2027: research.admission_status_2027,
        contact_cta: contactCta,
        news_publication_date: research.news_publication_date,
      };
    },
    { maxAttempts: 3, stage: 'generateScript' }
  );
}
