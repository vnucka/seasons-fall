import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {createFluffSprites, FLUFF_DEFAULTS, FLUFF_SHAPES, getFluffShape} from '../src/fluff.js';
import {DEFAULT_Z_INDEX} from '../src/particle.js';
import {getContexts, installBrowserMocks} from './helpers.js';

/** Число спрайтов в наборе: кисточки и растрёпы вперемешку. */
const SPRITE_COUNT = 6;

/** Число волосков у пушинки. */
const HAIR_COUNT = 60;

/** Цвет семечка в основании кисточки. */
const SEED_COLOR = 'rgba(110, 85, 60, 0.95)';

/** Индексы кисточек в наборе: спрайты идут вперемешку, начиная с кисточки. */
const TUFT_INDEXES = [0, 2, 4];

/** Индексы растрёп в наборе. */
const CURL_INDEXES = [1, 3, 5];

/**
 * Ширина первого волоска пушинки на контексте спрайта: волосок — фигура из двух сторон, она начинается у основания
 * на одной стороне и возвращается к основанию на другой; расстояние между этими точками — ширина у основания.
 *
 * @param {object} context Контекст спрайта.
 *
 * @returns {number}
 */
const getFirstHairWidth = (context) => {
	const [startX, startY] = context.moveTo.mock.calls[0];
	const end              = context.quadraticCurveTo.mock.calls[3];

	return Math.hypot((end[2] - startX), (end[3] - startY));
};

/**
 * Числа SVG-пути по порядку: M даёт два числа, каждая Q — четыре.
 *
 * @param {string} path
 *
 * @returns {number[]}
 */
const parsePathNumbers = (path) => {
	return path.match(/-?\d*\.?\d+/g).map(Number);
};

/** Все контексты спрайтов набора после createFluffSprites(). */
const getSpriteContexts = () => getContexts();

describe('createFluffSprites', () => {
	beforeEach(() => {
		installBrowserMocks();
	});

	afterEach(() => {
		vi.restoreAllMocks();
		delete window.devicePixelRatio;
	});

	test('Returns six square canvases of the given size: tufts and curls alternately', () => {
		const sprites = createFluffSprites('#ffffff', 20);

		expect(sprites).toHaveLength(SPRITE_COUNT);

		for (const sprite of sprites) {
			expect(sprite).toBeInstanceOf(HTMLCanvasElement);
			expect(sprite.width).toBe(20);
			expect(sprite.height).toBe(20);
		}

		// Кисточка — с семечком, растрёпа — без
		const contexts = getSpriteContexts();

		for (const index of TUFT_INDEXES) {
			expect(contexts[index].ellipse).toHaveBeenCalledTimes(1);
		}

		for (const index of CURL_INDEXES) {
			expect(contexts[index].ellipse).not.toHaveBeenCalled();
		}
	});

	test('Draws every fluff with 60 hairs: each a filled figure of two quadratic sides, and a soft core', () => {
		createFluffSprites('#ffffff', 20);

		for (const context of getSpriteContexts()) {
			// Контекст спрайта переносится в центр: пушинка радиусом 10 рисуется с центром в (0, 0)
			expect(context.translate).toHaveBeenCalledWith(10, 10);
			expect(context.moveTo).toHaveBeenCalledTimes(HAIR_COUNT);
			expect(context.quadraticCurveTo).toHaveBeenCalledTimes((HAIR_COUNT * 4));
			expect(context.closePath).toHaveBeenCalledTimes(HAIR_COUNT);
			// 60 волосков + ядро (+ семечко у кисточки — проверено выше через ellipse)
			expect(context.fill.mock.calls.length).toBeGreaterThanOrEqual((HAIR_COUNT + 1));
			expect(context.createRadialGradient).toHaveBeenCalledTimes(1);
		}
	});

	test('The core of a tuft sits above the seed; the core of a curl sits in the middle', () => {
		createFluffSprites('#ffffff', 20);

		const contexts = getSpriteContexts();

		// Радиус пушинки 10: ядро кисточки — на 0.5 радиуса ниже центра, растрёпы — в центре
		for (const index of TUFT_INDEXES) {
			expect(contexts[index].createRadialGradient).toHaveBeenCalledWith(0, 5, 0, 0, 5, 4);
		}

		for (const index of CURL_INDEXES) {
			expect(contexts[index].createRadialGradient).toHaveBeenCalledWith(0, 0, 0, 0, 0, 3.2);
		}
	});

	test('Tints the hairs and the core with the given color, keeping their transparency; the seed stays dark', () => {
		createFluffSprites('#ffcc00', 20);

		const contexts = getSpriteContexts();

		for (const context of contexts) {
			// Окрашивание: весь спрайт заливается цветом пуха в режиме source-in и возвращается к обычному рисованию
			expect(context.fillRect).toHaveBeenCalledTimes(1);
			expect(context.fillRect).toHaveBeenCalledWith(-10, -10, 20, 20);
			expect(context.globalCompositeOperation).toBe('source-over');
		}

		// У растрёпы последняя заливка — окрашивание: цвет пуха
		for (const index of CURL_INDEXES) {
			expect(contexts[index].fillStyle).toBe('#ffcc00');
		}

		// У кисточки после окрашивания рисуется семечко — оно рисуется позже заливки и остаётся тёмным
		for (const index of TUFT_INDEXES) {
			const context = contexts[index];

			expect(context.ellipse.mock.invocationCallOrder[0]).toBeGreaterThan(context.fillRect.mock.invocationCallOrder[0]);
			expect(context.fillStyle).toBe(SEED_COLOR);
		}
	});

	test('Takes any CSS color as is: no parsing, the context is painted with the string itself', () => {
		createFluffSprites('rgb(240 230 200 / 0.9)', 20);

		expect(getSpriteContexts()[1].fillStyle).toBe('rgb(240 230 200 / 0.9)');
	});

	test('Hair width: thin as silk on a large fluff, never below 0.5 px on a small one', () => {
		createFluffSprites('#ffffff', 20);

		// 20 × 0.014 = 0.28 px — тоньше минимума, поэтому волосок 0.5 px
		expect(getFirstHairWidth(getSpriteContexts()[0])).toBeCloseTo(0.5, 5);

		installBrowserMocks();
		createFluffSprites('#ffffff', 100);

		// 100 × 0.014 = 1.4 px
		expect(getFirstHairWidth(getSpriteContexts()[0])).toBeCloseTo(1.4, 5);
	});

	test('Hair width follows the pixel ratio of the layer: not thinner than 0.5 CSS px on a retina layer', () => {
		createFluffSprites('#ffffff', 20, 2);

		// Спрайт в пикселях слоя: минимум 0.5 CSS px × 2
		expect(getFirstHairWidth(getSpriteContexts()[0])).toBeCloseTo(1, 5);
	});

	test('Hair width follows the layer, not the screen: 0.5 px on a retina screen with the default ratio 1', () => {
		Object.defineProperty(window, 'devicePixelRatio', {configurable: true, value: 2});

		createFluffSprites('#ffffff', 20);

		expect(getFirstHairWidth(getSpriteContexts()[0])).toBeCloseTo(0.5, 5);
	});

	test('Sprites are deterministic: the same set is drawn with the very same hairs every time', () => {
		createFluffSprites('#ffffff', 20);

		const first = getSpriteContexts().map((context) => context.quadraticCurveTo.mock.calls);

		installBrowserMocks();
		createFluffSprites('#ffffff', 20);

		expect(getSpriteContexts().map((context) => context.quadraticCurveTo.mock.calls)).toEqual(first);
	});

	test('The six sprites are different fluffs: three tufts and three curls, each with its own seed', () => {
		createFluffSprites('#ffffff', 20);

		const contexts = getSpriteContexts();
		const hairs    = (index) => contexts[index].quadraticCurveTo.mock.calls;

		expect(hairs(0)).not.toEqual(hairs(2));
		expect(hairs(2)).not.toEqual(hairs(4));
		expect(hairs(1)).not.toEqual(hairs(3));
		expect(hairs(3)).not.toEqual(hairs(5));
		expect(hairs(0)).not.toEqual(hairs(1));
	});

	test('Returns no sprites without a document (server)', () => {
		vi.stubGlobal('document', undefined);

		expect(createFluffSprites('#ffffff', 20)).toEqual([]);

		vi.unstubAllGlobals();
	});

	test('Returns no sprites when a 2d canvas is unavailable', () => {
		installBrowserMocks({noCanvas: true});

		expect(createFluffSprites('#ffffff', 20)).toEqual([]);
	});
});

describe('getFluffShape', () => {
	test('Returns the tuft as an SVG path of 60 hairs: only M, Q and Z commands', () => {
		const tuft = getFluffShape('tuft');

		expect(tuft.id).toBe('tuft');
		expect(tuft.path.startsWith('M')).toBe(true);
		expect(tuft.path.endsWith('Z')).toBe(true);
		// Волосок: M, четыре Q, Z
		expect(tuft.path.match(/M/g)).toHaveLength(HAIR_COUNT);
		expect(tuft.path.match(/Q/g)).toHaveLength((HAIR_COUNT * 4));
		expect(tuft.path.match(/Z/g)).toHaveLength(HAIR_COUNT);
		expect(tuft.path.replace(/[MQZ]/g, '')).toMatch(/^[\d.\-\s]+$/);
	});

	test('Describes the tuft: hairs half-transparent, the core above the seed, the seed at the base of the fan', () => {
		const tuft = getFluffShape('tuft');

		expect(tuft.hairAlpha).toBe(0.5);
		expect(tuft.core).toEqual({x: 0, y: 0.25, radius: 0.2, alpha: 0.6, edgeAlpha: 0.25});
		expect(tuft.seed).toEqual({x: 0, y: 0.375, radiusX: 0.025, radiusY: 0.055});
	});

	test('Describes the curl: a denser core in the middle and no seed', () => {
		const curl = getFluffShape('curl');

		expect(curl.id).toBe('curl');
		expect(curl.hairAlpha).toBe(0.4);
		expect(curl.core.x).toBe(0);
		expect(curl.core.y).toBe(0);
		expect(curl.core.radius).toBe(0.16);
		expect(curl.seed).toBe(null);
	});

	test('Fits the unit box: every coordinate stays inside viewBox="-0.55 -0.55 1.1 1.1"', () => {
		for (const shape of FLUFF_SHAPES) {
			for (let seed = 1; seed <= 12; seed++) {
				for (const value of parsePathNumbers(getFluffShape(shape, seed).path)) {
					expect(Math.abs(value)).toBeLessThanOrEqual(0.55);
				}
			}
		}
	});

	test('The path is deterministic by seed and differs between seeds', () => {
		expect(getFluffShape('tuft', 3).path).toBe(getFluffShape('tuft', 3).path);
		expect(getFluffShape('tuft', 3).path).not.toBe(getFluffShape('tuft', 4).path);
		expect(getFluffShape('curl', 3).path).not.toBe(getFluffShape('tuft', 3).path);
	});

	test('An unknown shape is the tuft', () => {
		expect(getFluffShape(/** @type {any} */ ('snow'), 3).path).toBe(getFluffShape('tuft', 3).path);
		expect(getFluffShape(/** @type {any} */ ('snow')).id).toBe('tuft');
	});

	test('Hair width of the unit path is pure proportion: no pixel floor in vector coordinates', () => {
		// Волосок: M (два числа), затем четыре Q по четыре числа — конец четвёртой кривой возвращается к основанию
		const numbers = parsePathNumbers(getFluffShape('tuft').path);
		const width   = Math.hypot((numbers[16] - numbers[0]), (numbers[17] - numbers[1]));

		expect(width).toBeCloseTo(0.014, 2);
	});

	test('The icon path is the contour of the first sprite: the same tuft, seed 1', () => {
		installBrowserMocks();

		createFluffSprites('#ffffff', 100);

		// Спрайт рисуется с радиусом 50: координаты его контура в 100 раз крупнее единичных
		const [spriteX, spriteY] = getSpriteContexts()[0].moveTo.mock.calls[0];
		const numbers            = parsePathNumbers(getFluffShape('tuft', 1).path);

		expect(numbers[0]).toBeCloseTo((spriteX / 100), 2);
		expect(numbers[1]).toBeCloseTo((spriteY / 100), 2);
	});
});

describe('fluff defaults', () => {
	test('Fluff is larger than a snowflake, falls slowly and is carried by the wind', () => {
		expect(FLUFF_DEFAULTS).toEqual({
			minSize:  8,
			maxSize:  18,
			minSpeed: 15,
			maxSpeed: 45,
			wind:     20,
			color:    '#ffffff',
			zIndex:   DEFAULT_Z_INDEX,
		});
	});

	test('Two shapes by default: the tuft and the curl', () => {
		expect(FLUFF_SHAPES).toEqual(['tuft', 'curl']);
	});
});
