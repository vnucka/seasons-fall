import {describe, expect, test, vi} from 'vitest';
import {createRandomWind, resolveWindRange} from '../src/wind.js';

/** Источник случайных чисел, всегда возвращающий одно и то же значение. */
const createFixedRandom = (value) => {
	return vi.fn(() => value);
};

/** Детерминированный источник случайных чисел: линейный конгруэнтный метод — от одного зерна всегда одна последовательность. */
const createSeededRandom = (seed) => {
	let state = seed;

	return () => {
		state = ((state * 48271) % 2147483647);

		return (state / 2147483647);
	};
};

describe('random wind', () => {
	describe('resolveWindRange', () => {
		test('Fills in the defaults for the bounds and the change durations', () => {
			expect(resolveWindRange({})).toEqual({min: 0, max: 0, minChangeSeconds: 2, maxChangeSeconds: 6});
		});

		test('Keeps the given bounds and durations', () => {
			expect(resolveWindRange({min: -80, max: 80, minChangeSeconds: 1, maxChangeSeconds: 4})).toEqual({min: -80, max: 80, minChangeSeconds: 1, maxChangeSeconds: 4});
		});

		test('Swaps mixed-up bounds and durations', () => {
			expect(resolveWindRange({min: 80, max: -80, minChangeSeconds: 6, maxChangeSeconds: 2})).toEqual({min: -80, max: 80, minChangeSeconds: 2, maxChangeSeconds: 6});
		});

		test('Treats non-finite bounds as zero and non-positive or non-finite durations as the defaults', () => {
			expect(resolveWindRange({min: Number.NaN, max: Number.POSITIVE_INFINITY, minChangeSeconds: 0, maxChangeSeconds: -5})).toEqual({min: 0, max: 0, minChangeSeconds: 2, maxChangeSeconds: 6});
			expect(resolveWindRange({min: '10', max: null, minChangeSeconds: '1', maxChangeSeconds: Number.POSITIVE_INFINITY})).toEqual({min: 0, max: 0, minChangeSeconds: 2, maxChangeSeconds: 6});
		});
	});

	describe('createRandomWind', () => {
		test('Starts from the given value and eases to a random target within the range', () => {
			// random → 0.75: цель = -80 + 0.75 × 160 = 40, переход = 2 + 0.75 × 4 = 5 с
			const wind = createRandomWind({min: -80, max: 80}, {value: 10, random: createFixedRandom(0.75)});

			// Первый кадр — ещё там, где был: включение режима не дёргает частицы
			expect(wind.step(0)).toBe(10);

			// Половина перехода — половина пути
			expect(wind.step(2.5)).toBeCloseTo(25, 10);

			// Переход закончен — ветер на цели
			expect(wind.step(2.5)).toBeCloseTo(40, 10);
		});

		test('Each transition lasts between minChangeSeconds and maxChangeSeconds and starts from the reached strength', () => {
			// Последовательность случайных чисел: цель, длительность, цель, длительность…
			// 0.75 → цель 75 и переход 5 с; 0.25 → цель 25 и переход 3 с; дальше — 0.5: цель 50 и переход 4 с
			const random = createFixedRandom(0.5).mockReturnValueOnce(0.75).mockReturnValueOnce(0.75).mockReturnValueOnce(0.25).mockReturnValueOnce(0.25);
			const wind   = createRandomWind({min: 0, max: 100}, {random});

			expect(wind.step(0)).toBe(0);
			expect(wind.step(2.5)).toBeCloseTo(37.5, 10);

			// Первый переход (5 с) закончен — второй начинается с достигнутой силы
			expect(wind.step(2.5)).toBeCloseTo(75, 10);
			expect(wind.step(1.5)).toBeCloseTo(50, 10);

			// Второй переход (3 с) закончен — третий с новой целью
			expect(wind.step(1.5)).toBeCloseTo(25, 10);
			expect(wind.step(2)).toBeCloseTo(37.5, 10);
			expect(random).toHaveBeenCalledTimes(6);
		});

		test('A long frame crosses several transitions at once', () => {
			// 0.75 → цель 75 и переход 5 с; 0.25 → цель 25 и переход 3 с; дальше — 0.5: цель 50 и переход 4 с
			const random = createFixedRandom(0.5).mockReturnValueOnce(0.75).mockReturnValueOnce(0.75).mockReturnValueOnce(0.25).mockReturnValueOnce(0.25);
			const wind   = createRandomWind({min: 0, max: 100}, {random});

			// 6.5 с = 5 с + 1.5 с: первый переход закончен (75), второй — на половине пути к 25
			expect(wind.step(6.5)).toBeCloseTo(50, 10);

			// Ещё 3 с: второй закончен (25), третий — 1.5 с из 4 на пути к 50
			expect(wind.step(3)).toBeCloseTo(32.91015625, 10);
		});

		test('Ignores a negative time step: time does not run backwards', () => {
			const wind = createRandomWind({min: -80, max: 80}, {random: createFixedRandom(0.75)});

			expect(wind.step(2.5)).toBeCloseTo(20, 10);

			// Сбой часов не сдвигает ветер и не ломает переход: ещё 2.5 с — и он на цели
			expect(wind.step(-1)).toBeCloseTo(20, 10);
			expect(wind.step(2.5)).toBeCloseTo(40, 10);
		});

		test('Stays within the range, visits both directions and never jumps', () => {
			const wind = createRandomWind({min: -80, max: 80, minChangeSeconds: 1, maxChangeSeconds: 1}, {random: createSeededRandom(7)});

			/** Сила ветра в каждом кадре: 100 секунд по 50 мс. */
			const values = Array.from({length: 2000}, () => wind.step(0.05));

			expect(Math.min(...values)).toBeGreaterThanOrEqual(-80);
			expect(Math.max(...values)).toBeLessThanOrEqual(80);

			// Бывает и влево, и вправо — направление меняется
			expect(Math.min(...values)).toBeLessThan(-40);
			expect(Math.max(...values)).toBeGreaterThan(40);

			// Без рывков: за кадр меняется не быстрее самого крутого перехода (1.5 × диапазон / длительность), но и не стоит на месте
			let maxStep = 0;

			for (let frame = 1; frame < values.length; frame++) {
				maxStep = Math.max(maxStep, Math.abs((values[frame] - values[frame - 1])));
			}

			expect(maxStep).toBeLessThanOrEqual((1.5 * 160 * 0.05) + 1e-9);
			expect(maxStep).toBeGreaterThan(1);
		});

		test('update() keeps the current strength and leads the wind into the new range', () => {
			// random → 0.75: цель 40, переход 5 с
			const wind = createRandomWind({min: -80, max: 80}, {random: createFixedRandom(0.75)});

			expect(wind.step(2.5)).toBeCloseTo(20, 10);

			wind.update({min: -10, max: 10});

			// Следующий кадр продолжает с той же силы — без скачка; цель ограничена новым диапазоном — 10
			expect(wind.step(0)).toBeCloseTo(20, 10);
			expect(wind.step(2.5)).toBeCloseTo(15, 10);
			expect(wind.step(2.5)).toBeCloseTo(10, 10);
		});

		test('update() with the same range does not restart the transition', () => {
			const wind = createRandomWind({min: -80, max: 80}, {random: createFixedRandom(0.75)});

			expect(wind.step(2.5)).toBeCloseTo(20, 10);

			wind.update({min: -80, max: 80});
			wind.update({min: -80, max: 80, minChangeSeconds: 2, maxChangeSeconds: 6});

			// Переход не начался заново: ещё 2.5 с — и ветер на цели
			expect(wind.step(2.5)).toBeCloseTo(40, 10);
		});
	});
});
