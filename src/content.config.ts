import { defineCollection, z } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { CURATED_TOPICS } from './lib/curated';

const notes = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/notes' }),
  schema: z.object({
    title: z.string(),
    category: z.enum(['dsa', 'troubleshooting', 'patterns']),
    summary: z.string(),
    date: z.coerce.date(),
    tags: z.array(z.string()).default([]),
    lang: z.enum(['zh', 'en']).default('zh'),
  }),
});

const bilingualTextSchema = z.object({
  en: z.string().min(1),
  zh: z.string().min(1),
});

const flowSchema = z.object({
  type: z.literal('flow'),
  steps: z
    .array(
      z.object({
        label: z.string().min(1),
        sub: z.string().min(1).optional(),
        highlight: z.boolean().optional(),
      }),
    )
    .min(2)
    .max(5),
  note: bilingualTextSchema.optional(),
});

const compareSideSchema = z.object({
  title: bilingualTextSchema,
  points: z.object({
    en: z.array(z.string().min(1)).min(1).max(3),
    zh: z.array(z.string().min(1)).min(1).max(3),
  }),
  accent: z.boolean().optional(),
});

const compareSchema = z.object({
  type: z.literal('compare'),
  left: compareSideSchema,
  right: compareSideSchema,
});

const metricsSchema = z.object({
  type: z.literal('metrics'),
  items: z
    .array(
      z.object({
        label: bilingualTextSchema,
        value: z.string().min(1),
        accent: z.boolean().optional(),
      }),
    )
    .min(2)
    .max(4),
  note: bilingualTextSchema.optional(),
});

const curatedDiagramSchema = z.discriminatedUnion('type', [
  flowSchema,
  compareSchema,
  metricsSchema,
]);

const curated = defineCollection({
  loader: file('src/content/curated.json'),
  schema: z.object({
    id: z.string(),
    title: z.object({ en: z.string(), zh: z.string() }),
    topic: z.enum(CURATED_TOPICS),
    module: z.object({ en: z.string(), zh: z.string() }),
    level: z.enum(['fundamentals', 'intermediate', 'advanced']).default('intermediate'),
    order: z.number().int().min(1).default(99),
    format: z.enum(['reel', 'carousel', 'video', 'article']),
    creator: z.string(),
    creatorUrl: z.string().url().optional(),
    platform: z.enum(['instagram', 'youtube', 'web']),
    sourceUrl: z.string().url(),
    allowEmbedPreview: z.boolean().default(true),
    cover: z.string().min(1).optional(),
    diagram: curatedDiagramSchema.optional(),
    visualType: z.enum(['ring', 'window', 'queue', 'cache', 'tree', 'pipeline']).optional(),
    takeaways: z.object({
      en: z.array(z.string()).min(1),
      zh: z.array(z.string()).min(1),
    }),
    tags: z.array(z.string()).default([]),
    savedAt: z.coerce.date(),
    featured: z.boolean().default(false),
  }),
});

export const collections = { notes, curated };
