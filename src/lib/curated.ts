export const CURATED_TOPICS = ['dsa', 'system-design', 'patterns', 'ai-systems', 'delivery', 'operations', 'security'] as const;
export const CURATED_LEVELS = ['fundamentals', 'intermediate', 'advanced'] as const;

export type CuratedTopic = (typeof CURATED_TOPICS)[number];
export type CuratedLevel = (typeof CURATED_LEVELS)[number];
export type CuratedFormat = 'reel' | 'carousel' | 'video' | 'article';
export type CuratedPlatform = 'instagram' | 'youtube' | 'web';
export type VisualType = 'ring' | 'window' | 'queue' | 'cache' | 'tree' | 'pipeline';
export const DIAGRAM_TYPES = ['flow', 'compare', 'metrics'] as const;
export type EmbedAspect = '9/16' | '4/5' | '16/9';

export interface BilingualText {
  en: string;
  zh: string;
}

export interface FlowDiagramStep {
  label: string;
  sub?: string;
  highlight?: boolean;
}

export interface FlowDiagram {
  type: 'flow';
  steps: FlowDiagramStep[];
  note?: BilingualText;
}

export interface CompareDiagramSide {
  title: BilingualText;
  points: {
    en: string[];
    zh: string[];
  };
  accent?: boolean;
}

export interface CompareDiagram {
  type: 'compare';
  left: CompareDiagramSide;
  right: CompareDiagramSide;
}

export interface MetricsDiagramItem {
  label: BilingualText;
  value: string;
  accent?: boolean;
}

export interface MetricsDiagram {
  type: 'metrics';
  items: MetricsDiagramItem[];
  note?: BilingualText;
}

export type CuratedDiagram = FlowDiagram | CompareDiagram | MetricsDiagram;
export type DiagramType = CuratedDiagram['type'];

export type EmbedTarget = {
  provider: 'instagram' | 'youtube';
  embedUrl: string;
  aspect: EmbedAspect;
};

export type CardMedia =
  | { kind: 'cover'; src: string }
  | { kind: 'youtube'; src: string }
  | { kind: 'diagram'; diagram: CuratedDiagram }
  | { kind: 'svg'; visualType: VisualType }
  | { kind: 'none' };

export type CuratedTrackMeta = {
  number: '01' | '02' | '03' | '04' | '05' | '06' | '07';
  notesCategory?: 'dsa' | 'troubleshooting' | 'patterns';
};

export const CURATED_TRACK_META: Record<CuratedTopic, CuratedTrackMeta> = {
  dsa: { number: '01', notesCategory: 'dsa' },
  'system-design': { number: '02' },
  patterns: { number: '03', notesCategory: 'patterns' },
  'ai-systems': { number: '04' },
  delivery: { number: '05' },
  operations: { number: '06', notesCategory: 'troubleshooting' },
  security: { number: '07' },
};

const PLACEHOLDER_RE = /placeholder|example|dummy|sample|todo|your[_-]?id/i;
const IG_HOST_RE = /(?:^|\.)(?:instagram\.com|instagr\.am)$/i;
const IG_PATH_RE = /^\/(?:[^/]+\/)?(reel|reels|p)\/([A-Za-z0-9_-]+)(?:\/|$)/i;
const YT_HOST_RE = /(?:^|\.)(?:youtube\.com|youtube-nocookie\.com)$/i;
const YT_SHORT_HOST_RE = /^youtu\.be$/i;
const YT_ID_RE = /^[A-Za-z0-9_-]{11}$/;

function isValidShortcode(id: string): boolean {
  return id.length >= 5 && id.length <= 64 && !PLACEHOLDER_RE.test(id);
}

function parseHttpUrl(raw: string): URL | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return url;
  } catch {
    return null;
  }
}

/**
 * Extract a validated 11-character YouTube video ID from standard watch,
 * youtu.be, shorts, or embed URLs. Returns `null` for channels, homepages,
 * placeholder IDs, or non-YouTube URLs.
 */
export function getYoutubeVideoId(sourceUrl: string): string | null {
  const url = parseHttpUrl(sourceUrl);
  if (!url) return null;

  const host = url.hostname.toLowerCase();
  let id = '';

  if (YT_SHORT_HOST_RE.test(host)) {
    id = url.pathname.split('/').filter(Boolean)[0] ?? '';
  } else if (YT_HOST_RE.test(host)) {
    const segments = url.pathname.split('/').filter(Boolean);
    if (segments[0] === 'watch') {
      id = url.searchParams.get('v') ?? '';
    } else if ((segments[0] === 'shorts' || segments[0] === 'embed') && segments[1]) {
      id = segments[1];
    } else {
      return null;
    }
  } else {
    return null;
  }

  if (!YT_ID_RE.test(id) || PLACEHOLDER_RE.test(id)) return null;
  return id;
}

/**
 * Derive a YouTube high-quality thumbnail URL for a real video URL, or `null`
 * if `sourceUrl` is not a direct YouTube video/shorts/embed link.
 */
export function getYoutubeThumbnailUrl(sourceUrl: string): string | null {
  const id = getYoutubeVideoId(sourceUrl);
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
}

/**
 * 5-tier automatic card media resolver so scaling to 50-200+ lessons never
 * requires hand-drawing SVGs:
 * 1. Explicit `cover` image path or URL
 * 2. Automatic YouTube thumbnail (when `sourceUrl` is a real video link)
 * 3. Lightweight data-driven `diagram` (`flow` | `compare` | `metrics`)
 * 4. Optional legacy inline SVG `visualType`
 * 5. Clean text-first study card (`{ kind: 'none' }`)
 */
export function resolveCardMedia(input: {
  cover?: string;
  sourceUrl: string;
  diagram?: CuratedDiagram;
  visualType?: VisualType;
}): CardMedia {
  const cover = input.cover?.trim();
  if (cover) {
    return { kind: 'cover', src: cover };
  }

  const ytThumb = getYoutubeThumbnailUrl(input.sourceUrl);
  if (ytThumb) {
    return { kind: 'youtube', src: ytThumb };
  }

  if (input.diagram) {
    return { kind: 'diagram', diagram: input.diagram };
  }

  if (input.visualType) {
    return { kind: 'svg', visualType: input.visualType };
  }

  return { kind: 'none' };
}

/**
 * Resolve a real Instagram Reel/Post or YouTube Video/Shorts URL into a lazy
 * iframe embed target. Returns `null` for profile pages, homepages, placeholder
 * IDs, or unsupported URLs so cards never render broken iframes.
 */
export function parseEmbedTarget(sourceUrl: string, format?: CuratedFormat): EmbedTarget | null {
  const url = parseHttpUrl(sourceUrl);
  if (!url) return null;

  const host = url.hostname.toLowerCase();

  // Instagram: /reel/<id>/, /reels/<id>/, /p/<id>/ (optionally prefixed by /<username>/)
  if (IG_HOST_RE.test(host)) {
    const match = url.pathname.match(IG_PATH_RE);
    if (!match) return null;

    const rawKind = match[1].toLowerCase();
    const id = match[2];
    if (!isValidShortcode(id)) return null;

    const kind = rawKind === 'p' ? 'p' : 'reel';
    const aspect: EmbedAspect = kind === 'p' ? '4/5' : '9/16';
    return {
      provider: 'instagram',
      embedUrl: `https://www.instagram.com/${kind}/${id}/embed/`,
      aspect,
    };
  }

  // YouTube: youtu.be/<id>, youtube.com/watch?v=<id>, youtube.com/shorts/<id>, youtube.com/embed/<id>
  const ytId = getYoutubeVideoId(sourceUrl);
  if (ytId) {
    const segments = url.pathname.split('/').filter(Boolean);
    const isShorts =
      YT_HOST_RE.test(host) &&
      (segments[0] === 'shorts' || (segments[0] === 'embed' && format === 'reel'));

    return {
      provider: 'youtube',
      embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}`,
      aspect: isShorts ? '9/16' : '16/9',
    };
  }

  return null;
}

/**
 * Format a saved date cleanly in EN or Traditional Chinese (UTC to avoid
 * off-by-one shifts on ISO date-only strings like "2026-04-12").
 */
export function formatSavedDate(date: Date, lang: 'en' | 'zh'): string {
  const locale = lang === 'zh' ? 'zh-Hant-TW' : 'en-US';
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}
