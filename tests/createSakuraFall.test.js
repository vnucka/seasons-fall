import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {createSakuraFall, SAKURA_COLORS as exportedSakuraColors, sakuraFallKind} from '../src/sakuraFall.js';
import {SAKURA_COLORS, SAKURA_DEFAULTS, SAKURA_SHAPE_TRACERS} from '../src/sakura.js';
import {moveShapeParticle} from '../src/shape.js';
import {resolveCount} from '../src/particle.js';
import {createContext, getCanvas, getLastContext, installBrowserMocks, isLoopRunning, runFrame, runFrames} from './helpers.js';

/** Длительность кадра в тестах, мс: равна пределу контроллера, поэтому лепестки летят с полной скоростью. */
const FRAME_MS = 50;

/** Время первого кадра, мс: в нём контроллер только запоминает время, движения нет. */
const FIRST_FRAME_MS = 16;

/** Лепестки для проверок жизненного цикла: длина 6 px и скорость 100 px/с — ровно 5 px за кадр по экрану 720 px. */
const SLOW_PETALS = {count: 2, minSize: 6, maxSize: 6, minSpeed: 100, maxSpeed: 100};

/** Кадров до момента, когда лепестки SLOW_PETALS на экране (успели залететь сверху), но ни один не улетел за низ. */
const ON_SCREEN_FRAMES = 145;

/** Кадров после finish(), за которые лепестки SLOW_PETALS улетают за нижний край. */
const GONE_FRAMES = 72;

/** Кадров, за которые лепестки SLOW_PETALS залетают на экран, долетают до низа и оседают на ковре. */
const LANDING_FRAMES = 220;

/** Розовая палитра для проверок цвета. */
const PALETTE = SAKURA_COLORS;

/** Часы теста: первый кадр в FIRST_FRAME_MS, каждый следующий — через FRAME_MS. */
const createClock = () => {
	/** Время последнего кадра, мс; 0 — кадра ещё не было. */
	let now = 0;

	/** Прогнать один кадр. */
	const tick = () => {
		now = (0 === now ? FIRST_FRAME_MS : (now + FRAME_MS));

		runFrame(now);
	};

	return {
		tick,
		/** Прогнать count кадров. */
		ticks: (count) => {
			for (let frame = 0; frame < count; frame++) {
				tick();
			}
		},
	};
};

/** Вертикальные координаты лепестков в последнем кадре. */
const getLastFrameY = (context) => {
	return context.translate.mock.calls.slice(-2).map(([, y]) => y);
};

describe('sakuraFallKind', () => {
	test('Is the sakura kind built on the shape kind: the flat silhouette core with the petal silhouettes', () => {
		expect(sakuraFallKind.id).toBe('sakura');
		expect(sakuraFallKind.defaults).toBe(SAKURA_DEFAULTS);
		expect(sakuraFallKind.moveParticle).toBe(moveShapeParticle);
		expect(typeof sakuraFallKind.createParticle).toBe('function');
		expect(typeof sakuraFallKind.renderParticles).toBe('function');
		// Оседает ковром из лепестков, как листья
		expect(typeof sakuraFallKind.createSurface).toBe('function');
	});

	test('Re-exports the pink palette for the user', () => {
		expect(exportedSakuraColors).toBe(SAKURA_COLORS);
	});

	describe('density', () => {
		test('Auto count is clamped to minimum on small screens', () => {
			// 320 × 200 / 22 000 ≈ 3 — меньше минимума
			expect(resolveCount(undefined, 320, 200, sakuraFallKind.density)).toBe(15);
		});

		test('Auto count is clamped to maximum on huge screens', () => {
			// 7680 × 4320 / 22 000 ≈ 1509 — больше максимума
			expect(resolveCount(undefined, 7680, 4320, sakuraFallKind.density)).toBe(100);
		});

		test('Auto count scales with area between the limits', () => {
			// 1280 × 720 / 22 000 ≈ 42, 1920 × 1080 / 22 000 ≈ 94
			expect(resolveCount(undefined, 1280, 720, sakuraFallKind.density)).toBe(42);
			expect(resolveCount(undefined, 1920, 1080, sakuraFallKind.density)).toBe(94);
		});

		test('Petals are denser than leaves: a petal is smaller than a leaf', () => {
			// Между листьями (30 000) и пухом (20 000)
			expect(sakuraFallKind.density.particleArea).toBeGreaterThan(20000);
			expect(sakuraFallKind.density.particleArea).toBeLessThan(30000);
		});
	});

	describe('renderParticles', () => {
		test('Draws every petal as a filled outline in its palette color, without strokes and pictures', () => {
			const context = createContext();
			const petals  = [
				{x: 10, y: 20, size: 12, rotation: 0.3, flip: 1, opacity: 0.9, colorIndex: 3, shape: 'petal-1'},
				{x: 30, y: 40, size: 20, rotation: 1.3, flip: -1, opacity: 1, colorIndex: 0, shape: 'petal-5'},
			];

			sakuraFallKind.renderParticles(context, petals, PALETTE);

			expect(context.translate).toHaveBeenCalledTimes(2);
			expect(context.translate).toHaveBeenNthCalledWith(1, 10, 20);
			expect(context.translate).toHaveBeenNthCalledWith(2, 30, 40);
			expect(context.rotate).toHaveBeenNthCalledWith(1, 0.3);
			expect(context.rotate).toHaveBeenNthCalledWith(2, 1.3);
			// Масштаб лепестка 0.85: рисуется длиной size × 0.85
			expect(context.scale).toHaveBeenNthCalledWith(1, expect.closeTo((12 * 0.85), 10), expect.closeTo((12 * 0.85), 10));
			expect(context.scale).toHaveBeenNthCalledWith(2, expect.closeTo((-20 * 0.85), 10), expect.closeTo((20 * 0.85), 10));
			// Каждый лепесток — залитый контур без прожилков и без картинок
			expect(context.fill).toHaveBeenCalledTimes(2);
			expect(context.stroke).not.toHaveBeenCalled();
			expect(context.drawImage).not.toHaveBeenCalled();
			// Цвет последнего нарисованного лепестка
			expect(context.fillStyle).toBe(PALETTE[0]);
			expect(context.globalAlpha).toBe(1);
		});

		test('Wraps the color index around the palette', () => {
			const context = createContext();

			sakuraFallKind.renderParticles(context, [{x: 10, y: 20, size: 12, rotation: 0, flip: 1, opacity: 1, colorIndex: 6, shape: 'petal-2'}], PALETTE);

			expect(context.fillStyle).toBe(PALETTE[2]);
		});
	});
});

describe('sakura layer', () => {
	beforeEach(() => {
		installBrowserMocks();

		// Лепестки рождаются на середине пути над экраном и за кадр летят ровно на 5 px — положение известно на любом кадре
		vi.spyOn(Math, 'random').mockReturnValue(0.5);
	});

	afterEach(() => {
		vi.restoreAllMocks();
		document.body.innerHTML = '';
	});

	test('Is inactive until started', () => {
		const sakura = createSakuraFall({count: 2});

		expect(sakura.isActive()).toBe(false);
		expect(getCanvas()).toBe(null);
	});

	test('Draws every petal as a filled outline: paths, no strokes and no pictures', () => {
		createSakuraFall({count: 5}).start();

		const context = getLastContext();

		runFrame(FIRST_FRAME_MS);

		expect(context.clearRect).toHaveBeenCalledWith(0, 0, 1280, 720);
		expect(context.translate).toHaveBeenCalledTimes(5);
		expect(context.fill).toHaveBeenCalledTimes(5);
		expect(context.stroke).not.toHaveBeenCalled();
		expect(context.drawImage).not.toHaveBeenCalled();
		expect(context.save).toHaveBeenCalledTimes(5);
		expect(context.restore).toHaveBeenCalledTimes(5);
	});

	test('Draws nothing above the top edge on the first frame: petals enter the screen from above', () => {
		createSakuraFall({count: 20}).start();

		const context = getLastContext();

		runFrame(FIRST_FRAME_MS);

		// translate(x, y): центр лепестка над верхним краем, ближайший край (половина длины — 8.5 px) не зашёл на экран
		for (const call of context.translate.mock.calls) {
			expect(call[1] + 8.5).toBeLessThanOrEqual(0);
		}
	});

	test('Petals fall from above and fill the screen gradually', () => {
		const sakura = createSakuraFall(SLOW_PETALS);

		sakura.start();
		runFrame(FIRST_FRAME_MS);

		const context = getLastContext();

		// Через 72 кадра лепестки прошли 360 px из 720: центр каждого ещё над верхним краем
		runFrames(72, FRAME_MS, FIRST_FRAME_MS);

		expect(getLastFrameY(context)).toEqual([expect.closeTo(-1.5, 5), expect.closeTo(-1.5, 5)]);

		// Через 145 кадров — на середине экрана
		runFrames(73, FRAME_MS, FIRST_FRAME_MS + (72 * FRAME_MS));

		expect(getLastFrameY(context)).toEqual([expect.closeTo(363.5, 5), expect.closeTo(363.5, 5)]);
		expect(sakura.isActive()).toBe(true);
	});

	test('Petals rotate and flutter showing one side and then the other', () => {
		createSakuraFall(SLOW_PETALS).start();

		const context = getLastContext();
		const clock    = createClock();

		clock.tick();

		// При random 0.5 лепесток рождается в угле π — уже другой стороной к зрителю
		expect(context.rotate.mock.calls.at(-1)[0]).toBeCloseTo(Math.PI, 10);
		expect(context.scale.mock.calls.at(-1)[0]).toBeLessThan(0);

		// Лепесток трепещет чаще листа: через полторы секунды довернулся на 1.95 rad и развернулся к зрителю
		clock.ticks(30);

		expect(context.rotate.mock.calls.at(-1)[0]).toBeCloseTo((Math.PI - 1.95), 10);
		expect(context.scale.mock.calls.at(-1)[0]).toBeGreaterThan(0);
	});

	test('finish() is soft: on-screen petals keep falling, the layer goes once the last one has left', () => {
		const onFinish = vi.fn();
		const sakura   = createSakuraFall(SLOW_PETALS, {onFinish});
		const clock     = createClock();

		sakura.start();
		clock.ticks((1 + ON_SCREEN_FRAMES));
		sakura.finish();

		expect(sakura.isActive()).toBe(true);
		expect(onFinish).not.toHaveBeenCalled();

		clock.ticks((GONE_FRAMES - 1));

		expect(sakura.isActive()).toBe(true);

		clock.ticks(1);

		expect(getCanvas()).toBe(null);
		expect(onFinish).toHaveBeenCalledTimes(1);
		expect(isLoopRunning()).toBe(false);
	});

	test('With settle the landed petals lie on the carpet and are drawn besides the flying ones', () => {
		createSakuraFall({...SLOW_PETALS, settle: true}).start();

		const context = getLastContext();
		const clock    = createClock();

		clock.ticks(LANDING_FRAMES);

		context.translate.mockClear();

		clock.tick();

		// Два летящих лепестка (переродились наверх) и два осевших на ковре
		expect(context.translate).toHaveBeenCalledTimes(4);

		/** Осевшие лепестки: лежат у самой земли. */
		const groundedY = context.translate.mock.calls.map(([, y]) => y).filter((y) => 700 < y);

		expect(groundedY).toHaveLength(2);
	});

	test('Landed petals are drawn with their own petal outlines', () => {
		createSakuraFall({...SLOW_PETALS, settle: true, shapes: ['petal-1']}).start();

		const context = getLastContext();
		const clock    = createClock();

		clock.ticks(LANDING_FRAMES);

		context.bezierCurveTo.mockClear();

		clock.tick();

		// Четыре лепестка (два летящих и два осевших) по шесть кривых каждый
		expect(context.bezierCurveTo).toHaveBeenCalledTimes((4 * 6));
	});

	test('prefers-reduced-motion: shows static petals spread over the screen instead of the animation', () => {
		installBrowserMocks({reducedMotion: true});

		const sakura = createSakuraFall({count: 4});

		sakura.start();

		const context = getLastContext();

		expect(isLoopRunning()).toBe(false);
		expect(context.translate).toHaveBeenCalledTimes(4);

		for (const [, y] of context.translate.mock.calls) {
			expect(y).toBeGreaterThanOrEqual(0);
			expect(y).toBeLessThan(720);
		}

		sakura.finish();

		expect(getCanvas()).toBe(null);
	});

	test('update() hands new silhouettes to the petals born afterwards', () => {
		const createParticle = vi.spyOn(sakuraFallKind, 'createParticle');
		const sakura         = createSakuraFall({count: 2, shapes: ['petal-3']});

		sakura.start();

		// Каждый лепесток рождается с текущим набором силуэтов
		expect(createParticle.mock.calls.map(([, , params]) => params.shapes)).toEqual([['petal-3'], ['petal-3']]);

		createParticle.mockClear();

		// Сменили силуэты и добавили лепестков: новые родятся уже с новым набором
		sakura.update({shapes: ['petal-1', 'petal-2'], count: 4});

		expect(createParticle.mock.calls.map(([, , params]) => params.shapes)).toEqual([['petal-1', 'petal-2'], ['petal-1', 'petal-2']]);
	});
});
