import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {createFall} from '../src/createFall.js';
import {MAX_COUNT, moveFallingParticle} from '../src/particle.js';
import {getCanvas, getLastContext, installBrowserMocks, isLoopRunning, runFrame, runFrames, setBoxes, setViewportSize} from './helpers.js';

/** Параметры вида-двойника по умолчанию. */
const KIND_DEFAULTS = {minSize: 2, maxSize: 6, minSpeed: 20, maxSpeed: 60, wind: 15, color: '#ffffff', zIndex: 1000};

/** Плотность вида-двойника: одна частица на 9000 px², в пределах 1…1000. */
const KIND_DENSITY = {particleArea: 9000, minCount: 1, maxCount: 1000};

/** Создать частицу-двойник: на экране, чтобы её не убрал finish(). */
const createParticle = () => {
	return {x: 100, y: 100, radius: 3, speed: 50, swayAmplitude: 0, swayFrequency: 0, swayPhase: 0, colorIndex: 0, opacity: 1};
};

/** Создать мок покрова: на покрове всегда есть осадки (isEmpty → false), пока он не снят. */
const createSurface = () => ({
	getHeight: vi.fn(() => 0),
	deposit:   vi.fn(),
	update:    vi.fn(),
	melt:      vi.fn(),
	render:    vi.fn(),
	isEmpty:   vi.fn(() => false),
	resize:    vi.fn(),
});

/** Создать свой вид осадков со шпионами вместо видовых функций. */
const createKind = () => {
	return {
		id:              'test',
		defaults:        KIND_DEFAULTS,
		density:         KIND_DENSITY,
		createParticle:  vi.fn(createParticle),
		moveParticle:    vi.fn(() => true),
		renderParticles: vi.fn(),
		createSurface:   vi.fn(),
	};
};

/** Последние частицы, переданные виду на отрисовку. */
const getLastRenderedParticles = (kind) => {
	return kind.renderParticles.mock.calls.at(-1)[1];
};

/** Ветер, переданный виду в последнем кадре. */
const getLastWind = (kind) => {
	return kind.moveParticle.mock.calls.at(-1)[2];
};

describe('fall layer (a custom kind)', () => {
	beforeEach(() => {
		installBrowserMocks();
	});

	afterEach(() => {
		document.body.innerHTML = '';
	});

	describe('particles', () => {
		test('Creates no particles until started', () => {
			const kind = createKind();

			createFall(kind, {count: 3});

			expect(kind.createParticle).not.toHaveBeenCalled();
			expect(getCanvas()).toBe(null);
		});

		test('Creates the requested number of particles through the kind', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 3});

			fall.start();

			expect(kind.createParticle).toHaveBeenCalledTimes(3);
			expect(kind.createParticle).toHaveBeenCalledWith(1280, 720, {count: 3}, false);
		});

		test('Derives the particle count from the screen area and the kind density', () => {
			// 1280 × 720 / 9000 ≈ 102
			const kind = createKind();

			createFall(kind).start();

			expect(kind.createParticle).toHaveBeenCalledTimes(102);
		});

		test('Clamps a huge count to MAX_COUNT instead of creating every requested particle', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 1e6});

			expect(() => {
				fall.start();
			}).not.toThrow();

			runFrame(16);

			expect(kind.createParticle).toHaveBeenCalledTimes(MAX_COUNT);
			expect(getLastRenderedParticles(kind)).toHaveLength(MAX_COUNT);
		});

		test('Creates the particles spread over the screen when motion is reduced', () => {
			installBrowserMocks({reducedMotion: true});

			const kind = createKind();

			createFall(kind, {count: 3}).start();

			expect(kind.createParticle).toHaveBeenCalledWith(1280, 720, expect.any(Object), true);
		});

		test('update({count}) adds particles on the fly', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2});

			fall.start();
			runFrame(16);
			fall.update({count: 4});
			runFrame(32);

			expect(kind.createParticle).toHaveBeenCalledTimes(4);
			expect(getLastRenderedParticles(kind)).toHaveLength(4);
		});

		test('update({count}) trims the pool without touching the particles that stay', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 3});

			fall.start();
			runFrame(16);

			/** Частицы первого кадра. */
			const particles = getLastRenderedParticles(kind);

			fall.update({count: 1});
			runFrame(32);

			expect(getLastRenderedParticles(kind)).toEqual([particles[0]]);
		});

		test('Drops the particles that have left the screen once the fall is finishing', () => {
			const onFinish = vi.fn();
			const kind     = createKind();
			const fall     = createFall(kind, {count: 3}, {onFinish});

			fall.start();
			runFrame(16);

			// Первый кадр после завершения: вторая частица покидает экран
			kind.moveParticle.mockReturnValueOnce(true).mockReturnValueOnce(false).mockReturnValueOnce(true);

			fall.finish();
			runFrame(32);

			// В пуле остались две
			expect(getLastRenderedParticles(kind)).toHaveLength(2);
			expect(fall.isActive()).toBe(true);

			kind.moveParticle.mockReturnValue(false);

			runFrame(82);

			// Улетели все — слой снят
			expect(kind.renderParticles).toHaveBeenCalledTimes(2);
			expect(getCanvas()).toBe(null);
			expect(onFinish).toHaveBeenCalledTimes(1);
		});

		test('Does not spawn new particles once the fall is finishing, even when the count grows', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2});

			fall.start();
			runFrame(16);
			fall.finish();
			kind.createParticle.mockClear();
			fall.update({count: 10});

			expect(kind.createParticle).not.toHaveBeenCalled();
		});

		test('start() after finish() makes the particles spawn again', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2});

			fall.start();
			runFrame(16);
			fall.finish();
			fall.start();
			fall.update({count: 3});

			expect(kind.createParticle).toHaveBeenCalledTimes(3);
		});
	});

	describe('speedMultiplier', () => {
		test('Leaves the time step as is by default', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2});

			fall.start();
			runFrame(16);
			kind.moveParticle.mockClear();
			runFrame(32);

			expect(kind.moveParticle).toHaveBeenCalledTimes(2);
			expect(kind.moveParticle.mock.calls[0][1]).toBeCloseTo(0.016, 12);
		});

		test('Moves the particles with the time step scaled by the multiplier', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 3, speedMultiplier: 2});

			fall.start();
			runFrame(16);
			kind.moveParticle.mockClear();
			runFrame(32);

			expect(kind.moveParticle).toHaveBeenCalledTimes(3);
			expect(kind.moveParticle).toHaveBeenCalledWith(expect.anything(), 0.032, expect.any(Number), 1280, 720, true, null, []);
		});

		test('Applies a new multiplier from update() on the next frame', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2, speedMultiplier: 2});

			fall.start();
			runFrame(16);
			fall.update({speedMultiplier: 0.5});
			kind.moveParticle.mockClear();
			runFrame(32);

			expect(kind.moveParticle).toHaveBeenCalledWith(expect.anything(), 0.008, expect.any(Number), 1280, 720, true, null, []);
		});

		test.each([0, -2, Number.NaN, Number.POSITIVE_INFINITY])('Treats the multiplier %p as 1', (multiplier) => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2, speedMultiplier: multiplier});

			fall.start();
			runFrame(16);
			kind.moveParticle.mockClear();
			runFrame(32);

			expect(kind.moveParticle.mock.calls[0][1]).toBeCloseTo(0.016, 12);
		});

		test('Caps the time step after a long pause so the particles do not jump', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2});

			fall.start();
			runFrame(16);
			kind.moveParticle.mockClear();
			runFrame(6016);

			expect(kind.moveParticle.mock.calls[0][1]).toBe(0.05);
		});

		test('Keeps the surface on real time while the particles move faster', () => {
			const surface = createSurface();
			const kind    = createKind();
			const fall    = createFall(kind, {count: 2, settle: true, speedMultiplier: 3});

			kind.createSurface.mockReturnValue(surface);

			fall.start();
			runFrame(16);
			kind.moveParticle.mockClear();
			surface.melt.mockClear();
			runFrame(32);

			expect(kind.moveParticle).toHaveBeenCalledWith(expect.anything(), 0.048, expect.any(Number), 1280, 720, true, surface, []);
			expect(surface.melt).toHaveBeenCalledTimes(1);
			expect(surface.melt).toHaveBeenCalledWith(0.016, false);
		});
	});

	describe('pixelRatio', () => {
		afterEach(() => {
			delete window.devicePixelRatio;
			setViewportSize(1280, 720);
		});

		/** Плотность пикселей, переданная виду в последнем кадре. */
		const getLastPixelRatio = (kind) => {
			return kind.renderParticles.mock.calls.at(-1)[3];
		};

		test('Draws in CSS pixels by default: the canvas is as large as its CSS size', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2});

			fall.start();
			runFrame(16);

			expect(getCanvas().width).toBe(1280);
			expect(getCanvas().height).toBe(720);
			expect(getLastContext().setTransform).toHaveBeenLastCalledWith(1, 0, 0, 1, 0, 0);
			expect(getLastPixelRatio(kind)).toBe(1);
		});

		test('Stays in CSS pixels on a retina screen: the default does not pay for sharpness', () => {
			Object.defineProperty(window, 'devicePixelRatio', {configurable: true, value: 2});

			const kind = createKind();
			const fall = createFall(kind, {count: 2});

			fall.start();
			runFrame(16);

			expect(getCanvas().width).toBe(1280);
			expect(getLastPixelRatio(kind)).toBe(1);
		});

		test('Scales the canvas by pixelRatio on a retina screen and hands the ratio to the kind and the surface', () => {
			Object.defineProperty(window, 'devicePixelRatio', {configurable: true, value: 2});

			const surface = createSurface();
			const kind    = createKind();
			const fall    = createFall(kind, {count: 2, pixelRatio: 2, settle: true});

			kind.createSurface.mockReturnValue(surface);

			fall.start();
			runFrame(16);

			expect(getCanvas().width).toBe(2560);
			expect(getCanvas().height).toBe(1440);
			expect(getLastContext().setTransform).toHaveBeenLastCalledWith(2, 0, 0, 2, 0, 0);
			expect(getLastPixelRatio(kind)).toBe(2);
			expect(surface.render).toHaveBeenLastCalledWith(expect.anything(), 1280, 720, ['#ffffff'], 2);
		});

		test('Keeps a fractional ratio: 1.5 on a retina screen', () => {
			Object.defineProperty(window, 'devicePixelRatio', {configurable: true, value: 2});

			const kind = createKind();
			const fall = createFall(kind, {count: 2, pixelRatio: 1.5});

			fall.start();
			runFrame(16);

			expect(getCanvas().width).toBe(1920);
			expect(getCanvas().height).toBe(1080);
			expect(getLastContext().setTransform).toHaveBeenLastCalledWith(1.5, 0, 0, 1.5, 0, 0);
			expect(getLastPixelRatio(kind)).toBe(1.5);
		});

		test('Never exceeds the screen: pixelRatio 2 on a plain screen draws in CSS pixels', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2, pixelRatio: 2});

			fall.start();
			runFrame(16);

			expect(getCanvas().width).toBe(1280);
			expect(getLastContext().setTransform).toHaveBeenLastCalledWith(1, 0, 0, 1, 0, 0);
			expect(getLastPixelRatio(kind)).toBe(1);
		});

		test.each([
			[5, 2],
			[3, 2],
			[0.5, 1],
			[0, 1],
			[-1, 1],
			[Number.NaN, 1],
			[Number.POSITIVE_INFINITY, 1],
		])('Clamps pixelRatio %p on a 3x screen to %p', (pixelRatio, expected) => {
			Object.defineProperty(window, 'devicePixelRatio', {configurable: true, value: 3});

			const kind = createKind();
			const fall = createFall(kind, {count: 2, pixelRatio});

			fall.start();
			runFrame(16);

			expect(getCanvas().width).toBe(1280 * expected);
			expect(getLastPixelRatio(kind)).toBe(expected);
		});

		test('update({pixelRatio}) resizes the running layer on the fly', () => {
			Object.defineProperty(window, 'devicePixelRatio', {configurable: true, value: 2});

			const kind = createKind();
			const fall = createFall(kind, {count: 2});

			fall.start();
			runFrame(16);

			expect(getCanvas().width).toBe(1280);

			fall.update({pixelRatio: 2});
			runFrame(33);

			expect(getCanvas().width).toBe(2560);
			expect(getLastContext().setTransform).toHaveBeenLastCalledWith(2, 0, 0, 2, 0, 0);
			expect(getLastPixelRatio(kind)).toBe(2);

			fall.update({pixelRatio: 1});
			runFrame(50);

			expect(getCanvas().width).toBe(1280);
			expect(getLastPixelRatio(kind)).toBe(1);
		});

		test('update({pixelRatio}) repaints a paused layer at once: resizing clears the canvas', () => {
			Object.defineProperty(window, 'devicePixelRatio', {configurable: true, value: 2});

			const kind = createKind();
			const fall = createFall(kind, {count: 2});

			fall.start();
			runFrame(16);
			fall.pause();
			kind.renderParticles.mockClear();

			fall.update({pixelRatio: 2});

			expect(kind.renderParticles).toHaveBeenCalledTimes(1);
			expect(getLastPixelRatio(kind)).toBe(2);
		});

		test('Keeps the pixel ratio when the window is resized: the canvas follows in device pixels', () => {
			Object.defineProperty(window, 'devicePixelRatio', {configurable: true, value: 2});

			const kind = createKind();
			const fall = createFall(kind, {count: 2, pixelRatio: 2});

			fall.start();
			setViewportSize(800, 600);
			window.dispatchEvent(new Event('resize'));

			expect(getCanvas().width).toBe(1600);
			expect(getCanvas().height).toBe(1200);
			expect(getLastContext().setTransform).toHaveBeenLastCalledWith(2, 0, 0, 2, 0, 0);
		});
	});

	describe('fps', () => {
		/** Интервал кадров экрана 120 Гц, мс. */
		const FRAME_120HZ_MS = (1000 / 120);

		/** Интервал кадров экрана 60 Гц, мс. */
		const FRAME_60HZ_MS = (1000 / 60);

		/** Число показанных кадров: каждый показанный кадр — одна отрисовка. */
		const getShownFrames = (kind) => kind.renderParticles.mock.calls.length;

		test('Shows every frame of a 60 Hz screen at the default limit', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2});

			fall.start();
			runFrames(120, FRAME_60HZ_MS);

			expect(getShownFrames(kind)).toBe(120);
		});

		test('Tolerates timer jitter: a frame a fraction of a millisecond early is still shown', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2});

			fall.start();

			// Как в браузере: кадры 60 Гц с дрожанием в треть миллисекунды — то 16, то 17
			[0, 17, 33, 50, 67, 83, 100, 117, 133].forEach(runFrame);

			expect(getShownFrames(kind)).toBe(9);
		});

		test('Halves a 120 Hz screen down to 60 frames per second at the default limit', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2});

			fall.start();
			runFrames(120, FRAME_120HZ_MS);

			expect(getShownFrames(kind)).toBe(60);
		});

		test('Shows every frame of a 120 Hz screen with fps: 120', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2, fps: 120});

			fall.start();
			runFrames(120, FRAME_120HZ_MS);

			expect(getShownFrames(kind)).toBe(120);
		});

		test('Throttles a 60 Hz screen down to 30 frames per second with fps: 30', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2, fps: 30});

			fall.start();
			runFrames(120, FRAME_60HZ_MS);

			expect(getShownFrames(kind)).toBe(60);
		});

		test('Keeps the real-time pace on a 144 Hz screen: 60 frames per second on average, not 48', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2});

			fall.start();

			// Две секунды по 144 кадра
			runFrames(288, (1000 / 144));

			expect(getShownFrames(kind)).toBe(120);
		});

		test('Moves the particles for all the skipped time in the next shown frame', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2});

			fall.start();
			// Экран 120 Гц: показаны 8.33, 25, 41.67, 58.33
			runFrames(7, FRAME_120HZ_MS);
			kind.moveParticle.mockClear();
			runFrames(2, FRAME_120HZ_MS, (7 * FRAME_120HZ_MS));

			// Кадр 66.67 пропущен, кадр 75 показан и двигает частицы за оба — 16.67 мс
			expect(kind.moveParticle).toHaveBeenCalledTimes(2);
			expect(kind.moveParticle.mock.calls[0][1]).toBeCloseTo(FRAME_60HZ_MS / 1000, 6);
		});

		test('Does not slow down at fps: 30: the step is the full 33 ms, within the frame cap', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2, fps: 30});

			fall.start();
			[0, FRAME_60HZ_MS].forEach(runFrame);
			kind.moveParticle.mockClear();
			runFrame((2 * FRAME_60HZ_MS));

			// Кадр 16.67 пропущен, кадр 33.33 показан
			expect(kind.moveParticle).toHaveBeenCalledTimes(2);
			expect(kind.moveParticle.mock.calls[0][1]).toBeCloseTo((1000 / 30) / 1000, 6);
		});

		test('Floors the limit at 20: fps: 5 is shown at 20 frames per second with the full 50 ms step', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2, fps: 5});

			fall.start();
			runFrames(120, FRAME_60HZ_MS);

			expect(getShownFrames(kind)).toBe(40);
			expect(kind.moveParticle.mock.calls.at(-1)[1]).toBeCloseTo(0.05, 6);
		});

		test('Caps the limit at 120: a 240 Hz screen is shown at 120 frames per second', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2, fps: 240});

			fall.start();
			runFrames(120, (FRAME_120HZ_MS / 2));

			expect(getShownFrames(kind)).toBe(60);
		});

		test.each([0, -30, Number.NaN, Number.POSITIVE_INFINITY])('Treats the limit %p as 60', (fps) => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2, fps});

			fall.start();
			runFrames(120, FRAME_120HZ_MS);

			expect(getShownFrames(kind)).toBe(60);
		});

		test('update({fps}) applies from the very next frame', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2, fps: 30});

			fall.start();
			runFrames(4, FRAME_60HZ_MS);

			// 16.67, 33.33, 50, 66.67 → показаны два: 16.67 и 50
			expect(getShownFrames(kind)).toBe(2);

			fall.update({fps: 60});
			runFrames(4, FRAME_60HZ_MS, (4 * FRAME_60HZ_MS));

			// 83.33 показан сразу, затем 100, 116.67, 133.33
			expect(getShownFrames(kind)).toBe(6);
		});

		test('Reschedules after a stall instead of catching up with a burst', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2});

			fall.start();

			// Долгая задача задержала кадр на полсекунды, а дальше экран пошёл вдвое чаще — 120 Гц
			[0, FRAME_60HZ_MS, 500, (500 + FRAME_120HZ_MS), (500 + (2 * FRAME_120HZ_MS)), (500 + (3 * FRAME_120HZ_MS)), (500 + (4 * FRAME_120HZ_MS))].forEach(runFrame);

			// Показаны 0, 16.67, 500, 516.67, 533.33: после задержки слой не навёрстывает пропущенное кадрами вдвое чаще
			expect(getShownFrames(kind)).toBe(5);
		});

		test('Shows the first frame after resume() whatever the schedule was', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2});

			fall.start();
			runFrame(16);
			fall.pause();
			kind.moveParticle.mockClear();
			fall.resume();
			runFrame(17);

			// Без сброса расписания кадр 17 был бы раньше следующего показанного (32.67) и пропустился бы
			expect(kind.moveParticle).toHaveBeenCalledTimes(2);
		});
	});

	describe('wind', () => {
		test('Blows with half the strength in the calm and the full strength in a gust', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 1, wind: 10});

			fall.start();
			runFrame(16);

			// Первый кадр: время 0, штиль
			expect(getLastWind(kind)).toBe(5);

			// Через 3.9 секунды порыв на пике: sin(3.9 × 0.4) ≈ 1
			runFrames(78, 50, 16);

			expect(getLastWind(kind)).toBeCloseTo(10, 3);
		});

		test('Takes the wind from the kind defaults unless the params give one', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 1});

			fall.start();
			runFrame(16);

			// Кадр с нулевым временем — штиль, половина силы ветра вида
			expect(getLastWind(kind)).toBe(7.5);
		});

		test('update({wind}) applies from the next frame', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 1, wind: 10});

			fall.start();
			fall.update({wind: -20});
			runFrame(16);

			expect(getLastWind(kind)).toBe(-10);
		});

		describe('wind as a range', () => {
			afterEach(() => {
				vi.restoreAllMocks();
			});

			test('Wanders randomly within the range instead of the sinusoid', () => {
				const kind   = createKind();
				const random = vi.spyOn(Math, 'random').mockReturnValue(0.75);
				const fall   = createFall(kind, {count: 1, wind: {min: -80, max: 80}});

				fall.start();
				runFrame(16);

				// Первый кадр — штиль: ветер начинает гулять с нуля
				expect(getLastWind(kind)).toBe(0);

				// 2.5 секунды — половина перехода к цели 40: -80 + 0.75 × 160
				runFrames(50, 50, 16);

				expect(getLastWind(kind)).toBeCloseTo(20, 5);
				expect(random).toHaveBeenCalled();
			});

			test('Switching from a constant wind to a range continues from the current wind without a jump', () => {
				const kind   = createKind();
				const random = vi.spyOn(Math, 'random').mockReturnValue(0.75);
				const fall   = createFall(kind, {count: 1, wind: 10});

				fall.start();
				runFrame(16);

				// Штиль: половина силы — 5
				expect(getLastWind(kind)).toBe(5);

				fall.update({wind: {min: -80, max: 80}});
				runFrames(10, 50, 16);

				// Ветер стартует с 5 и за 0.5 с лишь сдвигается к цели 40: 5 + 35 × smoothstep(0.1)
				expect(getLastWind(kind)).toBeCloseTo(5.98, 2);
			});

			test('Changing the range keeps the wind going without a jump', () => {
				const kind   = createKind();
				const random = vi.spyOn(Math, 'random').mockReturnValue(0.75);
				const fall   = createFall(kind, {count: 1, wind: {min: -80, max: 80}});

				fall.start();
				runFrame(16);
				runFrames(50, 50, 16);

				expect(getLastWind(kind)).toBeCloseTo(20, 5);

				// Цель 40 теперь за пределами диапазона — остаётся на его границе, а ветер не скачет
				fall.update({wind: {min: -10, max: 10}});
				runFrames(1, 50, 2516);

				expect(getLastWind(kind)).toBeCloseTo(20, 1);
			});

			test('Switching back to a number returns the gusty sinusoid', () => {
				const kind   = createKind();
				const random = vi.spyOn(Math, 'random').mockReturnValue(0.75);
				const fall   = createFall(kind, {count: 1, wind: {min: -80, max: 80}});

				fall.start();
				runFrame(16);
				runFrames(10, 50, 16);

				fall.update({wind: 10});
				runFrames(10, 50, 516);

				// 10 × (0.5 + 0.5 × sin(0.4 × 1 с)): сила синусоидой от времени слоя (20 кадров по 50 мс)
				expect(getLastWind(kind)).toBeCloseTo((10 * (0.5 + (0.5 * Math.sin(0.4)))), 5);
			});

			test('stop() resets the wandering wind: a new start begins from calm', () => {
				const kind   = createKind();
				const random = vi.spyOn(Math, 'random').mockReturnValue(0.75);
				const fall   = createFall(kind, {count: 1, wind: {min: -80, max: 80}});

				fall.start();
				runFrame(16);
				runFrames(50, 50, 16);

				expect(getLastWind(kind)).toBeCloseTo(20, 5);

				fall.stop();
				fall.start();
				runFrame(2000);

				expect(getLastWind(kind)).toBe(0);
			});
		});
	});

	describe('colors', () => {
		test('Hands the resolved palette to the kind renderer', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2, color: ['#ff0000', '#00ff00']});

			fall.start();
			runFrame(16);

			expect(kind.renderParticles).toHaveBeenLastCalledWith(expect.anything(), expect.any(Array), ['#ff0000', '#00ff00'], 1, 1);
		});

		test('Falls back to the kind default color', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2});

			fall.start();
			runFrame(16);

			expect(kind.renderParticles).toHaveBeenLastCalledWith(expect.anything(), expect.any(Array), ['#ffffff'], 1, 1);
		});

		test('Recolors the layer on the fly via update()', () => {
			const kind = createKind();
			const fall = createFall(kind, {count: 2, color: ['#ff0000', '#00ff00']});

			fall.start();
			runFrame(16);
			fall.update({color: '#0000ff'});
			runFrame(32);

			expect(kind.renderParticles).toHaveBeenLastCalledWith(expect.anything(), expect.any(Array), ['#0000ff'], 1, 1);
		});
	});

	describe('settle', () => {
		test('Creates the surface from settle params and hands it to the particles', () => {
			const surface = createSurface();
			const kind    = createKind();
			const fall    = createFall(kind, {count: 2, settle: {maxHeight: 30}});

			kind.createSurface.mockReturnValue(surface);

			fall.start();
			runFrame(16);

			expect(kind.createSurface).toHaveBeenCalledTimes(1);
			expect(kind.createSurface).toHaveBeenCalledWith(1280, {maxHeight: 30});
			expect(kind.moveParticle).toHaveBeenLastCalledWith(expect.anything(), 0, expect.any(Number), 1280, 720, true, surface, []);
			expect(surface.render).toHaveBeenCalledTimes(1);
			expect(surface.render).toHaveBeenCalledWith(expect.anything(), 1280, 720, ['#ffffff'], 1);
		});

		test('Removes the surface once settle is switched off via update()', () => {
			const surface = createSurface();
			const kind    = createKind();
			const fall    = createFall(kind, {count: 2, settle: true});

			kind.createSurface.mockReturnValue(surface);

			fall.start();
			runFrame(16);
			fall.update({settle: false});
			kind.moveParticle.mockClear();
			runFrame(32);

			expect(kind.moveParticle).toHaveBeenLastCalledWith(expect.anything(), 0.016, expect.any(Number), 1280, 720, true, null, []);
		});

		test('Reconfigures the existing surface instead of recreating it', () => {
			const surface = createSurface();
			const kind    = createKind();
			const fall    = createFall(kind, {count: 2, settle: true});

			kind.createSurface.mockReturnValue(surface);

			fall.start();
			fall.update({settle: {maxHeight: 20, meltRate: 2}});

			expect(kind.createSurface).toHaveBeenCalledTimes(1);
			expect(surface.update).toHaveBeenCalledWith({maxHeight: 20, meltRate: 2});
		});

		test('Melts the surface faster once the fall is finishing', () => {
			const surface = createSurface();
			const kind    = createKind();
			const fall    = createFall(kind, {count: 2, settle: true});

			kind.createSurface.mockReturnValue(surface);

			fall.start();
			runFrame(16);
			fall.finish();
			surface.melt.mockClear();
			runFrame(32);

			expect(surface.melt).toHaveBeenCalledWith(0.016, true);
		});

		test('Finishes at once when the surface is already empty', () => {
			const onFinish = vi.fn();
			const surface  = createSurface();
			const kind     = createKind();
			const fall     = createFall(kind, {count: 0, settle: true}, {onFinish});

			surface.isEmpty.mockReturnValue(true);
			kind.createSurface.mockReturnValue(surface);

			fall.start();
			fall.finish();

			expect(getCanvas()).toBe(null);
			expect(onFinish).toHaveBeenCalledTimes(1);
		});

		test('Waits for the surface to melt before removing the layer', () => {
			const onFinish = vi.fn();
			const surface  = createSurface();
			const kind     = createKind();
			const fall     = createFall(kind, {count: 0, settle: true}, {onFinish});

			kind.createSurface.mockReturnValue(surface);

			fall.start();
			runFrame(16);
			fall.finish();

			// Частиц нет, но на покрове ещё есть осадки — слой остаётся
			expect(getCanvas()).not.toBe(null);

			surface.isEmpty.mockReturnValue(true);

			runFrame(32);

			expect(getCanvas()).toBe(null);
			expect(onFinish).toHaveBeenCalledTimes(1);
		});

		test('Forwards window resize to the surface', () => {
			const surface = createSurface();
			const kind    = createKind();
			const fall    = createFall(kind, {count: 2, settle: true});

			kind.createSurface.mockReturnValue(surface);

			fall.start();
			window.dispatchEvent(new Event('resize'));

			expect(surface.resize).toHaveBeenCalledWith(1280);
		});
	});

	describe('zIndex', () => {
		test('Takes the default from the kind', () => {
			createFall(createKind(), {count: 2}).start();

			expect(getCanvas().style.zIndex).toBe('1000');
		});

		test('update() applies zIndex on the fly', () => {
			const fall = createFall(createKind(), {count: 2});

			fall.start();
			fall.update({zIndex: 5});

			expect(getCanvas().style.zIndex).toBe('5');
		});
	});

	describe('exclude', () => {
		/** Создать исключённый элемент в документе с заданными границами. */
		const createExcluded = (id, box) => {
			const element = document.createElement('div');

			element.id = id;
			document.body.appendChild(element);
			setBoxes(element, box);

			return element;
		};

		/** Сделать границы элемента подвижными: box.top задаёт верхний край, как при прокрутке страницы. */
		const makeScrollable = (card) => {
			const box = {top: 0};

			card.getBoundingClientRect = () => ({left: 0, top: box.top, right: 100, bottom: (40 + box.top)});

			return box;
		};

		/** Вытертые из слоя дырки за последний кадр: все clearRect, кроме очистки всего слоя в начале кадра. */
		const getErasedRects = () => {
			return getLastContext().clearRect.mock.calls.filter(([x, y]) => (0 !== x || 0 !== y));
		};

		test('Draws the whole screen when exclude is not set', () => {
			createFall(createKind(), {count: 1}).start();
			runFrame(16);

			// Только очистка слоя в начале кадра
			expect(getLastContext().clearRect).toHaveBeenCalledTimes(1);
			expect(getLastContext().clearRect).toHaveBeenCalledWith(0, 0, 1280, 720);
		});

		test('Erases the excluded elements out of the layer after drawing', () => {
			createExcluded('news', {left: 10, top: 20, right: 110, bottom: 60});

			const kind = createKind();

			createFall(kind, {count: 1, exclude: '#news'}).start();
			runFrame(16);

			const context     = getLastContext();
			const eraseOrders = context.clearRect.mock.invocationCallOrder;
			const drawOrder   = kind.renderParticles.mock.invocationCallOrder[0];

			// Запас 1 px и округление наружу: 10…110 × 20…60 -> 9…111 × 19…61
			expect(context.clearRect).toHaveBeenCalledWith(9, 19, 102, 42);
			// Сначала частицы нарисованы, затем дырка вытерта
			expect(eraseOrders[0]).toBeLessThan(drawOrder);
			expect(eraseOrders[1]).toBeGreaterThan(drawOrder);
			expect(context.clip).not.toHaveBeenCalled();
		});

		test('Erases overlapping elements completely: a card passing under a sticky header', () => {
			createExcluded('header', {left: 0, top: 0, right: 1280, bottom: 60});
			createExcluded('news', {left: 0, top: 40, right: 300, bottom: 140});

			createFall(createKind(), {count: 1, exclude: ['#header', '#news']}).start();
			runFrame(16);

			// Полоса перекрытия (y 40…60) попадает в оба прямоугольника - маска-клип по even-odd рисовал бы на ней снег
			expect(getLastContext().clearRect).toHaveBeenCalledWith(-1, -1, 1282, 62);
			expect(getLastContext().clearRect).toHaveBeenCalledWith(-1, 39, 302, 102);
		});

		test('Rebuilds the holes from fresh boxes every frame: they follow a scrolled element', () => {
			// Границы меняются, как при прокрутке, событий нет: дырки должны съехать сами, измерением в кадре
			const box  = makeScrollable(createExcluded('news', {left: 0, top: 0, right: 100, bottom: 40}));

			createFall(createKind(), {count: 1, exclude: '#news'}).start();
			runFrame(16);

			box.top = 300;
			runFrame(32);

			expect(getLastContext().clearRect).toHaveBeenLastCalledWith(-1, 299, 102, 42);
		});

		test('update({exclude}) switches the holes on and off on the fly', () => {
			createExcluded('news', {left: 10, top: 20, right: 110, bottom: 60});

			const fall = createFall(createKind(), {count: 1});

			fall.start();
			runFrame(16);

			expect(getErasedRects()).toEqual([]);

			fall.update({exclude: '#news'});
			getLastContext().clearRect.mockClear();
			runFrame(32);

			expect(getErasedRects()).toEqual([[9, 19, 102, 42]]);

			fall.update({exclude: []});
			getLastContext().clearRect.mockClear();
			runFrame(48);

			expect(getErasedRects()).toEqual([]);
		});

		test('Repaints a paused layer on scroll so the holes stay on their elements', () => {
			const box  = makeScrollable(createExcluded('news', {left: 0, top: 0, right: 100, bottom: 40}));
			const fall = createFall(createKind(), {count: 1, exclude: '#news'});

			fall.start();
			runFrame(16);
			fall.pause();
			getLastContext().clearRect.mockClear();

			// Цикл стоит: без прокрутки кадр не перерисовывается
			runFrame(32);

			expect(getLastContext().clearRect).not.toHaveBeenCalled();

			box.top = 300;
			// Прокрутка страницы: слой слушает document
			document.dispatchEvent(new Event('scroll'));
			runFrame(48);

			expect(getLastContext().clearRect).toHaveBeenLastCalledWith(-1, 299, 102, 42);

			// Слой слушает прокрутку до stop(): останавливаем, чтобы не влиял на следующие тесты
			fall.stop();
		});

		test('Repaints a reduced-motion layer on scroll of an inner container', () => {
			installBrowserMocks({reducedMotion: true});

			const card = createExcluded('news', {left: 0, top: 0, right: 100, bottom: 40});
			const box  = makeScrollable(card);
			const fall = createFall(createKind(), {count: 1, exclude: '#news'});

			fall.start();
			getLastContext().clearRect.mockClear();

			// Прокрутка внутреннего контейнера: событие не всплывает, но доходит до document в capture-фазе
			box.top = 300;
			card.dispatchEvent(new Event('scroll'));
			runFrame(16);

			expect(getLastContext().clearRect).toHaveBeenLastCalledWith(-1, 299, 102, 42);

			// Слой слушает прокрутку до stop(): останавливаем, чтобы не влиял на следующие тесты
			fall.stop();
		});

		test('Does not schedule extra frames on scroll while animated: the loop measures the holes itself', () => {
			createExcluded('news', {left: 10, top: 20, right: 110, bottom: 60});

			const fall = createFall(createKind(), {count: 1, exclude: '#news'});

			fall.start();
			runFrame(16);

			// Запуск цикла и первый кадр - по одному rAF; прокрутка в анимированном режиме третьего не добавляет
			expect(window.requestAnimationFrame).toHaveBeenCalledTimes(2);

			document.dispatchEvent(new Event('scroll'));

			expect(window.requestAnimationFrame).toHaveBeenCalledTimes(2);

			fall.stop();
		});

		test('stop() releases the document observer', () => {
			const disconnectSpy = vi.spyOn(MutationObserver.prototype, 'disconnect');

			const fall = createFall(createKind(), {count: 1, exclude: '.card'});

			fall.start();
			fall.stop();

			expect(disconnectSpy).toHaveBeenCalledTimes(1);

			disconnectSpy.mockRestore();
		});
	});

	describe('settleOn', () => {
		/** Создать элемент-платформу с заданными границами. */
		const createRoofed = (id, box) => {
			const element = document.createElement('div');

			element.id = id;
			document.body.appendChild(element);
			setBoxes(element, box);

			return element;
		};

		/** Создать покров-крышу со шпионами: пуст по умолчанию, чтобы не держать слой после finish. */
		const createRoof = () => {
			return {
				getHeight: vi.fn(() => 0),
				deposit:   vi.fn(),
				update:    vi.fn(),
				melt:      vi.fn(),
				render:    vi.fn(),
				isEmpty:   vi.fn(() => true),
				resize:    vi.fn(),
				shakeOff:  vi.fn(() => []),
			};
		};

		test('Builds a roof cover per element with platform defaults', () => {
			const kind = createKind();
			const roof = createRoof();

			kind.createSurface = vi.fn(() => roof);

			createRoofed('card', {left: 0, top: 200, right: 300, bottom: 400});

			createFall(kind, {count: 1, settleOn: '#card'}).start();
			runFrame(16);

			// Крыша тоньше земли (10 px) и с мелким вкладом; таяние - по приходу снега, как у земляного покрова
			expect(kind.createSurface).toHaveBeenCalledWith(300, {maxHeight: 10, depositScale: 0.5});
		});

		test('Passes only resting platforms to the kind: calmSeconds gates the landing', () => {
			const kind = createKind();

			kind.createSurface = vi.fn(createRoof);

			createRoofed('card', {left: 0, top: 200, right: 300, bottom: 400});

			createFall(kind, {count: 1, settleOn: '#card'}).start();
			runFrame(16);

			// Свежая платформа ещё не выстояла паузу покоя
			expect(kind.moveParticle).toHaveBeenLastCalledWith(expect.anything(), 0, expect.any(Number), 1280, 720, true, null, []);

			runFrames(250, 16, 16);

			const resting = kind.moveParticle.mock.calls.at(-1)[7];

			expect(resting).toHaveLength(1);
			expect(resting[0]).toMatchObject({left: 0, top: 200, width: 300});
		});

		test('A flake lands on the rested roof and leaves its deposit there', () => {
			const kind = createKind();
			const roof = createRoof();

			kind.createSurface = vi.fn(() => roof);
			kind.moveParticle  = vi.fn(moveFallingParticle);

			createRoofed('card', {left: 0, top: 300, right: 300, bottom: 500});

			// Частица стартует с y = 100 и падает на 50 px/с: крышу на y = 300 она достигает за ~4 с, позже паузы покоя
			createFall(kind, {count: 1, settleOn: '#card'}).start();
			runFrames(400, 16);

			expect(roof.deposit).toHaveBeenCalledTimes(1);
			expect(roof.deposit).toHaveBeenCalledWith(expect.any(Number), expect.objectContaining({radius: 3}));
		});

		test('A flake flies through a moving roof: no landing during calmSeconds', () => {
			const kind = createKind();
			const roof = createRoof();

			kind.createSurface = vi.fn(() => roof);
			kind.moveParticle  = vi.fn(moveFallingParticle);

			const card = createRoofed('card', {left: 0, top: 300, right: 300, bottom: 500});

			createFall(kind, {count: 1, settleOn: '#card'}).start();

			for (let frame = 1; frame <= 200; frame++) {
				// Элемент едет вниз, как при прокрутке: платформа никогда не стоит на месте
				setBoxes(card, {left: 0, top: (300 + frame), right: 300, bottom: (500 + frame)});
				runFrame(frame * 16);
			}

			expect(roof.deposit).not.toHaveBeenCalled();
		});

		test('An element leaving its position shakes the roof into debris that renders over the layer', () => {
			const kind = createKind();
			const roof = createRoof();

			kind.createSurface = vi.fn(() => roof);

			const card = createRoofed('card', {left: 0, top: 200, right: 300, bottom: 400});

			createFall(kind, {count: 1, settleOn: '#card'}).start();
			runFrames(10, 16);

			roof.shakeOff.mockReturnValue([{x: 10, y: -2, radius: 2, opacity: 1}]);

			setBoxes(card, {left: 0, top: 400, right: 300, bottom: 600});

			kind.renderParticles.mockClear();
			runFrame(176);

			// Второй вызов отрисовки - стрях: частица вида с патчем платформы и импульсом разлёта
			const debris = kind.renderParticles.mock.calls.at(-1)[1];

			expect(debris).toHaveLength(1);
			// x уже сдвинут импульсом разлёта за первый кадр, y ещё на месте: vy стряха не подкидывает
			expect(debris[0]).toMatchObject({y: 198, radius: 2, opacity: 1});
			expect(Math.abs(debris[0].vx)).toBeLessThanOrEqual(80);
		});

		test('Debris rains down, marks the ground and disappears', () => {
			const kind  = createKind();
			const roof  = createRoof();
			const ground = createSurface();

			// createSurface общий: ширина 300 - крыша, ширина слоя - земля
			kind.createSurface = vi.fn((width) => (300 === width ? roof : ground));
			kind.moveParticle  = vi.fn(moveFallingParticle);

			const card = createRoofed('card', {left: 0, top: 200, right: 300, bottom: 400});

			createFall(kind, {count: 1, settle: true, settleOn: '#card'}).start();
			runFrames(10, 16);

			ground.deposit.mockClear();
			roof.shakeOff.mockReturnValue([{x: 10, y: -2, radius: 2, opacity: 1}]);

			setBoxes(card, {left: 0, top: -200, right: 300, bottom: 0});
			runFrames(1200, 16, 160);

			// Стрях долетает до земли и оставляет на ней свой вклад - и сам исчезает
			expect(ground.deposit).toHaveBeenCalledWith(expect.any(Number), expect.objectContaining({radius: 2}));

			const lastFrame = kind.renderParticles.mock.calls.at(-1)[1];

			expect(lastFrame.some((particle) => (2 === particle.radius))).toBe(false);
		});

		test('Debris lands on a lower rested roof on its way down', () => {
			const kind   = createKind();
			const upper  = createRoof();
			const lower  = createRoof();

			// createSurface общий: ширина 300 - верхняя крыша, 400 - нижняя
			kind.createSurface = vi.fn((width) => (300 === width ? upper : lower));
			kind.moveParticle  = vi.fn(moveFallingParticle);

			const top = createRoofed('top', {left: 0, top: 200, right: 300, bottom: 300});

			createRoofed('bottom', {left: 0, top: 400, right: 400, bottom: 500});

			createFall(kind, {count: 1, settleOn: ['#top', '#bottom']}).start();

			// Обе крыши выстаивают паузу покоя
			runFrames(250, 16, 16);

			upper.deposit.mockClear();
			lower.deposit.mockClear();
			upper.shakeOff.mockReturnValue([{x: 150, y: -2, radius: 2, opacity: 1}]);

			setBoxes(top, {left: 1000, top: 200, right: 1300, bottom: 300});
			runFrames(350, 16, 4016);

			// Стрях долетел до нижней крыши и оставил на ней вклад (радиус 2 - у обычных частиц 3)
			expect(lower.deposit).toHaveBeenCalledWith(expect.any(Number), expect.objectContaining({radius: 2}));
		});

		test('Over the cap the shake takes every k-th patch: the whole roof width still crumbles', () => {
			const kind = createKind();
			const roof = createRoof();

			kind.createSurface = vi.fn(() => roof);

			// Широкая крыша: 480 колонок с шагом 4 - 480 патчей, вдвое больше капа
			const card = createRoofed('card', {left: 0, top: 200, right: 480, bottom: 400});

			createFall(kind, {count: 1, settleOn: '#card'}).start();
			runFrames(10, 16);

			roof.shakeOff.mockReturnValue(Array.from({length: 480}, (_, index) => ({x: index, y: -2, radius: 1, opacity: 1})));

			kind.renderParticles.mockClear();
			setBoxes(card, {left: 0, top: 2000, right: 480, bottom: 2200});
			runFrame(176);

			const debris = kind.renderParticles.mock.calls.at(-1)[1];

			// Кап на месте, но взяты каждый второй: первые два - с левого края (импульс сдвигает на пару px),
			// последний - с правого: снег сыплется по всей ширине, а не только с левого края
			expect(debris).toHaveLength(240);
			expect(debris[0].x).toBeLessThan(3);
			expect(debris[1].x).toBeLessThan(5);
			expect(debris.at(-1).x).toBeGreaterThan(470);
		});

		test('update({settleOn}) with other selectors shakes the old roofs into debris', () => {
			const kind = createKind();
			const roof = createRoof();

			kind.createSurface = vi.fn(() => roof);

			createRoofed('card', {left: 0, top: 200, right: 300, bottom: 400});

			const fall = createFall(kind, {count: 1, settleOn: '#card'});

			fall.start();
			runFrames(10, 16);

			roof.shakeOff.mockReturnValue([{x: 10, y: -2, radius: 2, opacity: 1}]);

			kind.renderParticles.mockClear();
			fall.update({settleOn: '#other'});
			runFrame(176);

			const debris = kind.renderParticles.mock.calls.at(-1)[1];

			expect(debris).toHaveLength(1);
			expect(debris[0]).toMatchObject({y: 198, radius: 2});
		});

		test('update({settleOn: null}) turns the roofs off without throwing', () => {
			const kind = createKind();

			kind.createSurface = vi.fn(createRoof);

			createRoofed('card', {left: 0, top: 200, right: 300, bottom: 400});

			const fall = createFall(kind, {count: 1, settleOn: '#card'});

			fall.start();
			runFrame(16);

			expect(kind.createSurface).toHaveBeenCalledTimes(1);

			expect(() => {
				fall.update({settleOn: null});
			}).not.toThrow();

			runFrame(32);

			expect(kind.moveParticle.mock.calls.at(-1)[7]).toEqual([]);
		});

		test('finish() melts the roofs and the layer waits for them to clear', () => {
			const kind = createKind();
			const roof = createRoof();

			roof.isEmpty.mockReturnValue(false);

			kind.createSurface = vi.fn(() => roof);
			kind.moveParticle  = vi.fn(moveFallingParticle);

			createRoofed('card', {left: 0, top: 300, right: 300, bottom: 500});

			const fall = createFall(kind, {count: 1, settleOn: '#card'});

			fall.start();
			runFrame(16);
			fall.finish();
			runFrame(32);

			// Крышу топит и завершение: melt с флагом isFinishing
			expect(roof.melt).toHaveBeenLastCalledWith(expect.any(Number), true, 1.2);

			// Слой стоит, пока на крыше снег, хотя частиц уже нет в пуле возрождения
			expect(isLoopRunning()).toBe(true);

			roof.isEmpty.mockReturnValue(true);
			runFrames(1000, 16, 32);

			// Частицы улетели, крыши пусты - слой завершился сам
			expect(isLoopRunning()).toBe(false);
		});

		test('update({settleOn}) starts and stops the roofs on the fly', () => {
			const kind = createKind();
			const roof = createRoof();

			kind.createSurface = vi.fn(() => roof);

			createRoofed('card', {left: 0, top: 200, right: 300, bottom: 400});

			const fall = createFall(kind, {count: 1});

			fall.start();
			runFrame(16);

			expect(kind.createSurface).not.toHaveBeenCalled();

			fall.update({settleOn: '#card'});
			runFrame(32);

			expect(kind.createSurface).toHaveBeenCalledWith(300, {maxHeight: 10, depositScale: 0.5});

			// Смена селекторов сбрасывает крыши: новые элементы - новые пустые крыши
			const second = createRoof();

			kind.createSurface.mockReturnValue(second);

			fall.update({settleOn: '#other'});
			runFrame(48);

			roof.update.mockClear();
			runFrame(64);

			expect(second.update).not.toHaveBeenCalled();
			expect(roof.update).not.toHaveBeenCalled();
		});

		test('settleOn renders roofs after the exclusion erase and re-erases foreign holes', () => {
			const kind = createKind();
			const roof = createRoof();

			kind.createSurface = vi.fn(() => roof);

			roof.isEmpty.mockReturnValue(false);

			createRoofed('card', {left: 0, top: 200, right: 300, bottom: 400});
			createRoofed('modal', {left: 400, top: 100, right: 700, bottom: 300});

			createFall(kind, {count: 1, settleOn: '#card', exclude: ['#card', '#modal']}).start();
			runFrame(16);

			const context = getLastContext();

			// Дырка чужого элемента вытерта дважды: до крыши и после неё
			const modalErasures = context.clearRect.mock.calls.filter(([x]) => (399 === x));

			expect(modalErasures).toHaveLength(2);

			// Своя крыша остаётся: дырка своего элемента вытирается один раз
			const ownErasures = context.clearRect.mock.calls.filter(([x]) => (-1 === x));

			expect(ownErasures).toHaveLength(1);
		});
	});
});
