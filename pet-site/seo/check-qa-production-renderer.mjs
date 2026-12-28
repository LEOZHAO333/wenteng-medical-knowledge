#!/usr/bin/env node
/** Local renderer contract checks; NOT a live HTTP/SEO indexing or medical approval check.
 * Run: node pet-site/seo/check-qa-production-renderer.mjs
 * No dependencies, API keys, network calls, or production writes.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';

const dir=dirname(fileURLToPath(import.meta.url));
const require=createRequire(import.meta.url);
const modulePath=require.resolve('../api/pet.js');
const BASE='https://pet.japanmedai.com';
const isArticleUrl=url=>/^https:\/\/pet\.japanmedai\.com\/qa\/[a-z0-9-]+\/$/.test(url);
const isHantArticleUrl=url=>/^https:\/\/pet\.japanmedai\.com\/zh-hant\/qa\/[a-z0-9-]+\/$/.test(url);
const isEnArticleUrl=url=>/^https:\/\/pet\.japanmedai\.com\/en\/qa\/[a-z0-9-]+\/$/.test(url);
const errors=[];
let checks=0;
const check=(name,fn)=>{try{fn();checks++;}catch(e){errors.push(name+': '+e.message);}};
function handlerFor(env){
  process.env.VERCEL_ENV=env;
  delete require.cache[modulePath];
  return require(modulePath);
}
function render(handler,path){
  const response={headers:{},statusCode:200,body:null};
  const res={
    setHeader(key,value){response.headers[key.toLowerCase()]=value;return this;},
    status(code){response.statusCode=code;return this;},
    send(body){response.body=String(body);return this;}
  };
  handler({query:{path}},res);
  assert.notEqual(response.body,null,'handler did not send a response');
  return response;
}
function extractSitemap(xml){
  return [...xml.matchAll(/<url><loc>([^<]+)<\/loc><lastmod>([^<]+)<\/lastmod><\/url>/g)]
    .map(m=>({url:m[1],lastmod:m[2]}));
}
const prod=handlerFor('production');
const sitemap=render(prod,'sitemap.xml');
const links=extractSitemap(sitemap.body);
const byUrl=new Map(links.map(x=>[x.url,x.lastmod]));

check('production sitemap HTTP response and 1478 URL entries (714 简体 + 714 繁體 + 50 English pilot)',()=>{
  assert.equal(sitemap.statusCode,200);
  assert.match(sitemap.headers['content-type'],/application\/xml/);
  assert.equal(links.length,1478);
  assert.equal(byUrl.size,1478,'duplicate sitemap URL');
  assert.equal(links.filter(x=>x.url.startsWith(BASE+'/en/')).length,50);
  assert.equal(links.filter(x=>isEnArticleUrl(x.url)).length,47);
  assert.equal(links.filter(x=>isArticleUrl(x.url)).length,679);
  assert.equal(links.filter(x=>isHantArticleUrl(x.url)).length,679);
  assert.ok(links.every(x=>x.url.startsWith(BASE+'/')));
});
check('four updated directory lastmod, About unchanged',()=>{
  for(const p of ['', 'cat/', 'dog/'])assert.equal(byUrl.get(BASE+'/'+p),'2026-12-28',p);
  assert.equal(byUrl.get(BASE+'/qa/'),'2026-12-01','qa/');
  assert.equal(byUrl.get(BASE+'/about/'),'2026-10-17');
});
check('679 article URL records resolve to HTTP 200 and correct canonical',()=>{
  const qa=links.filter(x=>isArticleUrl(x.url));
  for(const {url} of qa){
    const slug=url.slice(BASE.length+1,-1);
    const page=render(prod,slug);
    assert.equal(page.statusCode,200,slug);
    assert.equal(page.headers['x-robots-tag'],'index, follow',slug);
    assert.ok(page.body.includes('<meta name="robots" content="index,follow">'),slug);
    assert.ok(page.body.includes('<link rel="canonical" href="'+url+'">'),slug);
    assert.ok(!page.body.includes('review_questions'),slug);
  }
});
const critical=[
  'cat-cloudy-eye',
  'dog-bloated-dry-heaving',
  'cat-licked-topical-parasite-product',
  'kitten-milk-aspiration',
  'cat-feeding-tube-home-care'
];
check('five S0 samples have Article/FAQ JSON-LD and emergency messaging',()=>{
  for(const slug of critical){
    const page=render(prod,'qa/'+slug);
    assert.equal(page.statusCode,200,slug);
    assert.match(page.body,/立即就医信号/,slug);
    const match=page.body.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(match,'JSON-LD missing '+slug);
    const json=JSON.parse(match[1]);
    const article=json['@graph'].find(x=>x['@type']==='Article');
    const faq=json['@graph'].find(x=>x['@type']==='FAQPage');
    assert.ok(article&&faq,slug);
    assert.equal(article.mainEntityOfPage,BASE+'/qa/'+slug+'/',slug);
    assert.equal(article.datePublished,'2026-10-30',slug);
    assert.ok(faq.mainEntity.length>=4,slug);
    assert.equal(byUrl.get(BASE+'/qa/'+slug+'/'),'2026-10-30',slug);
  }
});
check('robots and non-indexable pages',()=>{
  const robots=render(prod,'robots.txt');
  assert.equal(robots.statusCode,200);
  assert.ok(robots.body.includes('Sitemap: '+BASE+'/sitemap.xml'));
  const drug=render(prod,'new-drugs');
  assert.equal(drug.statusCode,200);
  assert.equal(drug.headers['x-robots-tag'],'noindex, follow');
  assert.ok(!byUrl.has(BASE+'/new-drugs/'));
  const unknown=render(prod,'qa/not-a-real-qa-slug');
  assert.equal(unknown.statusCode,404);
  assert.equal(unknown.headers['x-robots-tag'],'noindex, follow');
});
check('AI static index covers all 679 sitemap article URLs exactly once',()=>{
  const full=readFileSync(resolve(dir,'../llms-full.txt'),'utf8');
  const indexed=[...full.matchAll(/https:\/\/pet\.japanmedai\.com\/qa\/([a-z0-9-]+)\/\)/g)]
    .map(m=>BASE+'/qa/'+m[1]+'/');
  assert.equal(indexed.length,679);
  assert.equal(new Set(indexed).size,679);
  const sitemapQA=new Set(links.filter(x=>isArticleUrl(x.url)).map(x=>x.url));
  for(const url of indexed)assert.ok(sitemapQA.has(url),url);
});
check('繁體版 /zh-hant/ twins: every sitemap URL renders with zh-Hant canonical, reciprocal hreflang and prefixed links',()=>{
  const hantPath=require.resolve('../api/pet-hant.js');
  process.env.VERCEL_ENV='production';delete require.cache[hantPath];
  const hant=require(hantPath);
  const hantLinks=links.filter(x=>x.url.startsWith(BASE+'/zh-hant/'));
  assert.equal(hantLinks.length,714);
  for(const {url} of hantLinks){
    const rel=url.slice((BASE+'/zh-hant/').length).replace(/\/$/,'');
    const page=render(hant,rel);
    assert.equal(page.statusCode,200,url);
    assert.equal(page.headers['x-robots-tag'],'index, follow',url);
    assert.ok(page.body.includes('<html lang="zh-Hant">'),url);
    assert.ok(page.body.includes('<link rel="canonical" href="'+url+'">'),url);
    assert.ok(page.body.includes('<link rel="alternate" hreflang="zh-CN" href="'+BASE+'/'+(rel?rel+'/':'')+'">'),url);
    assert.ok(!/href="\/(?!pet\/|zh-hant\/)/.test(page.body),'unprefixed internal link '+url);
    const simp=render(prod,rel);
    assert.ok(simp.body.includes('<link rel="alternate" hreflang="zh-Hant" href="'+url+'">'),'simplified page lacks hreflang to '+url);
  }
  for(const p of ['sitemap.xml','robots.txt','llms.txt'])assert.equal(render(hant,p).statusCode,404,p);
  const sample=render(hant,'qa/cat-dandruff').body;
  assert.ok(sample.includes('本文經日本獸醫師審核')&&sample.includes('立即就醫訊號'),'Taiwan wording sample');
});
check('English pilot /en/: every sitemap URL renders 200 indexable with en canonical; Chinese twins carry reciprocal hreflang en',()=>{
  const enPath=require.resolve('../api/pet-en.js');
  process.env.VERCEL_ENV='production';delete require.cache[enPath];
  const en=require(enPath);
  const enLinks=links.filter(x=>x.url.startsWith(BASE+'/en/'));
  assert.equal(enLinks.length,50);
  const hant=require(require.resolve('../api/pet-hant.js'));
  for(const {url} of enLinks){
    const rel=url.slice((BASE+'/en/').length).replace(/\/$/,'');
    const page=render(en,rel);
    assert.equal(page.statusCode,200,url);
    assert.equal(page.headers['x-robots-tag'],'index, follow',url);
    assert.ok(page.body.startsWith('<!doctype html><html lang="en">'),url);
    assert.ok(page.body.includes('<link rel="canonical" href="'+url+'">'),url);
    for(const h of [prod,hant])assert.ok(render(h,rel).body.includes('<link rel="alternate" hreflang="en" href="'+url+'">'),'zh twin lacks hreflang en '+url);
  }
  assert.equal(render(en,'qa/not-a-real-qa-slug').statusCode,404);
});
check('preview pages noindex and preview sitemap empty',()=>{
  const preview=handlerFor('preview');
  const page=render(preview,'qa/cat-cloudy-eye');
  assert.equal(page.statusCode,200);
  assert.equal(page.headers['x-robots-tag'],'noindex, follow');
  const previewMap=render(preview,'sitemap.xml');
  assert.equal(extractSitemap(previewMap.body).length,0);
});
console.log(JSON.stringify({audit:'pet-local-renderer-SEO-contract',mode:'local-renderer-only-no-network',checks,expectedChecks:9,articleSitemapCount:links.filter(x=>isArticleUrl(x.url)).length,errors},null,2));
if(errors.length)process.exitCode=1;
