import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {createShapeCarpet, createShapeFallKind, createShapeParticleFactory, drawShape, getShapePath, moveShapeParticle, resolveShapeIds} from '../src/shape.js';
import {createContext} from './helpers.js';

/** Параметры по умолчанию вида: размеры и скорости для проверок диапазонов. */
const DEFAULTS = {minSize: 10, maxSize: 22, minSpeed: 30, maxSpeed: 70, wind: 25, color: ['#ffffff', '#ff0000'], zIndex: 1000};

/**
 * Тестовый реестр силуэтов: узкий рисуется в свою длину (масштаб 1), широкий - вполовину (масштаб 0.5).
 * Контур узкого - две кривые, широкого - три: по числу кривых тесты различают, каким силуэтом нарисовали частицу.
 */
const TRACERS = new Map([
	['slim', {
		trace: (sink) => {
			sink.beginPath();
			sink.moveTo(0, 0.5);
			sink.bezierCurveTo(-0.3, 0.2, -0.2, -0.2, 0, -0.5);
			sink.bezierCurveTo(0.2, -0.2, 0.3, 0.2, 0, 0.5);
			sink.closePath();
		},
		scale: 1,
	}],
	['wide', {
		trace: (sink) => {
			sink.beginPath();
			sink.moveTo(0, 0.5);
			sink.bezierCurveTo(-0.45, 0.3, -0.45, -0.3, 0, -0.5);
			sink.bezierCurveTo(0.1, -0.45, 0.2, -0.4, 0.45, -0.3);
			sink.bezierCurveTo(0.45, 0, 0.3, 0.3, 0, 0.5);
			sink.closePath();
		},
		scale: 0.5,
	}],
]);

/** Параметры с явными границами, чтобы проверять попадание в диапазон. */
const PARAMS = {minSize: 10, maxSize: 22, minSpeed: 30, maxSpeed: 70};

/** Фабрика частиц тестового вида с движением по умолчанию. */
const createParticle = createShapeParticleFactory({defaults: DEFAULTS, shapes: TRACERS});

/**
 * Создать частицу с предсказуемым движением (без раскачивания).
 *
 * @param {object} [overrides]
 */
const createStillParticle = (overrides = {}) => {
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
		shape:         'slim',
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

/**
 * Разобрать SVG-путь на команды: буква команды и её числа (буква приклеена к первому числу: «M0 0.5»).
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

describe('shape core', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	describe('createShapeParticleFactory', () => {
		test('Spreads over the whole area for a static fall', () => {
			for (let i = 0; i < 200; i++) {
				const particle = createParticle(1920, 1080, PARAMS, true);

				expect(particle.x).toBeGreaterThanOrEqual(0);
				expect(particle.x).toBeLessThan(1920);
				expect(particle.y).toBeGreaterThanOrEqual(0);
				expect(particle.y).toBeLessThan(1080);
				expect(particle.size).toBeGreaterThanOrEqual(10);
				expect(particle.size).toBeLessThanOrEqual(22);
				expect(particle.radius).toBe(particle.size / 2);
				expect(particle.speed).toBeGreaterThanOrEqual(30);
				expect(particle.speed).toBeLessThan(70);
				expect(particle.flip).toBe(1);
			}
		});

		test('Uses the kind defaults and the default motion when the params are silent', () => {
			vi.spyOn(Math, 'random').mockReturnValue(0.5);

			const particle = createParticle(1920, 1080, {}, false);

			// Длина 16, скорость 50 — середины диапазонов вида; прозрачность, вращение и переворот — середины движения по умолчанию
			expect(particle.size).toBe(16);
			expect(particle.speed).toBe(50);
			expect(particle.opacity).toBeCloseTo(0.85, 12);
			expect(particle.swayAmplitude).toBeCloseTo(47, 12);
			expect(particle.swayFrequency).toBeCloseTo(0.75, 12);
			expect(particle.rotationSpeed).toBeCloseTo(-1.05, 12);
			expect(particle.flipFrequency).toBeCloseTo(1.5, 12);
			expect(particle.colorIndex).toBe(1);
			expect(particle.shape).toBe('wide');
		});

		test('Takes motion ranges from the kind, not from the defaults', () => {
			const skiddy = createShapeParticleFactory({defaults: DEFAULTS, shapes: TRACERS, motion: {
				swayAmplitude: [5, 15],
				swayFrequency: [1, 2],
				rotationSpeed: [0, 2],
				flipFrequency: [2, 4],
				minOpacity:    0.5,
			}});

			vi.spyOn(Math, 'random').mockReturnValue(0.5);

			const particle = skiddy(1920, 1080, {}, false);

			expect(particle.swayAmplitude).toBeCloseTo(10, 12);
			expect(particle.swayFrequency).toBeCloseTo(1.5, 12);
			expect(particle.rotationSpeed).toBeCloseTo(-1, 12);
			expect(particle.flipFrequency).toBeCloseTo(3, 12);
			expect(particle.opacity).toBeCloseTo(0.75, 12);
		});

		test('Appears above the top edge, so the fall always enters the screen from above', () => {
			for (let i = 0; i < 200; i++) {
				const particle = createParticle(1920, 1080, PARAMS, false);

				expect(particle.x).toBeGreaterThanOrEqual(0);
				expect(particle.x).toBeLessThan(1920);
				// Равномерно по высоте экрана над верхним краем — как частицы, которые уже падали выше
				expect(particle.y).toBeGreaterThanOrEqual(-1080);
				// Полностью скрыт за краем: на экране в первый момент ни одной частицы
				expect(particle.y + particle.radius).toBeLessThan(0);
			}
		});

		test('The smaller the particle, the more transparent it is', () => {
			vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValue(0.5);

			// Первая случайная — размер: самый маленький частица «дальше»
			expect(createParticle(1920, 1080, PARAMS, false).opacity).toBeCloseTo(0.7, 12);
		});

		test('Spins clockwise and counterclockwise with equal probability', () => {
			/** Встретилось ли вращение в каждую сторону. */
			const directions = new Set();

			for (let i = 0; i < 200; i++) {
				directions.add(Math.sign(createParticle(1920, 1080, PARAMS, false).rotationSpeed));
			}

			expect(directions).toEqual(new Set([-1, 1]));
		});

		test('Picks a silhouette from the shapes list', () => {
			/** Какие силуэты выпали за 200 частиц. */
			const picked = new Set();

			for (let i = 0; i < 200; i++) {
				picked.add(createParticle(1920, 1080, {shapes: ['wide']}, false).shape);
			}

			expect(picked).toEqual(new Set(['wide']));
		});

		test('Drops unknown silhouettes, falling back to all known for an empty, non-list or unknown-only list', () => {
			for (const shapes of [undefined, [], 'wide', ['palm']]) {
				/** Какие силуэты выпали за 200 частиц. */
				const picked = new Set();

				for (let i = 0; i < 200; i++) {
					picked.add(createParticle(1920, 1080, {shapes}, false).shape);
				}

				expect(picked).toEqual(new Set(['slim', 'wide']));
			}

			expect(createParticle(1920, 1080, {shapes: ['slim', 'palm']}, false).shape).toBe('slim');
		});

		test('A silhouette repeated in the list comes up more often', () => {
			vi.spyOn(Math, 'random').mockReturnValue(0.5);

			// Индекс 1 из ['slim', 'wide', 'wide']
			expect(createParticle(1920, 1080, {shapes: ['slim', 'wide', 'wide']}, false).shape).toBe('wide');
		});
	});

	describe('resolveShapeIds', () => {
		test('Keeps known ids in the given order, drops unknown ones and keeps duplicates as weights', () => {
			const known = ['slim', 'wide'];

			expect(resolveShapeIds(['wide', 'slim', 'cactus'], known)).toEqual(['wide', 'slim']);
			expect(resolveShapeIds(['wide', 'wide', 'slim'], known)).toEqual(['wide', 'wide', 'slim']);
			expect(resolveShapeIds([], known)).toEqual(known);
			expect(resolveShapeIds(['cactus'], known)).toEqual(known);
		});
	});

	describe('moveShapeParticle', () => {
		test('Rotates in the screen plane by its rotation speed', () => {
			const particle = createStillParticle({rotation: 0.2, rotationSpeed: 2});

			moveShapeParticle(particle, 0.5, 0, 1920, 1080);

			expect(particle.rotation).toBeCloseTo(1.2, 12);
		});

		test('Flips around its long axis following the cosine of the phase', () => {
			const quarter = createStillParticle({flipFrequency: (2 * Math.PI)});
			const half    = createStillParticle({flipFrequency: (2 * Math.PI)});
			const full    = createStillParticle({flipFrequency: (2 * Math.PI)});

			// Четверть периода — частица ребром к зрителю
			moveShapeParticle(quarter, 0.25, 0, 1920, 1080);

			expect(quarter.flip).toBeCloseTo(0, 12);

			// Полпериода — повернулась другой стороной
			moveShapeParticle(half, 0.5, 0, 1920, 1080);

			expect(half.flip).toBeCloseTo(-1, 12);

			// Полный период — снова всей плоскостью
			moveShapeParticle(full, 1, 0, 1920, 1080);

			expect(full.flip).toBeCloseTo(1, 12);
		});

		test('Falls and is carried by the wind like any particle', () => {
			const particle = createStillParticle();

			moveShapeParticle(particle, 1, -30, 1920, 1080);

			expect(particle.x).toBe(70);
			expect(particle.y).toBe(150);
		});

		test('Settles on the surface handing the particle itself over', () => {
			const particle = createStillParticle({y: 1084, speed: 100});
			const surface  = createSurface();

			const isAlive = moveShapeParticle(particle, 1, 0, 1920, 1080, true, surface);

			expect(isAlive).toBe(true);
			expect(particle.y).toBe(-8);
			expect(surface.deposit).toHaveBeenCalledTimes(1);
			expect(surface.deposit).toHaveBeenCalledWith(100, particle);
		});

		test('Leaves the screen for good when new particles are not spawning', () => {
			const particle = createStillParticle({y: 1084, speed: 100});

			expect(moveShapeParticle(particle, 1, 0, 1920, 1080, false)).toBe(false);
			expect(particle.y).toBe(1184);
		});
	});

	describe('drawShape', () => {
		/** Мок контекста canvas. */
		let context = null;

		beforeEach(() => {
			context = createContext();
		});

		test('Draws a filled silhouette in the color and opacity, no strokes', () => {
			drawShape(context, createStillParticle({x: 200, y: 300, size: 20, opacity: 0.8}), '#ff0000', TRACERS);

			expect(context.globalAlpha).toBe(0.8);
			expect(context.fillStyle).toBe('#ff0000');
			expect(context.bezierCurveTo).toHaveBeenCalledTimes(2);
			expect(context.fill).toHaveBeenCalledTimes(1);
			expect(context.stroke).not.toHaveBeenCalled();
			expect(context.save).toHaveBeenCalledTimes(1);
			expect(context.restore).toHaveBeenCalledTimes(1);
		});

		test('Moves to the particle, rotates it and scales the unit shape to its size', () => {
			drawShape(context, createStillParticle({x: 200, y: 300, size: 20, rotation: 0.7}), '#ff0000', TRACERS);

			expect(context.translate).toHaveBeenCalledWith(200, 300);
			expect(context.rotate).toHaveBeenCalledWith(0.7);
			expect(context.scale).toHaveBeenCalledWith(20, 20);
		});

		test('Applies the scale of the tracer: a wide silhouette is drawn smaller than its length', () => {
			drawShape(context, createStillParticle({size: 20, shape: 'wide'}), '#ff0000', TRACERS);

			// Масштаб трассировщика 0.5: рисуется в половинной длине
			expect(context.scale).toHaveBeenCalledWith(10, 10);
		});

		test('Shows the other side once flipped', () => {
			drawShape(context, createStillParticle({size: 20, flip: -1}), '#ff0000', TRACERS);

			expect(context.scale).toHaveBeenCalledWith(-20, 20);
		});

		test('Narrows while flipping but never disappears edge-on', () => {
			drawShape(context, createStillParticle({size: 20, flip: 0.5}), '#ff0000', TRACERS);

			expect(context.scale).toHaveBeenCalledWith(13.5, 20);

			context.scale.mockClear();

			drawShape(context, createStillParticle({size: 20, flip: 0}), '#ff0000', TRACERS);

			expect(context.scale).toHaveBeenCalledWith(7, 20);
		});

		test('Falls back to the first silhouette of the registry for an unknown id', () => {
			drawShape(context, createStillParticle({shape: 'palm'}), '#ff0000', TRACERS);

			// Контур узкого силуэта — двухкривой, широкий рисовался бы тремя
			expect(context.bezierCurveTo).toHaveBeenCalledTimes(2);
			expect(context.fill).toHaveBeenCalledTimes(1);
		});
	});

	describe('getShapePath', () => {
		test('Gives a closed path of the traced commands in the unit coordinates', () => {
			const path     = getShapePath(TRACERS.get('slim'));
			const commands = parsePath(path);

			expect(commands[0].letter).toBe('M');
			expect(commands[commands.length - 1].letter).toBe('Z');
			expect(commands.filter((command) => ('C' === command.letter))).toHaveLength(2);
			// Только буквы команд, цифры, точки, минусы и пробелы: без экспоненты и NaN
			expect(path).toMatch(/^[-\d. MCLZ]+$/);
		});

		test('Repeats the canvas outline command for command: the same points drawShape traces', () => {
			const path     = getShapePath(TRACERS.get('wide'));
			const context  = createContext();
			const commands = parsePath(path);

			drawShape(context, createStillParticle({shape: 'wide'}), '#ff0000', TRACERS);

			expect(commands.filter((command) => ('M' === command.letter)).map((command) => command.numbers)).toEqual(context.moveTo.mock.calls);
			expect(commands.filter((command) => ('C' === command.letter)).map((command) => command.numbers)).toEqual(context.bezierCurveTo.mock.calls);
		});

		test('Rounds coordinates to thousandths', () => {
			const tracer = {trace: (sink) => {
				sink.beginPath();
				sink.moveTo(0.12345, 0);
				sink.bezierCurveTo(0, 0.987654, -0.0004, -0.5, 0.3333333, -0.5);
				sink.closePath();
			}, scale: 1};

			// 0.12345 -> 0.123, 0.987654 -> 0.988, -0.0004 -> 0, 0.3333333 -> 0.333
			expect(getShapePath(tracer)).toBe('M0.123 0 C0 0.988 0 -0.5 0.333 -0.5 Z');
		});
	});

	describe('createShapeCarpet', () => {
		/** Мок контекста canvas. */
		let context = null;

		beforeEach(() => {
			// Углы лежащих частиц — детерминированные: наклон 0, переворот −0.8
			vi.spyOn(Math, 'random').mockReturnValue(0.5);

			context = createContext();
		});

		/**
		 * Создать падающую частицу для посадки на ковёр.
		 *
		 * @param {object} [overrides]
		 */
		const createLanding = (overrides = {}) => ({x: 500, y: 719, radius: 8, size: 16, speed: 100, opacity: 0.8, colorIndex: 1, shape: 'slim', rotation: (Math.PI / 2), flip: -0.8, ...overrides});

		test('A settled particle grows the carpet and is drawn with its own outline', () => {
			const carpet = createShapeCarpet(1000, {}, TRACERS);

			expect(carpet.isEmpty()).toBe(true);

			carpet.deposit(500, createLanding({shape: 'wide'}));

			expect(carpet.isEmpty()).toBe(false);
			// Бугорок в центре колонки: вклад частицы 1.4 × коэффициент рельефа 1.5
			expect(carpet.getHeight(500)).toBeCloseTo(2.1, 5);

			// Довести посадку до позы покоя, не растапливая ковёр
			carpet.update({meltRate: 0});
			carpet.melt(1, false);

			carpet.render(context, 1000, 720, ['#ffffff', '#ff0000']);

			// Лежащая частица обведена широким контуром — тремя кривыми, а не узким (две)
			expect(context.translate).toHaveBeenCalledTimes(1);
			expect(context.bezierCurveTo).toHaveBeenCalledTimes(3);
			expect(context.fillStyle).toBe('#ff0000');
			// Лежит на верхушке ковра (720 − 2.1), чуть утоплена в него (15 % длины)
			expect(context.translate).toHaveBeenCalledWith(500, expect.closeTo(715.5, 5));
			expect(context.rotate).toHaveBeenCalledWith(expect.closeTo(Math.PI / 2, 10));
		});

		test('Settled particles fade with the carpet and are gone once the cover under them has melted away', () => {
			const carpet = createShapeCarpet(1000, {meltRate: 1}, TRACERS);

			carpet.deposit(500, createLanding());

			carpet.melt(2.5, false);
			carpet.render(context, 1000, 720, ['#ffffff', '#ff0000']);

			expect(context.translate).not.toHaveBeenCalled();
			expect(carpet.isEmpty()).toBe(true);
		});

		test('update() restyles the carpet and resize() drops particles beyond the new width', () => {
			const carpet = createShapeCarpet(1000, {}, TRACERS);

			carpet.deposit(900, createLanding({x: 900}));
			carpet.deposit(100, createLanding({x: 100}));

			carpet.update({color: '#123456'});
			carpet.resize(800);
			carpet.render(context, 800, 720, ['#ffffff', '#ff0000']);

			expect(context.translate).toHaveBeenCalledTimes(1);
			expect(context.translate).toHaveBeenCalledWith(100, expect.any(Number));
			expect(context.fillStyle).toBe('#123456');
		});

		test('A full column compacts: a new particle pushes the lowest ones into the ground instead of piling up higher', () => {
			const carpet = createShapeCarpet(1000, {maxHeight: 5}, TRACERS);

			for (let i = 0; i < 20; i++) {
				carpet.deposit(500, createLanding());
			}

			// Довести посадку до позы покоя, не растапливая ковёр
			carpet.update({meltRate: 0});
			carpet.melt(1, false);

			carpet.render(context, 1000, 720, ['#ffffff', '#ff0000']);

			// От земли до верхушки помещается слой от 0.8 до 5 px - четыре частицы через 1.4 px, старшие ушли в землю;
			// частица 16 px утоплена в ковёр на 15 % - 2.4 px
			const ys = context.translate.mock.calls.map(([, y]) => y).sort((a, b) => (b - a));

			expect(ys).toEqual([0.8, 2.2, 3.6, 5].map((top) => expect.closeTo((720 - top - 2.4), 5)));
		});
	});

	describe('createShapeFallKind', () => {
		test('Assembles the kind: id, defaults, density and a carpet by default', () => {
			const kind = createShapeFallKind({id: 'test', defaults: DEFAULTS, density: {particleArea: 1000, minCount: 1, maxCount: 10}, shapes: TRACERS});

			expect(kind.id).toBe('test');
			expect(kind.defaults).toBe(DEFAULTS);
			expect(kind.density).toEqual({particleArea: 1000, minCount: 1, maxCount: 10});
			expect(typeof kind.createParticle).toBe('function');
			expect(kind.moveParticle).toBe(moveShapeParticle);

			const context = createContext();

			kind.renderParticles(context, [createStillParticle({size: 20})], ['#ffffff', '#ff0000']);

			expect(context.fill).toHaveBeenCalledTimes(1);
			expect(context.drawImage).not.toHaveBeenCalled();

			// Покров по умолчанию — ковёр: сажает и рисует
			const carpet = kind.createSurface(1000, {});

			carpet.deposit(500, createStillParticle());

			expect(carpet.isEmpty()).toBe(false);
		});

		test('surface: null leaves the kind without a cover', () => {
			const kind = createShapeFallKind({id: 'bare', defaults: DEFAULTS, density: {particleArea: 1000, minCount: 1, maxCount: 10}, shapes: TRACERS, surface: null});

			expect(kind.createSurface).toBeUndefined();
		});
	});
});
