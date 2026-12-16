import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {createLeafCarpet} from '../src/leafCarpet.js';
import {createSnowSurface} from '../src/snowSurface.js';
import {createContext, trackAlpha} from './helpers.js';

/** Осенняя палитра для проверок цвета. */
const PALETTE = ['#f2c14e', '#e8a33d', '#d97b29', '#c9552b', '#b83b1e', '#8f3a1f'];

/** Высота слоя в тестах, px. */
const HEIGHT = 720;

/** Насколько лежащий лист утоплен в ковёр, px: 15 % длины листа теста (16 px). */
const LEAF_SINK = 2.4;

/** Вертикальные позиции вызовов translate, снизу вверх. */
const drawnYs = (context) => context.translate.mock.calls.map(([, y]) => y).sort((a, b) => (b - a));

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
		// Посадочная поза при Math.random 0.5 совпадает с позой покоя: позы в существующих тестах не меняются
		rotation:   (Math.PI / 2),
		flip:       -0.8,
		...overrides,
	};
};

/** Довести посадку: доезд из посадочной позы в позу покоя завершён, ковёр при этом не тает. */
const rest = (carpet) => {
	carpet.update({meltRate: 0});
	carpet.melt(1, false);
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

	test('depositScale makes every contribution thinner: a roof carpet grows at half speed', () => {
		const full = createLeafCarpet(1000, {meltRate: 0});
		const roof = createLeafCarpet(1000, {meltRate: 0, depositScale: 0.5});

		full.deposit(500, createLeaf());
		roof.deposit(500, createLeaf());

		// Крыше (settleOn) вклад вдвое мельче: 1.4 × 1.5 × 0.5
		expect(full.getHeight(500)).toBeCloseTo(2.1, 5);
		expect(roof.getHeight(500)).toBeCloseTo(1.05, 5);
	});

	test('Draws the settled leaf lying on the carpet in its palette color', () => {
		const carpet = createLeafCarpet(1000);

		carpet.deposit(500, createLeaf());

		rest(carpet);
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

		// Прозрачность легшего листа 0.8, ковра - 0.5
		expect(context.globalAlpha).toBeCloseTo(0.4, 10);
	});

	test('A fresh leaf on a thin roof cover is opaque: it fades while sinking, not the moment it lands', () => {
		const carpet = createLeafCarpet(1000, {maxHeight: 10, depositScale: 0.5, meltRate: 1});

		carpet.deposit(500, createLeaf({opacity: 1}));
		carpet.render(context, 1000, HEIGHT, PALETTE);

		// На тонкой крыше колонка в момент посадки меньше общей зоны затухания: лист был бы полупрозрачным сразу
		expect(context.globalAlpha).toBeCloseTo(1, 10);

		const [leaf] = carpet.shakeOff();

		carpet.deposit(500, createLeaf({opacity: 1}));
		carpet.melt((leaf.top - (leaf.fadeHeight / 2)), false);
		carpet.render(context, 1000, HEIGHT, PALETTE);

		// Погружение в землю затухание сохранило: опустился на половину зоны - полупрозрачен
		expect(context.globalAlpha).toBeCloseTo(0.5, 5);
	});

	test('A fresh leaf eases from its falling pose into lying down instead of snapping to it', () => {
		const carpet = createLeafCarpet(1000, {meltRate: 0});

		carpet.deposit(500, createLeaf({rotation: 2.6, flip: 0.2}));
		carpet.render(context, 1000, HEIGHT, PALETTE);

		// Первый кадр после посадки - та же поза, что была в падении: никакого щелчка
		expect(context.rotate).toHaveBeenLastCalledWith(2.6);

		// Половина доезда (0.15 из 0.3 с): без своей скорости поле прошло половину пути - плавный разгон, плавное торможение
		carpet.melt(0.15, false);
		carpet.render(context, 1000, HEIGHT, PALETTE);

		expect(context.rotate).toHaveBeenLastCalledWith(expect.closeTo(2.6 + (((Math.PI / 2) - 2.6) / 2), 6));

		carpet.melt(0.2, false);
		carpet.render(context, 1000, HEIGHT, PALETTE);

		// Доехал: обычная поза покоя, той же стороной, какой частица коснулась ковра
		expect(context.rotate).toHaveBeenLastCalledWith(expect.closeTo(Math.PI / 2, 6));

		const [patch] = carpet.shakeOff();

		expect(patch).toMatchObject({flip: 0.8, groundSink: 0.15});
		// Доезд - внутреннее ковра: в стрях уходит только поза частицы
		expect(patch).not.toHaveProperty('transition');
	});

	test('The arrival keeps the falling spin at the touch: the leaf rolls a little past its resting pose and settles back', () => {
		const carpet = createLeafCarpet(1000, {meltRate: 0});
		const angles = [];

		/** Угол лежащего листа в текущем кадре. */
		const readAngle = () => {
			context.rotate.mockClear();
			carpet.render(context, 1000, HEIGHT, PALETTE);

			return context.rotate.mock.calls[0][0];
		};

		// Посадочная поза совпадает с позой покоя (Math.random 0.5), лист вращается на 1 rad/с: едет только инерция
		carpet.deposit(500, createLeaf({rotationSpeed: 1}));

		// Первый кадр (1/60 с): поворот почти как у падающего листа, а не рывок в несколько раз быстрее
		carpet.melt(1 / 60, false);

		expect(readAngle()).toBeCloseTo((Math.PI / 2) + (1 / 60), 2);

		for (let frame = 0; frame < 5; frame++) {
			carpet.melt(1 / 60, false);
			angles.push(readAngle());
		}

		// Проехал позу покоя по инерции: через 0.1 с дальше всего - на 15 % того, что лист проехал бы за время
		// доезда с прежней скоростью
		expect(angles.at(-1)).toBeCloseTo((Math.PI / 2) + (0.148 * 0.3), 2);

		carpet.melt(1, false);

		// И вернулся в неё: покой точный, без остатка
		expect(readAngle()).toBeCloseTo(Math.PI / 2, 10);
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

		rest(carpet);
		carpet.render(context, 1000, HEIGHT, PALETTE);

		expect(context.rotate).toHaveBeenCalledTimes(50);

		for (const [rotation] of context.rotate.mock.calls) {
			expect(rotation).toBeGreaterThanOrEqual((Math.PI / 2) - 0.5);
			expect(rotation).toBeLessThanOrEqual((Math.PI / 2) + 0.5);
		}
	});

	test('Leaves sink with the melting carpet: the lower ones go into the ground first, the last pixels above it fade', () => {
		const carpet = createLeafCarpet(1000);
		const alphas  = trackAlpha(context);

		carpet.update({meltRate: 1});
		carpet.deposit(500, createLeaf());
		carpet.deposit(500, createLeaf());

		// Ковёр осел на 0.5 px - оба листа опустились вместе с ним: нижнему до земли 1.6 px, тает в последних 2 px, но пока вполне ярок
		carpet.melt(0.5, false);
		carpet.render(context, 1000, HEIGHT, PALETTE);

		/** Позиция верхнего листа до следующего таяния. */
		const [, upperY] = context.translate.mock.calls[1];

		expect(context.translate).toHaveBeenCalledTimes(2);
		expect(context.translate).toHaveBeenCalledWith(500, expect.closeTo(716, 5));
		expect(alphas).toEqual([expect.closeTo((0.8 * 0.8), 5), expect.closeTo(0.8, 5)]);

		// Ещё 1.6 px - нижний лист ушёл под землю, верхний опустился на его место; ковёр ещё есть
		context.translate.mockClear();
		carpet.melt(1.6, false);
		carpet.render(context, 1000, HEIGHT, PALETTE);

		expect(context.translate).toHaveBeenCalledTimes(1);
		expect(context.translate).toHaveBeenCalledWith(500, expect.closeTo((upperY + 1.6), 5));
		expect(carpet.isEmpty()).toBe(false);

		// Растаял целиком - последний лист ушёл вместе с ковром
		context.translate.mockClear();
		carpet.melt(3, false);
		carpet.render(context, 1000, HEIGHT, PALETTE);

		expect(context.translate).not.toHaveBeenCalled();
		expect(carpet.isEmpty()).toBe(true);
	});

	test('Without an explicit meltRate the carpet melts by the inflow of leaves, gentler than snow: mounds have time to grow', () => {
		const carpet = createLeafCarpet(1000);
		// Тот же рельеф и те же настройки, но тает снежным коэффициентом
		const snow = createSnowSurface(1000, {maxHeight: 24});

		for (let i = 0; i < 30; i++) {
			carpet.deposit((i * 31), createLeaf({x: (i * 31)}));
			snow.deposit((i * 31), 1.4);
		}

		// Приход одинаковый, поэтому величина таяния за кадр отличается ровно во сколько раз ковёр тает мягче снега: 1.1 против 1.5
		for (let frame = 0; frame < 120; frame++) {
			expect(carpet.melt(1 / 60, false)).toBeCloseTo((snow.melt(1 / 60, false) * (1.1 / 1.5)), 10);
		}

		// За то же время ковёр выше снежного покрова: «горки» растут, а не съедаются таянием
		expect(carpet.getHeight(31)).toBeGreaterThan(snow.getHeight(31));
	});

	test('The layer may ask for its own balance: a roof carpet melts by it instead of the carpet default', () => {
		const carpet = createLeafCarpet(1000);
		const snow   = createSnowSurface(1000, {maxHeight: 24});

		for (let i = 0; i < 30; i++) {
			carpet.deposit((i * 31), createLeaf({x: (i * 31)}));
			snow.deposit((i * 31), 1.4);
		}

		// Слой передаёт коврому таянию любой баланс - величина таяния масштабируется ровно им: 1.2 против снежных 1.5
		for (let frame = 0; frame < 120; frame++) {
			expect(carpet.melt(1 / 60, false, 1.2)).toBeCloseTo((snow.melt(1 / 60, false) * (1.2 / 1.5)), 10);
		}
	});

	test('The carpet asks for a much softer roof balance: sparse big leaves must not melt right after landing', () => {
		expect(createLeafCarpet(1000).roofMeltBalance).toBe(0.5);
	});

	test('Without an explicit meltRate the carpet never melts slower than 0.04 px/s: with no fresh leaves it still goes away', () => {
		const carpet = createLeafCarpet(1000);

		carpet.deposit(500, createLeaf());

		const before = carpet.getHeight(500);

		// Приход одного листа на 1000 колонок даёт таяние слабее минимума - ковёр тает минимумом: 0.04 px/с × 10 с
		expect(carpet.melt(10, false)).toBeCloseTo(0.4, 5);
		expect((before - carpet.getHeight(500))).toBeCloseTo(0.4, 5);
	});

	test('An explicit meltRate wins over the automatic one, zero included', () => {
		const carpet = createLeafCarpet(1000, {meltRate: 0});

		carpet.deposit(500, createLeaf());

		expect(carpet.melt(10, false)).toBe(0);
		expect(carpet.getHeight(500)).toBeCloseTo(2.1, 5);
	});

	test('The carpet melts faster once the leaf fall is finishing', () => {
		const carpet = createLeafCarpet(1000);

		carpet.deposit(500, createLeaf());

		// За 3 секунды при обычном таянии (без новых листьев - не быстрее 0.04 px/с) ковёр почти не потерял бы;
		// завершающее тает так, чтобы весь ковёр исчез за 30 секунд
		carpet.melt(3, true);

		expect(carpet.isEmpty()).toBe(true);
	});

	test('Keeps every settled leaf up to a thousand: the limit is a safety net, not a routine', () => {
		const carpet = createLeafCarpet(2000);

		for (let i = 0; i < 1000; i++) {
			carpet.deposit(i, createLeaf({x: i}));
		}

		carpet.render(context, 2000, HEIGHT, PALETTE);

		expect(context.translate).toHaveBeenCalledTimes(1000);
	});

	test('Beyond the limit compacts the thickest column: its lowest leaf goes into the ground and is gone, the rest fall down - no hole', () => {
		/** Шаг одиночных листьев: дальше дальности бугорка рельефа (20 колонок), чтобы каждый лёг в свою колонку. */
		const STEP = 21;

		const carpet = createLeafCarpet(21200);

		// Колонка 10 - самая толстая: три листа друг на друге
		carpet.deposit(10, createLeaf({x: 10}));
		carpet.deposit(10, createLeaf({x: 10}));
		carpet.deposit(10, createLeaf({x: 10}));

		// Ещё 997 листьев по одному в колонку - ровно до предела
		for (let i = 0; i < 997; i++) {
			carpet.deposit((100 + (i * STEP)), createLeaf({x: (100 + (i * STEP))}));
		}

		rest(carpet);
		carpet.render(context, 21200, HEIGHT, PALETTE);

		/** Листы колонки 10 снизу вверх. */
		const columnYs = () => context.translate.mock.calls.filter(([x]) => (10 === x)).map(([, y]) => y);

		const before = columnYs();

		expect(context.translate).toHaveBeenCalledTimes(1000);
		expect(before).toHaveLength(3);

		// 1001-й лист лёг в стороне: предел превышен
		context.translate.mockClear();
		carpet.deposit(21100, createLeaf({x: 21100}));
		carpet.render(context, 21200, HEIGHT, PALETTE);

		const after = columnYs();

		// Снова тысяча: ушёл ровно один лист - нижний колонки 10, а не случайный
		expect(context.translate).toHaveBeenCalledTimes(1000);
		expect(after).toHaveLength(2);
		// Остальные опустились на его высоту - нижний лёг там, где был второй, без дыры под ковром
		const shift = ((HEIGHT - LEAF_SINK) - before[0]);

		expect(after[0]).toBeCloseTo((before[1] + shift), 5);
		expect(after[1]).toBeCloseTo((before[2] + shift), 5);
		expect(after[0]).toBeLessThan(HEIGHT);
	});

	test('A full column compacts: a new leaf pushes the lowest ones into the ground instead of piling up higher', () => {
		const carpet = createLeafCarpet(1000, {maxHeight: 5});

		for (let i = 0; i < 20; i++) {
			carpet.deposit(500, createLeaf());
		}

		rest(carpet);
		carpet.render(context, 1000, HEIGHT, PALETTE);

		// Ковёр в колонке полон и выше не растёт; лист вносит 1.4 px, которых ковёр не принял - колонка уплотняется на них
		expect(carpet.getHeight(500)).toBe(5);
		// От земли до верхушки помещается слой от 0.8 до 5 px - четыре листа через 1.4 px, старшие ушли в землю
		expect(drawnYs(context)).toEqual([0.8, 2.2, 3.6, 5].map((top) => expect.closeTo((HEIGHT - top - LEAF_SINK), 5)));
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

	test('shakeOff() hands every leaf over as a patch and empties the carpet', () => {
		const carpet = createLeafCarpet(1000);

		carpet.deposit(300, createLeaf({x: 300, shape: 'maple', colorIndex: 4}));
		carpet.deposit(700, createLeaf({x: 700, opacity: 0.5}));

		const patches = carpet.shakeOff();

		expect(patches).toHaveLength(2);

		const first = patches[0];

		// Видовые поля лист несёт как есть; слой читает только положение, радиус и прозрачность
		expect(first).toMatchObject({x: 300, shape: 'maple', colorIndex: 4, radius: 8, opacity: 0.8});
		// y - от верха платформы вверх: лист лежал на высоте покрова, значит y отрицательный
		expect(first.y).toBeLessThan(0);
		expect(patches[1].opacity).toBe(0.5);

		// Ковёр пуст: рисовать больше нечего, рельеф тоже очищен
		expect(carpet.isEmpty()).toBe(true);

		carpet.render(context, 1000, HEIGHT, PALETTE);

		expect(context.translate).not.toHaveBeenCalled();
	});
});
