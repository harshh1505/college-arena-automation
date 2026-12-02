export type ContentType = 'evergreen' | 'news';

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
}

export interface PublishedVideoRecord extends PublishedTopicRecord {
  poster_path: string;
  video_path: string;
  privacy_status: 'public' | 'unlisted' | 'private';
  sources: string[];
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
