import { SearchResult } from '../types.js';
import { AppConfig } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { PermanentError, withRetry } from '../utils/retry.js';

const PRIMARY_SOURCE_DOMAINS = [
  'nta.ac.in',
  'jeemain.nta.nic.in',
  'jeeadv.ac.in',
  'josaa.nic.in',
  'csab.nic.in',
  'wbjeeb.nic.in',
  'ugc.gov.in',
  'aicte-india.org',
  'nirfindia.org',
  'cuet.nta.nic.in',
  'iimcat.ac.in',
  'xatonline.in',
  'mat.aima.in',
  'mba.com',
  'education.gov.in',
  'scholarships.gov.in',
];

export function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

export function isPrimaryEducationDomain(domain: string): boolean {
  if (!domain) return false;
  if (PRIMARY_SOURCE_DOMAINS.some((d) => domain === d || domain.endsWith(`.${d}`))) {
    return true;
  }
  return (
    domain.endsWith('.ac.in') ||
    domain.endsWith('.edu.in') ||
    domain.endsWith('.gov.in') ||
    domain.endsWith('.nic.in')
  );
}

function resolveProvider(config: AppConfig): 'tavily' | 'serper' {
  if (config.searchProvider === 'tavily' || config.searchProvider === 'serper') {
    return config.searchProvider;
  }
  if (config.searchApiKey.startsWith('tvly-')) {
    return 'tavily';
  }
  return 'tavily';
}

interface TavilyResultItem {
  title?: string;
  url?: string;
  content?: string;
  published_date?: string;
}

interface SerperOrganicItem {
  title?: string;
  link?: string;
  snippet?: string;
  date?: string;
}

async function searchWithTavily(
  query: string,
  apiKey: string,
  maxResults: number,
  topic: 'general' | 'news'
): Promise<SearchResult[]> {
  const retrievalDate = new Date().toISOString();
  const response = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      search_depth: 'advanced',
      topic,
      max_results: maxResults,
      include_answer: false,
    }),
  });

  if (response.status === 401 || response.status === 403) {
    throw new PermanentError(`Tavily search authentication failed (${response.status})`);
  }
  if (!response.ok) {
    throw new Error(`Tavily search failed with HTTP ${response.status}`);
  }

  const data = (await response.json()) as { results?: TavilyResultItem[] };
  const items = data.results || [];

  return items
    .filter((item) => item.url && item.title)
    .map((item) => {
      const domain = extractDomain(item.url!);
      return {
        title: item.title!.trim(),
        url: item.url!.trim(),
        snippet: (item.content || '').trim(),
        published_date: item.published_date || undefined,
        retrieval_date: retrievalDate,
        source_domain: domain,
        is_primary_source: isPrimaryEducationDomain(domain),
      };
    });
}

async function searchWithSerper(
  query: string,
  apiKey: string,
  maxResults: number,
  topic: 'general' | 'news'
): Promise<SearchResult[]> {
  const retrievalDate = new Date().toISOString();
  const endpoint =
    topic === 'news' ? 'https://google.serper.dev/news' : 'https://google.serper.dev/search';

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-KEY': apiKey,
    },
    body: JSON.stringify({
      q: query,
      gl: 'in',
      hl: 'en',
      num: maxResults,
    }),
  });

  if (response.status === 401 || response.status === 403) {
    throw new PermanentError(`Serper search authentication failed (${response.status})`);
  }
  if (!response.ok) {
    throw new Error(`Serper search failed with HTTP ${response.status}`);
  }

  const data = (await response.json()) as {
    organic?: SerperOrganicItem[];
    news?: SerperOrganicItem[];
  };
  const items = topic === 'news' ? data.news || data.organic || [] : data.organic || [];

  return items
    .filter((item) => item.link && item.title)
    .map((item) => {
      const domain = extractDomain(item.link!);
      return {
        title: item.title!.trim(),
        url: item.link!.trim(),
        snippet: (item.snippet || '').trim(),
        published_date: item.date || undefined,
        retrieval_date: retrievalDate,
        source_domain: domain,
        is_primary_source: isPrimaryEducationDomain(domain),
      };
    });
}

export async function searchSources(
  query: string,
  config: AppConfig,
  options: { maxResults?: number; topic?: 'general' | 'news' } = {}
): Promise<SearchResult[]> {
  if (!config.searchApiKey) {
    throw new PermanentError('SEARCH_API_KEY is not configured');
  }

  const maxResults = options.maxResults ?? 6;
  const topic = options.topic ?? 'general';
  const provider = resolveProvider(config);

  return withRetry(
    async () => {
      logger.debug('searchSources', `Searching (${provider}): "${query}"`);
      const results =
        provider === 'serper'
          ? await searchWithSerper(query, config.searchApiKey, maxResults, topic)
          : await searchWithTavily(query, config.searchApiKey, maxResults, topic);

      // Sort primary official education sources first
      return results.sort((a, b) => Number(b.is_primary_source) - Number(a.is_primary_source));
    },
    { maxAttempts: 3, stage: 'searchSources' }
  );
}
