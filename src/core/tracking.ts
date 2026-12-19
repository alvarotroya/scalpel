// Tracking parameters: the query keys ad and analytics tools append to a link.
// "Strip tracking" deletes every one of them in a single edit.

import { deleteEntry, type EditResult, type UrlModel } from './url-model';

/** Exact keys, compared case-insensitively. `utm_*` is matched by prefix. */
export const TRACKING_PARAMS: ReadonlySet<string> = new Set([
  // Google Ads, Analytics and DoubleClick
  'gclid',
  'gclsrc',
  'gbraid',
  'wbraid',
  'dclid',
  '_ga',
  '_gl',
  // Meta
  'fbclid',
  // Microsoft Ads
  'msclkid',
  // Mailchimp
  'mc_cid',
  'mc_eid',
  // HubSpot
  '_hsenc',
  '_hsmi',
  // Marketo
  'mkt_tok',
  // Instagram, TikTok, Twitter/X, LinkedIn, Yandex
  'igshid',
  'ttclid',
  'twclid',
  'li_fat_id',
  'yclid',
  // Vero, Oracle Eloqua
  'vero_id',
  'vero_conv',
  'elqtrackid',
  'elqtrack',
]);

const TRACKING_PREFIXES = ['utm_'];

/** True when `key` (decoded) names a tracking parameter. */
export function isTrackingKey(key: string): boolean {
  const k = key.toLowerCase();
  return TRACKING_PARAMS.has(k) || TRACKING_PREFIXES.some((p) => k.startsWith(p));
}

/** Indexes of the query entries that are tracking parameters, in URL order. */
export function trackingIndexes(model: UrlModel): number[] {
  const out: number[] = [];
  model.entries.forEach((e, i) => {
    if (isTrackingKey(e.key)) out.push(i);
  });
  return out;
}

/**
 * Deletes every tracking parameter from the query; the rest of the URL keeps
 * its bytes. One edit, so the popup navigates once. Refused when there is
 * nothing to strip.
 */
export function stripTracking(model: UrlModel): EditResult & { removed?: number } {
  const indexes = trackingIndexes(model);
  if (indexes.length === 0) return { ok: false, error: 'No tracking parameters in this URL.' };
  // Last first, so the earlier indexes still point at their entries.
  for (const i of indexes.reverse()) {
    const result = deleteEntry(model, i);
    if (!result.ok) return result;
  }
  return { ok: true, removed: indexes.length };
}
