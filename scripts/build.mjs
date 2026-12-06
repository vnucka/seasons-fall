// Собирает dist/: глобальную сборку для <script> (IIFE, глобал SeasonsFall) и CommonJS-сборку для require().
// В начало обеих ставится баннер с версией и копирайтом - его сохраняют сборщики и минификаторы потребителя.
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';

const pkg       = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const copyright = /Copyright \(c\) (\d{4}) (.+)/.exec(readFileSync(new URL('../LICENSE', import.meta.url), 'utf8'));

if (null === copyright) {
	throw new Error('В LICENSE нет строки Copyright (c) - баннер не собрать');
}

const banner = `/*! ${pkg.name} v${pkg.version} - ${pkg.license} License - Copyright (c) ${copyright[1]} ${copyright[2].trim()} - ${pkg.homepage.replace(/#readme$/, '')} */`;
const common = {
	entryPoints: ['src/index.js'],
	bundle:      true,
	target:      'es2018',
	charset:     'utf8',
	banner:      {js: banner},
};

await build({...common, format: 'iife', globalName: 'SeasonsFall', outfile: 'dist/seasons-fall.global.js'});
await build({...common, format: 'cjs', outfile: 'dist/seasons-fall.cjs'});
