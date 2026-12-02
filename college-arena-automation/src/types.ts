export type ContentType = 'evergreen' | 'news';

export type PublishCategory = 'btech' | 'mba' | 'news';

export type AdmissionStatus2027 =
  | 'officially_announced_open'
  | 'officially_announced_upcoming'
  | 'expected_to_open'
  | 'tentative_timeline'
  | 'previous_year_reference'
  | 'not_yet_announced';

export type TemplateType =
  | 'college_ranking'
  | 'college_comparison'
  | 'placement_statistics'
  | 'admission_announcement'
  | 'exam_deadline'
  | 'breaking_education_news'
  | 'educational_timeline'
  | 'myth_versus_fact'
  | 'step_by_step_guide'
  | 'college_fee_infographic';

export interface TopicCandidate {
  topic: string;
  category: string;
  content_type: ContentType;
  suggested_template: TemplateType;
  search_queries: string[];
  rationale: string;
  initial_publication_date?: string;
  publish_category?: PublishCategory;
  college_id?: string;
  college_name?: string;
  campus?: string;
  topic_format?: string;
  suggested_hook?: string;
}

export interface TopicScoreBreakdown {
  audience_relevance: number; // 25%
  freshness: number; // 25%
  evidence_quality: number; // 20%
  originality: number; // 15%
  audience_interest: number; // 15%
  weighted_total: number;
}

export interface ScoredTopic extends TopicCandidate {
  scores: TopicScoreBreakdown;
  rejected: boolean;
  rejection_reason?: string;
}

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  published_date?: string;
  retrieval_date: string;
  source_domain: string;
  is_primary_source: boolean;
}

export interface VerifiedClaim {
  claim: string;
  source_url: string;
  source_name: string;
  publication_date?: string;
  retrieval_date: string;
  verified: boolean;
  is_estimate: boolean;
  notes?: string;
}

export interface VerifiedStatistic {
  label: string;
  value: string;
  unit?: string;
  is_expected_range: boolean;
  source_url: string;
  notes?: string;
}

export interface VerifiedResearchDocument {
  topic: string;
  category: string;
  content_type: ContentType;
  suggested_template: TemplateType;
  retrieval_date: string;
  sources: SearchResult[];
  verified_claims: VerifiedClaim[];
  verified_statistics: VerifiedStatistic[];
  contradictions_found: string[];
  factual_gate_passed: boolean;
  factual_gate_reason: string;
  summary: string;
  publish_category?: PublishCategory;
  college_id?: string;
  college_name?: string;
  campus?: string;
  topic_format?: string;
  suggested_hook?: string;
  admission_status_2027?: AdmissionStatus2027;
  news_publication_date?: string;
  news_event_date?: string;
}

export interface ScriptSection {
  title: string;
  points: string[];
  highlight_stat?: string;
}

export interface ScriptStatistic {
  label: string;
  value: string;
  note?: string;
}

export interface GeneratedScript {
  topic: string;
  category: string;
  content_type: ContentType;
  template_type: TemplateType;
  headline: string;
  hook: string;
  opening: string;
  sections: ScriptSection[];
  statistics: ScriptStatistic[];
  supporting_facts: string[];
  takeaway: string;
  cta: string;
  youtube_title: string;
  youtube_description: string;
  hashtags: string[];
  tags: string[];
  sources: string[];
  claims: VerifiedClaim[];
  publish_category?: PublishCategory;
  college_id?: string;
  college_name?: string;
  campus?: string;
  topic_format?: string;
  admission_status_2027?: AdmissionStatus2027;
  contact_cta?: string;
  news_publication_date?: string;
}

export interface ValidationResult {
  passed: boolean;
  errors: string[];
  warnings: string[];
}

export interface VideoValidationReport {
  passed: boolean;
  filePath: string;
  width: number;
  height: number;
  fps: number;
  durationSeconds: number;
  videoCodec: string;
  audioCodec: string;
  fileSizeBytes: number;
  errors: string[];
}

export interface PublishedTopicRecord {
  topic: string;
  category: string;
  content_type: ContentType;
  template_type: TemplateType;
  published_date: string; // YYYY-MM-DD (IST)
  published_timestamp_iso: string;
  youtube_video_id: string;
  youtube_url: string;
  youtube_title: string;
  music_track?: string;
  publish_category?: PublishCategory;
  college_id?: string;
  college_name?: string;
  campus?: string;
  topic_format?: string;
  content_hash?: string;
  admission_year?: number;
}

export interface PublishedVideoRecord extends PublishedTopicRecord {
  poster_path: string;
  video_path: string;
  privacy_status: 'public' | 'unlisted' | 'private';
  sources: string[];
}

export interface AdmissionContactConfig {
  contact_number: string;
  display_text: string;
  enabled: boolean;
}

export interface AutomationConfig {
  timezone: string;
  admission_cycle_year: number;
  schedule_ist: Record<
    PublishCategory,
    { time_ist: string; cron_utc: string; label: string }
  >;
  daily_allocation: {
    btech: number;
    mba: number;
    news: number;
    total_daily: number;
  };
  rotation: {
    college_cooldown_days: number;
    topic_cooldown_cycles: number;
  };
  branding: {
    channel_name: string;
    handle: string;
  };
  video: {
    width: number;
    height: number;
    fps: number;
    min_duration_seconds: number;
    max_duration_seconds: number;
  };
  hashtags: Record<PublishCategory, string[]>;
}

export interface CollegeCampusInfo {
  campus_name: string;
  location: string;
  admission_website?: string;
  notes?: string;
}

export interface CollegeProfile {
  id: string;
  category: 'btech' | 'mba';
  official_name: string;
  short_name: string;
  primary_campus: string;
  campuses: CollegeCampusInfo[];
  official_website: string;
  official_admission_website: string;
  courses: string[];
  eligibility: string;
  entrance_exams: string[];
  admission_process: string;
  fees: string;
  hostel_fees: string;
  placement_data: {
    placement_year?: string;
    average_package?: string;
    highest_package?: string;
    is_expected_range?: boolean;
    notes?: string;
  };
  scholarships: string;
  important_dates_note: string;
  official_contact?: {
    phone?: string;
    email?: string;
    permitted_for_display?: boolean;
  };
  sources: string[];
  last_verified_date: string;
}

export interface CollegeRotationEntry {
  college_id: string;
  official_name: string;
  campus: string;
  publish_count: number;
  last_published_date?: string;
  last_topic_format?: string;
  topics_covered: string[];
  hooks_used: string[];
  youtube_video_ids: string[];
}

export interface CollegeRotationState {
  category: 'btech' | 'mba';
  updated_at_iso: string;
  colleges: CollegeRotationEntry[];
}

export interface NewsHistoryEntry {
  topic: string;
  headline: string;
  source_url: string;
  source_name: string;
  publication_date?: string;
  published_date: string;
  published_timestamp_iso: string;
  youtube_video_id: string;
  content_hash: string;
}

export interface AnalyticsSnapshot {
  youtube_video_id: string;
  youtube_title: string;
  published_date: string;
  checkpoint: '24h' | '7d' | '30d';
  collected_at_iso: string;
  views?: number;
  likes?: number;
  comments?: number;
  shares?: number;
  average_view_duration_seconds?: number;
  average_view_percentage?: number;
  subscribers_gained?: number;
}
