import { GeneratedScript, TemplateType } from '../../types.js';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  escapeXml,
  getThemePalette,
  renderBrandHeader,
  renderFooter,
  renderHeadlineBlock,
  renderTextLines,
  ThemePalette,
  wrapText,
} from './shared.js';

const TEMPLATE_BADGES: Record<TemplateType, string> = {
  college_ranking: 'TOP RANKINGS',
  college_comparison: 'HEAD TO HEAD',
  placement_statistics: 'PLACEMENT REPORT',
  admission_announcement: 'ADMISSION ALERT',
  exam_deadline: 'EXAM DEADLINE',
  breaking_education_news: 'BREAKING NEWS',
  educational_timeline: 'KEY TIMELINE',
  myth_versus_fact: 'MYTH VS FACT',
  step_by_step_guide: 'STEP-BY-STEP',
  college_fee_infographic: 'FEES & ROI',
};

function renderStatStrip(script: GeneratedScript, startY: number, p: ThemePalette): string {
  const stats = script.statistics.slice(0, 3);
  if (stats.length === 0) return '';
  const gap = 20;
  const totalWidth = 960;
  const cardWidth = Math.floor((totalWidth - gap * (stats.length - 1)) / stats.length);

  return stats
    .map((stat, idx) => {
      const x = 60 + idx * (cardWidth + gap);
      const valLines = wrapText(stat.value, stats.length === 3 ? 14 : 20, 2);
      const labelLines = wrapText(stat.label, stats.length === 3 ? 18 : 24, 2);
      return `
        <rect x="${x}" y="${startY}" width="${cardWidth}" height="150" rx="18" fill="${p.cardBg}" fill-opacity="0.92" stroke="${p.secondaryAccent}" stroke-opacity="0.5" stroke-width="2"/>
        ${renderTextLines(valLines, x + cardWidth / 2, startY + 56, 36, {
          fontSize: stats.length === 3 ? 32 : 38,
          fontWeight: 900,
          fill: p.highlight,
          anchor: 'middle',
        })}
        ${renderTextLines(labelLines, x + cardWidth / 2, startY + 108, 24, {
          fontSize: 19,
          fontWeight: 600,
          fill: p.textMuted,
          anchor: 'middle',
        })}
      `;
    })
    .join('\n');
}

function renderCollegeRanking(script: GeneratedScript, bodyY: number, p: ThemePalette): string {
  const items = script.sections.slice(0, 4);
  const rowHeight = Math.min(200, Math.floor((1480 - bodyY - 175) / Math.max(1, items.length)) - 16);
  const rowsSvg = items
    .map((sec, idx) => {
      const y = bodyY + idx * (rowHeight + 16);
      const isTop = idx === 0;
      const badgeColor = isTop ? p.highlight : p.primaryAccent;
      const badgeText = isTop ? p.bgDeep : p.white;
      const pointText = sec.points.slice(0, 2).join(' • ');
      const pointLines = wrapText(pointText, 48, 2);
      return `
        <rect x="60" y="${y}" width="960" height="${rowHeight}" rx="20" fill="${p.cardBg}" fill-opacity="0.92" stroke="${isTop ? p.highlight : p.border}" stroke-width="${isTop ? 3 : 2}"/>
        <rect x="82" y="${y + 24}" width="74" height="74" rx="16" fill="${badgeColor}"/>
        <text x="119" y="${y + 72}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="34" font-weight="900" fill="${badgeText}" text-anchor="middle">#${idx + 1}</text>
        <text x="178" y="${y + 56}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="30" font-weight="800" fill="${p.white}">${escapeXml(sec.title.slice(0, 34))}</text>
        ${
          sec.highlight_stat
            ? `<rect x="780" y="${y + 22}" width="218" height="44" rx="12" fill="${p.cardBgAlt}" stroke="${p.secondaryAccent}" stroke-width="1.5"/>
               <text x="889" y="${y + 51}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="20" font-weight="800" fill="${p.highlight}" text-anchor="middle">${escapeXml(sec.highlight_stat.slice(0, 18))}</text>`
            : ''
        }
        ${renderTextLines(pointLines, 178, y + 96, 30, {
          fontSize: 23,
          fontWeight: 500,
          fill: p.textMuted,
        })}
      `;
    })
    .join('\n');

  return `${rowsSvg}\n${renderStatStrip(script, 1340, p)}`;
}

function renderCollegeComparison(script: GeneratedScript, bodyY: number, p: ThemePalette): string {
  const left = script.sections[0] || { title: 'Option A', points: ['Key metric'] };
  const right = script.sections[1] || { title: 'Option B', points: ['Key metric'] };
  const cardH = 610;

  const renderCol = (sec: typeof left, x: number, accent: string) => {
    const titleLines = wrapText(sec.title, 18, 2);
    const pointsSvg = sec.points
      .slice(0, 4)
      .map((pt, i) => {
        const ptY = bodyY + 135 + i * 112;
        const lines = wrapText(pt, 24, 3);
        return `
          <rect x="${x + 22}" y="${ptY}" width="416" height="94" rx="14" fill="${p.cardBgAlt}" fill-opacity="0.9"/>
          ${renderTextLines(lines, x + 38, ptY + 34, 26, {
            fontSize: 21,
            fontWeight: 600,
            fill: p.white,
          })}
        `;
      })
      .join('\n');

    return `
      <rect x="${x}" y="${bodyY}" width="460" height="${cardH}" rx="22" fill="${p.cardBg}" fill-opacity="0.92" stroke="${accent}" stroke-width="3"/>
      <rect x="${x}" y="${bodyY}" width="460" height="106" rx="22" fill="${accent}"/>
      ${renderTextLines(titleLines, x + 230, bodyY + 48, 34, {
        fontSize: 28,
        fontWeight: 900,
        fill: accent === p.highlight ? p.bgDeep : p.white,
        anchor: 'middle',
      })}
      ${pointsSvg}
    `;
  };

  return `
    ${renderCol(left, 60, p.primaryAccent)}
    ${renderCol(right, 560, p.highlight)}
    <circle cx="540" cy="${bodyY + 54}" r="36" fill="${p.bgDeep}" stroke="${p.white}" stroke-width="3"/>
    <text x="540" y="${bodyY + 64}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="26" font-weight="900" fill="${p.highlight}" text-anchor="middle">VS</text>
    ${renderStatStrip(script, bodyY + cardH + 28, p)}
  `;
}

function renderPlacementStatistics(script: GeneratedScript, bodyY: number, p: ThemePalette): string {
  const stats = script.statistics.slice(0, 4);
  const gridSvg = stats
    .map((stat, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 60 + col * 490;
      const y = bodyY + row * 225;
      const valLines = wrapText(stat.value, 16, 2);
      const labelLines = wrapText(stat.label, 24, 2);
      return `
        <rect x="${x}" y="${y}" width="470" height="205" rx="22" fill="${p.cardBg}" fill-opacity="0.94" stroke="${idx === 0 ? p.highlight : p.primaryAccent}" stroke-width="2.5"/>
        ${renderTextLines(valLines, x + 28, y + 68, 48, {
          fontSize: 44,
          fontWeight: 900,
          fill: p.highlight,
        })}
        ${renderTextLines(labelLines, x + 28, y + 140, 28, {
          fontSize: 23,
          fontWeight: 700,
          fill: p.white,
        })}
        ${
          stat.note
            ? `<text x="${x + 28}" y="${y + 188}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="18" font-weight="600" fill="${p.secondaryAccent}">${escapeXml(stat.note.slice(0, 40))}</text>`
            : ''
        }
      `;
    })
    .join('\n');

  const factsY = bodyY + Math.ceil(stats.length / 2) * 225 + 18;
  const factsSvg = script.supporting_facts
    .slice(0, 3)
    .map((fact, idx) => {
      const y = factsY + idx * 105;
      const lines = wrapText(fact, 52, 2);
      return `
        <rect x="60" y="${y}" width="960" height="90" rx="16" fill="${p.cardBgAlt}" fill-opacity="0.9" stroke="${p.border}" stroke-width="1.5"/>
        <circle cx="96" cy="${y + 45}" r="10" fill="${p.positive}"/>
        ${renderTextLines(lines, 124, y + 38, 28, {
          fontSize: 22,
          fontWeight: 600,
          fill: p.textMuted,
        })}
      `;
    })
    .join('\n');

  return `${gridSvg}\n${factsSvg}`;
}

function renderAnnouncementOrNews(
  script: GeneratedScript,
  bodyY: number,
  accentColor: string,
  bannerText: string,
  p: ThemePalette
): string {
  const openingLines = wrapText(script.opening, 48, 3);
  const banner = `
    <rect x="60" y="${bodyY}" width="960" height="170" rx="20" fill="${accentColor}" fill-opacity="0.18" stroke="${accentColor}" stroke-width="2.5"/>
    <rect x="84" y="${bodyY + 20}" width="250" height="34" rx="8" fill="${accentColor}"/>
    <text x="209" y="${bodyY + 43}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="18" font-weight="900" fill="${p.bgDeep}" text-anchor="middle">${escapeXml(bannerText)}</text>
    ${renderTextLines(openingLines, 84, bodyY + 86, 32, {
      fontSize: 25,
      fontWeight: 700,
      fill: p.white,
    })}
  `;

  const cardsY = bodyY + 195;
  const cardsSvg = script.sections
    .slice(0, 3)
    .map((sec, idx) => {
      const y = cardsY + idx * 185;
      const ptLines = wrapText(sec.points.join(' • '), 48, 2);
      return `
        <rect x="60" y="${y}" width="960" height="165" rx="18" fill="${p.cardBg}" fill-opacity="0.93" stroke="${p.border}" stroke-width="2"/>
        <rect x="60" y="${y}" width="12" height="165" rx="6" fill="${accentColor}"/>
        <text x="96" y="${y + 48}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="28" font-weight="800" fill="${p.highlight}">${escapeXml(sec.title.slice(0, 42))}</text>
        ${renderTextLines(ptLines, 96, y + 92, 32, {
          fontSize: 24,
          fontWeight: 500,
          fill: p.textMuted,
        })}
      `;
    })
    .join('\n');

  return `${banner}\n${cardsSvg}\n${renderStatStrip(script, 1340, p)}`;
}

function renderTimelineOrSteps(
  script: GeneratedScript,
  bodyY: number,
  mode: 'timeline' | 'steps',
  p: ThemePalette
): string {
  const items = script.sections.slice(0, 4);
  const stepH = 198;
  const lineEnd = bodyY + (items.length - 1) * (stepH + 18) + 55;

  const spine = `
    <line x1="115" y1="${bodyY + 55}" x2="115" y2="${lineEnd}" stroke="${p.primaryAccent}" stroke-width="6" stroke-linecap="round"/>
  `;

  const nodesSvg = items
    .map((sec, idx) => {
      const y = bodyY + idx * (stepH + 18);
      const ptLines = wrapText(sec.points.join(' • '), 44, 2);
      const badge = mode === 'steps' ? `0${idx + 1}` : `${idx + 1}`;
      return `
        <circle cx="115" cy="${y + 55}" r="34" fill="${idx === 0 ? p.highlight : p.primaryAccent}" stroke="${p.bgDeep}" stroke-width="5"/>
        <text x="115" y="${y + 65}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="26" font-weight="900" fill="${idx === 0 ? p.bgDeep : p.white}" text-anchor="middle">${badge}</text>
        <rect x="174" y="${y}" width="846" height="${stepH}" rx="20" fill="${p.cardBg}" fill-opacity="0.93" stroke="${p.border}" stroke-width="2"/>
        <text x="204" y="${y + 48}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="28" font-weight="800" fill="${p.secondaryAccent}">${escapeXml(sec.title.slice(0, 38))}</text>
        ${renderTextLines(ptLines, 204, y + 92, 32, {
          fontSize: 23,
          fontWeight: 500,
          fill: p.white,
        })}
        ${
          sec.highlight_stat
            ? `<text x="204" y="${y + 170}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="20" font-weight="800" fill="${p.highlight}">${escapeXml(sec.highlight_stat.slice(0, 42))}</text>`
            : ''
        }
      `;
    })
    .join('\n');

  return `${spine}\n${nodesSvg}\n${renderStatStrip(script, 1340, p)}`;
}

function renderMythVsFact(script: GeneratedScript, bodyY: number, p: ThemePalette): string {
  const pairs = script.sections.slice(0, 3);
  const cardH = 265;

  const cardsSvg = pairs
    .map((sec, idx) => {
      const y = bodyY + idx * (cardH + 20);
      const mythText = sec.points[0] || sec.title;
      const factText = sec.points[1] || sec.highlight_stat || script.supporting_facts[idx] || 'Verified official data';
      const mythLines = wrapText(mythText, 24, 3);
      const factLines = wrapText(factText, 24, 3);

      return `
        <rect x="60" y="${y}" width="465" height="${cardH}" rx="20" fill="${p.cardBg}" fill-opacity="0.94" stroke="${p.alert}" stroke-width="2.5"/>
        <rect x="82" y="${y + 18}" width="120" height="34" rx="8" fill="${p.alert}"/>
        <text x="142" y="${y + 41}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="18" font-weight="900" fill="${p.white}" text-anchor="middle">MYTH</text>
        ${renderTextLines(mythLines, 82, y + 88, 32, {
          fontSize: 24,
          fontWeight: 700,
          fill: p.textMuted,
        })}

        <rect x="555" y="${y}" width="465" height="${cardH}" rx="20" fill="${p.cardBg}" fill-opacity="0.94" stroke="${p.positive}" stroke-width="2.5"/>
        <rect x="577" y="${y + 18}" width="120" height="34" rx="8" fill="${p.positive}"/>
        <text x="637" y="${y + 41}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="18" font-weight="900" fill="${p.bgDeep}" text-anchor="middle">FACT</text>
        ${renderTextLines(factLines, 577, y + 88, 32, {
          fontSize: 24,
          fontWeight: 800,
          fill: p.white,
        })}
      `;
    })
    .join('\n');

  return `${cardsSvg}\n${renderStatStrip(script, 1340, p)}`;
}

function renderFeeInfographic(script: GeneratedScript, bodyY: number, p: ThemePalette): string {
  const stats = script.statistics.slice(0, 4);
  const barsSvg = stats
    .map((stat, idx) => {
      const y = bodyY + idx * 142;
      const barPct = Math.max(38, 92 - idx * 15);
      const barW = Math.floor((880 * barPct) / 100);
      return `
        <rect x="60" y="${y}" width="960" height="122" rx="18" fill="${p.cardBg}" fill-opacity="0.93" stroke="${p.border}" stroke-width="2"/>
        <text x="86" y="${y + 42}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="24" font-weight="700" fill="${p.white}">${escapeXml(stat.label.slice(0, 38))}</text>
        <text x="994" y="${y + 42}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="28" font-weight="900" fill="${p.highlight}" text-anchor="end">${escapeXml(stat.value.slice(0, 22))}</text>
        <rect x="86" y="${y + 66}" width="908" height="24" rx="12" fill="${p.bgDeep}"/>
        <rect x="86" y="${y + 66}" width="${barW}" height="24" rx="12" fill="${idx === 0 ? p.highlight : p.primaryAccent}"/>
        ${
          stat.note
            ? `<text x="86" y="${y + 110}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="600" fill="${p.secondaryAccent}">${escapeXml(stat.note.slice(0, 48))}</text>`
            : ''
        }
      `;
    })
    .join('\n');

  const notesY = bodyY + stats.length * 142 + 20;
  const notesSvg = script.sections
    .slice(0, 2)
    .map((sec, idx) => {
      const y = notesY + idx * 135;
      const lines = wrapText(sec.points.join(' • '), 50, 2);
      return `
        <rect x="60" y="${y}" width="960" height="118" rx="16" fill="${p.cardBgAlt}" fill-opacity="0.9"/>
        <text x="86" y="${y + 40}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="24" font-weight="800" fill="${p.secondaryAccent}">${escapeXml(sec.title)}</text>
        ${renderTextLines(lines, 86, y + 76, 28, {
          fontSize: 22,
          fontWeight: 500,
          fill: p.textMuted,
        })}
      `;
    })
    .join('\n');

  return `${barsSvg}\n${notesSvg}`;
}

export function renderPosterSvg(script: GeneratedScript, hasCustomLogo: boolean): string {
  const palette = getThemePalette(script.publish_category);
  const badgeLabel =
    script.publish_category === 'btech'
      ? 'BTECH 2027'
      : script.publish_category === 'mba'
      ? 'MBA / PGDM 2027'
      : script.publish_category === 'news'
      ? 'EDUCATION NEWS'
      : TEMPLATE_BADGES[script.template_type] || 'EDUCATION';

  const headerSvg = renderBrandHeader(script.category, badgeLabel, hasCustomLogo, palette);
  const { svg: headlineSvg, nextY } = renderHeadlineBlock(script.headline, script.hook, 200, palette);
  const footerSvg = renderFooter(script.takeaway, script.cta, script.sources, {
    palette,
    contactCta: script.contact_cta,
    dateLabel: script.news_publication_date,
  });

  let bodySvg = '';
  switch (script.template_type) {
    case 'college_ranking':
      bodySvg = renderCollegeRanking(script, nextY, palette);
      break;
    case 'college_comparison':
      bodySvg = renderCollegeComparison(script, nextY, palette);
      break;
    case 'placement_statistics':
      bodySvg = renderPlacementStatistics(script, nextY, palette);
      break;
    case 'admission_announcement':
      bodySvg = renderAnnouncementOrNews(script, nextY, palette.secondaryAccent, 'OFFICIAL UPDATE', palette);
      break;
    case 'exam_deadline':
      bodySvg = renderAnnouncementOrNews(script, nextY, palette.highlight, 'IMPORTANT DEADLINE', palette);
      break;
    case 'breaking_education_news':
      bodySvg = renderAnnouncementOrNews(script, nextY, palette.alert, 'BREAKING NEWS', palette);
      break;
    case 'educational_timeline':
      bodySvg = renderTimelineOrSteps(script, nextY, 'timeline', palette);
      break;
    case 'myth_versus_fact':
      bodySvg = renderMythVsFact(script, nextY, palette);
      break;
    case 'step_by_step_guide':
      bodySvg = renderTimelineOrSteps(script, nextY, 'steps', palette);
      break;
    case 'college_fee_infographic':
      bodySvg = renderFeeInfographic(script, nextY, palette);
      break;
  }

  return `<svg width="${CANVAS_WIDTH}" height="${CANVAS_HEIGHT}" viewBox="0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}" xmlns="http://www.w3.org/2000/svg">
    ${headerSvg}
    ${headlineSvg}
    ${bodySvg}
    ${footerSvg}
  </svg>`;
}
