import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {drawShape} from '../src/shape.js';
import {SAKURA_COLORS, SAKURA_DEFAULTS, SAKURA_SHAPES, SAKURA_SHAPE_TRACERS, getSakuraShapePath} from '../src/sakura.js';
import {LEAF_DEFAULTS} from '../src/leaf.js';
import {createContext} from './helpers.js';

/**
 * Создать рисунок лепестка для отрисовки.
 *
 * @param {object} [overrides]
 */
const createPetal = (overrides = {}) => {
	return {x: 100, y: 100, size: 16, rotation: 0, flip: 1, opacity: 1, shape: 'petal-1', ...overrides};
};

/**
 * Разобрать SVG-путь на команды: буква команды и её числа (буква приклеена к первому числу: «M0 0.49»).
 *
 * @param {string} path
 *
 * @returns {Array<{letter: string, numbers: number[]}>}
 */
const parsePath = (path) => {
	/** @type {Array<{letter: string, numbers: number[]}>} */
	const commands = [];

	for (const token of path.match(/[A-Z]|-?\d+(?:\.\d+)?/g)) {
		if (/^[A-Z]$/.test(token)) {
			commands.push({letter: token, numbers: []});
		}
		else {
			commands[commands.length - 1].numbers.push(Number(token));
		}
	}

	return commands;
};

describe('sakura petals', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	describe('SAKURA_COLORS', () => {
		test('Is a pink palette of unique colors', () => {
			expect(SAKURA_COLORS).toHaveLength(4);

			for (const color of SAKURA_COLORS) {
				expect(color).toMatch(/^#[0-9a-f]{6}$/);
			}

			expect(new Set(SAKURA_COLORS).size).toBe(4);
		});
	});

	describe('SAKURA_DEFAULTS', () => {
		test('Describes petals smaller and slower than leaves, carried by a stronger wind', () => {
			expect(SAKURA_DEFAULTS).toEqual({
				minSize:  10,
				maxSize:  24,
				minSpeed: 25,
				maxSpeed: 55,
				wind:     30,
				color:    SAKURA_COLORS,
				zIndex:   1000,
			});

			// Лепесток мельче и легче листа: мельче, падает медленнее, ветер сносит сильнее
			expect(SAKURA_DEFAULTS.minSize).toBeLessThan(LEAF_DEFAULTS.minSize);
			expect(SAKURA_DEFAULTS.maxSize).toBeLessThan(LEAF_DEFAULTS.maxSize);
			expect(SAKURA_DEFAULTS.minSpeed).toBeLessThan(LEAF_DEFAULTS.minSpeed);
			expect(SAKURA_DEFAULTS.maxSpeed).toBeLessThan(LEAF_DEFAULTS.maxSpeed);
			expect(SAKURA_DEFAULTS.wind).toBeGreaterThan(LEAF_DEFAULTS.wind);
		});
	});

	describe('SAKURA_SHAPES', () => {
		test('Lists eight silhouettes by their numbers in the source SVG', () => {
			expect(SAKURA_SHAPES).toEqual(['petal-1', 'petal-2', 'petal-3', 'petal-4', 'petal-5', 'petal-6', 'petal-7', 'petal-8']);
		});
	});

	describe('petal outlines', () => {
		test('Every petal has its own closed path of six curves starting on the axis', () => {
			const paths = SAKURA_SHAPES.map((shape) => getSakuraShapePath(shape));

			// Все восемь контуров различны
			expect(new Set(paths).size).toBe(8);

			for (const path of paths) {
				const commands = parsePath(path);

				expect(path).toMatch(/^[-\d. MCZ]+$/);

				// Один замкнутый контур: старт на оси, ровно шесть кривых, замыкание
				expect(commands[0].letter).toBe('M');
				expect(commands[0].numbers[0]).toBe(0);
				expect(commands.filter((command) => ('C' === command.letter))).toHaveLength(6);
				expect(commands[commands.length - 1].letter).toBe('Z');

				// Основание внизу, лопасти вверху: контур лежит в viewBox иконок
				const numbers = commands.flatMap((command) => command.numbers);

				for (let index = 0; index < numbers.length; index += 2) {
					expect(Math.abs(numbers[index])).toBeLessThanOrEqual(0.6);
					expect(numbers[index + 1]).toBeGreaterThanOrEqual(-0.55);
					expect(numbers[index + 1]).toBeLessThanOrEqual(0.52);
				}
			}
		});

		test('Every petal keeps the characteristic cleft: the middle tip sits well below the side lobes', () => {
			for (const shape of SAKURA_SHAPES) {
				const curves = parsePath(getSakuraShapePath(shape)).filter((command) => ('C' === command.letter));

				/** Конечные точки кривых - кончики: две лопасти и средняя на оси. */
				const tips = curves.map((command) => command.numbers.slice(4)).filter(([, y]) => (y < (-0.3)));

				expect(tips).toHaveLength(3);

				const [left, middle, right] = tips;

				// Средняя точка выемки - на оси лепестка
				expect(middle[0]).toBe(0);

				// И не ниже лопастей меньше чем на 0.08 длины - узнаваемый признак сакуры
				expect(middle[1] - Math.min(left[1], right[1])).toBeGreaterThanOrEqual(0.08);
			}
		});

		test('The path repeats the canvas outline command for command', () => {
			for (const shape of SAKURA_SHAPES) {
				const context = createContext();
				const curves  = parsePath(getSakuraShapePath(shape)).filter((command) => ('C' === command.letter));

				drawShape(context, createPetal({shape}), SAKURA_COLORS[1], SAKURA_SHAPE_TRACERS);

				expect(context.bezierCurveTo.mock.calls.map((call) => call.map((value) => (Math.round(value * 1000) / 1000) || 0))).toEqual(curves.map((command) => command.numbers));
			}
		});
	});

	describe('drawShape with sakura tracers', () => {
		/** Мок контекста canvas. */
		let context = null;

		beforeEach(() => {
			context = createContext();
		});

		test('Draws all eight petals as filled outlines without veins, each with its own contour', () => {
			/** Пути, которыми рисуются лепестки. */
			const drawn = new Set();

			for (const shape of SAKURA_SHAPES) {
				const petalContext = createContext();

				drawShape(petalContext, createPetal({shape}), SAKURA_COLORS[2], SAKURA_SHAPE_TRACERS);

				expect(petalContext.fill).toHaveBeenCalledTimes(1);
				expect(petalContext.stroke).not.toHaveBeenCalled();

				// Контур лепестка - последовательность его кривых в единичных координатах
				drawn.add(JSON.stringify(petalContext.bezierCurveTo.mock.calls));
			}

			// Все восемь контуров различны, хотя кривых в каждом ровно шесть
			expect(drawn.size).toBe(8);
			expect(context.stroke).not.toHaveBeenCalled();
		});

		test('Falls back to the first petal for an unknown id', () => {
			const known    = createContext();
			const unknown  = createContext();

			drawShape(known, createPetal({shape: 'petal-1'}), SAKURA_COLORS[0], SAKURA_SHAPE_TRACERS);
			drawShape(unknown, createPetal({shape: 'petal-99'}), SAKURA_COLORS[0], SAKURA_SHAPE_TRACERS);

			expect(unknown.bezierCurveTo.mock.calls).toEqual(known.bezierCurveTo.mock.calls);
			expect(getSakuraShapePath('petal-99')).toBe(getSakuraShapePath('petal-1'));
		});
	});
});
