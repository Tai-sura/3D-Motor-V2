#!/usr/bin/env node
// Content, HKDSE terminology, and Rule 31 IP/Code Protection regression check.
// Usage: node scripts/verify_content_regression.mjs [file1 file2 ...]
// If no files are passed, scans index.html (if present) and all .js/.mjs files under src/.
import fs from 'node:fs';
import path from 'node:path';

const BANNED_STRINGS = [
  // Historical HKDSE terminology & dev-tag leaks
  '蹬骨',
  '顎帆張肌',
  'less hair cells',
  '[WEAK]',
  '豆包',
  'r² ≤ 0：呢個方程冇圓',
  'JSON.parse(q.get(',
  // Rule 31 — Public Share/Embed UI & Code/IP Protection
  'btn-share',
  'share-modal',
  'copy-embed',
  'iframe-copy',
  'tai-sura',
  'github.io',
  'github.com',
  'squarespace',
  // Track-4 Cantonese TTS phonetic hack leaks (must never appear in UI/subtitles)
  '眾服',
  '誰值',
  '嘅源',
  // Unified HKDSE terminology guards
  '弗萊明',
  '穩態',
  '穩定態',
];

function collectDefaultFiles() {
  const files = [];
  if (fs.existsSync('index.html')) {
    files.push('index.html');
  }
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (/\.(js|mjs|html|css)$/i.test(entry.name)) {
        files.push(full);
      }
    }
  };
  walk('src');
  return files;
}

const args = process.argv.slice(2);
const targetFiles = args.length > 0 ? args : collectDefaultFiles();

let failures = 0;
for (const file of targetFiles) {
  const full = path.resolve(file);
  if (!fs.existsSync(full)) {
    console.error(`FAIL [${file}]: file not found`);
    failures++;
    continue;
  }
  const text = fs.readFileSync(full, 'utf8');
  const lower = text.toLowerCase();
  for (const banned of BANNED_STRINGS) {
    if (lower.includes(banned.toLowerCase())) {
      console.error(`FAIL [${file}]: found banned pattern "${banned}"`);
      failures++;
    }
  }
}

const ok = failures === 0;
console.log(JSON.stringify({ ok, filesChecked: targetFiles.length, failures }));
process.exit(ok ? 0 : 1);
