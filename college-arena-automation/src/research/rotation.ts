import {
  CollegeProfile,
  CollegeRotationEntry,
  CollegeRotationState,
  PublishedTopicRecord,
  TopicCandidate,
} from '../types.js';
import { AppConfig } from '../utils/config.js';
import { getTodayIST, readJsonSafe, writeJsonAtomic } from '../utils/fileManager.js';
import {
  BTECH_HOOK_TEMPLATES,
  BTECH_TOPIC_FORMATS,
  buildCollegeTopicCandidate,
  loadCollegeCatalog,
  MBA_HOOK_TEMPLATES,
  MBA_TOPIC_FORMATS,
  pickCampusForCollege,
  TopicFormatSpec,
} from './collegeResearch.js';

export interface RotationSelection {
  college: CollegeProfile;
  campusName: string;
  campusAdmissionWebsite: string;
  campusNotes?: string;
  topicFormat: TopicFormatSpec;
  hook: string;
  candidate: TopicCandidate;
}

export function loadOrInitRotationState(
  category: 'btech' | 'mba',
  config: AppConfig,
  catalog: CollegeProfile[]
): CollegeRotationState {
  const filePath =
    category === 'btech' ? config.paths.btechRotationFile : config.paths.mbaRotationFile;
  const existing = readJsonSafe<CollegeRotationState | null>(filePath, null);
  const existingMap = new Map<string, CollegeRotationEntry>();

  if (existing && Array.isArray(existing.colleges)) {
    for (const entry of existing.colleges) {
      existingMap.set(entry.college_id, entry);
    }
  }

  const merged: CollegeRotationEntry[] = catalog.map((col) => {
    const prev = existingMap.get(col.id);
    if (prev) return prev;
    return {
      college_id: col.id,
      official_name: col.official_name,
      campus: col.primary_campus,
      publish_count: 0,
      topics_covered: [],
      hooks_used: [],
      youtube_video_ids: [],
    };
  });

  return {
    category,
    updated_at_iso: new Date().toISOString(),
    colleges: merged,
  };
}

function daysBetweenIST(dateA: string | undefined, dateB: string): number {
  if (!dateA) return Number.POSITIVE_INFINITY;
  const msA = Date.parse(`${dateA}T00:00:00Z`);
  const msB = Date.parse(`${dateB}T00:00:00Z`);
  if (Number.isNaN(msA) || Number.isNaN(msB)) return Number.POSITIVE_INFINITY;
  return Math.floor((msB - msA) / (24 * 60 * 60 * 1000));
}

export function selectCollegeRotationOrder(
  category: 'btech' | 'mba',
  config: AppConfig,
  _publishedTopics: PublishedTopicRecord[],
  referenceDate: Date = new Date()
): RotationSelection[] {
  const catalog = loadCollegeCatalog(category, config);
  if (catalog.length === 0) {
    throw new Error(`No college profiles found in data/colleges/${category}`);
  }

  const state = loadOrInitRotationState(category, config, catalog);
  const todayIST = getTodayIST(referenceDate);
  const cooldownDays = config.automation.rotation.college_cooldown_days ?? 7;

  const entryById = new Map(state.colleges.map((c) => [c.college_id, c]));
  const formats = category === 'btech' ? BTECH_TOPIC_FORMATS : MBA_TOPIC_FORMATS;
  const hookTemplates = category === 'btech' ? BTECH_HOOK_TEMPLATES : MBA_HOOK_TEMPLATES;

  // Sort colleges fairly: outside cooldown first, then lowest publish_count, then oldest last_published_date
  const sortedColleges = [...catalog].sort((a, b) => {
    const ea = entryById.get(a.id)!;
    const eb = entryById.get(b.id)!;

    const da = daysBetweenIST(ea.last_published_date, todayIST);
    const db = daysBetweenIST(eb.last_published_date, todayIST);
    const aCooling = da < cooldownDays ? 1 : 0;
    const bCooling = db < cooldownDays ? 1 : 0;
    if (aCooling !== bCooling) return aCooling - bCooling;

    if (ea.publish_count !== eb.publish_count) {
      return ea.publish_count - eb.publish_count;
    }

    const lastA = ea.last_published_date || '0000-00-00';
    const lastB = eb.last_published_date || '0000-00-00';
    if (lastA !== lastB) return lastA.localeCompare(lastB);
    return a.id.localeCompare(b.id);
  });

  return sortedColleges.map((college) => {
    const entry = entryById.get(college.id)!;
    const campusPick = pickCampusForCollege(college, entry.publish_count);

    // Pick next topic format not yet covered in current cycle
    const coveredSet = new Set(entry.topics_covered.slice(-(formats.length - 1)));
    const nextFormat =
      formats.find(
        (f) => f.id !== entry.last_topic_format && !coveredSet.has(f.id)
      ) ||
      formats.find((f) => f.id !== entry.last_topic_format) ||
      formats[entry.publish_count % formats.length];

    // Pick varied hook
    const hookIdx = (entry.publish_count + entry.hooks_used.length) % hookTemplates.length;
    const hook = hookTemplates[hookIdx](college.short_name, campusPick.campusName);

    const candidate = buildCollegeTopicCandidate(
      college,
      campusPick.campusName,
      nextFormat,
      hook,
      category
    );

    return {
      college,
      campusName: campusPick.campusName,
      campusAdmissionWebsite: campusPick.admissionWebsite,
      campusNotes: campusPick.notes,
      topicFormat: nextFormat,
      hook,
      candidate,
    };
  });
}

export function recordCollegeRotationPublish(
  category: 'btech' | 'mba',
  config: AppConfig,
  params: {
    collegeId: string;
    campus: string;
    topicFormatId: string;
    hook: string;
    publishedDateIST: string;
    youtubeVideoId: string;
  }
): void {
  const catalog = loadCollegeCatalog(category, config);
  const state = loadOrInitRotationState(category, config, catalog);
  const filePath =
    category === 'btech' ? config.paths.btechRotationFile : config.paths.mbaRotationFile;

  const entry = state.colleges.find((c) => c.college_id === params.collegeId);
  if (entry) {
    entry.publish_count += 1;
    entry.campus = params.campus;
    entry.last_published_date = params.publishedDateIST;
    entry.last_topic_format = params.topicFormatId;
    entry.topics_covered.push(params.topicFormatId);
    entry.hooks_used.push(params.hook);
    entry.youtube_video_ids.push(params.youtubeVideoId);
  }
  state.updated_at_iso = new Date().toISOString();
  writeJsonAtomic(filePath, state);
}
