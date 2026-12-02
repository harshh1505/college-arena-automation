export const CANVAS_WIDTH = 1080;
export const CANVAS_HEIGHT = 1920;

export const COLORS = {
  navyDeep: '#060F22',
  navyCard: '#0E1E3E',
  navyCardAlt: '#132752',
  electricBlue: '#2563EB',
  skyBlue: '#38BDF8',
  yellow: '#FACC15',
  yellowSoft: '#FEF08A',
  white: '#FFFFFF',
  slateLight: '#CBD5E1',
  slateMuted: '#94A3B8',
  emerald: '#10B981',
  rose: '#F43F5E',
  borderBlue: '#1E3A8A',
};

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

export function renderBrandHeader(category: string, badgeLabel: string, hasCustomLogo: boolean): string {
  const cleanCat = escapeXml(category.toUpperCase().slice(0, 28));
  const cleanBadge = escapeXml(badgeLabel.toUpperCase());

  // Leave left space for logo.png if present in assets/branding/
  const brandX = hasCustomLogo ? 156 : 72;

  return `
    <!-- Brand Header -->
    <g id="brand-header">
      <rect x="60" y="72" width="960" height="84" rx="18" fill="${COLORS.navyCard}" fill-opacity="0.85" stroke="${COLORS.electricBlue}" stroke-opacity="0.55" stroke-width="2"/>
      ${
        hasCustomLogo
          ? ''
          : `<rect x="74" y="88" width="52" height="52" rx="12" fill="${COLORS.electricBlue}"/>
             <text x="100" y="123" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="24" font-weight="900" fill="${COLORS.yellow}" text-anchor="middle">CA</text>`
      }
      <text x="${brandX}" y="114" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="26" font-weight="800" fill="${COLORS.white}" letter-spacing="1">COLLEGE ARENA</text>
      <text x="${brandX}" y="140" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="600" fill="${COLORS.skyBlue}" letter-spacing="1.5">${cleanCat}</text>
      <rect x="750" y="92" width="248" height="44" rx="22" fill="${COLORS.yellow}"/>
      <text x="874" y="121" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="18" font-weight="800" fill="${COLORS.navyDeep}" text-anchor="middle">${cleanBadge}</text>
    </g>
  `;
}

export function renderHeadlineBlock(headline: string, hook: string, startY = 205): { svg: string; nextY: number } {
  const headlineLines = wrapText(headline, 24, 3);
  const headlineSvg = renderTextLines(headlineLines, 64, startY + 52, 66, {
    fontSize: 56,
    fontWeight: 900,
    fill: COLORS.white,
  });

  const hookY = startY + 52 + headlineLines.length * 66 + 10;
  const hookLines = wrapText(hook, 46, 2);
  const hookSvg = renderTextLines(hookLines, 64, hookY, 34, {
    fontSize: 26,
    fontWeight: 600,
    fill: COLORS.yellow,
  });

  const nextY = hookY + hookLines.length * 34 + 28;
  return {
    svg: `
      <g id="headline-block">
        <rect x="64" y="${startY}" width="110" height="7" rx="3.5" fill="${COLORS.yellow}"/>
        ${headlineSvg}
        ${hookSvg}
      </g>
    `,
    nextY,
  };
}

export const MANDATORY_PHONE_CTA = 'Call 9831853797 for direct admission guidance';

export function renderFooter(takeaway: string, _cta: string, sources: string[]): string {
  const takeawayLines = wrapText(takeaway, 48, 2);
  const sourceDomain = (() => {
    try {
      return new URL(sources[0]).hostname.replace(/^www\./, '');
    } catch {
      return 'Official Education Portals';
    }
  })();

  return `
    <!-- Footer Takeaway & Mandatory Phone CTA (Safe zone above y=1840) -->
    <g id="footer-block">
      <rect x="60" y="1512" width="960" height="162" rx="22" fill="${COLORS.navyCardAlt}" fill-opacity="0.94" stroke="${COLORS.skyBlue}" stroke-width="2"/>
      <rect x="84" y="1530" width="170" height="32" rx="8" fill="${COLORS.skyBlue}"/>
      <text x="169" y="1552" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="17" font-weight="800" fill="${COLORS.navyDeep}" text-anchor="middle">KEY TAKEAWAY</text>
      ${renderTextLines(takeawayLines, 84, 1596, 34, {
        fontSize: 25,
        fontWeight: 700,
        fill: COLORS.white,
      })}
      <rect x="60" y="1690" width="960" height="90" rx="18" fill="${COLORS.yellow}" stroke="${COLORS.white}" stroke-width="2.5"/>
      <text x="540" y="1745" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="31" font-weight="900" fill="${COLORS.navyDeep}" text-anchor="middle">${escapeXml(MANDATORY_PHONE_CTA)}</text>
      <text x="540" y="1818" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-size="18" font-weight="500" fill="${COLORS.slateMuted}" text-anchor="middle">Source: ${escapeXml(sourceDomain)}  |  @college.arena01</text>
    </g>
  `;
}
