import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

// Serve the same web app from each portal on static hosts without SPA rewrites.
const root = process.argv[2] ?? 'dist';
const index = await readFile(join(root, 'index.html'), 'utf8');
for (const [path, title] of [['restaurant', 'Restaurant portal'], ['admin', 'Admin console']]) {
  await mkdir(join(root, path), { recursive: true });
  await writeFile(join(root, path, 'index.html'),
    index.replace(/<title>.*?<\/title>/, '<title>' + title + ' · Campus Food Buddy</title>'));
}
