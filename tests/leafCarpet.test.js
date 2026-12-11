import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {createLeafCarpet} from '../src/leafCarpet.js';
import {createContext} from './helpers.js';

/** Осенняя палитра для проверок цвета. */
const PALETTE = ['#f2c14e', '#e8a33d', '#d97b29', '#c9552b', '#b83b1e', '#8f3a1f'];

/** Высота слоя в тестах, px. */
const HEIGHT = 720;

/**
 * Создать падающий лист для посадки на ковёр.
 *
 * @param {object} [overrides]
 */
const createLeaf = (overrides = {}) => {
	return {
		x:          500,
		y:          719,
		radius:     8,
		size:       16,
		speed:      100,
		opacity:    0.8,
		colorIndex: 2,
		shape:      'oval',
		...overrides,
	};
};

describe('leaf carpet', () => {
	/** Мок контекста canvas. */
	let context = null;

	beforeEach(() => {
		// Углы лежащих листов — детерминированные: наклон 0, переворот −0.8
		vi.spyOn(Math, 'random').mockReturnValue(0.5);

		context = createContext();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	test('Is empty until leaves settle', () => {
		const carpet = createLeafCarpet(1000);

		expect(carpet.isEmpty()).toBe(true);
		expect(carpet.getHeight(500)).toBe(0);
		expect(carpet.getHeight((-10))).toBe(0);
		expect(carpet.getHeight(5000)).toBe(0);
	});

	test('A settled leaf grows the carpet and lies on top of it', () => {
		const carpet = createLeafCarpet(1000);

		carpet.deposit(500, createLeaf());

		expect(carpet.isEmpty()).toBe(false);
		// Бугорок в центре колонки: вклад листа 1.4 × коэффициент рельефа 1.5 (рельеф хранит высоты в Float32)
		expect(carpet.getHeight(500)).toBeCloseTo(2.1, 5);
		expect(carpet.getHeight(100)).toBeCloseTo(0, 10);
	});

	test('Draws the settled leaf lying on the carpet in its palette color', () => {
		const carpet = createLeafCarpet(1000);

		carpet.deposit(500, createLeaf());

		carpet.render(context, 1000, HEIGHT, PALETTE);

		expect(context.translate).toHaveBeenCalledTimes(1);
		// Лист лежит на верхушке ковра (720 − 2.1), чуть утоплен в него (15 % длины)
		expect(context.translate).toHaveBeenCalledWith(500, expect.closeTo(715.5, 5));
		// Горизонтально, чуть наклонён
		expect(context.rotate).toHaveBeenCalledWith(expect.closeTo(Math.PI / 2, 10));
		expect(context.fillStyle).toBe(PALETTE[2]);
		expect(context.globalAlpha).toBe(0.8);
		expect(context.fill).toHaveBeenCalledTimes(1);
	});

	test('Takes the settled leaf color by its index, wrapping around the palette', () => {
		const carpet = createLeafCarpet(1000);

		carpet.deposit(500, createLeaf({colorIndex: 7}));

		carpet.render(context, 1000, HEIGHT, PALETTE);

		expect(context.fillStyle).toBe(PALETTE[1]);
	});

	test('Draws the whole carpet in its own color when the style sets one', () => {
		const carpet = createLeafCarpet(1000, {color: '#6b8e21'});

		carpet.deposit(500, createLeaf({colorIndex: 2}));
		carpet.deposit(700, createLeaf({colorIndex: 5}));

		carpet.render(context, 1000, HEIGHT, PALETTE);

		expect(context.fillStyle).toBe('#6b8e21');
	});

	test('Fades the carpet by its opacity and still melts its leaves', () => {
		const carpet = createLeafCarpet(1000, {opacity: 0.5});

		carpet.deposit(500, createLeaf({opacity: 0.8}));

		carpet.render(context, 1000, HEIGHT, PALETTE);

		// Прозрачность легшего листа 0.8, ковра — 0.5
		expect(context.globalAlpha).toBeCloseTo(0.4, 10);
	});

	test('update() restyles the carpet on the fly', () => {
		const carpet = createLeafCarpet(1000);

		carpet.deposit(500, createLeaf({opacity: 1}));

		carpet.update({color: '#6b8e21', opacity: 0.25});

		carpet.render(context, 1000, HEIGHT, PALETTE);

		expect(context.fillStyle).toBe('#6b8e21');
		expect(context.globalAlpha).toBeCloseTo(0.25, 10);
	});

	test('A settled leaf keeps its silhouette', () => {
		const carpet = createLeafCarpet(1000);

		carpet.deposit(500, createLeaf({shape: 'maple'}));

		carpet.render(context, 1000, HEIGHT, PALETTE);

		// Лежащий лист обведён как клён — 8 кривых на сторону, а не округлый лист (2 кривых)
		expect(context.bezierCurveTo).toHaveBeenCalledTimes(16);
	});

	test('Settled leaves lie at a slight random tilt around the horizontal', () => {
		vi.restoreAllMocks();

		const carpet = createLeafCarpet(1000);

		for (let i = 0; i < 50; i++) {
			carpet.deposit((i * 20), createLeaf({x: (i * 20)}));
		}

		carpet.render(context, 1000, HEIGHT, PALETTE);

		expect(context.rotate).toHaveBeenCalledTimes(50);

		for (const [rotation] of context.rotate.mock.calls) {
			expect(rotation).toBeGreaterThanOrEqual((Math.PI / 2) - 0.5);
			expect(rotation).toBeLessThanOrEqual((Math.PI / 2) + 0.5);
		}
	});

	test('Leaves fade with the carpet and are gone once the cover under them has melted away', () => {
		const carpet = createLeafCarpet(1000);

		carpet.update({meltRate: 1});
		carpet.deposit(500, createLeaf());

		// Ковёр растаял на 0.5 px: лист наполовину пути к исчезновению ещё вполне ярок
		carpet.melt(0.5, false);
		carpet.render(context, 1000, HEIGHT, PALETTE);

		expect(context.translate).toHaveBeenCalledTimes(1);
		expect(context.globalAlpha).toBeCloseTo(0.6, 5);

		// Растаял целиком — лист ушёл вместе с ковром
		context.translate.mockClear();

		carpet.melt(2.5, false);
		carpet.render(context, 1000, HEIGHT, PALETTE);

		expect(context.translate).not.toHaveBeenCalled();
		expect(carpet.isEmpty()).toBe(true);
	});

	test('The carpet melts faster once the leaf fall is finishing', () => {
		const carpet = createLeafCarpet(1000);

		carpet.deposit(500, createLeaf());

		// За 3 секунды при обычном таянии (0.04 px/с) ковёр почти не потерял бы; завершающий тает так,
		// чтобы весь ковёр исчез за 30 секунд
		carpet.melt(3, true);

		expect(carpet.isEmpty()).toBe(true);
	});

	test('Remembers a limited number of settled leaves: the deepest ones are not visible anyway', () => {
		const carpet = createLeafCarpet(1000);

		for (let i = 0; i < 650; i++) {
			carpet.deposit((i % 1000), createLeaf({x: (i % 1000)}));
		}

		carpet.render(context, 1000, HEIGHT, PALETTE);

		expect(context.translate).toHaveBeenCalledTimes(600);
	});

	test('update() changes the carpet height limit on the fly', () => {
		const carpet = createLeafCarpet(1000);

		carpet.update({maxHeight: 5});

		for (let i = 0; i < 40; i++) {
			carpet.deposit(500, createLeaf());
		}

		expect(carpet.getHeight(500)).toBe(5);
	});

	test('update() without settings restores the carpet defaults', () => {
		const carpet = createLeafCarpet(1000);

		carpet.update({maxHeight: 5});

		for (let i = 0; i < 40; i++) {
			carpet.deposit(500, createLeaf());
		}

		carpet.update({});

		carpet.deposit(500, createLeaf());

		expect(carpet.getHeight(500)).toBeGreaterThan(5);
	});

	test('resize() drops the leaves beyond the new width and keeps the rest', () => {
		const carpet = createLeafCarpet(1000);

		carpet.deposit(900, createLeaf({x: 900}));
		carpet.deposit(100, createLeaf({x: 100}));

		carpet.resize(800);

		carpet.render(context, 800, HEIGHT, PALETTE);

		expect(context.translate).toHaveBeenCalledTimes(1);
		expect(context.translate).toHaveBeenCalledWith(100, expect.any(Number));
	});
});
