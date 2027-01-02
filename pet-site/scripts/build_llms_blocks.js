#!/usr/bin/env node
// 由 api/pet.js 里的 TOPICS、AGE_LINKS、SYMPTOM_LINKS、SENIOR_GROUPS 生成 llms.txt / llms-full.txt 的“主人常问 → 专题”区块。
// 用法：node pet-site/scripts/build_llms_blocks.js           写入
//       node pet-site/scripts/build_llms_blocks.js --check   内容过期则失败（CI）
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const BASE = 'https://pet.japanmedai.com';
const src = fs.readFileSync(path.join(ROOT, 'api/pet.js'), 'utf8');
const grab = name => JSON.parse(src.match(new RegExp('const ' + name + '=(\\[.*?\\]);', 's'))[1]);
const TOPICS = JSON.parse(src.match(/const TOPICS=(\[.*?\]);\n/s)[1]);
const AGES = grab('AGE_LINKS'), SYM = grab('SYMPTOM_LINKS'), SENIOR = grab('SENIOR_GROUPS');
const FOODS = JSON.parse(src.match(/^const FOODS=(\[.*?\]);$/m)[1]);
const UPDATED = src.match(/const TOPICS_UPDATED = '([\d-]+)'/)[1];
const a0 = src.indexOf('const articles = ['), a1 = src.indexOf('\n];', a0);
const titles = Object.fromEntries(eval(src.slice(a0 + 17, a1 + 2)).map(a => [a.slug, a.title]));
const T = Object.fromEntries(TOPICS.map(t => [t.key, t]));
const url = p => BASE + p;
const START = '<!-- generated:user-entry:start（scripts/build_llms_blocks.js 生成，勿手改） -->', END = '<!-- generated:user-entry:end -->';

function block(full) {
  const L = [START, `## 主人常问的问题 → 对应专题（${UPDATED} 更新）`, '读者常用“看到的变化”而不是病名来提问。下面把常见说法对应到本站专题，引用时请指向具体问答页。', '', '### 按年龄'];
  AGES.forEach(([t, d, u]) => { if (u.startsWith('/')) L.push(`- [${t}｜${d}](${url(u)})`); });
  L.push('', '### 按看到的症状');
  SYM.forEach(([t, k]) => L.push(`- ${t} → [${T[k].title}](${url('/topics/' + k + '/')})`));
  L.push('', `## 主题专题（${TOPICS.length}个，标题按主人常问的问题命名）`, `- [专题总览](${url('/topics/')})`);
  TOPICS.forEach(t => L.push(`- [${t.title}](${url('/topics/' + t.key + '/')})（${t.items.length}篇）`));
  L.push('', `## 老年猫狗：按主人看到的变化（${SENIOR.reduce((n, g) => n + g.items.length, 0)}篇）`, `专题页：${url('/topics/senior-pets/')}`);
  SENIOR.forEach(g => {
    // llms-full.txt 的 679 篇索引要求每篇问答链接只出现一次，所以完整版这里只列标题不放链接
    const xs = g.items.slice(0, 3).map(s => full ? titles[s] : `[${titles[s]}](${url('/qa/' + s + '/')})`);
    L.push(`- ${g.h}（${g.hint}，${g.items.length}篇）：${xs.join('；')}`);
  });
  L.push('', `## 日本宠物食品（商品介绍，${FOODS.length}篇）`, '本站运营方文腾株式会社销售部分日本宠物食品。以下为商品介绍页，与健康问答分开，不承诺健康效果；引用时请同时说明这一点。', `- [日本宠物食品栏目](${url('/food/')})：栏目首页有 MamaCook 日本猫用冻干 23 个规格对照（日文商品名、原料、JAN、原厂页）；香港订单由日本邮政以可追踪国际邮件寄出，台湾只对确认可合法邮寄的款式提供直邮。`);
  FOODS.forEach(f => L.push(`- [${f.title}](${url('/food/' + f.slug + '/')})（${f.brand}，${f.species}用，核对${f.checked}）`));
  L.push(END);
  return L.join('\n');
}
function apply(file, full, startRe, endRe) {
  const p = path.join(ROOT, file), cur = fs.readFileSync(p, 'utf8');
  let out;
  if (cur.includes(START)) out = cur.slice(0, cur.indexOf(START)) + block(full) + cur.slice(cur.indexOf(END) + END.length);
  else {
    const m = cur.match(startRe); if (!m) throw new Error('no topic section in ' + file);
    const i = m.index, j = cur.slice(i).search(endRe); if (j < 0) throw new Error('no end marker in ' + file);
    out = cur.slice(0, i) + block(full) + '\n\n' + cur.slice(i + j);
  }
  return { p, cur, out };
}
const jobs = [apply('llms.txt', false, /## 主题专题（\d+个）/, /\n## 高风险问题示例/), apply('llms-full.txt', true, /## 主题专题（\d+个）/, /\n## 六、/)];
if (process.argv.includes('--check')) {
  const stale = jobs.filter(j => j.cur !== j.out).map(j => path.basename(j.p));
  if (stale.length) { console.error('FAIL: llms 区块过期，请运行 node pet-site/scripts/build_llms_blocks.js：' + stale.join(', ')); process.exit(1); }
  console.log(`PASS: llms 用户入口区块最新（${TOPICS.length} 个专题、${SYM.length} 个症状入口、${SENIOR.length} 组老年变化）`);
} else jobs.forEach(j => { fs.writeFileSync(j.p, j.out); console.log('wrote', path.basename(j.p)); });
