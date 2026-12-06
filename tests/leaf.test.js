import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {createLeaf, drawLeaf, getLeafShapePath, LEAF_COLORS, LEAF_DEFAULTS, LEAF_SHAPES, moveLeaf} from '../src/leaf.js';
import {createContext} from './helpers.js';

/** Параметры с явными границами, чтобы проверять попадание в диапазон. */
const PARAMS = {minSize: 10, maxSize: 22, minSpeed: 30, maxSpeed: 70};

/** Создать лист с предсказуемым движением (без раскачивания). */
const createStillLeaf = (overrides = {}) => {
	return {
		x:             100,
		y:             100,
		radius:        8,
		size:          16,
		speed:         50,
		swayAmplitude: 0,
		swayFrequency: 0,
		swayPhase:     0,
		rotation:      0,
		rotationSpeed: 0,
		flipPhase:     0,
		flipFrequency: 0,
		flip:          1,
		colorIndex:    0,
		opacity:       1,
		shape:         'oval',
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

describe('leaf', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	describe('LEAF_COLORS', () => {
		test('Is an autumn palette from gold to crimson', () => {
			expect(LEAF_COLORS).toHaveLength(6);

			for (const color of LEAF_COLORS) {
				expect(color).toMatch(/^#[0-9a-f]{6}$/);
			}

			expect(new Set(LEAF_COLORS).size).toBe(6);
		});
	});

	describe('LEAF_DEFAULTS', () => {
		test('Describes leaves larger and slower than snowflakes, carried by a stronger wind', () => {
			expect(LEAF_DEFAULTS).toEqual({
				minSize:  14,
				maxSize:  32,
				minSpeed: 30,
				maxSpeed: 70,
				wind:     25,
				color:    LEAF_COLORS,
				zIndex:   1000,
			});
		});
	});

	describe('LEAF_SHAPES', () => {
		test('Lists four silhouettes: the oval leaf, the maple, the oak and the birch', () => {
			expect(LEAF_SHAPES).toEqual(['oval', 'maple', 'oak', 'birch']);
		});
	});

	describe('createLeaf', () => {
		test('Spreads over the whole area for a static leaf fall', () => {
			for (let i = 0; i < 200; i++) {
				const leaf = createLeaf(1920, 1080, PARAMS, true);

				expect(leaf.x).toBeGreaterThanOrEqual(0);
				expect(leaf.x).toBeLessThan(1920);
				expect(leaf.y).toBeGreaterThanOrEqual(0);
				expect(leaf.y).toBeLessThan(1080);
				expect(leaf.size).toBeGreaterThanOrEqual(10);
				expect(leaf.size).toBeLessThanOrEqual(22);
				expect(leaf.radius).toBe(leaf.size / 2);
				expect(leaf.speed).toBeGreaterThanOrEqual(30);
				expect(leaf.speed).toBeLessThan(70);
				expect(leaf.opacity).toBeGreaterThanOrEqual(0.7);
				expect(leaf.opacity).toBeLessThanOrEqual(1);
				expect(leaf.rotation).toBeGreaterThanOrEqual(0);
				expect(leaf.rotation).toBeLessThan((2 * Math.PI));
				expect(Math.abs(leaf.rotationSpeed)).toBeGreaterThanOrEqual(0.3);
				expect(Math.abs(leaf.rotationSpeed)).toBeLessThanOrEqual(1.8);
				expect(leaf.flipPhase).toBeGreaterThanOrEqual(0);
				expect(leaf.flipPhase).toBeLessThan((2 * Math.PI));
				expect(leaf.flipFrequency).toBeGreaterThanOrEqual(0.8);
				expect(leaf.flipFrequency).toBeLessThanOrEqual(2.2);
				// Только родился — лежит всей плоскостью к зрителю
				expect(leaf.flip).toBe(1);
			}
		});

		test('Uses the kind defaults when the params are silent', () => {
			vi.spyOn(Math, 'random').mockReturnValue(0.5);

			const leaf = createLeaf(1920, 1080, {}, false);

			// Длина 23, скорость 50 — середины диапазонов по умолчанию; силуэт — третий из четырёх
			expect(leaf.size).toBe(23);
			expect(leaf.radius).toBe(11.5);
			expect(leaf.speed).toBe(50);
			expect(leaf.opacity).toBeCloseTo(0.85, 12);
			expect(leaf.colorIndex).toBe(3);
			expect(leaf.shape).toBe('oak');
		});

		test('Appears above the top edge, so leaves always enter the screen from above', () => {
			for (let i = 0; i < 200; i++) {
				const leaf = createLeaf(1920, 1080, PARAMS, false);

				expect(leaf.x).toBeGreaterThanOrEqual(0);
				expect(leaf.x).toBeLessThan(1920);
				// Равномерно по высоте экрана над верхним краем — как листья, которые уже падали выше
				expect(leaf.y).toBeGreaterThanOrEqual(-1080);
				// Полностью скрыт за краем: на экране в первый момент ни одного листа
				expect(leaf.y + leaf.radius).toBeLessThan(0);
				expect(leaf.size).toBeGreaterThanOrEqual(10);
				expect(leaf.speed).toBeGreaterThanOrEqual(30);
			}
		});

		test('Swapped min/max bounds do not break generation', () => {
			const params = {minSize: 22, maxSize: 10, minSpeed: 70, maxSpeed: 30};
			const leaf   = createLeaf(1920, 1080, params, false);

			expect(leaf.size).toBeGreaterThanOrEqual(10);
			expect(leaf.size).toBeLessThanOrEqual(22);
			expect(leaf.speed).toBeGreaterThanOrEqual(30);
			expect(leaf.speed).toBeLessThan(70);
		});

		test('Equal min/max sizes give a fully opaque leaf', () => {
			const leaf = createLeaf(1920, 1080, {minSize: 12, maxSize: 12}, false);

			expect(leaf.size).toBe(12);
			expect(leaf.radius).toBe(6);
			expect(leaf.opacity).toBe(1);
		});

		test('Spins clockwise and counterclockwise with equal probability', () => {
			/** Встретилось ли вращение в каждую сторону. */
			const directions = new Set();

			for (let i = 0; i < 200; i++) {
				directions.add(Math.sign(createLeaf(1920, 1080, PARAMS, false).rotationSpeed));
			}

			expect(directions).toEqual(new Set([-1, 1]));
		});

		test('Picks the color index inside the palette given', () => {
			vi.spyOn(Math, 'random').mockReturnValue(0.5);

			expect(createLeaf(1920, 1080, {color: ['#ff0000', '#00ff00']}, false).colorIndex).toBe(1);
		});

		test('Picks a silhouette from the shapes list', () => {
			/** Какие силуэты выпали за 200 листьев. */
			const picked = new Set();

			for (let i = 0; i < 200; i++) {
				picked.add(createLeaf(1920, 1080, {shapes: ['maple', 'birch']}, false).shape);
			}

			expect(picked).toEqual(new Set(['maple', 'birch']));
		});

		test('A silhouette repeated in the list comes up more often', () => {
			vi.spyOn(Math, 'random').mockReturnValue(0.5);

			// Индекс 1 из ['oval', 'maple', 'maple']
			expect(createLeaf(1920, 1080, {shapes: ['oval', 'maple', 'maple']}, false).shape).toBe('maple');
		});

		test('Drops unknown silhouettes keeping the known ones', () => {
			/** Какие силуэты выпали за 200 листьев. */
			const picked = new Set();

			for (let i = 0; i < 200; i++) {
				picked.add(createLeaf(1920, 1080, {shapes: ['oak', 'palm']}, false).shape);
			}

			expect(picked).toEqual(new Set(['oak']));
		});

		test('Falls back to all four silhouettes for an empty, non-list or unknown-only list', () => {
			for (const shapes of [undefined, [], 'maple', ['palm', 'sequoia']]) {
				/** Какие силуэты выпали за 200 листьев. */
				const picked = new Set();

				for (let i = 0; i < 200; i++) {
					picked.add(createLeaf(1920, 1080, {shapes}, false).shape);
				}

				expect(picked).toEqual(new Set(LEAF_SHAPES));
			}
		});
	});

	describe('moveLeaf', () => {
		test('Rotates in the screen plane by its rotation speed', () => {
			const leaf = createStillLeaf({rotation: 0.2, rotationSpeed: 2});

			moveLeaf(leaf, 0.5, 0, 1920, 1080);

			expect(leaf.rotation).toBeCloseTo(1.2, 12);
		});

		test('Flips around its long axis following the cosine of the phase', () => {
			const quarterLeaf = createStillLeaf({flipFrequency: (2 * Math.PI)});
			const halfLeaf    = createStillLeaf({flipFrequency: (2 * Math.PI)});
			const fullLeaf    = createStillLeaf({flipFrequency: (2 * Math.PI)});

			// Четверть периода — лист ребром к зрителю
			moveLeaf(quarterLeaf, 0.25, 0, 1920, 1080);

			expect(quarterLeaf.flip).toBeCloseTo(0, 12);

			// Полпериода — повернулся другой стороной
			moveLeaf(halfLeaf, 0.5, 0, 1920, 1080);

			expect(halfLeaf.flip).toBeCloseTo(-1, 12);

			// Полный период — снова всей плоскостью
			moveLeaf(fullLeaf, 1, 0, 1920, 1080);

			expect(fullLeaf.flip).toBeCloseTo(1, 12);
		});

		test('Falls and is carried by the wind like any particle', () => {
			const leaf = createStillLeaf();

			moveLeaf(leaf, 1, -30, 1920, 1080);

			expect(leaf.x).toBe(70);
			expect(leaf.y).toBe(150);
		});

		test('Settles on the surface handing the leaf itself over', () => {
			const leaf    = createStillLeaf({y: 1084, speed: 100});
			const surface = createSurface();

			const isAlive = moveLeaf(leaf, 1, 0, 1920, 1080, true, surface);

			expect(isAlive).toBe(true);
			expect(leaf.y).toBe(-8);
			expect(surface.deposit).toHaveBeenCalledTimes(1);
			expect(surface.deposit).toHaveBeenCalledWith(100, leaf);
		});

		test('Leaves the screen for good when new leaves are not spawning', () => {
			const leaf = createStillLeaf({y: 1084, speed: 100});

			expect(moveLeaf(leaf, 1, 0, 1920, 1080, false)).toBe(false);
			expect(leaf.y).toBe(1184);
		});
	});

	describe('drawLeaf', () => {
		/** Мок контекста canvas. */
		let context = null;

		beforeEach(() => {
			context = createContext();
		});

		test('Draws a filled silhouette in the leaf color and opacity, with no veins inside', () => {
			drawLeaf(context, createStillLeaf({x: 200, y: 300, size: 20, opacity: 0.8}), '#d97b29');

			expect(context.globalAlpha).toBe(0.8);
			expect(context.fillStyle).toBe('#d97b29');
			// Округлый лист: черешок и пластинка из двух дуг — одним путём
			expect(context.moveTo).toHaveBeenCalledTimes(1);
			expect(context.bezierCurveTo).toHaveBeenCalledTimes(2);
			expect(context.closePath).toHaveBeenCalledTimes(1);
			expect(context.fill).toHaveBeenCalledTimes(1);
			// Прожилков нет: только заливка
			expect(context.stroke).not.toHaveBeenCalled();
		});

		test('Moves to the leaf, rotates it and scales the unit shape to its size', () => {
			drawLeaf(context, createStillLeaf({x: 200, y: 300, size: 20, rotation: 0.7}), '#d97b29');

			expect(context.translate).toHaveBeenCalledWith(200, 300);
			expect(context.rotate).toHaveBeenCalledWith(0.7);
			expect(context.scale).toHaveBeenCalledWith(20, 20);
		});

		test('Restores the context afterwards', () => {
			drawLeaf(context, createStillLeaf(), '#d97b29');

			expect(context.save).toHaveBeenCalledTimes(1);
			expect(context.restore).toHaveBeenCalledTimes(1);
		});

		test('Shows the other side once flipped', () => {
			drawLeaf(context, createStillLeaf({size: 20, flip: -1}), '#d97b29');

			expect(context.scale).toHaveBeenCalledWith(-20, 20);
		});

		test('Narrows while flipping but never disappears edge-on', () => {
			drawLeaf(context, createStillLeaf({size: 20, flip: 0.5}), '#d97b29');

			expect(context.scale).toHaveBeenCalledWith(13.5, 20);

			context.scale.mockClear();

			drawLeaf(context, createStillLeaf({size: 20, flip: 0}), '#d97b29');

			expect(context.scale).toHaveBeenCalledWith(7, 20);
		});

		test('Wide silhouettes are drawn smaller than their length so they do not outsize the rest', () => {
			// Клён — 0.8 длины, дуб — 0.9; округлый и берёзовый — в свою длину
			const expected = {oval: 20, birch: 20, oak: 18, maple: 16};

			for (const [shape, drawSize] of Object.entries(expected)) {
				context.scale.mockClear();

				drawLeaf(context, createStillLeaf({size: 20, shape}), '#d97b29');

				expect(context.scale).toHaveBeenLastCalledWith(expect.closeTo(drawSize, 10), expect.closeTo(drawSize, 10));
			}
		});

		test('Every shape id draws its own outline: four silhouettes differ from each other', () => {
			/** Сколько кривых в контуре каждого силуэта. */
			const segmentCounts = new Set();

			for (const shape of LEAF_SHAPES) {
				const shapeContext = createContext();

				drawLeaf(shapeContext, createStillLeaf({shape}), '#d97b29');

				expect(shapeContext.fill).toHaveBeenCalledTimes(1);
				expect(shapeContext.stroke).not.toHaveBeenCalled();
				segmentCounts.add(shapeContext.bezierCurveTo.mock.calls.length);
			}

			// Округлый — 2 кривых, клён — 16, дуб — 24, берёза — 32
			expect(segmentCounts.size).toBe(LEAF_SHAPES.length);
		});

		test('Traced silhouettes start at the tip and mirror the right half onto the left one', () => {
			for (const shape of ['maple', 'oak', 'birch']) {
				const shapeContext = createContext();

				drawLeaf(shapeContext, createStillLeaf({shape}), '#d97b29');

				/** Все кривые контура: правая половина, затем зеркальная левая. */
				const segments = shapeContext.bezierCurveTo.mock.calls;
				const half      = (segments.length / 2);

				// Контур начинается с кончика
				expect(shapeContext.moveTo).toHaveBeenNthCalledWith(1, 0, (-0.5));
				expect(segments.length % 2).toBe(0);

				for (let index = 0; index < half; index += 1) {
					const right = segments[index];
					const left  = segments[segments.length - 1 - index];
					// Начало правой кривой: конец предыдущей, для первой — кончик
					const start = (0 === index ? [0, (-0.5)] : segments[index - 1].slice(4));

					// Зеркальная кривая идёт навстречу: рулевые точки меняются местами, x отражается
					expect(left[0]).toBeCloseTo((-right[2]), 10);
					expect(left[1]).toBeCloseTo(right[3], 10);
					expect(left[2]).toBeCloseTo((-right[0]), 10);
					expect(left[3]).toBeCloseTo(right[1], 10);
					// И приводит в точку, где начиналась правая
					expect(left[4]).toBeCloseTo((-start[0]), 10);
					expect(left[5]).toBeCloseTo(start[1], 10);
				}
			}
		});

		test('Falls back to the oval leaf for an unknown shape', () => {
			drawLeaf(context, createStillLeaf({shape: 'palm'}), '#d97b29');

			// Контур округлого листа: с черешка
			expect(context.moveTo).toHaveBeenCalledWith((-0.03), 0.5);
			expect(context.bezierCurveTo).toHaveBeenCalledTimes(2);
			expect(context.fill).toHaveBeenCalledTimes(1);
		});
	});

	describe('getLeafShapePath', () => {
		/**
		 * Округлить координату до тысячных, как это делает путь, и убрать минус-ноль.
		 *
		 * @param {number} value
		 *
		 * @returns {number}
		 */
		const round3 = (value) => {
			const rounded = (Math.round(value * 1000) / 1000);

			return (0 === rounded ? 0 : rounded);
		};

		/**
		 * Разобрать путь на команды: буква команды и её числа (буква приклеена к первому числу: «M0 -0.5»).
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

		/**
		 * Числа команд одного вида пути.
		 *
		 * @param {Array<{letter: string, numbers: number[]}>} path
		 * @param {string} letter
		 *
		 * @returns {number[][]}
		 */
		const numbersOf = (path, letter) => path.filter((command) => (letter === command.letter)).map((command) => command.numbers);

		test('Gives every silhouette its own closed path in the unit coordinates of the canvas', () => {
			const paths = LEAF_SHAPES.map((shape) => getLeafShapePath(shape));

			expect(new Set(paths).size).toBe(LEAF_SHAPES.length);

			for (const path of paths) {
				const commands = parsePath(path);

				// Один замкнутый контур: начинается в точке, идёт кривыми и прямыми, замыкается
				expect(commands[0].letter).toBe('M');
				expect(commands[commands.length - 1].letter).toBe('Z');
				expect(commands.some((command) => ('C' === command.letter))).toBe(true);
				// Только буквы команд, цифры, точки, минусы и пробелы: без экспоненты и NaN
				expect(path).toMatch(/^[-\d. MCLZ]+$/);

				const numbers = commands.flatMap((command) => command.numbers);

				// Кончик вверху и низ черешка внизу — как на canvas
				expect(numbers).toContain((-0.5));
				expect(numbers).toContain(0.5);
			}
		});

		test('Repeats the canvas outline command for command: the same points drawLeaf traces', () => {
			for (const shape of LEAF_SHAPES) {
				const context = createContext();
				const path    = parsePath(getLeafShapePath(shape));

				drawLeaf(context, createStillLeaf({shape}), '#d97b29');

				expect(numbersOf(path, 'M')).toEqual(context.moveTo.mock.calls.map((call) => call.map(round3)));
				expect(numbersOf(path, 'C')).toEqual(context.bezierCurveTo.mock.calls.map((call) => call.map(round3)));
				expect(numbersOf(path, 'L')).toEqual(context.lineTo.mock.calls.map((call) => call.map(round3)));
				expect(context.closePath).toHaveBeenCalledTimes(1);
			}
		});

		test('Falls back to the oval leaf path for an unknown shape', () => {
			expect(getLeafShapePath('palm')).toBe(getLeafShapePath('oval'));
		});
	});
});
