// 日宠通 English pilot (Founder 2026-12-01, V1.0: 50 pages, observe 30–60 days before expanding).
// Same content IDs (slugs) as the Chinese site; English text in content/en/articles.json, release switch in
// content/en/site.json. Nothing is public until site.published === true AND an article has status "published"
// with enReviewedAt set (after the English medical-consistency review). Preview deployments render drafts noindex.
const { CSS } = require('./pet.js');
const SITE = require('../content/en/site.json');
const DATA = require('../content/en/articles.json');

const BASE = 'https://pet.japanmedai.com';
const GROUPS = [
  ['common', 'Common dog and cat health questions', 'Vomiting, diarrhea, itchy skin, ears, eyes, teeth, urination, coughing and lumps: what to watch and when to see a vet.'],
  ['senior', 'Senior pets and chronic illness', 'Kidney disease, increased thirst, weight loss, cognitive changes and heart murmurs in older cats and dogs.'],
  ['medication', 'Medication safety', 'Human painkillers, missed doses, antibiotics, crushing pills, vomiting after a dose and keeping several pets’ medicines apart.'],
  ['emergency', 'Emergencies and poisoning', 'Chocolate, grapes, xylitol, lilies, swallowed objects and seizures: why to call a vet before trying anything at home.'],
  ['japan', 'Pet health care in Japan', 'Rabies registration, microchips, buying a puppy, ticks and SFTS, Japanese drug names, quarantine and sending records abroad.'],
];
const SPECIES = { cat: 'Cat', dog: 'Dog', both: 'Dogs & cats' };
const esc = (s = '') => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slugPath = p => String(p || '').replace(/^\/+|\/+$/g, '');

function create({ published = SITE.published, env = process.env.VERCEL_ENV } = {}) {
  const PROD = env === 'production';
  const live = a => a.status === 'published' && !!a.enReviewedAt;
  // In production only released pages exist; elsewhere (preview/local) all drafts render for review, noindex.
  const visible = PROD ? (published ? DATA.filter(live) : []) : DATA;
  const bySlug = Object.fromEntries(visible.map(a => [a.slug, a]));
  const indexable = path => PROD && published && (path === '' || path === 'about' || path === 'editorial-standards' || (path.startsWith('qa/') && !!bySlug[path.slice(3)] && live(bySlug[path.slice(3)])));
  const url = (p, pre = '/en') => (p ? `${BASE}${pre}/${p}/` : `${BASE}${pre}/`);

  function meta({ title, description, path, jsonld = '', type = 'website' }) {
    const p = slugPath(path), c = url(p);
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | Japan Pet Health Hub</title><meta name="description" content="${esc(description)}"><meta name="robots" content="${indexable(p) ? 'index,follow' : 'noindex,follow'}"><link rel="canonical" href="${c}"><link rel="alternate" hreflang="en" href="${c}"><link rel="alternate" hreflang="zh-CN" href="${url(p, '')}"><link rel="alternate" hreflang="zh-Hant" href="${url(p, '/zh-hant')}"><link rel="alternate" hreflang="x-default" href="${url(p, '')}"><meta property="og:locale" content="en_US"><meta property="og:type" content="${type}"><meta property="og:title" content="${esc(title)} | Japan Pet Health Hub"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${c}"><meta property="og:image" content="${BASE}/pet/assets/og-image.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="theme-color" content="#014C30"><link rel="icon" href="/pet/assets/favicon.svg" type="image/svg+xml"><link rel="icon" href="/pet/assets/favicon.ico" sizes="48x48"><link rel="apple-touch-icon" href="/pet/assets/apple-touch-icon.png">${jsonld ? `<script type="application/ld+json">${jsonld}</script>` : ''}${CSS}<style>.lang-note{font-size:14px;color:var(--muted,#5b6b63)}</style></head><body>`;
  }
  function header(path) {
    const p = slugPath(path);
    return `<div class="top"><div class="wrap nav"><a class="brand" href="/en/" aria-label="Japan Pet Health Hub home"><picture class="brandmark"><source media="(min-width:768px)" type="image/webp" srcset="/pet/assets/logo-header@2x.webp 2x, /pet/assets/logo-header@3x.webp 3x"><source type="image/webp" srcset="/pet/assets/logo-header-compact@2x.webp 2x, /pet/assets/logo-header-compact@3x.webp 3x"><img src="/pet/assets/logo-header-compact@2x.png" srcset="/pet/assets/logo-header-compact@2x.png 2x, /pet/assets/logo-header-compact@3x.png 3x" alt="Japan Pet Health Hub (日宠通)" width="88" height="36"></picture></a><div class="links"><a href="/en/">Home</a><a href="/en/#medication">Medication safety</a><a href="/en/#emergency">Emergencies</a><a href="/en/#japan">Pet care in Japan</a><a href="/en/about/">About</a><a href="${url(p, '')}" lang="zh-CN">简体中文</a><a href="${url(p, '/zh-hant')}" lang="zh-Hant">繁體中文</a></div></div></div>`;
  }
  function footer() {
    return `<footer class="footer branded"><div class="wrap footrow"><div><picture class="footermark"><source type="image/webp" srcset="/pet/assets/logo-footer-reverse-compact@2x.webp 2x, /pet/assets/logo-footer-reverse-compact@3x.webp 3x"><img src="/pet/assets/logo-footer-reverse-compact@2x.png" alt="Japan Pet Health Hub (日宠通)" width="88" height="36"></picture><small>© 2026 Japan Pet Health Hub (日宠通) · Operated by Bunto Co., Ltd., Tokyo</small></div><div>Educational information about dog and cat health. It does not replace an examination, diagnosis or treatment by a veterinarian. In an emergency, contact your nearest animal hospital.<br><a href="/en/editorial-standards/">Editorial and review standards</a></div></div></footer>`;
  }
  const layout = (content, o) => meta(o) + header(o.path) + content + footer() + '</body></html>';
  const card = a => `<a class="qa" href="/en/qa/${a.slug}/"><b>${esc(a.title)}</b><span>${esc(SPECIES[a.species])} · ${esc(a.topic)}　${esc(a.summary)}</span></a>`;
  const reviewLine = a => (a.enReviewedAt
    ? `Medically reviewed by a veterinarian in Japan${a.pharmacist ? '; medication sections reviewed by a pharmacist in Japan' : ''}. English edition checked against the reviewed original on ${esc(a.enReviewedAt)}.`
    : 'English draft: medical-consistency review of the English edition is pending.');

  function home() {
    const jsonld = JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebSite', name: 'Japan Pet Health Hub', alternateName: '日宠通', url: url(''), inLanguage: 'en', description: 'Vet-reviewed answers to everyday dog and cat health questions, from a pet health knowledge site based in Japan.', publisher: { '@type': 'Organization', name: 'Bunto Co., Ltd.', url: url('about') } });
    const sections = GROUPS.map(([k, t, d]) => { const list = visible.filter(a => a.group === k); return list.length ? `<section class="section" id="${k}"><div class="wrap"><div class="section-head"><div><h2>${esc(t)}</h2><p>${esc(d)}</p></div></div><div class="qa-list">${list.map(card).join('')}</div></div></section>` : ''; }).join('');
    return layout(`<main><section class="hero"><div class="wrap"><p class="hero-kicker">Dog and cat health · Veterinary knowledge from Japan</p><h1>Clear answers to everyday dog and cat health questions</h1><p>Practical, source-checked explanations of common symptoms, medication safety and emergencies, written for pet owners and reviewed by a veterinarian in Japan.</p><p class="trustline">Sources listed · Review dates shown · Not a substitute for a vet visit</p></div></section>${sections}<section class="section"><div class="wrap"><p class="lang-note">This English edition is a small selection of the Chinese knowledge base. <a href="${url('', '')}">Read all articles in Simplified Chinese</a> · <a href="${url('', '/zh-hant')}">Traditional Chinese</a></p></div></section></main>`, { title: 'Vet-reviewed dog and cat health answers', description: 'Clear, source-checked answers to common dog and cat health questions: symptoms, when to see a vet, medication safety, emergencies and pet care in Japan.', path: '', jsonld });
  }
  function about() {
    return layout(`<main class="article"><div class="crumb"><a href="/en/">Home</a> / About</div><h1>About Japan Pet Health Hub</h1><p class="dek">Japan Pet Health Hub (日宠通) is an independent dog and cat health knowledge site operated by Bunto Co., Ltd. in Tokyo. It does not sell pet medicines or offer online diagnosis or remote treatment.</p><h2>What we do</h2><p>We answer the questions dog and cat owners actually ask with clear, structured explanations and sources you can check. We also follow new veterinary medicines and developments in veterinary care in Japan.</p><h2>What we do not do</h2><p>We do not invent case stories, promise treatment results, present research as approved treatment, pose as veterinary specialists, or suggest that reading an article can replace an examination.</p><h2>Editorial priorities</h2><p>Accuracy first, then professional depth, then readability, then reach. For time-sensitive information such as new approvals in Japan, we check official Japanese sources first.</p><h2>About this English edition</h2><p>The English pages are a selection from our Chinese knowledge base, rewritten in natural English rather than translated word for word. Each English page keeps the same sources as the reviewed Chinese original and is checked against it for medical consistency before release. Bunto Co., Ltd. also sells some Japanese pet foods; those product pages appear only in the Chinese edition and are clearly labeled, and our health answers do not recommend products.</p><div class="note">Japan Pet Health Hub is currently a knowledge project. Any future expansion into actual veterinary services would depend on real capability and regulatory compliance.</div></main>`, { title: 'About', description: 'About Japan Pet Health Hub (日宠通): an independent dog and cat health knowledge site operated by Bunto Co., Ltd. in Tokyo, with editorial principles and limits.', path: 'about', jsonld: JSON.stringify({ '@context': 'https://schema.org', '@type': 'AboutPage', name: 'About Japan Pet Health Hub', url: url('about'), inLanguage: 'en', about: { '@type': 'Organization', name: 'Bunto Co., Ltd.', alternateName: '文腾株式会社', url: url('about'), logo: `${BASE}/pet/assets/icon-192.png`, address: { '@type': 'PostalAddress', addressLocality: 'Tokyo', addressCountry: 'JP' } } }) });
  }
  const EDITORIAL = [
    ['What we cover', 'Japan Pet Health Hub provides dog and cat owners with veterinary health information from Japan, help with tests and follow-up visits, information on veterinary drug regulation and home care. Accuracy comes before jargon, and medical safety comes before page views. Articles help owners tell apart situations to monitor, situations that need a vet appointment and situations that need an emergency clinic right away. They do not replace an in-person examination, diagnosis or prescription.'],
    ['Topics and structure', 'Each article answers one specific question owners really ask, such as a cat that suddenly stops eating or a dog with recurring ear infections. We give a direct answer first, then explain common causes and why simple explanations can be wrong, what can be safely recorded at home, when to see a vet, frequently asked questions and the specific sources used.'],
    ['Source priorities', 'For veterinary drug approvals and indications in Japan, we first check official material from the Ministry of Agriculture, Forestry and Fisheries and its National Veterinary Assay Laboratory (NVAL). For clinical facts we refer to university veterinary hospitals and traceable professional guidelines, and where needed to WSAVA, AAHA, ISFM, the Merck Veterinary Manual and university veterinary resources. A drug’s status abroad is never treated as Japanese approval, and advertising or social media posts are not treated as evidence.'],
    ['Review process', 'Editors submit the question, direct answer, original sources, emergency guidance and claims to be checked, and content is then reviewed according to its risk. A veterinarian in Japan reviews disease, testing and care boundaries; where veterinary drug approval, prescription safety or pharmaceutical judgment is involved, a pharmacist in Japan reviews the relevant parts. AI-assisted editing or checking never replaces genuine independent professional review.'],
    ['What the review label means', 'A label such as “Medically reviewed by a veterinarian in Japan” means that version received matching professional review; it does not mean the reviewer has examined every reader’s pet. Review dates reflect real records, not deployment dates. Reviewers are not named publicly without permission. For English pages, the veterinarian’s review applies to the Chinese original, and the English edition carries a separate date showing when it was checked against that reviewed original.'],
    ['Emergencies and red lines', 'For breathing difficulty, ongoing seizures, a cat that cannot urinate, severe bleeding, sudden collapse or suspected poisoning, articles tell readers to contact an emergency clinic promptly rather than try lengthy home experiments. We never encourage forcing a pet’s mouth open, pulling teeth, dangerous restraint, giving human medicines, changing doses or performing invasive procedures at home. Articles do not give drug doses.'],
    ['AI, privacy and case stories', 'AI is used only to organize public sources, assist with drafting and check for duplication; it does not diagnose, prescribe or sign off on behalf of a veterinarian. We do not present unauthorized cases as real customer stories.'],
    ['Corrections', 'Veterinary drug regulation, guidelines and evidence change over time. If you find an error, tell us the article title, the passage and your evidence; we will check the sources and keep a revision record. Errors about approval status, dangerous medication advice or misleading emergency guidance are corrected first and then re-reviewed according to risk. A “checked on” date shows when information was verified; it does not guarantee that rules have not changed since.'],
  ];
  function editorial() {
    return layout(`<main class="article"><div class="crumb"><a href="/en/">Home</a> / Editorial standards</div><h1>Editorial and medical review standards</h1>${EDITORIAL.map(([h, t]) => `<h2>${esc(h)}</h2><p>${esc(t)}</p>`).join('')}<div class="refs"><h2>Official Japanese source</h2><ul><li><a href="https://www.maff.go.jp/nval/syonin_sinsa/" rel="noopener">National Veterinary Assay Laboratory (NVAL): veterinary drug approval and review (Japanese)</a></li></ul></div></main>`, { title: 'Editorial and review standards', description: 'How Japan Pet Health Hub chooses topics, ranks sources, works with a veterinarian and a pharmacist in Japan, labels reviews, handles emergencies and corrects errors.', path: 'editorial-standards', jsonld: JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebPage', name: 'Editorial and medical review standards', url: url('editorial-standards'), inLanguage: 'en', isPartOf: { '@type': 'WebSite', name: 'Japan Pet Health Hub', url: url('') } }) });
  }
  function article(a) {
    const related = visible.filter(x => x.slug !== a.slug && (x.group === a.group || x.species === a.species)).sort((x, y) => (y.group === a.group) - (x.group === a.group)).slice(0, 4);
    const cat = GROUPS.find(g => g[0] === a.group);
    const graph = [
      { '@type': 'Article', headline: a.title, description: a.summary, ...(a.published ? { datePublished: a.published } : {}), inLanguage: 'en', mainEntityOfPage: url(`qa/${a.slug}`), author: { '@type': 'Organization', name: 'Japan Pet Health Hub editorial team' }, publisher: { '@type': 'Organization', name: 'Bunto Co., Ltd.', logo: `${BASE}/pet/assets/icon-192.png` }, isPartOf: { '@type': 'WebSite', name: 'Japan Pet Health Hub', url: url('') }, translationOfWork: { '@type': 'Article', url: url(`qa/${a.slug}`, '') } },
      { '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', name: a.title, acceptedAnswer: { '@type': 'Answer', text: a.answer } }].concat(a.faqs.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } }))) },
      { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: url('') }, { '@type': 'ListItem', position: 2, name: cat[1], item: `${url('')}#${cat[0]}` }, { '@type': 'ListItem', position: 3, name: a.title, item: url(`qa/${a.slug}`) }] },
    ];
    return layout(`<main class="article"><div class="crumb"><a href="/en/">Home</a> / <a href="/en/#${cat[0]}">${esc(cat[1])}</a></div><span class="badge">${esc(SPECIES[a.species])}</span><span class="badge">${esc(a.topic)}</span><h1>${esc(a.title)}</h1><p class="crumb">By the Japan Pet Health Hub editorial team · <a href="/en/editorial-standards/">${reviewLine(a)}</a></p>${a.summary !== a.answer ? `<p class="dek">${esc(a.summary)}</p>` : ''}<div class="direct"><b>Short answer</b><br>${esc(a.answer)}</div>${a.body.map(b => `<h2>${esc(b.h)}</h2><p>${esc(b.t)}</p>`).join('')}<h2>Frequently asked questions</h2>${a.faqs.map(f => `<p><b>${esc(f.q)}</b><br>${esc(f.a)}</p>`).join('')}<div class="refs"><h2>Sources</h2><ul>${a.refs.map(r => `<li><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.name)}</a></li>`).join('')}</ul><p class="crumb">These are public professional sources; decisions for an individual pet rest with the treating veterinarian.</p></div><div class="note">Whether a medicine is suitable, and the treatment plan, must be decided by a veterinarian who knows your pet; this article does not give doses. This article is for education and does not replace veterinary diagnosis or treatment.</div><p class="lang-note">Also available in <a href="${url(`qa/${a.slug}`, '')}" lang="zh-CN">简体中文</a> · <a href="${url(`qa/${a.slug}`, '/zh-hant')}" lang="zh-Hant">繁體中文</a></p>${related.length ? `<div class="related"><h2>Related questions</h2>${related.map(x => `<a href="/en/qa/${x.slug}/">→ ${esc(x.title)}</a>`).join('')}</div>` : ''}</main>`, { title: a.title, description: a.summary, path: `qa/${a.slug}`, jsonld: JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }), type: 'article' });
  }
  function notFound(path) {
    return layout(`<main class="article"><h1>Page not found</h1><p class="dek">This English page does not exist or is not published yet.</p><a class="btn" style="display:inline-block;padding:12px 18px" href="${url('', '')}">Go to the Chinese edition</a></main>`, { title: 'Page not found', description: 'Page not found.', path });
  }

  const handler = (req, res) => {
    const path = slugPath((req.query.path || '').toString());
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('X-Robots-Tag', indexable(path) ? 'index, follow' : 'noindex, follow');
    const siteOpen = !PROD || published;
    if (siteOpen && path === '') return res.status(200).send(home());
    if (siteOpen && path === 'about') return res.status(200).send(about());
    if (siteOpen && path === 'editorial-standards') return res.status(200).send(editorial());
    const m = path.match(/^qa\/([a-z0-9-]+)$/);
    if (siteOpen && m && bySlug[m[1]]) return res.status(200).send(article(bySlug[m[1]]));
    res.setHeader('X-Robots-Tag', 'noindex, follow');
    return res.status(404).send(notFound(path));
  };
  handler.paths = () => (PROD && published ? ['', 'about', 'editorial-standards'].concat(visible.map(a => `qa/${a.slug}`)) : []);
  return handler;
}

module.exports = create();
module.exports.create = create;
