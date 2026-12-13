#!/usr/bin/env node
/**
 * Zero-dependency CLI helper to append a new lesson to src/content/curated.json.
 *
 * Usage:
 *   npm run curated:add -- <url> [options]
 *
 * Options:
 *   --track <dsa|system-design|patterns|ai-systems|delivery|operations|security>   Learning track (default: system-design)
 *   --module "<name>"                                 Module/chapter name in EN
 *   --module-zh "<name>"                              Module/chapter name in ZH (defaults to --module)
 *   --level <fundamentals|intermediate|advanced>      Difficulty level (default: intermediate)
 *   --order <int>                                     Lesson order in track (auto-increments by default)
 *   --creator "<handle>"                              Creator display name (auto-detected when possible)
 *   --title "<title>"                                 Lesson title in EN (fetched best-effort if omitted)
 *   --title-zh "<title>"                              Lesson title in ZH (defaults to EN title)
 *   --format <reel|carousel|video|article>            Content format (auto-detected from URL)
 *   --cover "<path-or-url>"                           Optional cover image (/img/curated/... or https://...)
 *   --diagram <flow|compare|metrics>                  Optional data-driven diagram starter skeleton
 *   --visual <ring|window|queue|cache|tree|pipeline>  Optional legacy inline SVG diagram
 *   --tags "<tag1,tag2>"                              Comma-separated tags
 *   --dry-run                                         Print entry without writing curated.json
 *   --help, -h                                        Show this help text
 */

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const CURATED_JSON_PATH = fileURLToPath(new URL('../src/content/curated.json', import.meta.url));

const VALID_TRACKS = ['dsa', 'system-design', 'patterns', 'ai-systems', 'delivery', 'operations', 'security'];
const VALID_LEVELS = ['fundamentals', 'intermediate', 'advanced'];
const VALID_FORMATS = ['reel', 'carousel', 'video', 'article'];
const VALID_DIAGRAMS = ['flow', 'compare', 'metrics'];
const VALID_VISUALS = ['ring', 'window', 'queue', 'cache', 'tree', 'pipeline'];

const IG_HOST_RE = /(?:^|\.)(?:instagram\.com|instagr\.am)$/i;
const YT_HOST_RE = /(?:^|\.)(?:youtube\.com|youtube-nocookie\.com)$/i;
const YT_SHORT_HOST_RE = /^youtu\.be$/i;
const YT_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const IG_RESERVED_SEGMENTS = new Set([
  'reel',
  'reels',
  'p',
  'tv',
  'stories',
  'explore',
  'accounts',
  'direct',
  'about',
  'legal',
]);

const DEFAULT_MODULES = {
  dsa: { en: 'Core Algorithms', zh: '核心演算法' },
  'system-design': { en: 'Distributed Architecture', zh: '分散式架構' },
  patterns: { en: 'Engineering Patterns', zh: '工程設計模式' },
  'ai-systems': { en: 'AI Engineering', zh: 'AI 系統工程' },
  delivery: { en: 'Delivery Pipeline', zh: '交付管線' },
  operations: { en: 'Running in Production', zh: '生產環境維運' },
  security: { en: 'Security Baseline', zh: '資安基準' },
};

function printUsage() {
  console.log(`Usage:
  npm run curated:add -- <url> [options]

Options:
  --track <dsa|system-design|patterns|ai-systems|delivery|operations|security>   Learning track (default: system-design)
  --module "<name>"                                 Module/chapter name in EN
  --module-zh "<name>"                              Module/chapter name in ZH
  --level <fundamentals|intermediate|advanced>      Difficulty level (default: intermediate)
  --order <int>                                     Lesson order inside track (auto-increments)
  --creator "<handle>"                              Creator name or @handle
  --title "<title>"                                 Lesson title in EN
  --title-zh "<title>"                              Lesson title in ZH
  --format <reel|carousel|video|article>            Content format (auto-detected)
  --cover "<path-or-url>"                           Optional cover image (/img/curated/... or https://...)
  --diagram <flow|compare|metrics>                  Optional data-driven diagram skeleton (omitted by default)
  --visual <ring|window|queue|cache|tree|pipeline>  Optional SVG diagram (omitted by default)
  --tags "<tag1,tag2>"                              Comma-separated tags
  --dry-run                                         Preview JSON entry without modifying curated.json
  --help, -h                                        Show this help message
`);
}

function parseArgs(argv) {
  const opts = { dryRun: false, help: false };
  const positional = [];

  const valueFlags = new Set([
    'track',
    'module',
    'module-zh',
    'level',
    'order',
    'creator',
    'title',
    'title-zh',
    'format',
    'cover',
    'diagram',
    'visual',
    'tags',
  ]);

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
      continue;
    }
    if (arg === '--dry-run') {
      opts.dryRun = true;
      continue;
    }
    if (arg.startsWith('--')) {
      const eqIdx = arg.indexOf('=');
      if (eqIdx !== -1) {
        const key = arg.slice(2, eqIdx);
        const val = arg.slice(eqIdx + 1);
        if (!valueFlags.has(key)) {
          throw new Error(`Unknown option: --${key}`);
        }
        opts[key] = val;
      } else {
        const key = arg.slice(2);
        if (!valueFlags.has(key)) {
          throw new Error(`Unknown option: --${key}`);
        }
        const next = argv[i + 1];
        if (next === undefined || next.startsWith('--')) {
          throw new Error(`Option --${key} requires a value`);
        }
        opts[key] = next;
        i += 1;
      }
      continue;
    }
    positional.push(arg);
  }

  return { url: positional[0], opts };
}

function detectPlatform(url) {
  const host = url.hostname.toLowerCase();
  if (IG_HOST_RE.test(host)) return 'instagram';
  if (YT_HOST_RE.test(host) || YT_SHORT_HOST_RE.test(host)) return 'youtube';
  return 'web';
}

function detectFormat(url, platform) {
  const segments = url.pathname.split('/').filter(Boolean);
  if (platform === 'instagram') {
    const lower = segments.map((s) => s.toLowerCase());
    if (lower.includes('reel') || lower.includes('reels')) return 'reel';
    if (lower.includes('p')) return 'carousel';
    return 'reel';
  }
  if (platform === 'youtube') {
    if (segments[0]?.toLowerCase() === 'shorts') return 'reel';
    return 'video';
  }
  return 'article';
}

function detectYoutubeId(url) {
  const host = url.hostname.toLowerCase();
  let id = '';
  if (YT_SHORT_HOST_RE.test(host)) {
    id = url.pathname.split('/').filter(Boolean)[0] ?? '';
  } else if (YT_HOST_RE.test(host)) {
    const segments = url.pathname.split('/').filter(Boolean);
    if (segments[0] === 'watch') id = url.searchParams.get('v') ?? '';
    else if ((segments[0] === 'shorts' || segments[0] === 'embed') && segments[1]) id = segments[1];
  }
  return YT_ID_RE.test(id) ? id : null;
}

function detectCreator(url, platform) {
  const segments = url.pathname.split('/').filter(Boolean);
  if (platform === 'instagram') {
    const first = segments[0];
    if (first && !IG_RESERVED_SEGMENTS.has(first.toLowerCase())) {
      const handle = first.replace(/^@/, '');
      return {
        creator: `@${handle}`,
        creatorUrl: `https://www.instagram.com/${handle}/`,
      };
    }
    return { creator: 'Instagram', creatorUrl: undefined };
  }
  if (platform === 'youtube') {
    const first = segments[0];
    if (first && first.startsWith('@')) {
      return {
        creator: first,
        creatorUrl: `https://www.youtube.com/${first}`,
      };
    }
    return { creator: 'YouTube', creatorUrl: undefined };
  }
  const host = url.hostname.replace(/^www\./i, '');
  return { creator: host, creatorUrl: `${url.origin}/` };
}

function decodeHtmlEntities(text) {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, num) => String.fromCodePoint(parseInt(num, 10)))
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchBestEffortMetadata(sourceUrl, platform) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);

  try {
    if (platform === 'youtube') {
      const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(sourceUrl)}&format=json`;
      const res = await fetch(oembedUrl, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const data = await res.json();
        return {
          title: typeof data.title === 'string' ? data.title.trim() : undefined,
          creator: typeof data.author_name === 'string' ? data.author_name.trim() : undefined,
          creatorUrl: typeof data.author_url === 'string' ? data.author_url.trim() : undefined,
        };
      }
    }

    const res = await fetch(sourceUrl, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; PortfolioCuratedBot/1.0)',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    if (!res.ok) return {};

    const html = (await res.text()).slice(0, 64 * 1024);
    const ogTitle =
      html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] ??
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i)?.[1];
    const htmlTitle = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
    const rawTitle = ogTitle ?? htmlTitle;

    if (!rawTitle) return {};
    const cleaned = decodeHtmlEntities(rawTitle).replace(/\s*\|\s*Instagram$/i, '').trim();
    if (!cleaned || /^instagram$/i.test(cleaned) || /^login/i.test(cleaned)) return {};
    return { title: cleaned };
  } catch {
    return {};
  } finally {
    clearTimeout(timer);
  }
}

function fallbackTitleFromUrl(url, platform) {
  const segments = url.pathname.split('/').filter(Boolean);
  if (platform === 'instagram') {
    const idx = segments.findIndex((s) => ['reel', 'reels', 'p'].includes(s.toLowerCase()));
    if (idx !== -1 && segments[idx + 1]) {
      return `Instagram ${segments[idx].toLowerCase() === 'p' ? 'Post' : 'Reel'} ${segments[idx + 1]}`;
    }
  }
  const ytId = detectYoutubeId(url);
  if (ytId) return `YouTube Video ${ytId}`;

  const last = segments[segments.length - 1];
  if (last) {
    const cleaned = decodeURIComponent(last)
      .replace(/\.[a-z0-9]{1,5}$/i, '')
      .replace(/[-_]+/g, ' ')
      .trim();
    if (cleaned) {
      return cleaned.replace(/\b\w/g, (c) => c.toUpperCase());
    }
  }
  return `Saved Note from ${url.hostname.replace(/^www\./i, '')}`;
}

function slugify(text, url) {
  const base = text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56)
    .replace(/-+$/g, '');

  if (base.length >= 3) return base;

  const pathPart = url.pathname
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return pathPart || `lesson-${Date.now().toString(36)}`;
}

function makeUniqueSlug(baseSlug, existingIds) {
  if (!existingIds.has(baseSlug)) return baseSlug;
  let suffix = 2;
  while (existingIds.has(`${baseSlug}-${suffix}`)) {
    suffix += 1;
  }
  return `${baseSlug}-${suffix}`;
}

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function buildDiagramStarter(type) {
  if (type === 'flow') {
    return {
      type: 'flow',
      steps: [
        { label: 'Input', sub: 'Request' },
        { label: 'Core Step', sub: 'Highlight', highlight: true },
        { label: 'Output', sub: 'Result' },
      ],
      note: {
        en: 'TODO: Add a one-line takeaway for this flow.',
        zh: 'TODO：補上此流程的一句話重點說明。',
      },
    };
  }

  if (type === 'compare') {
    return {
      type: 'compare',
      left: {
        title: { en: 'Option A', zh: '方案 A' },
        points: {
          en: ['TODO: Key strength of Option A', 'TODO: Trade-off to watch'],
          zh: ['TODO：方案 A 的核心優勢', 'TODO：需要注意的取捨'],
        },
      },
      right: {
        title: { en: 'Option B', zh: '方案 B' },
        accent: true,
        points: {
          en: ['TODO: Key strength of Option B', 'TODO: When to prefer it'],
          zh: ['TODO：方案 B 的核心優勢', 'TODO：適合選用的情境'],
        },
      },
    };
  }

  return {
    type: 'metrics',
    items: [
      { label: { en: 'Time', zh: '時間複雜度' }, value: 'O(n)', accent: true },
      { label: { en: 'Space', zh: '空間複雜度' }, value: 'O(1)' },
      { label: { en: 'Pattern', zh: '核心模式' }, value: 'TODO' },
    ],
    note: {
      en: 'TODO: Add a concise cheat-sheet note.',
      zh: 'TODO：補上一句簡短速記重點。',
    },
  };
}

async function main() {
  let parsed;
  try {
    parsed = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`Error: ${err.message}\n`);
    printUsage();
    process.exit(1);
  }

  const { url: rawUrl, opts } = parsed;
  if (opts.help) {
    printUsage();
    process.exit(0);
  }

  if (!rawUrl) {
    console.error('Error: missing <url> argument.\n');
    printUsage();
    process.exit(1);
  }

  let sourceUrlObj;
  try {
    sourceUrlObj = new URL(rawUrl);
    if (sourceUrlObj.protocol !== 'http:' && sourceUrlObj.protocol !== 'https:') {
      throw new Error('URL must start with http:// or https://');
    }
  } catch (err) {
    console.error(`Error: invalid URL "${rawUrl}" (${err.message})`);
    process.exit(1);
  }

  const track = opts.track ?? 'system-design';
  if (!VALID_TRACKS.includes(track)) {
    console.error(`Error: --track must be one of: ${VALID_TRACKS.join(', ')}`);
    process.exit(1);
  }

  const level = opts.level ?? 'intermediate';
  if (!VALID_LEVELS.includes(level)) {
    console.error(`Error: --level must be one of: ${VALID_LEVELS.join(', ')}`);
    process.exit(1);
  }

  if (opts.format && !VALID_FORMATS.includes(opts.format)) {
    console.error(`Error: --format must be one of: ${VALID_FORMATS.join(', ')}`);
    process.exit(1);
  }

  if (opts.diagram && !VALID_DIAGRAMS.includes(opts.diagram)) {
    console.error(`Error: --diagram must be one of: ${VALID_DIAGRAMS.join(', ')}`);
    process.exit(1);
  }

  if (opts.visual && !VALID_VISUALS.includes(opts.visual)) {
    console.error(`Error: --visual must be one of: ${VALID_VISUALS.join(', ')}`);
    process.exit(1);
  }

  let parsedOrder;
  if (opts.order !== undefined) {
    parsedOrder = Number(opts.order);
    if (!Number.isInteger(parsedOrder) || parsedOrder < 1) {
      console.error('Error: --order must be a positive integer');
      process.exit(1);
    }
  }

  const existingRaw = await readFile(CURATED_JSON_PATH, 'utf8');
  const existing = JSON.parse(existingRaw);
  const existingIds = new Set(existing.map((item) => item.id));

  const platform = detectPlatform(sourceUrlObj);
  const format = opts.format ?? detectFormat(sourceUrlObj, platform);
  const detectedCreator = detectCreator(sourceUrlObj, platform);

  const shouldFetch = !opts.title || !opts.creator;
  const fetched = shouldFetch ? await fetchBestEffortMetadata(sourceUrlObj.href, platform) : {};

  const titleEn = (opts.title ?? fetched.title ?? fallbackTitleFromUrl(sourceUrlObj, platform)).trim();
  const titleZh = (opts['title-zh'] ?? titleEn).trim();

  const creator = (opts.creator ?? fetched.creator ?? detectedCreator.creator).trim();
  const creatorUrl = opts.creator
    ? platform === 'instagram' && opts.creator.startsWith('@')
      ? `https://www.instagram.com/${opts.creator.slice(1)}/`
      : detectedCreator.creatorUrl
    : fetched.creatorUrl ?? detectedCreator.creatorUrl;

  const defaultMod = DEFAULT_MODULES[track];
  const moduleEn = (opts.module ?? defaultMod.en).trim();
  const moduleZh = (opts['module-zh'] ?? opts.module ?? defaultMod.zh).trim();

  const nextTrackOrder =
    parsedOrder ??
    existing
      .filter((item) => item.topic === track)
      .reduce((max, item) => Math.max(max, typeof item.order === 'number' ? item.order : 0), 0) + 1;

  const id = makeUniqueSlug(slugify(titleEn, sourceUrlObj), existingIds);
  const tags = opts.tags
    ? opts.tags
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const entry = {
    id,
    title: {
      en: titleEn,
      zh: titleZh,
    },
    topic: track,
    module: {
      en: moduleEn,
      zh: moduleZh,
    },
    level,
    order: nextTrackOrder,
    format,
    creator,
    ...(creatorUrl ? { creatorUrl } : {}),
    platform,
    sourceUrl: sourceUrlObj.href,
    allowEmbedPreview: true,
    ...(opts.cover ? { cover: opts.cover.trim() } : {}),
    ...(opts.diagram ? { diagram: buildDiagramStarter(opts.diagram) } : {}),
    ...(opts.visual ? { visualType: opts.visual } : {}),
    takeaways: {
      en: ['TODO: Summarize the core concept and why it matters in production.'],
      zh: ['TODO：整理這篇內容的核心觀念與實務應用重點。'],
    },
    tags,
    savedAt: todayIsoDate(),
    featured: false,
  };

  const mediaMode = entry.cover
    ? `cover image (${entry.cover})`
    : detectYoutubeId(sourceUrlObj)
      ? 'auto YouTube thumbnail'
      : entry.diagram
        ? `data-driven diagram (${entry.diagram.type})`
        : entry.visualType
          ? `optional SVG (${entry.visualType})`
          : 'clean text-only study card (no SVG needed)';

  if (opts.dryRun) {
    console.log('[dry-run] Would append the following lesson to src/content/curated.json:\n');
    console.log(JSON.stringify(entry, null, 2));
    console.log(`\nDetected media mode: ${mediaMode}`);
    console.log('No files were modified.');
    return;
  }

  existing.push(entry);
  await writeFile(CURATED_JSON_PATH, `${JSON.stringify(existing, null, 2)}\n`, 'utf8');

  console.log(`Added "${entry.id}" to src/content/curated.json (track: ${track}, order: ${nextTrackOrder}).`);
  console.log(`Media mode: ${mediaMode}`);
  console.log('\nNext steps:');
  console.log('  1. Open src/content/curated.json and fill in real EN/ZH takeaways (and zh title/module if needed).');
  console.log('  2. Optional: drop a screenshot into public/img/curated/ and set "cover": "/img/curated/<file>".');
  console.log('  3. Run `npm run build` to validate the schema and preview your updated Notes curriculum.');
}

main().catch((err) => {
  console.error(`Unexpected error: ${err.message}`);
  process.exit(1);
});
