#!/usr/bin/env node
// English pilot renderer contract (Founder 2026-12-01, V1.0 50 pages).
// 1) Preview: all 50 pages render, noindex, en canonical, 4-way hreflang, valid JSON-LD.
// 2) Production while content/en/site.json published=false: every /en/ page 404 noindex, nothing English in sitemap or zh hreflang.
// 3) Production published=true: only articles with status=published + enReviewedAt are exposed.
// 4) Content gates: same content IDs and source URLs as the vet-reviewed Chinese originals, same FAQ count, emergency section, no doses/prices/promises.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BASE = 'https://pet.japanmedai.com';
const results = [];
const check = (name, fn) => { try { fn(); results.push({ name, ok: true }); } catch (e) { results.push({ name, ok: false, error: String(e.message || e) }); } };
const render = (h, path) => { const o = { headers: {}, statusCode: 200, body: '' }; const res = { setHeader(k, v) { o.headers[k.toLowerCase()] = v; return this; }, status(c) { o.statusCode = c; return this; }, send(b) { o.body = String(b); return this; } }; h({ query: { path } }, res); return o; };
const en = require('../api/pet-en.js');
const data = require('../content/en/articles.json');
const site = require('../content/en/site.json');
const zhSrc = require('fs').readFileSync(new URL('../api/pet.js', import.meta.url), 'utf8');
const zh = Object.fromEntries(zhSrc.split('\n').filter(l => l.startsWith('  {"slug"')).map(l => JSON.parse(l.trim().replace(/,$/, ''))).map(a => [a.slug, a]));
const core = ['', 'about', 'editorial-standards'];

check('content: 47 articles + 3 core pages, shared content IDs with reviewed Chinese originals', () => {
  assert.equal(data.length, 47);
  assert.equal(new Set(data.map(a => a.slug)).size, 47);
  for (const a of data) {
    const z = zh[a.slug]; assert.ok(z, 'no zh original ' + a.slug); assert.ok(z.reviewLabel, 'zh original not reviewed ' + a.slug);
    assert.deepEqual(new Set(a.refs.map(r => r.url)), new Set(z.refs.map(r => r.url)), 'refs differ ' + a.slug);
    assert.equal(a.faqs.length, z.faqs.length, 'faq count ' + a.slug);
    assert.ok(a.body.some(b => b.h === 'When to contact a vet right away'), 'emergency section ' + a.slug);
    assert.equal(a.pharmacist, z.reviewLabel.includes('药剂师'), 'pharmacist flag ' + a.slug);
    const text = [a.title, a.summary, a.answer, ...a.body.map(b => b.h + ' ' + b.t), ...a.faqs.map(f => f.q + ' ' + f.a)].join(' ');
    assert.ok(!/\b\d+(\.\d+)?\s*(mg|mL|ml|tablets?|pills?|capsules?|drops?)\b|per (kg|kilogram|pound)/i.test(text), 'dose ' + a.slug);
    assert.ok(!/\b(price[sd]?|buy now|order now|discount)\b|[$¥€]\s?\d/i.test(text), 'price ' + a.slug);
    assert.ok(!/\b(guarantee[sd]?|100%|miracle|cure rate)\b/i.test(text), 'promise ' + a.slug);
    if (a.status === 'published') assert.ok(a.enReviewedAt, 'published without enReviewedAt ' + a.slug);
  }
});

check('preview: all 50 pages render noindex with en canonical, 4-way hreflang and JSON-LD', () => {
  const h = en.create({ env: 'preview' });
  for (const p of core.concat(data.map(a => 'qa/' + a.slug))) {
    const o = render(h, p); const u = p ? `${BASE}/en/${p}/` : `${BASE}/en/`; const zu = p ? `${BASE}/${p}/` : `${BASE}/`;
    assert.equal(o.statusCode, 200, p);
    assert.equal(o.headers['x-robots-tag'], 'noindex, follow', p);
    assert.ok(o.body.startsWith('<!doctype html><html lang="en">'), p);
    assert.ok(o.body.includes(`<link rel="canonical" href="${u}">`), 'canonical ' + p);
    for (const [hl, href] of [['en', u], ['zh-CN', zu], ['zh-Hant', p ? `${BASE}/zh-hant/${p}/` : `${BASE}/zh-hant/`], ['x-default', zu]]) assert.ok(o.body.includes(`<link rel="alternate" hreflang="${hl}" href="${href}">`), hl + ' ' + p);
    const ld = o.body.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/); assert.ok(ld, 'jsonld ' + p); const j = JSON.parse(ld[1]);
    if (p.startsWith('qa/')) { const types = j['@graph'].map(x => x['@type']); assert.deepEqual(types, ['Article', 'FAQPage', 'BreadcrumbList'], p); assert.equal(j['@graph'][0].inLanguage, 'en'); }
    assert.ok(!/href="\/(?!en\/|pet\/)/.test(o.body), 'internal link outside /en/ ' + p);
  }
});

check('production, site unpublished: every /en/ page 404 noindex; no English in sitemap or Chinese hreflang', () => {
  if (site.published) return; // covered by the next check once released
  const h = en.create({ env: 'production', published: false });
  for (const p of core.concat(['qa/' + data[0].slug])) { const o = render(h, p); assert.equal(o.statusCode, 404, p); assert.equal(o.headers['x-robots-tag'], 'noindex, follow', p); }
  process.env.VERCEL_ENV = 'production'; delete require.cache[require.resolve('../api/pet.js')];
  const zhh = require('../api/pet.js');
  assert.ok(!render(zhh, 'sitemap.xml').body.includes('/en/'), 'sitemap has /en/');
  assert.ok(!render(zhh, 'qa/' + data[0].slug).body.includes('hreflang="en"'), 'zh page has hreflang en');
});

check('production, site published: only released articles exposed and indexable', () => {
  const h = en.create({ env: 'production', published: true });
  const released = data.filter(a => a.status === 'published' && a.enReviewedAt).map(a => 'qa/' + a.slug);
  assert.deepEqual(h.paths(), core.concat(released));
  for (const a of data) { const o = render(h, 'qa/' + a.slug); assert.equal(o.statusCode, released.includes('qa/' + a.slug) ? 200 : 404, a.slug); }
  const home = render(h, ''); assert.equal(home.statusCode, 200); assert.equal(home.headers['x-robots-tag'], 'index, follow');
});

const failed = results.filter(r => !r.ok);
console.log(JSON.stringify({ suite: 'pet English pilot renderer contract', passed: results.length - failed.length, failed: failed.length, errors: failed.map(f => `${f.name}: ${f.error}`) }, null, 2));
process.exit(failed.length ? 1 : 0);
