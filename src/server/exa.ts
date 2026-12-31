import type { ExaSearchPreset, ExaSearchResult } from '../types/deals.ts';
import { isSafeHttpUrl } from '../utils/dealLogic.ts';

const EXA_API_ENDPOINT = 'https://api.exa.ai/search';

const PRESET_DOMAINS: Record<ExaSearchPreset, string[] | undefined> = {
  all: undefined,
  community: ['reddit.com', 'news.ycombinator.com', 'lobste.rs', 'dev.to', 'indiehackers.com'],
  newsletters: ['substack.com', 'console.dev', 'tldr.tech', 'changelog.com', 'medium.com'],
  official_perks: [
    'aws.amazon.com',
    'cloud.google.com',
    'azure.microsoft.com',
    'cloudflare.com',
    'digitalocean.com',
    'startup.ovhcloud.com',
    'github.com',
  ],
};

interface ExaApiRawResult {
  title?: string | null;
  url?: string | null;
  publishedDate?: string | null;
  author?: string | null;
  text?: string | null;
  highlights?: string[] | null;
}

interface ExaApiResponse {
  results?: ExaApiRawResult[];
}

export function isExaConfigured(): boolean {
  return Boolean(process.env.EXA_API_KEY && process.env.EXA_API_KEY.trim().length > 0);
}

export async function searchDealsWithExa(options: {
  query: string;
  preset?: ExaSearchPreset;
  numResults?: number;
  recentDays?: number;
}): Promise<ExaSearchResult[]> {
  const apiKey = process.env.EXA_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'EXA_API_KEY saknas på servern. Lägg till EXA_API_KEY i AI Studios Secrets-panel och starta om.',
    );
  }

  const preset: ExaSearchPreset =
    options.preset && options.preset in PRESET_DOMAINS ? options.preset : 'all';
  const numResults = Math.max(1, Math.min(10, Math.round(options.numResults ?? 6)));

  const payload: Record<string, unknown> = {
    query: options.query.trim(),
    type: 'auto',
    numResults,
    contents: {
      highlights: {
        numSentences: 3,
        highlightsPerUrl: 2,
      },
      text: {
        maxCharacters: 700,
      },
    },
  };

  const domains = PRESET_DOMAINS[preset];
  if (domains && domains.length > 0) {
    payload.includeDomains = domains;
  }

  if (options.recentDays && options.recentDays > 0 && options.recentDays <= 730) {
    const start = new Date(Date.now() - options.recentDays * 24 * 60 * 60 * 1000);
    payload.startPublishedDate = start.toISOString();
  }

  const response = await fetch(EXA_API_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    let detail = '';
    try {
      const errJson = (await response.json()) as { error?: string; message?: string };
      detail = errJson.error || errJson.message || '';
    } catch {
      detail = '';
    }
    if (response.status === 401 || response.status === 403) {
      throw new Error('Exa API-nyckeln nekades. Kontrollera EXA_API_KEY i Secrets.');
    }
    if (response.status === 429) {
      throw new Error('Exa-kvoten är tillfälligt full. Försök igen om en stund.');
    }
    throw new Error(detail || `Exa-sökningen misslyckades (HTTP ${response.status}).`);
  }

  const data = (await response.json()) as ExaApiResponse;
  const rawResults = Array.isArray(data.results) ? data.results : [];

  const sanitized: ExaSearchResult[] = [];
  for (const item of rawResults) {
    const url = typeof item.url === 'string' ? item.url.trim() : '';
    if (!isSafeHttpUrl(url)) continue;

    let domain = '';
    try {
      domain = new URL(url).hostname.replace(/^www\./, '');
    } catch {
      continue;
    }

    const highlights = Array.isArray(item.highlights)
      ? item.highlights
          .filter((h): h is string => typeof h === 'string' && h.trim().length > 0)
          .map((h) => h.trim())
          .slice(0, 3)
      : [];

    const rawText = typeof item.text === 'string' ? item.text.trim() : '';
    const snippet = (highlights[0] || rawText || '').slice(0, 420);

    sanitized.push({
      title:
        typeof item.title === 'string' && item.title.trim().length > 0
          ? item.title.trim()
          : domain,
      url,
      domain,
      publishedDate:
        typeof item.publishedDate === 'string' && item.publishedDate.trim().length > 0
          ? item.publishedDate.trim().slice(0, 10)
          : null,
      author:
        typeof item.author === 'string' && item.author.trim().length > 0
          ? item.author.trim()
          : null,
      snippet,
      highlights,
    });
  }

  return sanitized;
}
