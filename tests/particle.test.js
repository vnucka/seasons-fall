import {afterEach, describe, expect, test, vi} from 'vitest';
import {MAX_COUNT, moveFallingParticle, pickColorIndex, resolveColorPalette, resolveCount, resolveDepositScale, resolveFps, resolveOpacity, resolvePixelRatio, resolveRange, resolveSpeedMultiplier, skipUndefinedParams} from '../src/particle.js';

/** Плотность для проверок: одна частица на 10 000 px², от 5 до 1000 штук. */
const DENSITY = {particleArea: 10000, minCount: 5, maxCount: 1000};

/** Создать частицу с предсказуемым движением (без раскачивания). */
const createStillParticle = (overrides = {}) => {
	return {
		x:             100,
		y:             100,
		radius:        3,
		speed:         50,
		swayAmplitude: 0,
		swayFrequency: 0,
		swayPhase:     0,
		opacity:       1,
		...overrides,
	};
};

/** Создать мок покрова высотой 10 px по всей ширине. */
const createSurface = () => ({
	getHeight: () => 10,
	deposit:   vi.fn(),
	update:    vi.fn(),
	melt:      vi.fn(),
	render:    vi.fn(),
	isEmpty:   () => false,
	resize:    vi.fn(),
});

describe('particle helpers', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	describe('resolveRange', () => {
		test('Keeps an ordered range as is', () => {
			expect(resolveRange(2, 6)).toEqual([2, 6]);
		});

		test('Swaps a confused range', () => {
			expect(resolveRange(6, 2)).toEqual([2, 6]);
		});
	});

	describe('resolveCount', () => {
		test('Explicit count is used as is (floored)', () => {
			expect(resolveCount(120, 1920, 1080, DENSITY)).toBe(120);
			expect(resolveCount(120.7, 1920, 1080, DENSITY)).toBe(120);
		});

		test('Explicit zero, negative and non-finite counts give no particles', () => {
			expect(resolveCount(0, 1920, 1080, DENSITY)).toBe(0);
			expect(resolveCount(-10, 1920, 1080, DENSITY)).toBe(0);
			expect(resolveCount(Number.NaN, 1920, 1080, DENSITY)).toBe(0);
			expect(resolveCount(Number.POSITIVE_INFINITY, 1920, 1080, DENSITY)).toBe(0);
		});

		test('Explicit count is capped at MAX_COUNT, whatever the kind density allows', () => {
			expect(MAX_COUNT).toBe(2000);
			expect(resolveCount(MAX_COUNT, 1920, 1080, DENSITY)).toBe(MAX_COUNT);
			expect(resolveCount(5000, 1920, 1080, DENSITY)).toBe(MAX_COUNT);
			// Предел общий и не зависит от максимума вида — даже если вид разрешает больше
			expect(resolveCount(1e9, 1920, 1080, {particleArea: 10, minCount: 0, maxCount: 1e9})).toBe(MAX_COUNT);
		});

		// Плотность вида выше общего предела: автоматический счёт остаётся делом вида — его автор знает цену своих частиц
		test('Auto count is bounded by the kind maximum, not by MAX_COUNT', () => {
			expect(resolveCount(undefined, 7680, 4320, {particleArea: 100, minCount: 0, maxCount: 5000})).toBe(5000);
		});

		test('Auto count is clamped to the kind minimum on small screens', () => {
			// 200 × 100 / 10 000 = 2 — меньше минимума
			expect(resolveCount(undefined, 200, 100, DENSITY)).toBe(5);
		});

		test('Auto count is clamped to the kind maximum on huge screens', () => {
			expect(resolveCount(undefined, 7680, 4320, DENSITY)).toBe(1000);
		});

		test('Auto count scales with the screen area between the limits', () => {
			// 1920 × 1080 / 10 000 ≈ 207 — в пределах диапазона
			expect(resolveCount(undefined, 1920, 1080, DENSITY)).toBe(207);
		});
	});

	describe('resolveSpeedMultiplier', () => {
		test('Undefined means the default multiplier of 1', () => {
			expect(resolveSpeedMultiplier(undefined)).toBe(1);
		});

		test('Positive finite numbers are used as is', () => {
			expect(resolveSpeedMultiplier(1)).toBe(1);
			expect(resolveSpeedMultiplier(2)).toBe(2);
			expect(resolveSpeedMultiplier(0.5)).toBe(0.5);
			expect(resolveSpeedMultiplier(1.25)).toBe(1.25);
		});

		test('Zero and negative values fall back to 1 so the fall never stops', () => {
			expect(resolveSpeedMultiplier(0)).toBe(1);
			expect(resolveSpeedMultiplier(-2)).toBe(1);
		});

		test('Non-finite values fall back to 1', () => {
			expect(resolveSpeedMultiplier(Number.NaN)).toBe(1);
			expect(resolveSpeedMultiplier(Number.POSITIVE_INFINITY)).toBe(1);
			expect(resolveSpeedMultiplier(Number.NEGATIVE_INFINITY)).toBe(1);
		});
	});

	describe('resolvePixelRatio', () => {
		test('Undefined means the default ratio of 1: CSS pixels', () => {
			expect(resolvePixelRatio(undefined)).toBe(1);
		});

		test('Finite numbers between 1 and 2 are used as is, fractions included', () => {
			expect(resolvePixelRatio(1)).toBe(1);
			expect(resolvePixelRatio(1.5)).toBe(1.5);
			expect(resolvePixelRatio(2)).toBe(2);
		});

		test('Values above 2 are clamped to 2: no screen is denser than Retina', () => {
			expect(resolvePixelRatio(3)).toBe(2);
			expect(resolvePixelRatio(100)).toBe(2);
		});

		test('Values below 1 are clamped to 1: the layer is never blurrier than CSS pixels', () => {
			expect(resolvePixelRatio(0.5)).toBe(1);
			expect(resolvePixelRatio(0)).toBe(1);
			expect(resolvePixelRatio(-1)).toBe(1);
		});

		test('Non-finite values fall back to 1', () => {
			expect(resolvePixelRatio(Number.NaN)).toBe(1);
			expect(resolvePixelRatio(Number.POSITIVE_INFINITY)).toBe(1);
			expect(resolvePixelRatio(Number.NEGATIVE_INFINITY)).toBe(1);
		});
	});

	describe('resolveFps', () => {
		test('Undefined means the default limit of 60 frames per second', () => {
			expect(resolveFps(undefined)).toBe(60);
		});

		test('Finite positive numbers between 20 and 120 are used as is', () => {
			expect(resolveFps(20)).toBe(20);
			expect(resolveFps(30)).toBe(30);
			expect(resolveFps(60)).toBe(60);
			expect(resolveFps(90.5)).toBe(90.5);
			expect(resolveFps(120)).toBe(120);
		});

		test('Values above 120 are clamped to 120: no screen refreshes faster', () => {
			expect(resolveFps(240)).toBe(120);
		});

		test('Values below 20 are floored to 20: a longer step would exceed the frame cap and slow the motion down', () => {
			expect(resolveFps(19.9)).toBe(20);
			expect(resolveFps(5)).toBe(20);
		});

		test('Zero and negative values fall back to 60', () => {
			expect(resolveFps(0)).toBe(60);
			expect(resolveFps(-30)).toBe(60);
		});

		test('Non-finite values fall back to 60', () => {
			expect(resolveFps(Number.NaN)).toBe(60);
			expect(resolveFps(Number.POSITIVE_INFINITY)).toBe(60);
			expect(resolveFps(Number.NEGATIVE_INFINITY)).toBe(60);
		});
	});

	describe('resolveOpacity', () => {
		test('Undefined means fully opaque', () => {
			expect(resolveOpacity(undefined)).toBe(1);
		});

		test('Values between 0 and 1 are used as is', () => {
			expect(resolveOpacity(0)).toBe(0);
			expect(resolveOpacity(0.4)).toBe(0.4);
			expect(resolveOpacity(1)).toBe(1);
		});

		test('Values outside 0…1 are clamped to it', () => {
			expect(resolveOpacity(-0.5)).toBe(0);
			expect(resolveOpacity(2)).toBe(1);
		});

		test('Non-finite values fall back to 1: a typo must not hide the fall', () => {
			expect(resolveOpacity(Number.NaN)).toBe(1);
			expect(resolveOpacity(Number.POSITIVE_INFINITY)).toBe(1);
			expect(resolveOpacity(Number.NEGATIVE_INFINITY)).toBe(1);
		});
	});

	describe('resolveDepositScale', () => {
		test('Undefined means the kind contribution, unscaled', () => {
			expect(resolveDepositScale(undefined)).toBe(1);
		});

		test('Finite values are used from 0 upwards: 0 seals the cover', () => {
			expect(resolveDepositScale(0)).toBe(0);
			expect(resolveDepositScale(0.5)).toBe(0.5);
			expect(resolveDepositScale(3)).toBe(3);
			expect(resolveDepositScale((-1))).toBe(0);
		});

		test('Non-finite values fall back to 1: a typo must not stop the snow', () => {
			expect(resolveDepositScale(Number.NaN)).toBe(1);
			expect(resolveDepositScale(Number.POSITIVE_INFINITY)).toBe(1);
			expect(resolveDepositScale(Number.NEGATIVE_INFINITY)).toBe(1);
		});
	});

	describe('skipUndefinedParams', () => {
		test('Drops undefined values so they do not override the installed params', () => {
			const params = skipUndefinedParams({count: 10, wind: undefined, color: undefined});

			expect(params).toEqual({count: 10});
			expect('wind' in params).toBe(false);
		});

		test('Keeps defined falsy values', () => {
			expect(skipUndefinedParams({count: 0, wind: 0, settle: false, color: ''})).toEqual({count: 0, wind: 0, settle: false, color: ''});
		});
	});

	describe('resolveColorPalette', () => {
		test('Falls back to the kind default color', () => {
			expect(resolveColorPalette(undefined, '#ffffff')).toEqual(['#ffffff']);
			expect(resolveColorPalette(undefined, ['#f2c14e', '#e8a33d'])).toEqual(['#f2c14e', '#e8a33d']);
		});

		test('Wraps a single color into a palette', () => {
			expect(resolveColorPalette('#ffcc00', '#ffffff')).toEqual(['#ffcc00']);
		});

		test('Uses a palette as is', () => {
			const palette = ['#ff0000', '#00ff00', '#0000ff'];

			expect(resolveColorPalette(palette, '#ffffff')).toEqual(palette);
		});

		test('An empty palette falls back to the kind default', () => {
			expect(resolveColorPalette([], '#ffffff')).toEqual(['#ffffff']);
			expect(resolveColorPalette([], ['#a', '#b'])).toEqual(['#a', '#b']);
		});
	});

	describe('pickColorIndex', () => {
		test('Picks an index inside the palette', () => {
			vi.spyOn(Math, 'random').mockReturnValue(0.999);

			expect(pickColorIndex(['#a', '#b', '#c'])).toBe(2);

			vi.spyOn(Math, 'random').mockReturnValue(0);

			expect(pickColorIndex(['#a', '#b', '#c'])).toBe(0);
		});

		test('Follows the random value proportionally', () => {
			vi.spyOn(Math, 'random').mockReturnValue(0.5);

			expect(pickColorIndex(['#a', '#b', '#c', '#d', '#e', '#f'])).toBe(3);
		});
	});

	describe('moveFallingParticle', () => {
		test('Falls down proportionally to delta', () => {
			const particle = createStillParticle();

			moveFallingParticle(particle, 0.5, 0, 1920, 1080);

			expect(particle.y).toBe(125);
			expect(particle.x).toBe(100);
		});

		test('Is carried sideways by wind', () => {
			const particle = createStillParticle();

			moveFallingParticle(particle, 1, -30, 1920, 1080);

			expect(particle.x).toBe(70);
		});

		test('Wraps to the top after leaving the bottom edge', () => {
			const particle = createStillParticle({y: 1084, speed: 100});

			moveFallingParticle(particle, 1, 0, 1920, 1080);

			expect(particle.y).toBe(-3);
		});

		test('Wraps to the opposite side after leaving a horizontal edge', () => {
			const leftParticle  = createStillParticle({x: -3.5});
			const rightParticle = createStillParticle({x: 1923.5});

			// Сдвигаем ещё чуть дальше за край
			moveFallingParticle(leftParticle, 1, -1, 1920, 1080);
			moveFallingParticle(rightParticle, 1, 1, 1920, 1080);

			// Ширина + два радиуса: частица появляется полностью за противоположным краем
			expect(leftParticle.x).toBe((-4.5 + 1920 + 6));
			expect(rightParticle.x).toBe((1924.5 - 1920 - 6));
		});

		test('Still wraps to the top while new particles are spawning', () => {
			const particle = createStillParticle({y: 1084, speed: 100});

			const isAlive = moveFallingParticle(particle, 1, 0, 1920, 1080, true);

			expect(isAlive).toBe(true);
			expect(particle.y).toBe(-3);
		});

		test('Leaves the screen instead of wrapping when new particles are not spawning', () => {
			const particle = createStillParticle({y: 1084, speed: 100});

			const isAlive = moveFallingParticle(particle, 1, 0, 1920, 1080, false);

			expect(isAlive).toBe(false);
			expect(particle.y).toBe(1184);
		});

		test('Keeps flying while new particles are not spawning until it leaves the bottom edge', () => {
			const particle = createStillParticle({y: 100});

			const isAlive = moveFallingParticle(particle, 1, 0, 1920, 1080, false);

			expect(isAlive).toBe(true);
			expect(particle.y).toBe(150);
		});

		test('Still wraps sideways when new particles are not spawning', () => {
			const particle = createStillParticle({x: -3.5});

			const isAlive = moveFallingParticle(particle, 1, -1, 1920, 1080, false);

			expect(isAlive).toBe(true);
			expect(particle.x).toBe((-4.5 + 1920 + 6));
		});

		test('Sway follows amplitude exactly, regardless of frame rate', () => {
			// Четверть периода: смещение равно полной амплитуде
			const quarterParticle = createStillParticle({swayAmplitude: 100, swayFrequency: 1});
			// Полпериода: частица возвращается на место
			const halfParticle    = createStillParticle({swayAmplitude: 100, swayFrequency: 1});
			// Та же четверть периода, но мелкими шагами — результат совпадает
			const steppedParticle = createStillParticle({swayAmplitude: 100, swayFrequency: 1});

			moveFallingParticle(quarterParticle, (Math.PI / 2), 0, 1920, 1080);
			moveFallingParticle(halfParticle, Math.PI, 0, 1920, 1080);

			for (let i = 0; i < 100; i++) {
				moveFallingParticle(steppedParticle, (Math.PI / 200), 0, 1920, 1080);
			}

			expect(quarterParticle.x).toBeCloseTo(200, 5);
			expect(halfParticle.x).toBeCloseTo(100, 5);
			expect(steppedParticle.x).toBeCloseTo(200, 5);
		});
	});

	describe('moveFallingParticle on a surface', () => {
		test('Settles on the surface: deposits itself and wraps to the top once its bottom has touched the cover', () => {
			const particle = createStillParticle({y: 1084});
			const surface  = createSurface();

			const isAlive = moveFallingParticle(particle, 1, 0, 1920, 1080, true, surface);

			expect(isAlive).toBe(true);
			expect(particle.y).toBe(-3);
			expect(surface.deposit).toHaveBeenCalledTimes(1);
			expect(surface.deposit).toHaveBeenCalledWith(100, particle);
		});

		test('Lands the moment its bottom touches the cover: does not sink into the cover and does not jump onto its top afterwards', () => {
			const particle = createStillParticle({y: 1063, speed: 5});
			const surface  = createSurface();

			// После кадра центр частицы на 1068, её нижняя точка — на 1071: только-только за верхом покрова (1070)
			const isAlive = moveFallingParticle(particle, 1, 0, 1920, 1080, true, surface);

			expect(isAlive).toBe(true);
			expect(particle.y).toBe(-3);
			expect(surface.deposit).toHaveBeenCalledTimes(1);
			expect(surface.deposit).toHaveBeenCalledWith(100, particle);
		});

		test('An exact touch is enough to land', () => {
			const particle = createStillParticle({y: 1065, speed: 5});
			const surface  = createSurface();

			// После кадра нижняя точка частицы ровно на верху покрова — 1070
			moveFallingParticle(particle, 1, 0, 1920, 1080, true, surface);

			expect(particle.y).toBe(-3);
			expect(surface.deposit).toHaveBeenCalledTimes(1);
		});

		test('Keeps falling while its bottom is still above the cover', () => {
			const particle = createStillParticle({y: 1060, speed: 5});
			const surface  = createSurface();

			// После кадра нижняя точка частицы на 1068 — на 2 px выше верха покрова (1070)
			const isAlive = moveFallingParticle(particle, 1, 0, 1920, 1080, true, surface);

			expect(isAlive).toBe(true);
			expect(particle.y).toBe(1065);
			expect(surface.deposit).not.toHaveBeenCalled();
		});

		test('Lands on a mound where it touches it: reads the cover height in the column of the particle', () => {
			const particle  = createStillParticle({x: 640, y: 900, speed: 5});
			const surface   = createSurface();
			const getHeight = vi.fn(() => 150);

			surface.getHeight = getHeight;

			// Бугор высотой 150 px: его верх на 930. После кадра центр частицы на 905, нижняя точка — на 908: ещё летит
			moveFallingParticle(particle, 1, 0, 1920, 1080, true, surface);

			expect(particle.y).toBe(905);
			expect(surface.deposit).not.toHaveBeenCalled();
			expect(getHeight).toHaveBeenCalledWith(640);

			// Ещё пять кадров по 5 px: нижняя точка на 933 — села на бугор, не долетев до края экрана
			for (let frame = 0; frame < 5; frame++) {
				moveFallingParticle(particle, 1, 0, 1920, 1080, true, surface);
			}

			expect(particle.y).toBe(-3);
			expect(surface.deposit).toHaveBeenCalledTimes(1);
			expect(surface.deposit).toHaveBeenCalledWith(640, particle);
		});

		test('Leaves at the surface without a deposit when new particles are not spawning', () => {
			const particle = createStillParticle({y: 1084});
			const surface  = createSurface();

			const isAlive = moveFallingParticle(particle, 1, 0, 1920, 1080, false, surface);

			expect(isAlive).toBe(false);
			expect(particle.y).toBe(1134);
			expect(surface.deposit).not.toHaveBeenCalled();
		});

		test('Does not land while the fall is finishing: keeps falling behind the melting cover and leaves once fully hidden', () => {
			const particle = createStillParticle({y: 1063, speed: 5});
			const surface  = createSurface();

			// Нижняя точка коснулась покрова, но осадки завершаются — на тающий покров вкладов больше нет
			const isAlive = moveFallingParticle(particle, 1, 0, 1920, 1080, false, surface);

			expect(isAlive).toBe(true);
			expect(particle.y).toBe(1068);
			expect(surface.deposit).not.toHaveBeenCalled();

			// Ещё кадр: верх частицы ровно на верху покрова — не полностью скрылась, летит дальше
			expect(moveFallingParticle(particle, 1, 0, 1920, 1080, false, surface)).toBe(true);
			expect(particle.y).toBe(1073);

			// И ещё кадр: целиком за покровом — покидает экран
			expect(moveFallingParticle(particle, 1, 0, 1920, 1080, false, surface)).toBe(false);
			expect(surface.deposit).not.toHaveBeenCalled();
		});

		test('Reads the cover height under the particle', () => {
			const particle  = createStillParticle({x: 640, y: 1084});
			const surface   = createSurface();
			const getHeight = vi.fn(() => 10);

			surface.getHeight = getHeight;

			moveFallingParticle(particle, 1, 0, 1920, 1080, true, surface);

			expect(getHeight).toHaveBeenCalledWith(640);
		});
	});
});
