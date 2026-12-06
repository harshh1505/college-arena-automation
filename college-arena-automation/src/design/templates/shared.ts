import { PublishCategory } from '../../types.js';

export const CANVAS_WIDTH = 1080;
export const CANVAS_HEIGHT = 1920;

export interface ThemePalette {
  canvasBg: string;
  bgDeep: string;
  cardBg: string;
  cardBgAlt: string;
  rowAlt: string;
  primaryAccent: string;
  secondaryAccent: string;
  highlight: string;
  highlightSoft: string;
  white: string;
  textDark: string;
  textMuted: string;
  textSubtle: string;
  positive: string;
  alert: string;
  border: string;
}

export const BTECH_PALETTE: ThemePalette = {
  canvasBg: '#F4F7FB',
  bgDeep: '#0A1E40',
  cardBg: '#FFFFFF',
  cardBgAlt: '#EEF3FA',
  rowAlt: '#F8FAFC',
  primaryAccent: '#1D4ED8',
  secondaryAccent: '#0284C7',
  highlight: '#D99B26',
  highlightSoft: '#FEF3C7',
  white: '#FFFFFF',
  textDark: '#0F172A',
  textMuted: '#334155',
  textSubtle: '#64748B',
  positive: '#059669',
  alert: '#DC2626',
  border: '#CBD5E1',
};

export const COLORS: ThemePalette = BTECH_PALETTE;

export const MBA_PALETTE: ThemePalette = {
  canvasBg: '#F5F7FA',
  bgDeep: '#0A1E40',
  cardBg: '#FFFFFF',
  cardBgAlt: '#EDF5F4',
  rowAlt: '#F8FAFC',
  primaryAccent: '#0D9488',
  secondaryAccent: '#0F766E',
  highlight: '#C88A1E',
  highlightSoft: '#FEF3C7',
  white: '#FFFFFF',
  textDark: '#0F172A',
  textMuted: '#334155',
  textSubtle: '#64748B',
  positive: '#0D9488',
  alert: '#DC2626',
  border: '#CBD5E1',
};

export const NEWS_PALETTE: ThemePalette = {
  canvasBg: '#F6F7FB',
  bgDeep: '#0F172A',
  cardBg: '#FFFFFF',
  cardBgAlt: '#FEF2F2',
  rowAlt: '#F8FAFC',
  primaryAccent: '#DC2626',
  secondaryAccent: '#1D4ED8',
  highlight: '#D97706',
  highlightSoft: '#FEF3C7',
  white: '#FFFFFF',
  textDark: '#0F172A',
  textMuted: '#334155',
  textSubtle: '#64748B',
  positive: '#059669',
  alert: '#DC2626',
  border: '#CBD5E1',
};

export function getThemePalette(publishCategory?: PublishCategory): ThemePalette {
  if (publishCategory === 'mba') return MBA_PALETTE;
  if (publishCategory === 'news') return NEWS_PALETTE;
  return BTECH_PALETTE;
}

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Wraps text into lines that fit within maxCharsPerLine without ugly mid-word cuts.
 */
export function wrapText(
  text: string,
  maxCharsPerLine: number,
  maxLines = 4
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxCharsPerLine) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
      if (lines.length >= maxLines) {
        break;
      }
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  } else if (current && lines.length === maxLines) {
    const last = lines[maxLines - 1];
    if (last.length > maxCharsPerLine - 3) {
      lines[maxLines - 1] = last.slice(0, maxCharsPerLine - 3).trim() + '...';
    } else if (!last.endsWith('...')) {
      lines[maxLines - 1] = last + '...';
    }
  }

  return lines;
}

export function renderTextLines(
  lines: string[],
  x: number,
  startY: number,
  lineHeight: number,
  attrs: {
    fontSize: number;
    fontWeight?: number | string;
    fill?: string;
    anchor?: 'start' | 'middle' | 'end';
    fontFamily?: string;
  }
): string {
  const {
    fontSize,
    fontWeight = 700,
    fill = COLORS.textDark,
    anchor = 'start',
    fontFamily = 'Inter, DejaVu Sans, Arial, sans-serif',
  } = attrs;

  return lines
    .map(
      (line, idx) =>
        `<text x="${x}" y="${startY + idx * lineHeight}" font-family="${fontFamily}" font-size="${fontSize}" font-weight="${fontWeight}" fill="${fill}" text-anchor="${anchor}">${escapeXml(line)}</text>`
    )
    .join('\n');
}

export const MANDATORY_PHONE_CTA = 'Call 9831853797 for direct admission guidance';

/**
 * Top white brochure header with College Arena emblem (no overlap),
 * prominent phone number (for BTech/MBA) or category pill.
 */
export function renderBrandHeader(
  category: string,
  badgeLabel: string,
  hasCustomLogo: boolean,
  palette: ThemePalette = COLORS,
  contactNumber?: string
): string {
  const cleanCat = escapeXml(category.toUpperCase().slice(0, 26));
  const cleanBadge = escapeXml(badgeLabel.toUpperCase());
  const brandX = hasCustomLogo ? 140 : 134;

  return `
    <g id="brand-header">
      <rect x="0" y="0" width="1080" height="136" fill="${palette.white}"/>
      <line x1="0" y1="136" x2="1080" y2="136" stroke="${palette.border}" stroke-width="2"/>
      ${
        hasCustomLogo
          ? ''
          : `<g id="ca-emblem">
               <rect x="44" y="34" width="70" height="70" rx="16" fill="${palette.bgDeep}"/>
               <polygon points="79,43 103,53 79,63 55,53" fill="${palette.highlight}"/>
               <text x="79" y="92" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="30" font-weight="900" fill="${palette.white}" text-anchor="middle">CA</text>
             </g>`
      }
      <text x="${brandX}" y="66" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="30" font-weight="900" fill="${palette.bgDeep}" letter-spacing="0.5">COLLEGE ARENA</text>
      <text x="${brandX}" y="96" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="700" fill="${palette.highlight}" letter-spacing="1.2">${contactNumber ? 'ADMISSION GUIDANCE' : cleanCat}</text>

      ${
        contactNumber
          ? `<rect x="706" y="34" width="330" height="68" rx="16" fill="${palette.bgDeep}"/>
             <circle cx="744" cy="68" r="20" fill="${palette.highlight}"/>
             <text x="744" y="73" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="13" font-weight="900" fill="${palette.bgDeep}" text-anchor="middle">CALL</text>
             <text x="776" y="65" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="28" font-weight="900" fill="${palette.white}">${escapeXml(contactNumber)}</text>
             <text x="776" y="88" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="13" font-weight="600" fill="${palette.highlightSoft}">Call / WhatsApp Guidance</text>`
          : `<rect x="756" y="42" width="280" height="52" rx="26" fill="${palette.primaryAccent}"/>
             <text x="896" y="75" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="18" font-weight="800" fill="${palette.white}" text-anchor="middle">${cleanBadge}</text>`
      }
    </g>
  `;
}

/**
 * Hero block: angled deep-navy banner on the left over the bright campus/category hero image.
 */
export function renderHeadlineBlock(
  headline: string,
  hook: string,
  startY = 152,
  palette: ThemePalette = COLORS,
  badgeLabel = 'ADMISSION 2027'
): { svg: string; nextY: number } {
  const headlineLines = wrapText(headline, 21, 3);
  const headlineSvg = renderTextLines(headlineLines, 52, startY + 112, 54, {
    fontSize: 44,
    fontWeight: 900,
    fill: palette.white,
  });

  const hookY = startY + 112 + headlineLines.length * 54 + 10;
  const hookLines = wrapText(hook, 34, 2);
  const hookSvg = renderTextLines(hookLines, 52, hookY, 30, {
    fontSize: 22,
    fontWeight: 700,
    fill: palette.highlightSoft,
  });

  const heroHeight = 385;
  return {
    svg: `
      <g id="hero-banner">
        <!-- Angled navy overlay panel on left; right side showcases bright campus/category visual -->
        <polygon points="0,${startY - 16} 695,${startY - 16} 620,${startY + heroHeight} 0,${startY + heroHeight}" fill="${palette.bgDeep}" fill-opacity="0.93"/>
        <polygon points="695,${startY - 16} 709,${startY - 16} 634,${startY + heroHeight} 620,${startY + heroHeight}" fill="${palette.highlight}"/>
        <rect x="52" y="${startY + 18}" width="248" height="36" rx="8" fill="${palette.highlight}"/>
        <text x="176" y="${startY + 42}" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="900" fill="${palette.bgDeep}" text-anchor="middle">${escapeXml(badgeLabel.toUpperCase())}</text>
        ${headlineSvg}
        ${hookSvg}
      </g>
    `,
    nextY: startY + heroHeight + 22,
  };
}

/**
 * Clean takeaway card + Dark Navy College Arena footer bar with prominent phone number (if enabled).
 */
export function renderFooter(
  takeaway: string,
  cta: string,
  sources: string[],
  options?: {
    palette?: ThemePalette;
    contactCta?: string;
    contactNumber?: string;
    dateLabel?: string;
  }
): string {
  const palette = options?.palette || COLORS;
  const takeawayLines = wrapText(takeaway, 54, 2);
  const sourceDomain = (() => {
    try {
      return new URL(sources[0]).hostname.replace(/^www\./, '');
    } catch {
      return 'Official Education Portals';
    }
  })();

  const phoneNum = options?.contactNumber?.trim();
  const sourceLine = options?.dateLabel
    ? `Date: ${options.dateLabel}  •  Source: ${sourceDomain}  •  @college.arena01`
    : `Source: ${sourceDomain}  •  @college.arena01`;

  return `
    <g id="footer-block">
      <!-- Key Takeaway Strip -->
      <rect x="44" y="1518" width="992" height="128" rx="18" fill="${palette.white}" stroke="${palette.border}" stroke-width="2"/>
      <circle cx="96" cy="1582" r="30" fill="${palette.bgDeep}"/>
      <text x="96" y="1590" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="22" font-weight="900" fill="${palette.highlight}" text-anchor="middle">★</text>
      <rect x="142" y="1534" width="160" height="28" rx="6" fill="${palette.highlightSoft}"/>
      <text x="222" y="1554" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="14" font-weight="800" fill="${palette.bgDeep}" text-anchor="middle">KEY TAKEAWAY</text>
      ${renderTextLines(takeawayLines, 142, 1592, 30, {
        fontSize: 22,
        fontWeight: 700,
        fill: palette.textDark,
      })}

      <!-- Dark Navy Bottom Contact & Brand Bar (matches College Arena signature footer) -->
      <rect x="0" y="1664" width="1080" height="256" fill="${palette.bgDeep}"/>
      ${
        phoneNum
          ? `<rect x="44" y="1692" width="320" height="68" rx="34" fill="${palette.highlight}"/>
             <text x="204" y="1734" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="20" font-weight="900" fill="${palette.bgDeep}" text-anchor="middle">NEED HELP CHOOSING? →</text>
             <text x="530" y="1718" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="17" font-weight="600" fill="${palette.white}" text-anchor="middle">We guide you to the right college</text>
             <text x="530" y="1746" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="15" font-weight="800" fill="${palette.highlight}" text-anchor="middle">COLLEGE ARENA – GUIDING YOUR FUTURE</text>
             <line x1="704" y1="1692" x2="704" y2="1760" stroke="${palette.white}" stroke-opacity="0.3" stroke-width="2"/>
             <circle cx="748" cy="1726" r="24" fill="${palette.highlight}"/>
             <text x="748" y="1733" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="14" font-weight="900" fill="${palette.bgDeep}" text-anchor="middle">TEL</text>
             <text x="786" y="1738" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="38" font-weight="900" fill="${palette.white}">${escapeXml(phoneNum)}</text>`
          : `<rect x="44" y="1692" width="992" height="68" rx="16" fill="${palette.primaryAccent}"/>
             <text x="540" y="1735" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="24" font-weight="900" fill="${palette.white}" text-anchor="middle">${escapeXml((cta || 'Follow @college.arena01 for verified updates').slice(0, 62))}</text>`
      }
      <text x="540" y="1802" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="17" font-weight="600" fill="#CBD5E1" text-anchor="middle">${escapeXml(sourceLine)}</text>
    </g>
  `;
}
