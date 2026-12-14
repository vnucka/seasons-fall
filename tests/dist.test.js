import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {getCanvas, getLastContext, installBrowserMocks, isLoopRunning, runFrame} from './helpers.js';

/** Код глобальной сборки — тот же, что загрузил бы тег <script src="dist/seasons-fall.global.js"> (vitest запускается из корня пакета). */
const code = readFileSync(resolve(process.cwd(), 'dist/seasons-fall.global.js'), 'utf8');

/**
 * Выполнить глобальную сборку и вернуть её глобал SeasonsFall с фабриками ядра.
 * Сборка объявляет var SeasonsFall на верхнем уровне; в тесте выполняем её как тело функции и возвращаем результат —
 * так же, как тег <script> делает var глобалом.
 */
const loadGlobalBuild = () => {
	return new Function(`${code}\nreturn SeasonsFall;`)();
};

describe('dist/seasons-fall.global.js (script tag build)', () => {
	beforeEach(() => {
		vi.spyOn(Math, 'random').mockReturnValue(0.5);
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
		document.body.innerHTML = '';
	});

	test('Is a classic script declaring the global SeasonsFall', () => {
		expect(code).toMatch(/\bvar SeasonsFall\s*=\s*\(/);

		// Ни ESM-синтаксиса, ни import.meta: файл работает через обычный <script>
		expect(code).not.toMatch(/^\s*(import|export)\s/m);
		expect(code).not.toContain('import.meta');
	});

	test('Exposes the core factories and kinds on the global SeasonsFall', () => {
		const globalBuild = loadGlobalBuild();

		expect(typeof globalBuild.createFall).toBe('function');
		expect(typeof globalBuild.createSnowFall).toBe('function');
		expect(typeof globalBuild.createLeavesFall).toBe('function');
		expect(typeof globalBuild.createFluffFall).toBe('function');
		expect(typeof globalBuild.createSakuraFall).toBe('function');
		expect(typeof globalBuild.createSpriteFallKind).toBe('function');
		expect(typeof globalBuild.createTimedFall).toBe('function');
		expect(typeof globalBuild.createSnowSurface).toBe('function');
		expect(typeof globalBuild.createLeafCarpet).toBe('function');
		expect(typeof globalBuild.createShapeFallKind).toBe('function');
		expect(globalBuild.snowFallKind.id).toBe('snow');
		expect(globalBuild.leavesFallKind.id).toBe('leaves');
		expect(globalBuild.fluffFallKind.id).toBe('fluff');
		expect(globalBuild.sakuraFallKind.id).toBe('sakura');
		expect(globalBuild.LEAF_SHAPES).toEqual(['oval', 'maple', 'oak', 'birch']);
		expect(globalBuild.LEAF_COLORS).toHaveLength(6);
		expect(globalBuild.getLeafShapePath('maple')).toMatch(/^M0 -0\.5 C.+ Z$/);
		expect(globalBuild.FLUFF_SHAPES).toEqual(['tuft', 'curl']);
		expect(globalBuild.getFluffShape('curl').path).toMatch(/^M[-\d. QMZ]+$/);
		expect(globalBuild.SAKURA_SHAPES).toHaveLength(8);
		expect(globalBuild.SAKURA_COLORS).toHaveLength(4);
		expect(globalBuild.getSakuraShapePath('petal-1')).toMatch(/^M0 [-\d.]+ (?:C(?:[-\d.]+ ){6}){6}Z$/);
	});

	test('Runs the snowfall on the page', () => {
		installBrowserMocks();

		const {createSnowFall} = loadGlobalBuild();
		const snowfall          = createSnowFall({count: 3});

		snowfall.start();
		runFrame(16);

		expect(snowfall.isActive()).toBe(true);
		expect(getCanvas()).not.toBe(null);
		expect(isLoopRunning()).toBe(true);
		expect(getLastContext().arc).toHaveBeenCalledTimes(3);

		snowfall.stop();

		expect(getCanvas()).toBe(null);
	});

	test('Runs the leaf fall on the page', () => {
		installBrowserMocks();

		const {createLeavesFall} = loadGlobalBuild();
		const leaves              = createLeavesFall({count: 3, settle: true});

		leaves.start();
		runFrame(16);

		expect(leaves.isActive()).toBe(true);
		expect(getLastContext().translate).toHaveBeenCalledTimes(3);

		leaves.stop();

		expect(getCanvas()).toBe(null);
	});

	test('Runs the fluff on the page: the pictures are drawn, not circles', () => {
		installBrowserMocks();

		const {createFluffFall} = loadGlobalBuild();
		const fluff              = createFluffFall({count: 3, settle: true});

		fluff.start();
		runFrame(16);

		expect(fluff.isActive()).toBe(true);
		expect(getLastContext().translate).toHaveBeenCalledTimes(3);
		expect(getLastContext().drawImage).toHaveBeenCalledTimes(3);
		expect(getLastContext().arc).not.toHaveBeenCalled();

		fluff.stop();

		expect(getCanvas()).toBe(null);
	});

	test('Runs the sakura on the page: petals are drawn as filled outlines, not circles or pictures', () => {
		installBrowserMocks();

		const {createSakuraFall} = loadGlobalBuild();
		const sakura              = createSakuraFall({count: 3, settle: true});

		sakura.start();
		runFrame(16);

		expect(sakura.isActive()).toBe(true);
		expect(getLastContext().translate).toHaveBeenCalledTimes(3);
		expect(getLastContext().fill).toHaveBeenCalledTimes(3);
		expect(getLastContext().drawImage).not.toHaveBeenCalled();

		sakura.stop();

		expect(getCanvas()).toBe(null);
	});

	test('Finishes the snowfall by the timer', () => {
		vi.useFakeTimers();
		installBrowserMocks();

		const {createSnowFall, createTimedFall} = loadGlobalBuild();
		const timed                              = createTimedFall(createSnowFall({count: 3}));

		timed.start(2);
		runFrame(16);

		expect(timed.isRunning()).toBe(true);
		expect(getCanvas()).not.toBe(null);

		// Снежинки ещё не зашли на экран: по истечении времени слой снимается сразу
		vi.advanceTimersByTime(2000);

		expect(timed.isRunning()).toBe(false);
		expect(getCanvas()).toBe(null);
	});
});

describe('dist/seasons-fall.cjs (CommonJS build for require())', () => {
	/** Сборка для require(): её кладёт в node_modules установка пакета, а Jest и Node берут через поле main. */
	const cjsCode = readFileSync(resolve(process.cwd(), 'dist/seasons-fall.cjs'), 'utf8');

	beforeEach(() => {
		vi.spyOn(Math, 'random').mockReturnValue(0.5);
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
		document.body.innerHTML = '';
	});

	test('Is a CommonJS module: package type is module, so the extension must say .cjs', () => {
		expect(cjsCode).toMatch(/\bmodule\.exports\b/);
		expect(resolve(process.cwd(), 'dist/seasons-fall.cjs')).toMatch(/\.cjs$/);

		// Ни ESM-синтаксиса, ни import.meta: файл исполняется как CommonJS
		expect(cjsCode).not.toMatch(/^\s*(import|export)\s/m);
		expect(cjsCode).not.toContain('import.meta');
	});

	test('Loads through require() with the same named exports as the ESM root', () => {
		const cjs = createRequire(import.meta.url)('../dist/seasons-fall.cjs');

		expect(typeof cjs.createFall).toBe('function');
		expect(typeof cjs.createSnowFall).toBe('function');
		expect(typeof cjs.createLeavesFall).toBe('function');
		expect(typeof cjs.createFluffFall).toBe('function');
		expect(typeof cjs.createSakuraFall).toBe('function');
		expect(typeof cjs.createSpriteFallKind).toBe('function');
		expect(typeof cjs.createTimedFall).toBe('function');
		expect(typeof cjs.createRandomWind).toBe('function');
		expect(typeof cjs.skipUndefinedParams).toBe('function');
		expect(cjs.snowFallKind.id).toBe('snow');
		expect(cjs.sakuraFallKind.id).toBe('sakura');
		expect(cjs.LEAF_SHAPES).toEqual(['oval', 'maple', 'oak', 'birch']);
		expect(cjs.FLUFF_SHAPES).toEqual(['tuft', 'curl']);
		expect(cjs.SAKURA_SHAPES).toHaveLength(8);
	});

	test('Runs the snowfall on the page', () => {
		installBrowserMocks();

		const {createSnowFall} = createRequire(import.meta.url)('../dist/seasons-fall.cjs');
		const snowfall          = createSnowFall({count: 3, pixelRatio: 2, fps: 30});

		snowfall.start();
		runFrame(16);

		expect(snowfall.isActive()).toBe(true);
		expect(getCanvas()).not.toBe(null);
		expect(getLastContext().arc).toHaveBeenCalledTimes(3);

		snowfall.stop();

		expect(getCanvas()).toBe(null);
	});
});
