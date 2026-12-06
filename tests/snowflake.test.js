import {afterEach, describe, expect, test, vi} from 'vitest';
import {createSnowflake, moveSnowflake, SNOW_DEFAULTS} from '../src/snowflake.js';
import {moveFallingParticle} from '../src/particle.js';

/** Параметры с явными границами, чтобы проверять попадание в диапазон. */
const PARAMS = {minSize: 2, maxSize: 6, minSpeed: 20, maxSpeed: 60};

describe('snowflake', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	describe('SNOW_DEFAULTS', () => {
		test('Describes small white flakes carried by a light wind', () => {
			expect(SNOW_DEFAULTS).toEqual({
				minSize:  2,
				maxSize:  6,
				minSpeed: 20,
				maxSpeed: 60,
				wind:     15,
				color:    '#ffffff',
				zIndex:   1000,
			});
		});
	});

	describe('createSnowflake', () => {
		test('Spreads over the whole area for a static snowfall', () => {
			for (let i = 0; i < 200; i++) {
				const flake = createSnowflake(1920, 1080, PARAMS, true);

				expect(flake.x).toBeGreaterThanOrEqual(0);
				expect(flake.x).toBeLessThan(1920);
				expect(flake.y).toBeGreaterThanOrEqual(0);
				expect(flake.y).toBeLessThan(1080);
				expect(flake.radius).toBeGreaterThanOrEqual(1);
				expect(flake.radius).toBeLessThanOrEqual(3);
				expect(flake.speed).toBeGreaterThanOrEqual(20);
				expect(flake.speed).toBeLessThan(60);
				expect(flake.opacity).toBeGreaterThanOrEqual(0.4);
				expect(flake.opacity).toBeLessThanOrEqual(1);
				expect(flake.swayPhase).toBeGreaterThanOrEqual(0);
				expect(flake.swayPhase).toBeLessThan((2 * Math.PI));
			}
		});

		test('Uses the kind defaults when the params are silent', () => {
			vi.spyOn(Math, 'random').mockReturnValue(0.5);

			const flake = createSnowflake(1920, 1080, {}, false);

			// Диаметр 4, скорость 40 — середины диапазонов по умолчанию
			expect(flake.radius).toBe(2);
			expect(flake.speed).toBe(40);
			expect(flake.colorIndex).toBe(0);
		});

		test('Appears above the top edge, so snow always enters the screen from above', () => {
			for (let i = 0; i < 200; i++) {
				const flake = createSnowflake(1920, 1080, PARAMS, false);

				expect(flake.x).toBeGreaterThanOrEqual(0);
				expect(flake.x).toBeLessThan(1920);
				// Равномерно по высоте экрана над верхним краем — как снег, который уже падал выше
				expect(flake.y).toBeGreaterThanOrEqual(-1080);
				// Полностью скрыта за краем: на экране в первый момент ни одной снежинки
				expect(flake.y + flake.radius).toBeLessThan(0);
				expect(flake.radius).toBeGreaterThanOrEqual(1);
				expect(flake.speed).toBeGreaterThanOrEqual(20);
			}
		});

		test('Swapped min/max bounds do not break generation', () => {
			const params = {minSize: 6, maxSize: 2, minSpeed: 60, maxSpeed: 20};
			const flake  = createSnowflake(1920, 1080, params, false);

			expect(flake.radius).toBeGreaterThanOrEqual(1);
			expect(flake.radius).toBeLessThanOrEqual(3);
			expect(flake.speed).toBeGreaterThanOrEqual(20);
			expect(flake.speed).toBeLessThan(60);
		});

		test('Equal min/max sizes give a fully opaque flake', () => {
			const flake = createSnowflake(1920, 1080, {minSize: 4, maxSize: 4}, false);

			expect(flake.radius).toBe(2);
			expect(flake.opacity).toBe(1);
		});

		test('Picks the color index inside the palette given', () => {
			vi.spyOn(Math, 'random').mockReturnValue(0.5);

			const flake = createSnowflake(1920, 1080, {color: ['#ff0000', '#00ff00', '#0000ff']}, false);

			expect(flake.colorIndex).toBe(1);
		});

		test('A single color gives the only possible index', () => {
			const flake = createSnowflake(1920, 1080, {color: '#ffcc00'}, false);

			expect(flake.colorIndex).toBe(0);
		});
	});

	describe('moveSnowflake', () => {
		test('Is the shared falling movement', () => {
			expect(moveSnowflake).toBe(moveFallingParticle);
		});
	});
});
