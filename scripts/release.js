#!/usr/bin/env node
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
console.log('[1/2] 正在编译本地 Tailwind CSS...');
execSync('npm run build:css', { cwd: root, stdio: 'inherit' });

const swPath = path.join(root, 'sw.js');
let sw = fs.readFileSync(swPath, 'utf8');
const stamp = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 12);
const nextCacheName = `uniquiz-pwa-v5-${stamp}`;
sw = sw.replace(/const CACHE_NAME = '[^']+';/, `const CACHE_NAME = '${nextCacheName}';`);
fs.writeFileSync(swPath, sw, 'utf8');
console.log(`[2/2] 已自动更新 sw.js 缓存版本 -> ${nextCacheName}`);
console.log('完成！现在可以直接在 GitHub Desktop 中提交并推送。');
