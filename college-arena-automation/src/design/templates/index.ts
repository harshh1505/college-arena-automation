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
  college_ranking: 'TOP HIGHLIGHTS',
  college_comparison: 'COLLEGE COMPARISON',
  placement_statistics: 'PLACEMENT REPORT',
  admission_announcement: 'ADMISSION 2027',
  exam_deadline: 'EXAM DEADLINE',
  breaking_education_news: 'BREAKING NEWS',
  educational_timeline: 'KEY TIMELINE',
  myth_versus_fact: 'MYTH VS FACT',
  step_by_step_guide: 'STEP-BY-STEP',
  college_fee_infographic: 'FEES & ROI',
};

function extractContactNumber(contactCta?: string): string | undefined {
  if (!contactCta) return undefined;
  const match = contactCta.match(/\+?\d[\d\s-]{7,14}\d/);
  return match ? match[0].trim() : undefined;
}

/**
 * Elevated white stat strip (inspired by Image 2: circular navy icon + bold gold/navy metric).
 */
function renderStatStrip(script: GeneratedScript, startY: number, p: ThemePalette): string {
  const stats = script.statistics.slice(0, 4);
  if (stats.length === 0) return '';
  const totalWidth = 992;
  const colWidth = Math.floor(totalWidth / stats.length);
  const icons = ['₹', '★', '✓', '▲'];

  const itemsSvg = stats
    .map((stat, idx) => {
      const cx = 44 + idx * colWidth + colWidth / 2;
      const valLines = wrapText(stat.value, stats.length >= 4 ? 12 : 16, 2);
      const labelLines = wrapText(stat.label, stats.length >= 4 ? 14 : 20, 2);
      const divider =
        idx < stats.length - 1
          ? `<line x1="${44 + (idx + 1) * colWidth}" y1="${startY + 22}" x2="${44 + (idx + 1) * colWidth}" y2="${startY + 158}" stroke="${p.border}" stroke-width="1.5"/>`
          : '';
      return `
        ${divider}
        <circle cx="${cx}" cy="${startY + 42}" r="24" fill="${p.bgDeep}"/>
        <text x="${cx}" y="${startY + 50}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="22" font-weight="900" fill="${p.white}" text-anchor="middle">${icons[idx % icons.length]}</text>
        ${renderTextLines(labelLines, cx, startY + 86, 20, {
          fontSize: 15,
          fontWeight: 700,
          fill: p.textSubtle,
          anchor: 'middle',
        })}
        ${renderTextLines(valLines, cx, startY + 132, 28, {
          fontSize: stats.length >= 4 ? 24 : 28,
          fontWeight: 900,
          fill: p.highlight,
          anchor: 'middle',
        })}
      `;
    })
    .join('\n');

  return `
    <g id="stat-strip">
      <rect x="44" y="${startY}" width="992" height="180" rx="20" fill="${p.white}" stroke="${p.border}" stroke-width="2"/>
      ${itemsSvg}
    </g>
  `;
}

function renderCollegeComparison(script: GeneratedScript, bodyY: number, p: ThemePalette): string {
  const left = script.sections[0] || { title: 'Option A', points: ['Key metric'] };
  const right = script.sections[1] || { title: 'Option B', points: ['Key metric'] };
  const stripY = bodyY;
  const tableY = bodyY + 200;
  const rowCount = Math.min(4, Math.max(left.points.length, right.points.length, 3));
  const rowH = Math.min(130, Math.floor((1495 - (tableY + 95)) / rowCount));

  const rowsSvg = Array.from({ length: rowCount }, (_, i) => {
    const y = tableY + 92 + i * rowH;
    const bg = i % 2 === 0 ? p.white : p.rowAlt;
    const lLines = wrapText(left.points[i] || 'Verify on official portal', 26, 3);
    const rLines = wrapText(right.points[i] || 'Verify on official portal', 26, 3);
    return `
      <rect x="44" y="${y}" width="992" height="${rowH}" fill="${bg}" stroke="${p.border}" stroke-width="1"/>
      <line x1="540" y1="${y}" x2="540" y2="${y + rowH}" stroke="${p.border}" stroke-width="1.5"/>
      ${renderTextLines(lLines, 292, y + 40, 26, {
        fontSize: 21,
        fontWeight: 600,
        fill: p.textDark,
        anchor: 'middle',
      })}
      ${renderTextLines(rLines, 788, y + 40, 26, {
        fontSize: 21,
        fontWeight: 600,
        fill: p.textDark,
        anchor: 'middle',
      })}
    `;
  }).join('\n');

  return `
    ${renderStatStrip(script, stripY, p)}
    <g id="comparison-table">
      <rect x="44" y="${tableY}" width="470" height="84" rx="16" fill="${p.bgDeep}"/>
      <text x="279" y="${tableY + 52}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="28" font-weight="900" fill="${p.white}" text-anchor="middle">${escapeXml(left.title.slice(0, 22))}</text>
      <rect x="566" y="${tableY}" width="470" height="84" rx="16" fill="${p.primaryAccent}"/>
      <text x="801" y="${tableY + 52}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="28" font-weight="900" fill="${p.white}" text-anchor="middle">${escapeXml(right.title.slice(0, 22))}</text>
      <circle cx="540" cy="${tableY + 42}" r="32" fill="${p.highlight}" stroke="${p.white}" stroke-width="4"/>
      <text x="540" y="${tableY + 51}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="22" font-weight="900" fill="${p.bgDeep}" text-anchor="middle">VS</text>
      ${rowsSvg}
    </g>
  `;
}

function renderBrochureCards(
  script: GeneratedScript,
  bodyY: number,
  p: ThemePalette,
  mode: 'highlights' | 'steps' | 'news'
): string {
  const stripSvg = renderStatStrip(script, bodyY, p);
  const cardsStartY = bodyY + (script.statistics.length > 0 ? 200 : 0);
  const items = script.sections.slice(0, 4);
  const availH = 1495 - cardsStartY;
  const gap = 16;
  const cardH = Math.min(185, Math.floor((availH - gap * (items.length - 1)) / Math.max(1, items.length)));

  const cardsSvg = items
    .map((sec, idx) => {
      const y = cardsStartY + idx * (cardH + gap);
      const badge = mode === 'steps' ? `0${idx + 1}` : `${idx + 1}`;
      const ptText = sec.points.slice(0, 2).join(' • ');
      const ptLines = wrapText(ptText, 52, 2);
      const isHighlight = idx === 0;
      const badgeBg = isHighlight ? p.highlight : p.bgDeep;
      const badgeFg = isHighlight ? p.bgDeep : p.white;

      return `
        <rect x="44" y="${y}" width="992" height="${cardH}" rx="18" fill="${p.white}" stroke="${isHighlight ? p.highlight : p.border}" stroke-width="${isHighlight ? 2.5 : 1.5}"/>
        <circle cx="96" cy="${y + Math.floor(cardH / 2)}" r="28" fill="${badgeBg}"/>
        <text x="96" y="${y + Math.floor(cardH / 2) + 9}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="24" font-weight="900" fill="${badgeFg}" text-anchor="middle">${badge}</text>
        <text x="146" y="${y + 48}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="26" font-weight="900" fill="${p.bgDeep}">${escapeXml(sec.title.slice(0, 40))}</text>
        ${
          sec.highlight_stat
            ? `<rect x="804" y="${y + 20}" width="212" height="36" rx="10" fill="${p.highlightSoft}"/>
               <text x="910" y="${y + 44}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="17" font-weight="800" fill="${p.bgDeep}" text-anchor="middle">${escapeXml(sec.highlight_stat.slice(0, 18))}</text>`
            : ''
        }
        ${renderTextLines(ptLines, 146, y + 88, 30, {
          fontSize: 22,
          fontWeight: 500,
          fill: p.textMuted,
        })}
      `;
    })
    .join('\n');

  return `${stripSvg}\n${cardsSvg}`;
}

function renderPlacementOrFeeCards(script: GeneratedScript, bodyY: number, p: ThemePalette): string {
  const stats = script.statistics.slice(0, 4);
  const gridSvg = stats
    .map((stat, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 44 + col * 506;
      const y = bodyY + row * 172;
      const valLines = wrapText(stat.value, 18, 1);
      const labelLines = wrapText(stat.label, 28, 2);
      return `
        <rect x="${x}" y="${y}" width="486" height="154" rx="18" fill="${p.white}" stroke="${idx === 0 ? p.highlight : p.border}" stroke-width="${idx === 0 ? 2.5 : 1.5}"/>
        <rect x="${x}" y="${y}" width="12" height="154" rx="6" fill="${idx === 0 ? p.highlight : p.primaryAccent}"/>
        ${renderTextLines(valLines, x + 32, y + 58, 40, {
          fontSize: 38,
          fontWeight: 900,
          fill: p.bgDeep,
        })}
        ${renderTextLines(labelLines, x + 32, y + 102, 24, {
          fontSize: 20,
          fontWeight: 700,
          fill: p.textMuted,
        })}
        ${
          stat.note
            ? `<text x="${x + 32}" y="${y + 138}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="700" fill="${p.highlight}">${escapeXml(stat.note.slice(0, 38))}</text>`
            : ''
        }
      `;
    })
    .join('\n');

  const factsStartY = bodyY + Math.ceil(stats.length / 2) * 172 + 12;
  const facts = [
    ...script.sections.slice(0, 2).map((s) => `${s.title}: ${s.points[0] || ''}`),
    ...script.supporting_facts,
  ].slice(0, 3);

  const factsSvg = facts
    .map((fact, idx) => {
      const y = factsStartY + idx * 102;
      const lines = wrapText(fact, 56, 2);
      return `
        <rect x="44" y="${y}" width="992" height="88" rx="14" fill="${p.white}" stroke="${p.border}" stroke-width="1.5"/>
        <circle cx="84" cy="${y + 44}" r="14" fill="${p.positive}"/>
        <text x="84" y="${y + 50}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="900" fill="${p.white}" text-anchor="middle">✓</text>
        ${renderTextLines(lines, 114, y + 38, 26, {
          fontSize: 21,
          fontWeight: 600,
          fill: p.textDark,
        })}
      `;
    })
    .join('\n');

  return `${gridSvg}\n${factsSvg}`;
}

function renderMythVsFact(script: GeneratedScript, bodyY: number, p: ThemePalette): string {
  const stripSvg = renderStatStrip(script, bodyY, p);
  const startY = bodyY + 200;
  const pairs = script.sections.slice(0, 3);
  const cardH = Math.min(220, Math.floor((1495 - startY - 32) / Math.max(1, pairs.length)));

  const cardsSvg = pairs
    .map((sec, idx) => {
      const y = startY + idx * (cardH + 16);
      const mythText = sec.points[0] || sec.title;
      const factText = sec.points[1] || sec.highlight_stat || script.supporting_facts[idx] || 'Verified official data';
      const mythLines = wrapText(mythText, 25, 3);
      const factLines = wrapText(factText, 25, 3);

      return `
        <rect x="44" y="${y}" width="484" height="${cardH}" rx="18" fill="${p.white}" stroke="${p.alert}" stroke-width="2"/>
        <rect x="64" y="${y + 16}" width="110" height="32" rx="8" fill="${p.alert}"/>
        <text x="119" y="${y + 38}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="900" fill="${p.white}" text-anchor="middle">MYTH</text>
        ${renderTextLines(mythLines, 64, y + 82, 28, {
          fontSize: 22,
          fontWeight: 700,
          fill: p.textMuted,
        })}

        <rect x="552" y="${y}" width="484" height="${cardH}" rx="18" fill="${p.white}" stroke="${p.positive}" stroke-width="2"/>
        <rect x="572" y="${y + 16}" width="110" height="32" rx="8" fill="${p.positive}"/>
        <text x="627" y="${y + 38}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="900" fill="${p.white}" text-anchor="middle">FACT</text>
        ${renderTextLines(factLines, 572, y + 82, 28, {
          fontSize: 22,
          fontWeight: 800,
          fill: p.textDark,
        })}
      `;
    })
    .join('\n');

  return `${stripSvg}\n${cardsSvg}`;
}

export function renderPosterSvg(script: GeneratedScript, hasCustomLogo: boolean): string {
  const palette = getThemePalette(script.publish_category);
  const contactNumber = extractContactNumber(script.contact_cta);

  const badgeLabel =
    script.publish_category === 'btech'
      ? 'BTECH ADMISSION 2027'
      : script.publish_category === 'mba'
      ? 'MBA ADMISSION 2027'
      : script.publish_category === 'news'
      ? 'EDUCATION NEWS'
      : TEMPLATE_BADGES[script.template_type] || 'EDUCATION';

  const headerSvg = renderBrandHeader(
    script.category,
    badgeLabel,
    hasCustomLogo,
    palette,
    contactNumber
  );
  const { svg: headlineSvg, nextY } = renderHeadlineBlock(
    script.headline,
    script.hook,
    152,
    palette,
    badgeLabel
  );
  const footerSvg = renderFooter(script.takeaway, script.cta, script.sources, {
    palette,
    contactCta: script.contact_cta,
    contactNumber,
    dateLabel: script.news_publication_date,
  });

  let bodySvg = '';
  switch (script.template_type) {
    case 'college_comparison':
      bodySvg = renderCollegeComparison(script, nextY, palette);
      break;
    case 'placement_statistics':
    case 'college_fee_infographic':
      bodySvg = renderPlacementOrFeeCards(script, nextY, palette);
      break;
    case 'myth_versus_fact':
      bodySvg = renderMythVsFact(script, nextY, palette);
      break;
    case 'educational_timeline':
    case 'step_by_step_guide':
      bodySvg = renderBrochureCards(script, nextY, palette, 'steps');
      break;
    case 'breaking_education_news':
    case 'exam_deadline':
    case 'admission_announcement':
    case 'college_ranking':
    default:
      bodySvg = renderBrochureCards(script, nextY, palette, 'highlights');
      break;
  }

  return `<svg width="${CANVAS_WIDTH}" height="${CANVAS_HEIGHT}" viewBox="0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}" xmlns="http://www.w3.org/2000/svg">
    ${headerSvg}
    ${headlineSvg}
    ${bodySvg}
    ${footerSvg}
  </svg>`;
}
