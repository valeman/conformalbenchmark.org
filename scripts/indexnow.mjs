#!/usr/bin/env node
// Notify IndexNow-participating search engines (Bing, Yandex, Seznam, Naver, Yep & Bing-backed AI search)
const KEY = '802b23e9bacb57348434b59071f5e09a73dfa4a9f416a2cabf0d8aba4b75d7e9';
const HOST = 'conformalbenchmark.org';
const KEY_LOCATION = `https://${HOST}/${KEY}.txt`;
const ENDPOINT = 'https://api.indexnow.org/indexnow';

const DEFAULT_URLS = [
  'https://conformalbenchmark.org/',
  'https://conformalbenchmark.org/methodology',
  'https://conformalbenchmark.org/metrics-guide',
  'https://conformalbenchmark.org/faq',
  'https://conformalbenchmark.org/llms.txt',
  'https://conformalbenchmark.org/llms-full.txt',
  'https://conformalbenchmark.org/paper/UCFB_v1_Preprint.pdf',
];

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const urls = args.filter((a) => a !== '--dry-run');
const urlList = urls.length ? urls : DEFAULT_URLS;

const payload = { host: HOST, key: KEY, keyLocation: KEY_LOCATION, urlList };
console.log(`IndexNow -> ${ENDPOINT} (${urlList.length} URLs)`);
if (dryRun) {
  console.log(JSON.stringify(payload, null, 2));
  process.exit(0);
}

const res = await fetch(ENDPOINT, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify(payload),
});
const body = await res.text();
console.log(`HTTP ${res.status}: ${body || 'Accepted'}`);
if (res.status !== 200 && res.status !== 202) process.exit(1);
