import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {createFluffFall, createFluffSprites, FLUFF_DEFAULTS, FLUFF_SHAPES, fluffFallKind, getFluffShape} from '../src/fluffFall.js';
import {createFluffSprites as spriteFactory, FLUFF_DEFAULTS as fluffDefaults, FLUFF_SHAPES as fluffShapes, getFluffShape as shapeDescription} from '../src/fluff.js';
import {resolveCount} from '../src/particle.js';
import {moveSpriteParticle} from '../src/sprite.js';
import {createContext, getCanvas, getContexts, getLastContext, installBrowserMocks, isLoopRunning, runFrame, runFrames} from './helpers.js';

/** Длительность кадра в тестах, мс: равна пределу контроллера, поэтому пушинки летят с полной скоростью. */
const FRAME_MS = 50;

/** Время первого кадра, мс: в нём контроллер только запоминает время, движения нет. */
const FIRST_FRAME_MS = 16;

/** Пушинки для проверок жизненного цикла: размер 6 px и скорость 100 px/с — ровно 5 px за кадр по экрану 720 px. */
const SLOW_FLUFF = {count: 2, minSize: 6, maxSize: 6, minSpeed: 100, maxSpeed: 100};

/** Кадров до момента, когда пушинки SLOW_FLUFF на экране (успели залететь сверху), но ни одна не улетела за низ. */
const ON_SCREEN_FRAMES = 145;

/** Кадров после finish(), за которые пушинки SLOW_FLUFF улетают за нижний край. */
const GONE_FRAMES = 72;

/** Кадров, за которые пушинки SLOW_FLUFF залетают на экран и долетают до низа: без оседания улетают за край, с оседанием ложатся на ковёр. */
const LANDING_FRAMES = 220;

/** Число спрайтов в наборе: три кисточки и три растрёпы. */
const SPRITE_COUNT = 6;

/** Пушинки для проверок наборов спрайтов: один размер (один размер линейки) и сорок штук — оба цвета палитры попадутся. */
const FIXED_FLUFF = {count: 40, minSize: 10, maxSize: 10, color: ['#ffffff', '#ffeecc']};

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

/** Вертикальные координаты пушинок в последнем кадре. */
const getLastFrameY = (context) => {
	return context.translate.mock.calls.slice(-2).map(([, y]) => y);
};

/**
 * Загрузить вид «пух» заново: набор спрайтов кэшируется в модуле вида — один на все контроллеры приложения, поэтому
 * проверкам «спрайты создаются при первой отрисовке и дальше берутся из кэша» нужен чистый модуль с пустым кэшем.
 *
 * @returns {Promise<typeof import('../src/fluffFall.js')>}
 */
const loadFreshFluff = async () => {
	vi.resetModules();

	return import('../src/fluffFall.js');
};

/** Контексты спрайтов-растрёп в наборе: они идут вторыми в каждой паре «кисточка, растрёпа». */
const getCurlContexts = (contexts) => contexts.flatMap((context, index) => (1 === (index % 2) ? [context] : []));

describe('fluffFallKind', () => {
	test('Is the fluff kind built on the sprite kind: the snow core with the fluff picture', () => {
		expect(fluffFallKind.id).toBe('fluff');
		expect(fluffFallKind.defaults).toBe(FLUFF_DEFAULTS);
		expect(fluffFallKind.moveParticle).toBe(moveSpriteParticle);
		expect(typeof fluffFallKind.createParticle).toBe('function');
		expect(typeof fluffFallKind.renderParticles).toBe('function');
		// Оседает ковром из пушинок, как листья, — не снежными «барханами»
		expect(typeof fluffFallKind.createSurface).toBe('function');
	});

	test('Re-exports the fluff picture: the factory, the shapes and the shape description', () => {
		expect(createFluffSprites).toBe(spriteFactory);
		expect(FLUFF_SHAPES).toBe(fluffShapes);
		expect(getFluffShape).toBe(shapeDescription);
		expect(FLUFF_DEFAULTS).toBe(fluffDefaults);
	});

	describe('density', () => {
		test('Auto count is clamped to minimum on small screens', () => {
			// 320 × 200 / 20 000 ≈ 3 — меньше минимума
			expect(resolveCount(undefined, 320, 200, fluffFallKind.density)).toBe(20);
		});

		test('Auto count is clamped to maximum on huge screens', () => {
			// 7680 × 4320 / 20 000 ≈ 1659 — больше максимума
			expect(resolveCount(undefined, 7680, 4320, fluffFallKind.density)).toBe(140);
		});

		test('Auto count scales with area between the limits', () => {
			// 1280 × 720 / 20 000 ≈ 46, 1920 × 1080 / 20 000 ≈ 104
			expect(resolveCount(undefined, 1280, 720, fluffFallKind.density)).toBe(46);
			expect(resolveCount(undefined, 1920, 1080, fluffFallKind.density)).toBe(104);
		});

		test('Fluff is sparser than snow: one fluff per 20 000 px² against one flake per 9 000 px²', () => {
			expect(fluffFallKind.density.particleArea).toBeGreaterThan(9000);
		});
	});

	describe('renderParticles', () => {
		beforeEach(() => {
			installBrowserMocks();
		});

		test('Draws every fluff with its picture: the canvases are created at the first render', async () => {
			const {fluffFallKind: freshKind} = await loadFreshFluff();
			const context                   = createContext();
			const fluffs                    = [
				{x: 10, y: 20, radius: 4, rotation: 0.3, opacity: 0.9, colorIndex: 0, spritePick: 0},
				{x: 30, y: 40, radius: 8, rotation: 1.3, opacity: 1, colorIndex: 0, spritePick: 0.9},
			];

			expect(getContexts()).toHaveLength(0);

			freshKind.renderParticles(context, fluffs, ['#ffffff']);

			// Два размера (8 и 16 px → линейка 9 и 17) — два набора по шесть спрайтов
			expect(getContexts()).toHaveLength((2 * SPRITE_COUNT));

			expect(context.translate).toHaveBeenNthCalledWith(1, 10, 20);
			expect(context.translate).toHaveBeenNthCalledWith(2, 30, 40);
			expect(context.rotate).toHaveBeenNthCalledWith(1, 0.3);
			expect(context.rotate).toHaveBeenNthCalledWith(2, 1.3);

			const [first, second] = context.drawImage.mock.calls;

			expect(first[0]).toBeInstanceOf(HTMLCanvasElement);
			expect(first[0].width).toBe(9);
			expect(first.slice(1)).toEqual([-4, -4, 8, 8]);
			expect(second[0].width).toBe(17);
			expect(second.slice(1)).toEqual([-8, -8, 16, 16]);

			// Пушинка — картинка: кругов, как у снега, слой не рисует
			expect(context.arc).not.toHaveBeenCalled();
			expect(context.fill).not.toHaveBeenCalled();
			expect(context.globalAlpha).toBe(1);
		});

		test('Tints the pictures with the palette color of the fluff', async () => {
			const {fluffFallKind: freshKind} = await loadFreshFluff();
			const context                   = createContext();

			freshKind.renderParticles(context, [{x: 10, y: 20, radius: 4, rotation: 0, opacity: 1, colorIndex: 1, spritePick: 0}], ['#ffffff', '#ffcc00']);

			// Набор создан под второй цвет палитры: растрёпы окрашены только им (у кисточек последней рисуется семечко)
			expect(getContexts()).toHaveLength(SPRITE_COUNT);

			for (const curlContext of getCurlContexts(getContexts())) {
				expect(curlContext.fillStyle).toBe('#ffcc00');
			}
		});

		test('The sprite set is shared by the kind: a second controller draws with the same canvases', async () => {
			const {fluffFallKind: freshKind} = await loadFreshFluff();
			const fluff                      = {x: 10, y: 20, radius: 4, rotation: 0, opacity: 1, colorIndex: 0, spritePick: 0};

			freshKind.renderParticles(createContext(), [fluff], ['#ffffff']);
			freshKind.renderParticles(createContext(), [fluff], ['#ffffff']);

			expect(getContexts()).toHaveLength(SPRITE_COUNT);
		});

		test('Without a 2d canvas there is nothing to draw with: the fluff is skipped', async () => {
			installBrowserMocks({noCanvas: true});

			const {fluffFallKind: freshKind} = await loadFreshFluff();
			const context                   = createContext();

			freshKind.renderParticles(context, [{x: 10, y: 20, radius: 4, rotation: 0, opacity: 1, colorIndex: 0, spritePick: 0}], ['#ffffff']);

			expect(context.drawImage).not.toHaveBeenCalled();
		});

		test('Once the 2d canvas is back the sprites are created: an empty set is not kept', async () => {
			installBrowserMocks({noCanvas: true});

			const {fluffFallKind: freshKind} = await loadFreshFluff();
			const fluff                      = {x: 10, y: 20, radius: 4, rotation: 0, opacity: 1, colorIndex: 0, spritePick: 0};

			freshKind.renderParticles(createContext(), [fluff], ['#ffffff']);

			installBrowserMocks();

			const context = createContext();

			freshKind.renderParticles(context, [fluff], ['#ffffff']);

			expect(context.drawImage).toHaveBeenCalledTimes(1);
			expect(getContexts()).toHaveLength(SPRITE_COUNT);
		});
	});
});

describe('fluff layer', () => {
	beforeEach(() => {
		installBrowserMocks();

		// Пушинки рождаются на середине пути над экраном и за кадр летят ровно на 5 px — положение известно на любом кадре
		vi.spyOn(Math, 'random').mockReturnValue(0.5);
	});

	afterEach(() => {
		vi.restoreAllMocks();
		delete window.devicePixelRatio;
		document.body.innerHTML = '';
	});

	test('Is inactive until started', () => {
		const fluff = createFluffFall({count: 2});

		expect(fluff.isActive()).toBe(false);
		expect(getCanvas()).toBe(null);
		expect(getContexts()).toHaveLength(0);
	});

	test('Draws every fluff as a picture', () => {
		createFluffFall({count: 5}).start();

		const context = getLastContext();

		runFrame(FIRST_FRAME_MS);

		expect(context.clearRect).toHaveBeenCalledWith(0, 0, 1280, 720);
		expect(context.drawImage).toHaveBeenCalledTimes(5);
		expect(context.save).toHaveBeenCalledTimes(5);
		expect(context.restore).toHaveBeenCalledTimes(5);
		expect(context.arc).not.toHaveBeenCalled();
	});

	test('Sprites are created lazily at the first frame: one set per size, six fluffs in it', async () => {
		const {createFluffFall: createFreshFluff} = await loadFreshFluff();

		createFreshFluff({count: 5}).start();

		// Слой есть, спрайтов ещё нет — они рисуются только в браузере при первой отрисовке
		expect(getContexts()).toHaveLength(1);

		runFrame(FIRST_FRAME_MS);

		// Все пушинки одного размера (13 px → линейка 14): один набор из шести спрайтов
		expect(getContexts()).toHaveLength((1 + SPRITE_COUNT));

		const [sprite] = getLastContext().drawImage.mock.calls[0];

		expect(sprite.width).toBe(14);
	});

	test('The sprite set is cached: a hundred frames draw with the same six canvases', async () => {
		const {createFluffFall: createFreshFluff} = await loadFreshFluff();

		createFreshFluff({count: 5}).start();

		runFrame(FIRST_FRAME_MS);
		runFrames(100, FRAME_MS, FIRST_FRAME_MS);

		expect(getContexts()).toHaveLength((1 + SPRITE_COUNT));
	});

	test('A palette of two colors gets a set per color, tinted each', async () => {
		const {createFluffFall: createFreshFluff} = await loadFreshFluff();

		// Цвет пушинки выбирается случайно: возвращаем настоящую случайность, чтобы попались оба цвета
		vi.mocked(Math.random).mockRestore();

		createFreshFluff(FIXED_FLUFF).start();

		runFrame(FIRST_FRAME_MS);

		const spriteContexts = getContexts().slice(1);

		// Один размер (10 px → линейка 11), два цвета — два набора по шесть спрайтов
		expect(spriteContexts).toHaveLength((2 * SPRITE_COUNT));

		const tints = new Set(getCurlContexts(spriteContexts).map((context) => context.fillStyle));

		expect(tints).toEqual(new Set(['#ffffff', '#ffeecc']));
	});

	test('A fluff is drawn with a sprite of the ladder not smaller than itself: only downscaled', () => {
		createFluffFall(SLOW_FLUFF).start();

		runFrame(FIRST_FRAME_MS);

		const [sprite, x, y, width, height] = getLastContext().drawImage.mock.calls[0];

		// Пушинка 6 px — сама размер линейки, рисуется квадратом 6 × 6
		expect(sprite.width).toBe(6);
		expect([x, y, width, height]).toEqual([-3, -3, 6, 6]);
	});

	test('Draws nothing above the top edge on the first frame: fluff enters the screen from above', () => {
		createFluffFall({count: 20}).start();

		const context = getLastContext();

		runFrame(FIRST_FRAME_MS);

		// translate(x, y): центр пушинки над верхним краем, ближайший край (радиус 6.5 px) не зашёл на экран
		for (const call of context.translate.mock.calls) {
			expect(call[1] + 6.5).toBeLessThanOrEqual(0);
		}
	});

	test('Fluff falls from above and fills the screen gradually', () => {
		const fluff = createFluffFall(SLOW_FLUFF);

		fluff.start();
		runFrame(FIRST_FRAME_MS);

		const context = getLastContext();

		// Через 72 кадра пушинки прошли 360 px из 720: центр каждой ещё над верхним краем
		runFrames(72, FRAME_MS, FIRST_FRAME_MS);

		expect(getLastFrameY(context)).toEqual([expect.closeTo(-1.5, 5), expect.closeTo(-1.5, 5)]);

		// Через 145 кадров — на середине экрана
		runFrames(73, FRAME_MS, FIRST_FRAME_MS + (72 * FRAME_MS));

		expect(getLastFrameY(context)).toEqual([expect.closeTo(363.5, 5), expect.closeTo(363.5, 5)]);
		expect(fluff.isActive()).toBe(true);
	});

	test('Fluff rotates while falling', () => {
		createFluffFall(SLOW_FLUFF).start();

		const context = getLastContext();
		const clock    = createClock();

		clock.tick();

		// При random 0.5 пушинка рождается в угле π и вращается против часовой — 0.6 rad/с
		expect(context.rotate.mock.calls.at(-1)[0]).toBeCloseTo(Math.PI, 10);

		// Через полторы секунды довернулась на 0.9 rad
		clock.ticks(30);

		expect(context.rotate.mock.calls.at(-1)[0]).toBeCloseTo((Math.PI - 0.9), 10);
	});

	test('finish() is soft: on-screen fluff keeps falling, the layer goes once the last one has left', () => {
		const onFinish = vi.fn();
		const fluff    = createFluffFall(SLOW_FLUFF, {onFinish});
		const clock     = createClock();

		fluff.start();
		clock.ticks((1 + ON_SCREEN_FRAMES));
		fluff.finish();

		expect(fluff.isActive()).toBe(true);
		expect(onFinish).not.toHaveBeenCalled();

		clock.ticks((GONE_FRAMES - 1));

		expect(fluff.isActive()).toBe(true);

		clock.ticks(1);

		expect(getCanvas()).toBe(null);
		expect(onFinish).toHaveBeenCalledTimes(1);
		expect(isLoopRunning()).toBe(false);
	});

	test('Without settle the landed fluff leaves the screen: only the flying ones are drawn, nothing lies at the bottom', () => {
		createFluffFall(SLOW_FLUFF).start();

		const context = getLastContext();
		const clock    = createClock();

		clock.ticks(LANDING_FRAMES);

		context.translate.mockClear();
		context.fill.mockClear();

		clock.tick();

		expect(context.translate).toHaveBeenCalledTimes(2);
		expect(context.fill).not.toHaveBeenCalled();
	});

	test('With settle the landed fluff lies down in a carpet and is drawn with its picture besides the flying ones', () => {
		createFluffFall({...SLOW_FLUFF, settle: {meltRate: 0}}).start();

		const context = getLastContext();
		const clock    = createClock();

		clock.ticks(LANDING_FRAMES);

		context.translate.mockClear();
		context.drawImage.mockClear();

		clock.tick();

		// Две летящие пушинки (переродились наверху) и две осевшие на ковре — вторая легла на первую, чуть выше;
		// ковёр рисуется картинками пушинок, без заливок — не снежные «барханы»
		expect(context.translate).toHaveBeenCalledTimes(4);
		expect(context.drawImage).toHaveBeenCalledTimes(4);
		expect(context.fill).not.toHaveBeenCalled();
		expect(context.createLinearGradient).not.toHaveBeenCalled();

		/** Осевшие пушинки: лежат у самой земли. */
		const groundedY = context.translate.mock.calls.map(([, y]) => y).filter((y) => 700 < y);

		expect(groundedY).toHaveLength(2);
		expect(groundedY[1]).toBeLessThan(groundedY[0]);
	});

	test('Lands the moment its bottom touches the bottom edge: its center is still on the screen, so it neither sinks below the edge nor jumps back up', () => {
		createFluffFall({...SLOW_FLUFF, settle: {meltRate: 0}}).start();

		const context = getLastContext();
		const clock    = createClock();

		/** Позиция пушинок в последнем кадре, в котором они ещё летели. */
		let lastFlyingY = null;

		/** Позиция, в которой пушинки легли: первый кадр с осевшей пушинкой. */
		let landedY = null;

		for (let frame = 0; frame < LANDING_FRAMES; frame++) {
			clock.tick();

			const ys = context.translate.mock.calls.map(([, y]) => y);

			context.translate.mockClear();

			// Сначала рисуются обе летящие пушинки, затем ковёр: осевшие — все вызовы после них
			if (SLOW_FLUFF.count < ys.length) {
				[landedY] = ys.slice(SLOW_FLUFF.count);

				break;
			}

			[lastFlyingY] = ys.slice(-1);
		}

		// Пушинки летят по 5 px за кадр, радиус 3: в кадре посадки нижняя точка дошла до края экрана — 720 …
		expect(lastFlyingY + 5 + 3).toBeGreaterThanOrEqual(720);
		// … а центр остался на экране: пушинка не успела утонуть за край на весь свой размер
		expect(lastFlyingY + 5).toBeLessThan(720);
		// Легла не выше того места, где была видна в последний раз, — прыжка вверх нет
		expect(landedY).toBeGreaterThan(lastFlyingY);
	});

	test('settle off via update() removes the carpet: only the flying fluff is left', () => {
		const fluff = createFluffFall({...SLOW_FLUFF, settle: {meltRate: 0}});
		const clock = createClock();

		fluff.start();
		clock.ticks(LANDING_FRAMES);
		fluff.update({settle: false});

		const context = getLastContext();

		context.translate.mockClear();

		clock.tick();

		expect(context.translate).toHaveBeenCalledTimes(2);
	});

	test('settle on via update() grows the carpet under the flying fluff', () => {
		const fluff = createFluffFall({...SLOW_FLUFF, settle: false});
		const clock = createClock();

		fluff.start();
		clock.ticks(10);
		fluff.update({settle: {meltRate: 0}});

		clock.ticks(LANDING_FRAMES);

		const context = getLastContext();

		context.translate.mockClear();

		clock.tick();

		expect(context.translate).toHaveBeenCalledTimes(4);
	});

	test('finish() with settle waits for the carpet: the lying fluff is drawn until it has melted', () => {
		const onFinish = vi.fn();
		const fluff    = createFluffFall({...SLOW_FLUFF, settle: {meltRate: 0}}, {onFinish});
		const clock    = createClock();

		fluff.start();

		// Пушинки легли на ковёр, возродились наверху и снова почти долетели до низа
		clock.ticks((LANDING_FRAMES + 130));
		fluff.finish();

		// Летящие пушинки коснулись ковра и исчезли — а ковёр из пушинок ещё тает
		clock.ticks(GONE_FRAMES);

		expect(fluff.isActive()).toBe(true);
		expect(onFinish).not.toHaveBeenCalled();

		const context = getLastContext();

		context.drawImage.mockClear();

		clock.tick();

		// Верхняя пушинка ковра уже растаяла, нижняя ещё лежит
		expect(context.drawImage).toHaveBeenCalledTimes(1);

		// Ковёр растаял полностью — слой снят
		clock.ticks(60);

		expect(getCanvas()).toBe(null);
		expect(onFinish).toHaveBeenCalledTimes(1);
		expect(isLoopRunning()).toBe(false);
	});

	test('prefers-reduced-motion: shows static fluff spread over the screen instead of the animation', () => {
		installBrowserMocks({reducedMotion: true});

		const fluff = createFluffFall({count: 4});

		fluff.start();

		const context = getLastContext();

		expect(isLoopRunning()).toBe(false);
		expect(context.drawImage).toHaveBeenCalledTimes(4);

		for (const [, y] of context.translate.mock.calls) {
			expect(y).toBeGreaterThanOrEqual(0);
			expect(y).toBeLessThan(720);
		}

		fluff.finish();

		expect(getCanvas()).toBe(null);
	});

	test('update() with a new color draws a new set: the added fluff of the second color gets its own tinted sprites', async () => {
		const {createFluffFall: createFreshFluff} = await loadFreshFluff();
		const fluff                              = createFreshFluff({count: 2, minSize: 10, maxSize: 10});

		fluff.start();
		runFrame(FIRST_FRAME_MS);

		expect(getContexts()).toHaveLength((1 + SPRITE_COUNT));

		// При random 0.5 новая пушинка берёт второй цвет палитры
		fluff.update({color: ['#ffffff', '#ffeecc'], count: 4});
		runFrame(FIRST_FRAME_MS + FRAME_MS);

		expect(getContexts()).toHaveLength((1 + (2 * SPRITE_COUNT)));
	});

	test('Without a 2d canvas the layer does not start', () => {
		installBrowserMocks({noCanvas: true});

		const fluff = createFluffFall({count: 2});

		fluff.start();

		expect(fluff.isActive()).toBe(false);
		expect(isLoopRunning()).toBe(false);
	});
});
