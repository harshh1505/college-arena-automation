import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  CollegeProfile,
  TemplateType,
  TopicCandidate,
} from '../types.js';
import { AppConfig } from '../utils/config.js';
import { extractDomain } from './searchSources.js';

export interface TopicFormatSpec {
  id: string;
  label: string;
  template: TemplateType;
  querySuffix: string;
}

export const BTECH_TOPIC_FORMATS: TopicFormatSpec[] = [
  { id: 'btech_admission_2027', label: 'BTech Admission 2027 Overview', template: 'admission_announcement', querySuffix: 'BTech admission 2027 official notification dates' },
  { id: 'btech_eligibility', label: 'BTech Eligibility Criteria', template: 'step_by_step_guide', querySuffix: 'BTech eligibility criteria 2027 10+2 percentage' },
  { id: 'btech_entrance_exams', label: 'Entrance Examinations Accepted', template: 'exam_deadline', querySuffix: 'BTech entrance exam accepted WBJEE JEE Main VITEEE SRMJEEE KIITEE KCET COMEDK' },
  { id: 'btech_application_process', label: 'Application Process Step-by-Step', template: 'step_by_step_guide', querySuffix: 'BTech application process 2027 how to apply' },
  { id: 'btech_expected_timeline', label: 'Expected Admission Timeline 2027', template: 'educational_timeline', querySuffix: 'BTech admission 2027 schedule timeline dates' },
  { id: 'btech_application_deadlines', label: 'Official Application Deadlines', template: 'exam_deadline', querySuffix: 'BTech 2027 application last date deadline' },
  { id: 'btech_courses_specializations', label: 'Courses and Specializations', template: 'college_ranking', querySuffix: 'BTech branches courses specializations CSE AI ML' },
  { id: 'btech_tuition_fees', label: 'BTech Tuition Fees', template: 'college_fee_infographic', querySuffix: 'BTech tuition fees structure per year' },
  { id: 'btech_hostel_fees', label: 'Hostel Fees & Campus Living', template: 'college_fee_infographic', querySuffix: 'BTech hostel fees mess charges per year' },
  { id: 'btech_placement_stats', label: 'Placement Statistics', template: 'placement_statistics', querySuffix: 'BTech placement report statistics official' },
  { id: 'btech_average_package', label: 'Average Placement Package', template: 'placement_statistics', querySuffix: 'BTech average package placement report' },
  { id: 'btech_highest_package', label: 'Highest Placement Package', template: 'placement_statistics', querySuffix: 'BTech highest package placement report' },
  { id: 'btech_branch_placements', label: 'Branch-wise Placement Information', template: 'placement_statistics', querySuffix: 'BTech CSE ECE branch wise placement statistics' },
  { id: 'btech_scholarships', label: 'Scholarships & Fee Waivers', template: 'step_by_step_guide', querySuffix: 'BTech scholarship tuition fee waiver' },
  { id: 'btech_direct_admission', label: 'Direct / Management Quota Eligibility', template: 'myth_versus_fact', querySuffix: 'BTech direct admission management quota official eligibility' },
  { id: 'btech_cutoffs', label: 'Entrance Examination Cutoffs', template: 'college_ranking', querySuffix: 'BTech cutoff rank closing rank official' },
  { id: 'btech_campus_facilities', label: 'Campus Facilities & Infrastructure', template: 'college_ranking', querySuffix: 'BTech campus facilities labs library hostel' },
  { id: 'btech_roi_comparison', label: 'ROI and Placement Comparison', template: 'college_comparison', querySuffix: 'BTech fees vs average package ROI' },
  { id: 'btech_admission_updates', label: 'Important Admission Updates 2027', template: 'admission_announcement', querySuffix: 'BTech admission 2027 latest update' },
  { id: 'btech_faqs', label: 'Frequently Asked Admission Questions', template: 'myth_versus_fact', querySuffix: 'BTech admission FAQs eligibility fees counselling' },
];

export const MBA_TOPIC_FORMATS: TopicFormatSpec[] = [
  { id: 'mba_admission_2027', label: 'MBA Admission 2027 Overview', template: 'admission_announcement', querySuffix: 'MBA admission 2027 official notification dates' },
  { id: 'pgdm_admission_2027', label: 'PGDM Admission 2027 Overview', template: 'admission_announcement', querySuffix: 'PGDM admission 2027 official notification dates' },
  { id: 'mba_eligibility', label: 'MBA/PGDM Eligibility Criteria', template: 'step_by_step_guide', querySuffix: 'MBA PGDM eligibility criteria 2027 graduation percentage' },
  { id: 'mba_entrance_exams', label: 'Accepted Entrance Examinations', template: 'exam_deadline', querySuffix: 'MBA PGDM entrance exam accepted CAT XAT CMAT MAT GMAT' },
  { id: 'mba_cat_xat_mat_cmat', label: 'CAT/XAT/CMAT/MAT/GMAT Eligibility', template: 'college_comparison', querySuffix: 'MBA CAT XAT CMAT MAT GMAT cutoff eligibility' },
  { id: 'mba_application_deadlines', label: 'Application Deadlines 2027', template: 'exam_deadline', querySuffix: 'MBA PGDM 2027 application last date deadline' },
  { id: 'mba_selection_process', label: 'Selection Process', template: 'step_by_step_guide', querySuffix: 'MBA PGDM selection process shortlisting criteria' },
  { id: 'mba_gd_pi_wat', label: 'GD / PI / WAT Requirements', template: 'step_by_step_guide', querySuffix: 'MBA PGDM GD PI WAT selection round' },
  { id: 'mba_course_duration', label: 'Course Duration & Program Structure', template: 'educational_timeline', querySuffix: 'MBA PGDM course duration curriculum' },
  { id: 'mba_specializations', label: 'MBA/PGDM Specializations', template: 'college_ranking', querySuffix: 'MBA PGDM specializations Finance Marketing Analytics HR' },
  { id: 'mba_total_fees', label: 'Total Fees Structure', template: 'college_fee_infographic', querySuffix: 'MBA PGDM total tuition fees structure' },
  { id: 'mba_hostel_fees', label: 'Hostel Fees & Residential Costs', template: 'college_fee_infographic', querySuffix: 'MBA PGDM hostel fees mess charges' },
  { id: 'mba_average_package', label: 'Average Placement Package', template: 'placement_statistics', querySuffix: 'MBA PGDM average package placement report' },
  { id: 'mba_highest_package', label: 'Highest Placement Package', template: 'placement_statistics', querySuffix: 'MBA PGDM highest package placement report' },
  { id: 'mba_placement_reports', label: 'Official Placement Reports', template: 'placement_statistics', querySuffix: 'MBA PGDM placement report statistics recruiters' },
  { id: 'mba_recruiters', label: 'Top Recruiters Information', template: 'college_ranking', querySuffix: 'MBA PGDM top recruiters companies placement' },
  { id: 'mba_scholarships', label: 'Scholarships & Financial Aid', template: 'step_by_step_guide', querySuffix: 'MBA PGDM scholarships fee waiver merit' },
  { id: 'mba_roi', label: 'MBA/PGDM ROI Analysis', template: 'college_comparison', querySuffix: 'MBA PGDM fees vs average package ROI' },
  { id: 'mba_industry_exposure', label: 'Industry Exposure & Internships', template: 'college_ranking', querySuffix: 'MBA PGDM summer internship corporate exposure' },
  { id: 'mba_campus_comparison', label: 'Campus Comparison', template: 'college_comparison', querySuffix: 'MBA PGDM campus comparison fees placements' },
  { id: 'mba_vs_pgdm', label: 'MBA vs PGDM Details', template: 'myth_versus_fact', querySuffix: 'MBA vs PGDM AICTE degree diploma' },
  { id: 'mba_admission_announcements', label: 'Important Admission Announcements 2027', template: 'admission_announcement', querySuffix: 'MBA PGDM admission 2027 latest update' },
];

export const BTECH_HOOK_TEMPLATES: ((college: string, campus: string) => string)[] = [
  (c) => `Planning BTech Admission 2027 at ${c}?`,
  (c) => `Thinking about ${c} for BTech 2027?`,
  (c) => `BTech Admission 2027: What You Need to Know about ${c}`,
  (c) => `Before applying to ${c}, check this!`,
  (c, campus) => `Is ${c} (${campus}) worth considering for BTech 2027?`,
  (c) => `Key BTech 2027 facts for ${c} aspirants!`,
];

export const MBA_HOOK_TEMPLATES: ((college: string, campus: string) => string)[] = [
  (c) => `Planning an MBA in 2027? Check ${c}`,
  (c) => `Considering ${c} for MBA/PGDM 2027?`,
  (c) => `MBA Admission 2027: Check these ${c} details before applying!`,
  (c) => `Is ${c} worth considering for MBA 2027?`,
  (c, campus) => `Before applying to ${c} (${campus}), know this.`,
  (c) => `MBA & PGDM 2027 guide for ${c} aspirants!`,
];

export function loadCollegeCatalog(
  category: 'btech' | 'mba',
  config: AppConfig
): CollegeProfile[] {
  const dir = category === 'btech' ? config.paths.btechDataDir : config.paths.mbaDataDir;
  if (!fs.existsSync(dir)) return [];
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort();
  const profiles: CollegeProfile[] = [];
  for (const file of files) {
    const raw = fs.readFileSync(path.join(dir, file), 'utf8').trim();
    if (!raw) continue;
    profiles.push(JSON.parse(raw) as CollegeProfile);
  }
  return profiles;
}

export function pickCampusForCollege(
  college: CollegeProfile,
  publishCount: number
): { campusName: string; admissionWebsite: string; notes?: string } {
  if (!college.campuses || college.campuses.length === 0) {
    return {
      campusName: college.primary_campus,
      admissionWebsite: college.official_admission_website,
    };
  }
  const idx = publishCount % college.campuses.length;
  const selected = college.campuses[idx];
  return {
    campusName: selected.campus_name,
    admissionWebsite: selected.admission_website || college.official_admission_website,
    notes: selected.notes,
  };
}

export function buildCollegeTopicCandidate(
  college: CollegeProfile,
  campusName: string,
  topicFormat: TopicFormatSpec,
  hook: string,
  category: 'btech' | 'mba'
): TopicCandidate {
  const domain = extractDomain(college.official_website);
  const degreeLabel = category === 'btech' ? 'BTech' : 'MBA/PGDM';
  const campusLabel =
    campusName.toLowerCase().includes(college.short_name.toLowerCase())
      ? ''
      : ` (${campusName})`;
  const topic = `${college.short_name}${campusLabel} — ${topicFormat.label} (2027)`;

  const searchQueries = [
    domain
      ? `${college.short_name} ${campusName} ${topicFormat.querySuffix} site:${domain}`
      : `${college.short_name} ${campusName} ${topicFormat.querySuffix}`,
    `${college.official_name} ${campusName} ${degreeLabel} 2027 admission fees placements`,
    `${college.short_name} ${campusName} ${topicFormat.querySuffix}`,
  ];

  return {
    topic,
    category: category === 'btech' ? 'BTech Admission 2027' : 'MBA Admission 2027',
    content_type: 'evergreen',
    suggested_template: topicFormat.template,
    search_queries: searchQueries,
    rationale: `Scheduled ${category.toUpperCase()} rotation for ${college.official_name} (${campusName}) covering ${topicFormat.label}.`,
    publish_category: category,
    college_id: college.id,
    college_name: college.official_name,
    campus: campusName,
    topic_format: topicFormat.id,
    suggested_hook: hook,
  };
}
