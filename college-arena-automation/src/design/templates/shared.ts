import { PublishCategory } from '../../types.js';

export const CANVAS_WIDTH = 1080;
export const CANVAS_HEIGHT = 1920;

export interface ThemePalette {
  bgDeep: string;
  cardBg: string;
  cardBgAlt: string;
  primaryAccent: string;
  secondaryAccent: string;
  highlight: string;
  highlightSoft: string;
  white: string;
  textMuted: string;
  textSubtle: string;
  positive: string;
  alert: string;
  border: string;
}

export const COLORS: ThemePalette = {
  bgDeep: '#060F22',
  cardBg: '#0E1E3E',
  cardBgAlt: '#132752',
  primaryAccent: '#2563EB',
  secondaryAccent: '#38BDF8',
  highlight: '#FACC15',
  highlightSoft: '#FEF08A',
  white: '#FFFFFF',
  textMuted: '#CBD5E1',
  textSubtle: '#94A3B8',
  positive: '#10B981',
  alert: '#F43F5E',
  border: '#1E3A8A',
};

export const BTECH_PALETTE: ThemePalette = COLORS;

export const MBA_PALETTE: ThemePalette = {
  bgDeep: '#071426',
  cardBg: '#0D2238',
  cardBgAlt: '#112C46',
  primaryAccent: '#0D9488', // Teal
  secondaryAccent: '#2DD4BF', // Bright Teal
  highlight: '#F59E0B', // Gold
  highlightSoft: '#FDE68A',
  white: '#FFFFFF',
  textMuted: '#CBD5E1',
  textSubtle: '#94A3B8',
  positive: '#14B8A6',
  alert: '#F43F5E',
  border: '#0F766E',
};

export const NEWS_PALETTE: ThemePalette = {
  bgDeep: '#090D16',
  cardBg: '#131B2E',
  cardBgAlt: '#1A243D',
  primaryAccent: '#E11D48', // Editorial Crimson
  secondaryAccent: '#38BDF8',
  highlight: '#F59E0B', // Amber highlight
  highlightSoft: '#FDE68A',
  white: '#FFFFFF',
  textMuted: '#E2E8F0',
  textSubtle: '#94A3B8',
  positive: '#10B981',
  alert: '#E11D48',
  border: '#334155',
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
 * Deterministically wraps text into lines that fit within maxCharsPerLine,
 * truncating gracefully with ellipsis if exceeding maxLines.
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
    fill = COLORS.white,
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

export function renderBrandHeader(
  category: string,
  badgeLabel: string,
  hasCustomLogo: boolean,
  palette: ThemePalette = COLORS
): string {
  const cleanCat = escapeXml(category.toUpperCase().slice(0, 28));
  const cleanBadge = escapeXml(badgeLabel.toUpperCase());

  // Leave left space for logo.png if present in assets/branding/
  const brandX = hasCustomLogo ? 156 : 72;

  return `
    <!-- Brand Header -->
    <g id="brand-header">
      <rect x="60" y="72" width="960" height="84" rx="18" fill="${palette.cardBg}" fill-opacity="0.88" stroke="${palette.primaryAccent}" stroke-opacity="0.65" stroke-width="2"/>
      ${
        hasCustomLogo
          ? ''
          : `<rect x="74" y="88" width="52" height="52" rx="12" fill="${palette.primaryAccent}"/>
             <text x="100" y="123" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="24" font-weight="900" fill="${palette.highlight}" text-anchor="middle">CA</text>`
      }
      <text x="${brandX}" y="114" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="26" font-weight="800" fill="${palette.white}" letter-spacing="1">COLLEGE ARENA</text>
      <text x="${brandX}" y="140" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="600" fill="${palette.secondaryAccent}" letter-spacing="1.5">${cleanCat}</text>
      <rect x="750" y="92" width="248" height="44" rx="22" fill="${palette.highlight}"/>
      <text x="874" y="121" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="18" font-weight="800" fill="${palette.bgDeep}" text-anchor="middle">${cleanBadge}</text>
    </g>
  `;
}

export function renderHeadlineBlock(
  headline: string,
  hook: string,
  startY = 205,
  palette: ThemePalette = COLORS
): { svg: string; nextY: number } {
  const headlineLines = wrapText(headline, 24, 3);
  const headlineSvg = renderTextLines(headlineLines, 64, startY + 52, 66, {
    fontSize: 56,
    fontWeight: 900,
    fill: palette.white,
  });

  const hookY = startY + 52 + headlineLines.length * 66 + 10;
  const hookLines = wrapText(hook, 46, 2);
  const hookSvg = renderTextLines(hookLines, 64, hookY, 34, {
    fontSize: 26,
    fontWeight: 600,
    fill: palette.highlight,
  });

  const nextY = hookY + hookLines.length * 34 + 28;
  return {
    svg: `
      <g id="headline-block">
        <rect x="64" y="${startY}" width="110" height="7" rx="3.5" fill="${palette.highlight}"/>
        ${headlineSvg}
        ${hookSvg}
      </g>
    `,
    nextY,
  };
}

export const MANDATORY_PHONE_CTA = 'Call 9831853797 for direct admission guidance';

export function renderFooter(
  takeaway: string,
  cta: string,
  sources: string[],
  options?: {
    palette?: ThemePalette;
    contactCta?: string;
    dateLabel?: string;
  }
): string {
  const palette = options?.palette || COLORS;
  const takeawayLines = wrapText(takeaway, 48, 2);
  const sourceDomain = (() => {
    try {
      return new URL(sources[0]).hostname.replace(/^www\./, '');
    } catch {
      return 'Official Education Portals';
    }
  })();

  const bannerText = options?.contactCta
    ? options.contactCta
    : cta || 'Follow @college.arena01 for verified updates';
  const bannerFontSize = bannerText.length > 44 ? 26 : 30;
  const sourceLine = options?.dateLabel
    ? `Date: ${options.dateLabel}  |  Source: ${sourceDomain}  |  @college.arena01`
    : `Source: ${sourceDomain}  |  @college.arena01`;

  return `
    <!-- Footer Takeaway & CTA (Safe zone above y=1840) -->
    <g id="footer-block">
      <rect x="60" y="1512" width="960" height="162" rx="22" fill="${palette.cardBgAlt}" fill-opacity="0.94" stroke="${palette.secondaryAccent}" stroke-width="2"/>
      <rect x="84" y="1530" width="170" height="32" rx="8" fill="${palette.secondaryAccent}"/>
      <text x="169" y="1552" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="17" font-weight="800" fill="${palette.bgDeep}" text-anchor="middle">KEY TAKEAWAY</text>
      ${renderTextLines(takeawayLines, 84, 1596, 34, {
        fontSize: 25,
        fontWeight: 700,
        fill: palette.white,
      })}
      <rect x="60" y="1690" width="960" height="90" rx="18" fill="${palette.highlight}" stroke="${palette.white}" stroke-width="2.5"/>
      <text x="540" y="1745" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="${bannerFontSize}" font-weight="900" fill="${palette.bgDeep}" text-anchor="middle">${escapeXml(bannerText.slice(0, 62))}</text>
      <text x="540" y="1818" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="18" font-weight="500" fill="${palette.textSubtle}" text-anchor="middle">${escapeXml(sourceLine)}</text>
    </g>
  `;
}
