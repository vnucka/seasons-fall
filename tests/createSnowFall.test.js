import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {createSnowFall, snowFallKind} from '../src/snowFall.js';
import {leavesFallKind} from '../src/leavesFall.js';
import {resolveCount} from '../src/particle.js';
import {createSnowflake, moveSnowflake, SNOW_DEFAULTS} from '../src/snowflake.js';
import {createContext, getCanvas, getLastContext, installBrowserMocks, isLoopRunning, runFrame, runFrames, setViewportSize, trackAlpha} from './helpers.js';

/** Длительность кадра в тестах, мс: равна пределу контроллера, поэтому снежинки летят с полной скоростью. */
const FRAME_MS = 50;

/** Время первого кадра, мс: в нём контроллер только запоминает время, движения нет. */
const FIRST_FRAME_MS = 16;

/** Снежинки для проверок жизненного цикла: диаметр 6 px и скорость 100 px/с — ровно 5 px за кадр по экрану 720 px. */
const SLOW_SNOW = {count: 2, minSize: 6, maxSize: 6, minSpeed: 100, maxSpeed: 100};

/** Кадров до момента, когда снежинки SLOW_SNOW на экране (успели залететь сверху), но ни одна не улетела за низ. */
const ON_SCREEN_FRAMES = 145;

/** Кадров после finish(), за которые снежинки SLOW_SNOW улетают за нижний край. */
const GONE_FRAMES = 72;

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

describe('snowFallKind', () => {
	test('Is the snow kind built from the snowflake and the snow cover', () => {
		expect(snowFallKind.id).toBe('snow');
		expect(snowFallKind.defaults).toBe(SNOW_DEFAULTS);
		expect(snowFallKind.createParticle).toBe(createSnowflake);
		expect(snowFallKind.moveParticle).toBe(moveSnowflake);
		expect(typeof snowFallKind.renderParticles).toBe('function');
		expect(typeof snowFallKind.createSurface).toBe('function');
	});

	describe('density', () => {
		test('Auto count is clamped to minimum on small screens', () => {
			expect(resolveCount(undefined, 320, 200, snowFallKind.density)).toBe(30);
		});

		test('Auto count is clamped to maximum on huge screens', () => {
			expect(resolveCount(undefined, 7680, 4320, snowFallKind.density)).toBe(250);
		});

		test('Auto count scales with area between the limits', () => {
			// 1920 × 1080 / 9000 ≈ 230 — в пределах диапазона
			expect(resolveCount(undefined, 1920, 1080, snowFallKind.density)).toBe(230);
			expect(resolveCount(undefined, 900, 1000, snowFallKind.density)).toBe(100);
		});
	});

	describe('renderParticles', () => {
		test('Draws every flake as a circle of its palette color and opacity', () => {
			const context = createContext();
			const flakes   = [
				{x: 10, y: 20, radius: 3, opacity: 0.5, colorIndex: 0},
				{x: 30, y: 40, radius: 1, opacity: 1, colorIndex: 1},
			];

			snowFallKind.renderParticles(context, flakes, ['#ffffff', '#ffcc00']);

			expect(context.arc).toHaveBeenCalledTimes(2);
			expect(context.arc).toHaveBeenNthCalledWith(1, 10, 20, 3, 0, (2 * Math.PI));
			expect(context.arc).toHaveBeenNthCalledWith(2, 30, 40, 1, 0, (2 * Math.PI));
			expect(context.fill).toHaveBeenCalledTimes(2);
			// Цвет последней нарисованной снежинки
			expect(context.fillStyle).toBe('#ffcc00');
			expect(context.globalAlpha).toBe(1);
		});

		test('Wraps the color index around the palette', () => {
			const context = createContext();

			snowFallKind.renderParticles(context, [{x: 10, y: 20, radius: 3, opacity: 1, colorIndex: 4}], ['#ffffff', '#ffcc00']);

			expect(context.fillStyle).toBe('#ffffff');
		});

		test('Scales every flake opacity by the layer opacity', () => {
			const context = createContext();

			snowFallKind.renderParticles(context, [{x: 10, y: 20, radius: 3, opacity: 0.8, colorIndex: 0}], ['#ffffff'], 1, 0.5);

			expect(context.globalAlpha).toBeCloseTo(0.4, 10);
		});
	});

	describe('createSurface', () => {
		test('Adapts the snow cover: a flake deposits its radius', () => {
			const surface = snowFallKind.createSurface(100, {meltRate: 0});

			surface.deposit(50, {radius: 2});

			// Высота бугорка в центре: радиус 2 × коэффициент 1.5
			expect(surface.getHeight(50)).toBeCloseTo(3, 5);
			expect(surface.isEmpty()).toBe(false);
		});

		test('Renders the cover in the first palette color', () => {
			const surface = snowFallKind.createSurface(100, {meltRate: 0});
			const context = createContext();

			surface.deposit(50, {radius: 2});

			surface.render(context, 100, 720, ['#abcdef', '#123456']);

			// Снег цветом палитры, затем затемнение у земли
			expect(context.fill).toHaveBeenCalledTimes(2);
			expect(context.createLinearGradient).toHaveBeenCalledWith(0, 672, 0, 720);
			expect(context.fillStyle).toBe(context.createLinearGradient.mock.results[0].value);
		});

		test('Passes the settings through update() to the cover', () => {
			const surface = snowFallKind.createSurface(100);

			surface.update({maxHeight: 5, meltRate: 0});

			for (let i = 0; i < 40; i++) {
				surface.deposit(50, {radius: 2});
			}

			expect(surface.getHeight(50)).toBe(5);
		});

		test('Passes melt, isEmpty and resize through to the cover', () => {
			const surface = snowFallKind.createSurface(100, {meltRate: 1});

			surface.deposit(50, {radius: 2});
			surface.resize(200);
			surface.melt(10, false);

			expect(surface.isEmpty()).toBe(true);
		});
	});

	test('Leaves fall far sparser than snow', () => {
		expect(leavesFallKind.density.particleArea).toBeGreaterThan(snowFallKind.density.particleArea);
		expect(leavesFallKind.density.maxCount).toBeLessThan(snowFallKind.density.maxCount);
	});
});

describe('snow layer', () => {
	beforeEach(() => {
		installBrowserMocks();

		// Снежинки рождаются на середине пути над экраном (y = -361.5) и за кадр летят ровно на 5 px — положение известно на любом кадре
		vi.spyOn(Math, 'random').mockReturnValue(0.5);
	});

	afterEach(() => {
		vi.restoreAllMocks();
		delete window.devicePixelRatio;
		delete document.hidden;
		document.body.innerHTML = '';
	});

	test('Exposes the fall controller interface', () => {
		const snow = createSnowFall();

		expect(Object.keys(snow).sort()).toEqual(['finish', 'isActive', 'pause', 'resume', 'start', 'stop', 'update']);
	});

	test('Is inactive until started', () => {
		const snow = createSnowFall({count: 2});

		expect(snow.isActive()).toBe(false);
		expect(getCanvas()).toBe(null);
		expect(isLoopRunning()).toBe(false);
	});

	test('Mounts a fixed full-screen layer above the content and starts the loop', () => {
		const snow = createSnowFall({count: 2, zIndex: 77});

		snow.start();

		const canvas = getCanvas();

		expect(canvas).not.toBe(null);
		expect(canvas.getAttribute('aria-hidden')).toBe('true');
		expect(canvas.style.position).toBe('fixed');
		expect(canvas.style.pointerEvents).toBe('none');
		expect(canvas.style.zIndex).toBe('77');
		expect(canvas.parentElement).toBe(document.body);
		expect(snow.isActive()).toBe(true);
		expect(isLoopRunning()).toBe(true);
	});

	test('Uses zIndex 1000 by default: above the content, below modal windows', () => {
		createSnowFall({count: 2}).start();

		expect(getCanvas().style.zIndex).toBe('1000');
	});

	test('Draws in CSS pixels by default, even on a retina screen: the cheapest mode', () => {
		Object.defineProperty(window, 'devicePixelRatio', {configurable: true, value: 2});

		createSnowFall({count: 2}).start();

		expect(getCanvas().width).toBe(1280);
		expect(getCanvas().height).toBe(720);
		expect(getLastContext().setTransform).toHaveBeenCalledWith(1, 0, 0, 1, 0, 0);
	});

	test('Scales the canvas by pixelRatio on a retina screen to keep flakes crisp', () => {
		Object.defineProperty(window, 'devicePixelRatio', {configurable: true, value: 2});

		createSnowFall({count: 2, pixelRatio: 2}).start();

		expect(getCanvas().width).toBe(2560);
		expect(getCanvas().height).toBe(1440);
		expect(getLastContext().setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0);
	});

	test('Draws every flake as a circle of the given color', () => {
		createSnowFall({count: 5, color: '#ffcc00'}).start();

		const context = getLastContext();

		runFrame(16);

		expect(context.fillStyle).toBe('#ffcc00');
		expect(context.arc).toHaveBeenCalledTimes(5);
		expect(context.clearRect).toHaveBeenCalledWith(0, 0, 1280, 720);
	});

	test('Draws every flake from a palette in its own color', () => {
		vi.spyOn(Math, 'random').mockReturnValue(0.75);

		createSnowFall({count: 4, color: ['#ff0000', '#00ff00']}).start();

		const context = getLastContext();

		runFrame(16);

		expect(context.fillStyle).toBe('#00ff00');
	});

	test('Fades the falling flakes by the opacity parameter', () => {
		// SLOW_SNOW: все снежинки одного размера, поэтому их собственная прозрачность — 1, и alpha равна слою
		createSnowFall({...SLOW_SNOW, opacity: 0.4}).start();

		const alphas = trackAlpha(getLastContext());

		runFrame(16);

		// Две снежинки под 0.4, затем слой сбрасывает alpha перед покровом
		expect(alphas).toEqual([0.4, 0.4, 1]);
	});

	test('update() changes the flake opacity on the fly', () => {
		const snow = createSnowFall(SLOW_SNOW);

		snow.start();

		const alphas = trackAlpha(getLastContext());

		runFrame(16);

		expect(alphas.slice(0, 2)).toEqual([1, 1]);

		snow.update({opacity: 0.25});
		runFrame(16 + FRAME_MS);

		expect(alphas.slice(3, 5)).toEqual([0.25, 0.25]);
	});

	test('Draws nothing above the top edge on the first frame: snow enters the screen from above', () => {
		createSnowFall({count: 20}).start();

		const context = getLastContext();

		runFrame(16);

		// arc(x, y, radius, ...): центр снежинки над верхним краем, нижний край не зашёл на экран
		for (const call of context.arc.mock.calls) {
			expect(call[1] + call[2]).toBeLessThan(0);
		}
	});

	test('Snow falls from above and fills the screen gradually', () => {
		const snow = createSnowFall(SLOW_SNOW);

		snow.start();
		runFrame(FIRST_FRAME_MS);

		const context = getLastContext();

		/** Положения снежинок в последнем кадре. */
		const getLastFrameY = () => context.arc.mock.calls.slice(-2).map(([, y]) => y);

		// Через 72 кадра снежинки прошли 360 px из 720: центр каждой ещё над верхним краем
		runFrames(72, FRAME_MS, FIRST_FRAME_MS);

		expect(getLastFrameY()).toEqual([expect.closeTo(-1.5, 5), expect.closeTo(-1.5, 5)]);

		// Через 145 кадров — на середине экрана
		runFrames(73, FRAME_MS, FIRST_FRAME_MS + (72 * FRAME_MS));

		expect(getLastFrameY()).toEqual([expect.closeTo(363.5, 5), expect.closeTo(363.5, 5)]);
		expect(snow.isActive()).toBe(true);
	});

	test('stop() removes the layer and cancels the animation', () => {
		const snow = createSnowFall(SLOW_SNOW);

		snow.start();
		snow.stop();

		expect(getCanvas()).toBe(null);
		expect(window.cancelAnimationFrame).toHaveBeenCalledWith(1);
		expect(isLoopRunning()).toBe(false);
		expect(snow.isActive()).toBe(false);
	});

	test('finish() removes at once the flakes that have not entered the screen yet', () => {
		const onFinish = vi.fn();
		const snow     = createSnowFall(SLOW_SNOW, {onFinish});

		snow.start();
		runFrame(FIRST_FRAME_MS);
		snow.finish();

		expect(getCanvas()).toBe(null);
		expect(onFinish).toHaveBeenCalledTimes(1);
	});

	test('finish() is soft: on-screen flakes keep falling, the layer goes once the last one has left', () => {
		const onFinish = vi.fn();
		const snow     = createSnowFall(SLOW_SNOW, {onFinish});
		const clock    = createClock();

		snow.start();
		clock.ticks((1 + ON_SCREEN_FRAMES));
		snow.finish();

		expect(getCanvas()).not.toBe(null);
		expect(snow.isActive()).toBe(true);
		expect(isLoopRunning()).toBe(true);
		expect(onFinish).not.toHaveBeenCalled();

		clock.ticks((GONE_FRAMES - 1));

		// Снежинки у самого низа (y = 718.5), но ещё видны
		expect(snow.isActive()).toBe(true);
		expect(onFinish).not.toHaveBeenCalled();

		clock.ticks(1);

		expect(getCanvas()).toBe(null);
		expect(onFinish).toHaveBeenCalledTimes(1);
		expect(isLoopRunning()).toBe(false);
	});

	test('start() after finish() makes the snow spawn again', () => {
		const snow  = createSnowFall(SLOW_SNOW);
		const clock = createClock();

		snow.start();
		clock.ticks((1 + ON_SCREEN_FRAMES));
		snow.finish();
		snow.start();

		const context = getLastContext();

		context.arc.mockClear();
		clock.tick();

		expect(snow.isActive()).toBe(true);
		expect(context.arc).toHaveBeenCalledTimes(2);
	});

	test('pause() stops the loop and resume() restarts it', () => {
		const snow = createSnowFall(SLOW_SNOW);

		snow.start();
		snow.pause();

		expect(isLoopRunning()).toBe(false);
		expect(window.cancelAnimationFrame).toHaveBeenCalledWith(1);

		snow.resume();

		expect(isLoopRunning()).toBe(true);
	});

	test('Stops the loop in a hidden tab and resumes it when the tab is visible again', () => {
		let isHidden = false;

		Object.defineProperty(document, 'hidden', {configurable: true, get: () => isHidden});

		createSnowFall(SLOW_SNOW).start();

		isHidden = true;
		document.dispatchEvent(new Event('visibilitychange'));

		expect(isLoopRunning()).toBe(false);

		isHidden = false;
		document.dispatchEvent(new Event('visibilitychange'));

		expect(isLoopRunning()).toBe(true);
	});

	test('prefers-reduced-motion: shows a static snowfall instead of the animation', () => {
		installBrowserMocks({reducedMotion: true});

		const snow = createSnowFall({count: 4});

		snow.start();

		const context = getLastContext();

		expect(isLoopRunning()).toBe(false);
		expect(context.arc).toHaveBeenCalledTimes(4);

		// Статичный снег распределён по всему экрану
		for (const call of context.arc.mock.calls) {
			expect(call[1]).toBeGreaterThanOrEqual(0);
			expect(call[1]).toBeLessThan(720);
		}

		// Без анимации снежинки не улетят сами — слой снимается сразу
		snow.finish();

		expect(getCanvas()).toBe(null);
	});

	test('Follows the reduced motion setting while running', () => {
		const snow = createSnowFall(SLOW_SNOW);

		snow.start();

		const mediaQuery = window.matchMedia.mock.results[0].value;
		const onChange   = mediaQuery.addEventListener.mock.calls.find(([event]) => 'change' === event);

		expect(onChange).toBeDefined();

		const handler = onChange[1];

		handler({matches: true});

		expect(isLoopRunning()).toBe(false);

		handler({matches: false});

		expect(isLoopRunning()).toBe(true);
	});

	test('Keeps the canvas crisp on window resize', () => {
		createSnowFall(SLOW_SNOW).start();

		setViewportSize(800, 600);
		window.dispatchEvent(new Event('resize'));

		expect(getCanvas().width).toBe(800);
		expect(getCanvas().height).toBe(600);
	});

	test('Works without matchMedia: old browsers and minimal environments', () => {
		window.matchMedia = undefined;

		createSnowFall(SLOW_SNOW).start();

		expect(isLoopRunning()).toBe(true);
	});

	test('Is disabled when a 2d canvas is unavailable', () => {
		installBrowserMocks({noCanvas: true});

		const snow = createSnowFall(SLOW_SNOW);

		snow.start();

		expect(getCanvas()).toBe(null);
		expect(snow.isActive()).toBe(false);
	});

	test('update() applies zIndex on the fly', () => {
		const snow = createSnowFall(SLOW_SNOW);

		snow.start();
		snow.update({zIndex: 5});

		expect(getCanvas().style.zIndex).toBe('5');
	});

	test('A negative zIndex puts the layer behind the page content', () => {
		createSnowFall({...SLOW_SNOW, zIndex: -1000}).start();

		expect(getCanvas().style.zIndex).toBe('-1000');
	});

	test('update() moves the layer behind the content and back', () => {
		const snow = createSnowFall(SLOW_SNOW);

		snow.start();

		snow.update({zIndex: -1000});

		expect(getCanvas().style.zIndex).toBe('-1000');

		snow.update({zIndex: 1000});

		expect(getCanvas().style.zIndex).toBe('1000');
	});

	test('Does nothing on stop() and finish() when not started', () => {
		const snow = createSnowFall(SLOW_SNOW);

		expect(() => {
			snow.finish();
			snow.stop();
			snow.pause();
			snow.resume();
			snow.update({wind: 5});
		}).not.toThrow();
	});
});
