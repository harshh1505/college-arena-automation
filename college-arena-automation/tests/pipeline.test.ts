import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import sharp from 'sharp';
import { afterAll, describe, expect, it } from 'vitest';
import {
  computeContentHash,
  detectDuplicateTopic,
  hasPublishedToday,
  hasPublishedTodayForCategory,
  isContentHashDuplicate,
} from '../src/content/detectDuplicates.js';
import { generateYouTubeMetadata } from '../src/content/generateMetadata.js';
import { GeneratedScriptSchema } from '../src/content/generateScript.js';
import { validateContent } from '../src/content/validateContent.js';
import { generatePoster } from '../src/design/generatePoster.js';
import { loadCollegeCatalog } from '../src/research/collegeResearch.js';
import { computeWeightedTopicScore, determineTargetContentType } from '../src/research/discoverTopics.js';
import { selectCollegeRotationOrder } from '../src/research/rotation.js';
import { GeneratedScript, PublishedTopicRecord, TemplateType } from '../src/types.js';
import { loadConfig, resolveContactCta, validateConfig } from '../src/utils/config.js';
import { getTodayIST } from '../src/utils/fileManager.js';
import { PermanentError, withRetry } from '../src/utils/retry.js';
import { generateVideo } from '../src/video/generateVideo.js';
import { validateVideo } from '../src/video/validateVideo.js';

const ALL_TEMPLATES: TemplateType[] = [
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
];

function makeSampleScript(templateType: TemplateType): GeneratedScript {
  return {
    topic: 'NIT Trichy vs NIT Surathkal BTech Placements and Fees',
    category: 'Engineering Admissions',
    content_type: 'evergreen',
    template_type: templateType,
    headline: 'NIT Trichy vs NIT Surathkal: Key Facts',
    hook: 'Which top NIT gives better ROI after JEE Main?',
    opening: 'Both NIT Trichy and NIT Surathkal rank among India’s top NITs in NIRF Engineering.',
    sections: [
      {
        title: 'NIT Trichy',
        points: ['NIRF #9 Engineering', 'Strong CSE & ECE core placements'],
        highlight_stat: 'NIRF #9',
      },
      {
        title: 'NIT Surathkal',
        points: ['NIRF #17 Engineering', 'Direct campus beach & strong tech clubs'],
        highlight_stat: 'NIRF #17',
      },
      {
        title: 'Admission Route',
        points: ['JoSAA Counselling via JEE Main CRL rank', '50% Home State quota applies'],
      },
    ],
    statistics: [
      { label: 'NIT Trichy NIRF', value: '#9' },
      { label: 'NIT Surathkal NIRF', value: '#17' },
      { label: 'Tuition (Gen)', value: '₹1.25L/yr', note: 'Before fee waivers' },
    ],
    supporting_facts: [
      'Admissions are conducted centrally through JoSAA counselling.',
      'Full tuition waiver is available for SC/ST/PwD and income < ₹1L/yr.',
    ],
    takeaway: 'Choose branch preference first; both NITs offer strong national alumni networks.',
    cta: 'Subscribe to College Arena for daily verified college insights!',
    youtube_title: 'NIT Trichy vs NIT Surathkal: NIRF, Fees & Admission Facts',
    youtube_description: 'Verified comparison of NIT Trichy and NIT Surathkal based on NIRF and JoSAA.',
    hashtags: ['#Shorts', '#CollegeArena', '#JEEMain', '#NITTrichy'],
    tags: ['NIT Trichy', 'NIT Surathkal', 'JEE Main', 'JoSAA'],
    sources: ['https://www.nirfindia.org/', 'https://josaa.nic.in/'],
    claims: [
      {
        claim: 'Admissions to NIT Trichy and NIT Surathkal BTech are conducted via JoSAA.',
        source_url: 'https://josaa.nic.in/',
        source_name: 'JoSAA',
        retrieval_date: new Date().toISOString(),
        verified: true,
        is_estimate: false,
      },
      {
        claim: 'Both institutes are ranked in the NIRF Engineering rankings.',
        source_url: 'https://www.nirfindia.org/',
        source_name: 'NIRF',
        retrieval_date: new Date().toISOString(),
        verified: true,
        is_estimate: false,
      },
    ],
  };
}

const tempOutDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ca-test-'));

afterAll(() => {
  fs.rmSync(tempOutDir, { recursive: true, force: true });
});

describe('Topic Discovery, Scoring & Duplicate Prevention', () => {
  it('computes weighted topic scores accurately', () => {
    const breakdown = computeWeightedTopicScore({
      audience_relevance: 90,
      freshness: 80,
      evidence_quality: 95,
      originality: 70,
      audience_interest: 85,
    });
    // 90*0.25 + 80*0.25 + 95*0.20 + 70*0.15 + 85*0.15 = 22.5 + 20 + 19 + 10.5 + 12.75 = 84.75
    expect(breakdown.weighted_total).toBe(84.75);
  });

  it('maintains 60:40 rolling 30-day evergreen/news allocation', () => {
    const nowIso = new Date().toISOString();
    const history: PublishedTopicRecord[] = [
      {
        topic: 'Top IITs in India',
        category: 'Engineering',
        content_type: 'evergreen',
        template_type: 'college_ranking',
        published_date: getTodayIST(),
        published_timestamp_iso: nowIso,
        youtube_video_id: 'abc1',
        youtube_url: 'https://www.youtube.com/watch?v=abc1',
        youtube_title: 'Top IITs',
      },
      {
        topic: 'Top MBA Colleges ROI',
        category: 'MBA',
        content_type: 'evergreen',
        template_type: 'college_fee_infographic',
        published_date: getTodayIST(),
        published_timestamp_iso: nowIso,
        youtube_video_id: 'abc2',
        youtube_url: 'https://www.youtube.com/watch?v=abc2',
        youtube_title: 'Top MBA',
      },
    ];
    // 0% news -> should target news
    expect(determineTargetContentType(history).targetType).toBe('news');
  });

  it('detects exact and semantically similar duplicate topics and daily idempotency', () => {
    const today = getTodayIST();
    const history: PublishedTopicRecord[] = [
      {
        topic: 'NIT Trichy vs NIT Surathkal BTech Placements',
        category: 'Engineering',
        content_type: 'evergreen',
        template_type: 'college_comparison',
        published_date: today,
        published_timestamp_iso: new Date().toISOString(),
        youtube_video_id: 'vid123',
        youtube_url: 'https://www.youtube.com/watch?v=vid123',
        youtube_title: 'NIT Trichy vs NIT Surathkal',
      },
    ];

    expect(detectDuplicateTopic('NIT Trichy vs NIT Surathkal Placements BTech', history).isDuplicate).toBe(true);
    expect(detectDuplicateTopic('CUET UG Central University Admission Dates', history).isDuplicate).toBe(false);
    expect(hasPublishedToday(history)?.youtube_video_id).toBe('vid123');
  });
});

describe('Script Schema, Metadata & Content Validation', () => {
  it('validates script schema, metadata bounds, and content gate', () => {
    const script = makeSampleScript('college_comparison');
    expect(() => GeneratedScriptSchema.parse(script)).not.toThrow();

    const meta = generateYouTubeMetadata(script);
    expect(meta.title.length).toBeLessThanOrEqual(100);
    expect(meta.title).toContain('#Shorts');
    expect(meta.categoryId).toBe('27');

    const validation = validateContent(script, []);
    expect(validation.passed).toBe(true);
  });

  it('reports missing env vars without leaking values', () => {
    const cfg = loadConfig();
    cfg.geminiApiKey = '';
    cfg.searchApiKey = 'secret-value-never-print';
    const res = validateConfig(cfg, { requireGemini: true, requireSearch: true, requireYoutube: false });
    expect(res.valid).toBe(false);
    expect(res.missing).toEqual(['GEMINI_API_KEY']);
  });
});

describe('Error Handling & Retry Recovery', () => {
  it('retries transient errors and stops immediately on PermanentError', async () => {
    let attempts = 0;
    const result = await withRetry(
      async () => {
        attempts++;
        if (attempts < 2) throw new Error('Transient network timeout');
        return 'ok';
      },
      { maxAttempts: 3, baseDelayMs: 10, stage: 'test' }
    );
    expect(result).toBe('ok');
    expect(attempts).toBe(2);

    let permAttempts = 0;
    await expect(
      withRetry(
        async () => {
          permAttempts++;
          throw new PermanentError('invalid_grant');
        },
        { maxAttempts: 3, baseDelayMs: 10, stage: 'test' }
      )
    ).rejects.toThrow('invalid_grant');
    expect(permAttempts).toBe(1);
  });
});

describe('Poster (10 Templates) & Video Rendering + FFprobe Validation', () => {
  it('renders all 10 poster templates at exact 1080x1920 PNG', async () => {
    const cfg = loadConfig();
    cfg.geminiApiKey = ''; // Force deterministic background so test runs offline
    cfg.paths.backgroundsDir = path.join(tempOutDir, 'bg');

    for (const tpl of ALL_TEMPLATES) {
      const posterPath = path.join(tempOutDir, `poster-${tpl}.png`);
      await generatePoster(makeSampleScript(tpl), posterPath, cfg, tpl);
      expect(fs.existsSync(posterPath)).toBe(true);
      const meta = await sharp(posterPath).metadata();
      expect(meta.width).toBe(1080);
      expect(meta.height).toBe(1920);
    }
  }, 30_000);

  it('renders an animated 1080x1920 30fps H.264/AAC MP4 with licensed music and passes FFprobe', async () => {
    const cfg = loadConfig();
    cfg.geminiApiKey = '';
    cfg.paths.backgroundsDir = path.join(tempOutDir, 'bg');
    cfg.paths.logsDir = path.join(tempOutDir, 'logs');
    cfg.paths.musicDir = path.join(tempOutDir, 'music');

    const script = makeSampleScript('placement_statistics');
    const posterPath = path.join(tempOutDir, 'video-poster.png');
    await generatePoster(script, posterPath, cfg, 'video-test');

    const videoPath = path.join(tempOutDir, 'short-test.mp4');
    const { musicTrack } = await generateVideo(posterPath, script, videoPath, cfg, [], 'video-test');

    expect(musicTrack).toBe('college-arena-ambient-01.wav');
    expect(fs.existsSync(path.join(cfg.paths.musicDir, 'licenses.json'))).toBe(true);

    const probe = await validateVideo(videoPath);
    expect(probe.passed).toBe(true);
    expect(probe.width).toBe(1080);
    expect(probe.height).toBe(1920);
    expect(probe.videoCodec).toBe('h264');
    expect(probe.audioCodec).toBe('aac');
    expect(probe.fps).toBe(30);
    expect(probe.durationSeconds).toBeGreaterThanOrEqual(20);
    expect(probe.durationSeconds).toBeLessThanOrEqual(35);
  }, 60_000);
});

describe('3-Daily-Shorts Upgrade: Rotation, Contact Config & Category Themes', () => {
  it('loads all 12 BTech and 12 MBA college profiles and rotates fairly', () => {
    const cfg = loadConfig();
    const btechCatalog = loadCollegeCatalog('btech', cfg);
    const mbaCatalog = loadCollegeCatalog('mba', cfg);

    expect(btechCatalog.length).toBe(12);
    expect(mbaCatalog.length).toBe(12);

    const btechOrder = selectCollegeRotationOrder('btech', cfg, []);
    const mbaOrder = selectCollegeRotationOrder('mba', cfg, []);

    expect(btechOrder.length).toBe(12);
    expect(mbaOrder.length).toBe(12);
    expect(btechOrder[0].candidate.publish_category).toBe('btech');
    expect(mbaOrder[0].candidate.publish_category).toBe('mba');
  });

  it('resolves contact CTA strictly from config or permitted official contact without inventing numbers', () => {
    expect(
      resolveContactCta({
        contact_number: '9831853797',
        display_text: 'For admission guidance, contact:',
        enabled: true,
      })
    ).toBe('For admission guidance, contact: 9831853797');

    expect(
      resolveContactCta({
        contact_number: '9831853797',
        display_text: 'For admission guidance, contact:',
        enabled: false,
      })
    ).toBeUndefined();

    expect(
      resolveContactCta({
        contact_number: '',
        display_text: 'For admission guidance, contact:',
        enabled: true,
      })
    ).toBeUndefined();
  });

  it('enforces category-level daily idempotency and content hash duplicate checks', () => {
    const today = getTodayIST();
    const history: PublishedTopicRecord[] = [
      {
        topic: 'IEM Kolkata BTech Admission 2027',
        category: 'BTech Admission 2027',
        content_type: 'evergreen',
        template_type: 'admission_announcement',
        published_date: today,
        published_timestamp_iso: new Date().toISOString(),
        youtube_video_id: 'btech1',
        youtube_url: 'https://www.youtube.com/watch?v=btech1',
        youtube_title: 'IEM Kolkata BTech Admission 2027 #Shorts',
        publish_category: 'btech',
        content_hash: computeContentHash(['IEM Kolkata BTech Admission 2027']),
      },
    ];

    expect(hasPublishedTodayForCategory(history, 'btech')?.youtube_video_id).toBe('btech1');
    expect(hasPublishedTodayForCategory(history, 'mba')).toBeUndefined();
    expect(hasPublishedTodayForCategory(history, 'news')).toBeUndefined();
    expect(
      isContentHashDuplicate(computeContentHash(['IEM Kolkata BTech Admission 2027']), history)
    ).toBeDefined();
  });

  it('renders distinct 1080x1920 posters for BTech, MBA, and News themes', async () => {
    const cfg = loadConfig();
    cfg.geminiApiKey = '';
    cfg.paths.backgroundsDir = path.join(tempOutDir, 'bg-cat');

    for (const cat of ['btech', 'mba', 'news'] as const) {
      const script = makeSampleScript(
        cat === 'news' ? 'breaking_education_news' : 'admission_announcement'
      );
      script.publish_category = cat;
      script.contact_cta = cat === 'news' ? undefined : 'For admission guidance, contact: 9831853797';
      script.news_publication_date = cat === 'news' ? '2026-12-02' : undefined;

      const posterPath = path.join(tempOutDir, `poster-${cat}.png`);
      await generatePoster(script, posterPath, cfg, `cat-${cat}`);
      const meta = await sharp(posterPath).metadata();
      expect(meta.width).toBe(1080);
      expect(meta.height).toBe(1920);
    }
  }, 30_000);
});
