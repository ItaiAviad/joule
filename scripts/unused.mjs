// Lists exports that no other file uses: `node scripts/unused.mjs`
import { readFileSync, globSync } from 'node:fs';

const files = new Map(globSync('{src,tests}/**/*.{ts,tsx}').map((f) => [f, readFileSync(f, 'utf8')]));
for (const [file, text] of files) {
  if (!file.startsWith('src')) continue;
  for (const [, name] of text.matchAll(/^export (?:async )?(?:const|function|class|interface|type|let) (\w+)/gm)) {
    const word = new RegExp(`\\b${name}\\b`, 'g');
    const own = text.match(word).length;
    const others = [...files].filter(([f, t]) => f !== file && word.test(t) && ((word.lastIndex = 0), true));
    if (!others.length) console.log(`${file}: ${name}${own > 1 ? ' (only inside its file)' : ''}`);
    else if (others.every(([f]) => f.startsWith('tests'))) console.log(`${file}: ${name} (only in tests)`);
  }
}
