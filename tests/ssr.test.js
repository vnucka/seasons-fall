// @vitest-environment node
import {createRequire} from 'node:module';
import {describe, expect, test, vi} from 'vitest';
import {createFall, createFluffFall, createLeavesFall, createRandomWind, createSakuraFall, createSnowFall, createSpriteFallKind, createTimedFall, fluffFallKind, getFluffShape, leavesFallKind, MAX_COUNT, sakuraFallKind, skipUndefinedParams, snowFallKind} from '../src/index.js';
import {createFluffSprites} from '../src/fluff.js';
import {createLeafCarpet} from '../src/leafCarpet.js';
import {createSnowSurface} from '../src/snowSurface.js';

const require = createRequire(import.meta.url);

describe('In an environment without a document (server, SSR)', () => {
	test('The package root exports the factories and kinds', () => {
		expect(typeof createFall).toBe('function');
		expect(typeof createSnowFall).toBe('function');
		expect(typeof createLeavesFall).toBe('function');
		expect(typeof createFluffFall).toBe('function');
		expect(typeof createSakuraFall).toBe('function');
		expect(typeof createSpriteFallKind).toBe('function');
		expect(typeof createSnowSurface).toBe('function');
		expect(typeof createLeafCarpet).toBe('function');
		expect(typeof createTimedFall).toBe('function');
		expect(typeof createRandomWind).toBe('function');
		expect(typeof skipUndefinedParams).toBe('function');
		expect(MAX_COUNT).toBe(2000);
		expect(snowFallKind.id).toBe('snow');
		expect(leavesFallKind.id).toBe('leaves');
		expect(fluffFallKind.id).toBe('fluff');
		expect(sakuraFallKind.id).toBe('sakura');
	});

	test('Calling start() is safe: the layer is simply not created', () => {
		const snow   = createSnowFall({count: 10, settle: true});
		const leaves = createLeavesFall({count: 10, settle: true});
		const fluff  = createFluffFall({count: 10, settle: true});
		const sakura = createSakuraFall({count: 10, settle: true});

		snow.start();
		leaves.start();
		fluff.start();
		sakura.start();

		expect(snow.isActive()).toBe(false);
		expect(leaves.isActive()).toBe(false);
		expect(fluff.isActive()).toBe(false);
		expect(sakura.isActive()).toBe(false);

		expect(() => {
			snow.update({wind: 5});
			snow.finish();
			snow.pause();
			snow.resume();
			snow.stop();
			leaves.stop();
			fluff.stop();
			sakura.stop();
		}).not.toThrow();
	});

	test('The snow cover and the leaf carpet do not touch the document', () => {
		const surface = createSnowSurface(100);
		const carpet  = createLeafCarpet(100);

		surface.deposit(50, 2);
		carpet.deposit(50, {radius: 3, size: 6, opacity: 1, colorIndex: 0});

		expect(surface.isEmpty()).toBe(false);
		expect(carpet.isEmpty()).toBe(false);
	});

	test('The fluff picture needs a canvas: no sprites are created on the server, but the shape is described', () => {
		expect(createFluffSprites('#ffffff', 20)).toEqual([]);

		const tuft = getFluffShape('tuft');

		// Путь из 60 волосков: только команды M, Q, Z и числа
		expect(tuft.path).toMatch(/^M[-\d. QMZ]+$/);
		expect(tuft.seed).not.toBe(null);
	});

	test('The timed mode does not schedule anything on its own', () => {
		const calls = [];

		const timed = createTimedFall({
			start:  () => calls.push('start'),
			finish: () => calls.push('finish'),
		});

		expect(timed.isRunning()).toBe(false);
		expect(calls).toEqual([]);
	});

	test('The timed mode arms no timer without a document: nothing keeps the server process alive or fires later', () => {
		const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');
		const source        = {start: vi.fn(), finish: vi.fn()};
		const timed         = createTimedFall(source);

		timed.start(1);
		timed.start(5);

		expect(source.start).toHaveBeenCalledTimes(2);
		expect(setTimeoutSpy).not.toHaveBeenCalled();
		expect(timed.isRunning()).toBe(false);

		expect(() => {
			timed.cancel();
		}).not.toThrow();

		setTimeoutSpy.mockRestore();
	});

	test('The CommonJS build dist/seasons-fall.cjs loads through require() and is just as safe without a document', () => {
		const cjs = require('../dist/seasons-fall.cjs');

		expect(typeof cjs.createSnowFall).toBe('function');
		expect(typeof cjs.createTimedFall).toBe('function');
		expect(typeof cjs.skipUndefinedParams).toBe('function');
		expect(cjs.snowFallKind.id).toBe('snow');

		expect(() => {
			cjs.createSnowFall({count: 10}).start();
		}).not.toThrow();
	});
});
