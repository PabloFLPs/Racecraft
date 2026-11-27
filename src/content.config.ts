// Datasets produced by the pipeline (npm run data), exposed as typed content collections.
// The schema checks the envelope (schema version + identity); the shape inside is guaranteed by the
// TypeScript types shared with the pipeline. A stale dataset fails the build with a clear message.

import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { TRACK_SCHEMA_VERSION, type TrackPage } from './application/build-track.ts';
import { RELIEF_SCHEMA_VERSION, type ReliefPage } from './application/build-relief-page.ts';
import { TRACK_DAY_SCHEMA_VERSION, type TrackDayPage } from './application/build-track-day.ts';
import { DEBRIEF_SCHEMA_VERSION, type Debrief } from './core/race/types.ts';

const hasVersion = (value: unknown, version: number): boolean =>
  typeof value === 'object' && value !== null && 'schemaVersion' in value && value.schemaVersion === version && 'meta' in value;

const stale = (kind: string, version: number): string =>
  `${kind} dataset is missing or from another schema version (expected ${version}). Run "npm run data" to regenerate data/.`;

const races = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './data/races' }),
  schema: z.custom<Debrief>((value) => hasVersion(value, DEBRIEF_SCHEMA_VERSION), { message: stale('Race', DEBRIEF_SCHEMA_VERSION) }),
});

const tracks = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './data/tracks' }),
  schema: z.custom<TrackPage>((value) => hasVersion(value, TRACK_SCHEMA_VERSION), { message: stale('Track', TRACK_SCHEMA_VERSION) }),
});

// Experiments (ADR 0016, 0017): written by `npm run data` (Stock Car timing). id: "<year>/<round>/<race>".
const stockCar = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './data/experiments/stock-car' }),
  schema: z.custom<Debrief>((value) => hasVersion(value, DEBRIEF_SCHEMA_VERSION), { message: stale('Stock Car', DEBRIEF_SCHEMA_VERSION) }),
});

const relief = defineCollection({
  loader: glob({ pattern: '*.json', base: './data/experiments/relief' }),
  schema: z.custom<ReliefPage>((value) => hasVersion(value, RELIEF_SCHEMA_VERSION), { message: stale('Relief', RELIEF_SCHEMA_VERSION) }),
});

const notSoStock = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './data/experiments/not-so-stock' }),
  schema: z.custom<TrackDayPage>((value) => hasVersion(value, TRACK_DAY_SCHEMA_VERSION), { message: stale('Not So Stock', TRACK_DAY_SCHEMA_VERSION) }),
});

const lessons = defineCollection({
  loader: glob({ pattern: '**/*.mdx', base: './src/content/lessons' }),
  schema: z.object({
    order: z.number().int().positive(),
    title: z.string(),
    widget: z.enum(['slope', 'vertical', 'downforce']),
  }),
});

export const collections = { races, tracks, stockCar, relief, notSoStock, lessons };
