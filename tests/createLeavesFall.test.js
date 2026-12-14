import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {createLeavesFall, LEAF_COLORS as exportedLeafColors, leavesFallKind} from '../src/leavesFall.js';
import {createLeaf, LEAF_COLORS, LEAF_DEFAULTS, moveLeaf} from '../src/leaf.js';
import {resolveCount} from '../src/particle.js';
import {createContext, getCanvas, getLastContext, installBrowserMocks, isLoopRunning, runFrame, runFrames} from './helpers.js';

/** Длительность кадра в тестах, мс: равна пределу контроллера, поэтому листья летят с полной скоростью. */
const FRAME_MS = 50;

/** Время первого кадра, мс: в нём контроллер только запоминает время, движения нет. */
const FIRST_FRAME_MS = 16;

/** Листья для проверок жизненного цикла: длина 6 px и скорость 100 px/с — ровно 5 px за кадр по экрану 720 px. */
const SLOW_LEAVES = {count: 2, minSize: 6, maxSize: 6, minSpeed: 100, maxSpeed: 100};

/** Кадров до момента, когда листья SLOW_LEAVES на экране (успели залететь сверху), но ни один не улетел за низ. */
const ON_SCREEN_FRAMES = 145;

/** Кадров после finish(), за которые листья SLOW_LEAVES улетают за нижний край. */
const GONE_FRAMES = 72;

/** Кадров, за которые листья SLOW_LEAVES залетают на экран, долетают до низа и оседают на ковре. */
const LANDING_FRAMES = 220;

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

/** Вертикальные координаты листьев в последнем кадре. */
const getLastFrameY = (context) => {
	return context.translate.mock.calls.slice(-2).map(([, y]) => y);
};

describe('leavesFallKind', () => {
	test('Is the leaves kind built on the shape kind with the leaf silhouettes and the leaf carpet', () => {
		expect(leavesFallKind.id).toBe('leaves');
		expect(leavesFallKind.defaults).toBe(LEAF_DEFAULTS);
		expect(leavesFallKind.moveParticle).toBe(moveLeaf);
		expect(typeof leavesFallKind.createParticle).toBe('function');
		expect(typeof leavesFallKind.renderParticles).toBe('function');
		// Оседает ковром из листьев — не снежными «барханами»
		expect(typeof leavesFallKind.createSurface).toBe('function');

		// Фабрика возвращает новую функцию — сравнение по ссылке теряет смысл, проверяем поведение
		vi.spyOn(Math, 'random').mockReturnValue(0.5);

		expect(leavesFallKind.createParticle(1920, 1080, {}, false)).toEqual(createLeaf(1920, 1080, {}, false));

		// Ковёр сажает лист и рисует его своим контуром: клён — 8 кривых на сторону, а не округлый лист
		const context = createContext();
		const carpet  = leavesFallKind.createSurface(1000, {});

		carpet.deposit(500, {...createLeaf(1000, 720, {}, false), x: 500, shape: 'maple'});
		carpet.render(context, 1000, 720, LEAF_COLORS);

		expect(context.translate).toHaveBeenCalledTimes(1);
		expect(context.bezierCurveTo).toHaveBeenCalledTimes(16);

		vi.restoreAllMocks();
	});

	test('Exports the autumn palette for the user', () => {
		expect(exportedLeafColors).toBe(LEAF_COLORS);
	});

	describe('density', () => {
		test('Auto count is clamped to minimum on small screens', () => {
			// 320 × 200 / 30 000 ≈ 2 — меньше минимума
			expect(resolveCount(undefined, 320, 200, leavesFallKind.density)).toBe(10);
		});

		test('Auto count is clamped to maximum on huge screens', () => {
			// 7680 × 4320 / 30 000 ≈ 1106 — больше максимума
			expect(resolveCount(undefined, 7680, 4320, leavesFallKind.density)).toBe(80);
		});

		test('Auto count scales with area between the limits', () => {
			// 1280 × 720 / 30 000 ≈ 31, 1920 × 1080 / 30 000 ≈ 69
			expect(resolveCount(undefined, 1280, 720, leavesFallKind.density)).toBe(31);
			expect(resolveCount(undefined, 1920, 1080, leavesFallKind.density)).toBe(69);
		});
	});

	describe('renderParticles', () => {
		test('Draws every leaf through drawLeaf in its palette color', () => {
			const context = createContext();
			const leaves   = [
				{x: 10, y: 20, size: 12, rotation: 0.3, flip: 1, opacity: 0.9, colorIndex: 4},
				{x: 30, y: 40, size: 20, rotation: 1.3, flip: -1, opacity: 1, colorIndex: 0},
			];

			leavesFallKind.renderParticles(context, leaves, LEAF_COLORS);

			expect(context.translate).toHaveBeenCalledTimes(2);
			expect(context.translate).toHaveBeenNthCalledWith(1, 10, 20);
			expect(context.translate).toHaveBeenNthCalledWith(2, 30, 40);
			expect(context.rotate).toHaveBeenNthCalledWith(1, 0.3);
			expect(context.rotate).toHaveBeenNthCalledWith(2, 1.3);
			expect(context.scale).toHaveBeenNthCalledWith(1, 12, 12);
			expect(context.scale).toHaveBeenNthCalledWith(2, -20, 20);
			// Каждый лист — залитый силуэт без прожилков
			expect(context.fill).toHaveBeenCalledTimes(2);
			expect(context.stroke).not.toHaveBeenCalled();
			// Цвет последнего нарисованного листа
			expect(context.fillStyle).toBe(LEAF_COLORS[0]);
			expect(context.globalAlpha).toBe(1);
		});

		test('Wraps the color index around the palette', () => {
			const context = createContext();

			leavesFallKind.renderParticles(context, [{x: 10, y: 20, size: 12, rotation: 0, flip: 1, opacity: 1, colorIndex: 8}], LEAF_COLORS);

			expect(context.fillStyle).toBe(LEAF_COLORS[2]);
		});
	});
});

describe('leaves layer', () => {
	beforeEach(() => {
		installBrowserMocks();

		// Листья рождаются на середине пути над экраном (y = -361.5) и за кадр летят ровно на 5 px — положение известно на любом кадре
		vi.spyOn(Math, 'random').mockReturnValue(0.5);
	});

	afterEach(() => {
		vi.restoreAllMocks();
		document.body.innerHTML = '';
	});

	test('Is inactive until started', () => {
		const leaves = createLeavesFall({count: 2});

		expect(leaves.isActive()).toBe(false);
		expect(getCanvas()).toBe(null);
	});

	test('Draws every leaf as a filled silhouette without veins', () => {
		createLeavesFall({count: 5}).start();

		const context = getLastContext();

		runFrame(16);

		expect(context.clearRect).toHaveBeenCalledWith(0, 0, 1280, 720);
		expect(context.translate).toHaveBeenCalledTimes(5);
		expect(context.fill).toHaveBeenCalledTimes(5);
		expect(context.stroke).not.toHaveBeenCalled();
		expect(context.save).toHaveBeenCalledTimes(5);
		expect(context.restore).toHaveBeenCalledTimes(5);
	});

	test('Draws nothing above the top edge on the first frame: leaves enter the screen from above', () => {
		createLeavesFall({count: 20}).start();

		const context = getLastContext();

		runFrame(16);

		// translate(x, y): центр листа над верхним краем, ближайший край (половина длины — 11.5 px) не зашёл на экран
		for (const call of context.translate.mock.calls) {
			expect(call[1] + 11.5).toBeLessThanOrEqual(0);
		}
	});

	test('Leaves fall from above and fill the screen gradually', () => {
		const leaves = createLeavesFall(SLOW_LEAVES);

		leaves.start();
		runFrame(FIRST_FRAME_MS);

		const context = getLastContext();

		// Через 72 кадра листья прошли 360 px из 720: центр каждого ещё над верхним краем
		runFrames(72, FRAME_MS, FIRST_FRAME_MS);

		expect(getLastFrameY(context)).toEqual([expect.closeTo(-1.5, 5), expect.closeTo(-1.5, 5)]);

		// Через 145 кадров — на середине экрана
		runFrames(73, FRAME_MS, FIRST_FRAME_MS + (72 * FRAME_MS));

		expect(getLastFrameY(context)).toEqual([expect.closeTo(363.5, 5), expect.closeTo(363.5, 5)]);
		expect(leaves.isActive()).toBe(true);
	});

	test('Leaves rotate and flip while falling', () => {
		createLeavesFall(SLOW_LEAVES).start();

		const context = getLastContext();
		const clock    = createClock();

		clock.tick();

		// При random 0.5 лист рождается в угле π — уже другой стороной к зрителю
		expect(context.rotate.mock.calls.at(-1)[0]).toBeCloseTo(Math.PI, 10);
		expect(context.scale.mock.calls.at(-1)[0]).toBeLessThan(0);

		// Через полторы секунды довернулся на 1.575 rad и развернулся к зрителю
		clock.ticks(30);

		expect(context.rotate.mock.calls.at(-1)[0]).toBeCloseTo((Math.PI - 1.575), 10);
		expect(context.scale.mock.calls.at(-1)[0]).toBeGreaterThan(0);
	});

	test('finish() is soft: on-screen leaves keep falling, the layer goes once the last one has left', () => {
		const onFinish = vi.fn();
		const leaves   = createLeavesFall(SLOW_LEAVES, {onFinish});
		const clock    = createClock();

		leaves.start();
		clock.ticks((1 + ON_SCREEN_FRAMES));
		leaves.finish();

		expect(leaves.isActive()).toBe(true);
		expect(onFinish).not.toHaveBeenCalled();

		clock.ticks((GONE_FRAMES - 1));

		expect(leaves.isActive()).toBe(true);

		clock.ticks(1);

		expect(getCanvas()).toBe(null);
		expect(onFinish).toHaveBeenCalledTimes(1);
		expect(isLoopRunning()).toBe(false);
	});

	test('Without settle the landed leaves leave the screen: only the flying ones are drawn', () => {
		createLeavesFall(SLOW_LEAVES).start();

		const context = getLastContext();
		const clock    = createClock();

		clock.ticks(LANDING_FRAMES);

		context.translate.mockClear();

		clock.tick();

		expect(context.translate).toHaveBeenCalledTimes(2);
	});

	test('With settle the landed leaves lie on the carpet and are drawn besides the flying ones', () => {
		createLeavesFall({...SLOW_LEAVES, settle: true}).start();

		const context = getLastContext();
		const clock    = createClock();

		clock.ticks(LANDING_FRAMES);

		context.translate.mockClear();

		clock.tick();

		// Два летящих листа (переродились наверх) и два осевших на ковре — второй лёг на бугорок первого, чуть выше
		expect(context.translate).toHaveBeenCalledTimes(4);

		/** Осевшие листья: лежат у самой земли. */
		const groundedY = context.translate.mock.calls.map(([, y]) => y).filter((y) => 700 < y);

		expect(groundedY).toHaveLength(2);
	});

	test('Lands the moment its bottom touches the bottom edge: its center is still on the screen, so it neither sinks below the edge nor jumps back up', () => {
		createLeavesFall({...SLOW_LEAVES, settle: true}).start();

		const context = getLastContext();
		const clock    = createClock();

		/** Позиция листьев в последнем кадре, в котором они ещё летели. */
		let lastFlyingY = null;

		/** Позиция, в которой листья легли: первый кадр с осевшим листом. */
		let landedY = null;

		for (let frame = 0; frame < LANDING_FRAMES; frame++) {
			clock.tick();

			const ys = context.translate.mock.calls.map(([, y]) => y);

			context.translate.mockClear();

			// Сначала рисуются оба летящих листа, затем ковёр: осевшие — все вызовы после них
			if (SLOW_LEAVES.count < ys.length) {
				[landedY] = ys.slice(SLOW_LEAVES.count);

				break;
			}

			[lastFlyingY] = ys.slice(-1);
		}

		// Листья летят по 5 px за кадр, радиус 3: в кадре посадки нижняя точка дошла до края экрана — 720 …
		expect(lastFlyingY + 5 + 3).toBeGreaterThanOrEqual(720);
		// … а центр остался на экране: лист не успел утонуть за край на весь свой размер
		expect(lastFlyingY + 5).toBeLessThan(720);
		// Лёг не выше того места, где был виден в последний раз, — прыжка вверх нет
		expect(landedY).toBeGreaterThan(lastFlyingY);
	});

	test('prefers-reduced-motion: shows static leaves spread over the screen instead of the animation', () => {
		installBrowserMocks({reducedMotion: true});

		const leaves = createLeavesFall({count: 4});

		leaves.start();

		const context = getLastContext();

		expect(isLoopRunning()).toBe(false);
		expect(context.translate).toHaveBeenCalledTimes(4);

		for (const [, y] of context.translate.mock.calls) {
			expect(y).toBeGreaterThanOrEqual(0);
			expect(y).toBeLessThan(720);
		}

		leaves.finish();

		expect(getCanvas()).toBe(null);
	});

	test('settle off via update() removes the carpet', () => {
		const leaves = createLeavesFall({...SLOW_LEAVES, settle: true});
		const clock  = createClock();

		leaves.start();
		clock.ticks(LANDING_FRAMES);
		leaves.update({settle: false});

		const context = getLastContext();

		context.translate.mockClear();

		clock.tick();

		expect(context.translate).toHaveBeenCalledTimes(2);
	});

	test('update() hands new silhouettes to the leaves born afterwards', () => {
		const createParticle = vi.spyOn(leavesFallKind, 'createParticle');
		const leaves         = createLeavesFall({count: 2, shapes: ['oak']});

		leaves.start();

		// Каждый лист рождается с текущим набором силуэтов
		expect(createParticle.mock.calls.map(([, , params]) => params.shapes)).toEqual([['oak'], ['oak']]);

		createParticle.mockClear();

		// Сменили силуэты и добавили листьев: новые родятся уже с новым набором
		leaves.update({shapes: ['maple', 'birch'], count: 4});

		expect(createParticle.mock.calls.map(([, , params]) => params.shapes)).toEqual([['maple', 'birch'], ['maple', 'birch']]);
	});
});
