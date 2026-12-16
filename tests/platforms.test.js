import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {createPlatformTracker} from '../src/platforms.js';
import {snowFallKind} from '../src/snowFall.js';
import {createContext, setBoxes} from './helpers.js';

/** Размер вьюпорта в тестах, px. */
const VIEW = {width: 1280, height: 720};

/** Вид со шпионом на createSurface: видно, сколько покровов создаётся и с какими настройками. */
const createKind = (overrides = {}) => {
	const hasSurface = ('createSurface' in overrides);

	return {
		...snowFallKind,
		...overrides,
		createSurface: (hasSurface ? overrides.createSurface : vi.fn(snowFallKind.createSurface)),
	};
};

/** Покров-заглушка: все крыши на нём одинаковые, вызовы видны. */
const createFakeSurface = () => {
	return {
		getHeight: vi.fn(() => 4),
		deposit:   vi.fn(),
		update:    vi.fn(),
		melt:      vi.fn(),
		render:    vi.fn(),
		isEmpty:   vi.fn(() => false),
		resize:    vi.fn(),
		shakeOff:  vi.fn(() => []),
	};
};

/** Создать элемент .card с заданными границами, добавить в документ. */
const createCard = (box) => {
	const element = document.createElement('div');

	element.className = 'card';
	document.body.appendChild(element);
	setBoxes(element, box);

	return element;
};

/** Подменить чтение стилей; возвращает шпион window.getComputedStyle (после теста восстанавливается). */
const mockComputedRadii = (style) => {
	return vi.spyOn(window, 'getComputedStyle').mockImplementation(() => style);
};

describe('platform tracker (settleOn)', () => {
	beforeEach(() => {
		document.body.innerHTML = '';
	});

	afterEach(() => {
		document.body.innerHTML = '';
		vi.restoreAllMocks();
	});

	/** Координаты lineTo контекста парами [x, y]. */
	const getLines = (context) => {
		return context.lineTo.mock.calls.map(([x, y]) => [x, y]);
	};

	/** Все x вершин пути клипа: moveTo, lineTo и оба конца каждой квадратичной кривой. */
	const getPathXs = (context) => {
		return [
			...context.moveTo.mock.calls.map(([x]) => x),
			...context.lineTo.mock.calls.map(([x]) => x),
			...context.quadraticCurveTo.mock.calls.flatMap(([cx, , x]) => [cx, x]),
		];
	};

	describe('building platforms', () => {
		test('Creates one roof per element with the element width and platform defaults', () => {
			const kind = createKind();

			const card = createCard({left: 10, top: 100, right: 210, bottom: 300});

			const tracker = createPlatformTracker({kind, settleOn: '.card'});

			tracker.sync(0, VIEW.width, VIEW.height);

			expect(kind.createSurface).toHaveBeenCalledTimes(1);
			// Скорость таяния не задаём: покров берёт свою «по приходу снега», как земляной; вклад вдвое мельче - крыша тонкая
			expect(kind.createSurface).toHaveBeenCalledWith(200, {maxHeight: 10, depositScale: 0.5});
			expect(tracker.hasElement(card)).toBe(true);

			tracker.destroy();
		});

		test('Applies settleOn settings over the platform defaults', () => {
			const kind = createKind();

			createCard({left: 0, top: 100, right: 200, bottom: 300});

			const tracker = createPlatformTracker({kind, settleOn: {selectors: '.card', maxHeight: 20, meltRate: 5}});

			tracker.sync(0, VIEW.width, VIEW.height);

			expect(kind.createSurface).toHaveBeenCalledWith(200, {maxHeight: 20, depositScale: 0.5, meltRate: 5});

			tracker.destroy();
		});

		test('Skips empty and off-screen boxes and roofs nested inside other boxes', () => {
			const kind = createKind();

			createCard({left: 0, top: 0, right: 0, bottom: 0});
			createCard({left: 10, top: -200, right: 110, bottom: -100});
			createCard({left: 1300, top: 10, right: 1400, bottom: 60});

			const card  = createCard({left: 10, top: 100, right: 310, bottom: 300});
			const inner = createCard({left: 20, top: 150, right: 300, bottom: 200});

			const tracker = createPlatformTracker({kind, settleOn: '.card'});

			tracker.sync(0, VIEW.width, VIEW.height);

			expect(tracker.hasElement(card)).toBe(true);
			expect(tracker.hasElement(inner)).toBe(false);
			expect(kind.createSurface).toHaveBeenCalledTimes(1);

			tracker.destroy();
		});

		test('Keeps at most 32 platforms', () => {
			const kind = createKind();

			/** @type {Element[]} */
			const cards = [];

			for (let index = 0; index < 40; index++) {
				cards.push(createCard({left: 0, top: 20 + (index * 17), right: 100, bottom: 30 + (index * 17)}));
			}

			const tracker = createPlatformTracker({kind, settleOn: '.card'});

			tracker.sync(0, VIEW.width, VIEW.height);

			expect(cards.filter((card) => (true === tracker.hasElement(card)))).toHaveLength(32);

			tracker.destroy();
		});

		test('A container listed after its content still takes the roof off it: the nested one is evicted before any cover is made', () => {
			const kind = createKind();

			const card  = createCard({left: 0, top: 100, right: 200, bottom: 300});
			const inner = document.createElement('h3');

			inner.className = 'inner';
			card.appendChild(inner);
			setBoxes(inner, {left: 10, top: 150, right: 190, bottom: 200});

			// Селекторы в порядке «внутренний раньше внешнего»: резолвер идёт по списку, контейнер приходит позже
			const tracker = createPlatformTracker({kind, settleOn: ['.inner', '.card']});

			tracker.sync(0, VIEW.width, VIEW.height);

			expect(tracker.hasElement(card)).toBe(true);
			expect(tracker.hasElement(inner)).toBe(false);
			expect(kind.createSurface).toHaveBeenCalledTimes(1);

			tracker.destroy();
		});

		test('Creates nothing for a kind without a cover: settleOn has no effect', () => {
			const kind = createKind({createSurface: undefined});

			createCard({left: 0, top: 100, right: 200, bottom: 300});

			const tracker = createPlatformTracker({kind, settleOn: '.card'});

			expect(() => {
				tracker.sync(0, VIEW.width, VIEW.height);
			}).not.toThrow();

			expect(tracker.calm(10)).toEqual([]);
			expect(tracker.render(createContext(), ['#ffffff'], 1)).toBe(false);

			tracker.destroy();
		});
	});

	describe('position key', () => {
		test('Treats sub-pixel trembling as the same roof and a pixel shift as a new one', () => {
			const kind = createKind();

			const card = createCard({left: 10.4, top: 100.2, right: 210.2, bottom: 300});

			const tracker = createPlatformTracker({kind, settleOn: '.card'});

			tracker.sync(0, VIEW.width, VIEW.height);

			setBoxes(card, {left: 10.2, top: 100.4, right: 210.4, bottom: 300});
			tracker.sync(1, VIEW.width, VIEW.height);

			// Округление до 1 px - эпсилон против субпиксельного дрожания: тот же ключ, тот же покров
			expect(kind.createSurface).toHaveBeenCalledTimes(1);

			setBoxes(card, {left: 10, top: 101, right: 210, bottom: 301});
			tracker.sync(2, VIEW.width, VIEW.height);

			expect(kind.createSurface).toHaveBeenCalledTimes(2);

			tracker.destroy();
		});

		test('Hands the settled cover over when the element leaves its position', () => {
			const surface = createFakeSurface();
			const kind    = createKind({createSurface: () => surface});

			const card = createCard({left: 0, top: 100, right: 200, bottom: 300});

			const tracker = createPlatformTracker({kind, settleOn: '.card'});

			tracker.sync(0, VIEW.width, VIEW.height);

			const patches = [{x: 10, y: -2, radius: 2, opacity: 1}];

			surface.shakeOff.mockReturnValue(patches);

			setBoxes(card, {left: 0, top: 300, right: 200, bottom: 500});

			const shaken = tracker.sync(1, VIEW.width, VIEW.height);

			expect(surface.shakeOff).toHaveBeenCalledTimes(1);
			expect(shaken).toHaveLength(1);
			expect(shaken[0].patches).toEqual(patches);
			expect(shaken[0].platform.top).toBe(100);

			tracker.destroy();
		});

		test('Hands over only the visible snow: patches behind the rounded corners are cut off by the clip', () => {
			const surface = createFakeSurface();
			const kind    = createKind({createSurface: () => surface});

			mockComputedRadii({borderTopLeftRadius: '8px', borderTopRightRadius: '4px'});

			const card = createCard({left: 0, top: 100, right: 200, bottom: 300});

			const tracker = createPlatformTracker({kind, settleOn: '.card'});

			tracker.sync(0, VIEW.width, VIEW.height);

			const patches = [{x: 2}, {x: 8}, {x: 150}, {x: 196}, {x: 198}];

			surface.shakeOff.mockReturnValue(patches);

			setBoxes(card, {left: 0, top: 300, right: 200, bottom: 500});

			// Видимый участок - от начала левого скругления до начала правого
			expect(tracker.sync(1, VIEW.width, VIEW.height)[0].patches).toEqual([{x: 8}, {x: 150}, {x: 196}]);

			tracker.destroy();
		});

		test('Keeps the roof when a re-rendered element takes its place at the same box', () => {
			const surface = createFakeSurface();
			const kind    = createKind({createSurface: () => surface});

			const oldCard = createCard({left: 0, top: 100, right: 200, bottom: 300});

			const tracker = createPlatformTracker({kind, settleOn: '.card'});

			tracker.sync(0, VIEW.width, VIEW.height);

			// Vue перерисовал карточку: новый узел на том же месте - крыша остаётся
			oldCard.remove();
			const newCard = createCard({left: 0, top: 100, right: 200, bottom: 300});

			const shaken = tracker.sync(1, VIEW.width, VIEW.height);

			expect(shaken).toEqual([]);
			expect(surface.shakeOff).not.toHaveBeenCalled();
			expect(tracker.hasElement(newCard)).toBe(true);

			tracker.destroy();
		});
	});

	describe('calm', () => {
		test('Waits three seconds of rest before the roof accepts flakes', () => {
			const kind = createKind();

			createCard({left: 0, top: 100, right: 200, bottom: 300});

			const tracker = createPlatformTracker({kind, settleOn: '.card'});

			tracker.sync(0, VIEW.width, VIEW.height);

			expect(tracker.calm(2.999)).toEqual([]);
			expect(tracker.calm(3)).toHaveLength(1);
			expect(tracker.calm(10)).toHaveLength(1);

			tracker.destroy();
		});

		test('Respects a custom calmSeconds from settleOn', () => {
			const kind = createKind();

			createCard({left: 0, top: 100, right: 200, bottom: 300});

			const tracker = createPlatformTracker({kind, settleOn: {selectors: '.card', calmSeconds: 1}});

			tracker.sync(0, VIEW.width, VIEW.height);

			expect(tracker.calm(0.5)).toEqual([]);
			expect(tracker.calm(1)).toHaveLength(1);

			tracker.destroy();
		});

		test('Counts calm time in layer seconds: a rested roof keeps its status while the element stands', () => {
			const kind = createKind();

			createCard({left: 0, top: 100, right: 200, bottom: 300});

			const tracker = createPlatformTracker({kind, settleOn: '.card'});

			tracker.sync(5, VIEW.width, VIEW.height);
			tracker.sync(6, VIEW.width, VIEW.height);

			// Платформа стоит с секунды 5: повторный sync не сдвигает отсчёт
			expect(tracker.calm(7.99)).toEqual([]);
			expect(tracker.calm(8)).toHaveLength(1);
			expect(tracker.calm(20)).toHaveLength(1);

			tracker.destroy();
		});
	});

	describe('render', () => {
		test('Draws the roof along the element top inside a slope clip: square corners crumble smoothly from the edge', () => {
			const surface = createFakeSurface();
			const kind    = createKind({createSurface: () => surface});

			createCard({left: 0, top: 100, right: 200, bottom: 300});

			const tracker = createPlatformTracker({kind, settleOn: '.card'});

			tracker.sync(0, VIEW.width, VIEW.height);

			const context = createContext();

			expect(tracker.render(context, ['#ffffff'], 1)).toBe(true);

			// Клип - путь со скосом, не прямоугольник: у края элемента крыша сходит на нет параболой (45° у низа,
			// горизонталь у верха), скос занимает 2 высоты; выше крыши - прямо до края слоя (частицы ковра крупнее покрова)
			expect(context.rect).not.toHaveBeenCalled();
			expect(context.clip).toHaveBeenCalledTimes(1);
			expect(context.moveTo).toHaveBeenCalledWith(0, 100);
			expect(context.quadraticCurveTo.mock.calls).toEqual([
				[10, 90, 20, 90],
				[190, 90, 200, 100],
			]);
			expect(getLines(context)).toEqual([[20, 0], [180, 0], [180, 90]]);
			expect(context.closePath).toHaveBeenCalled();

			// Покров рисуется с translate на верх элемента
			expect(context.translate).toHaveBeenCalledWith(0, 90);
			expect(surface.render).toHaveBeenCalledWith(context, 200, 10, ['#ffffff'], 1);

			tracker.destroy();
		});

		test('Skips empty roofs and reports nothing drawn', () => {
			const surface = createFakeSurface();
			const kind    = createKind({createSurface: () => surface});

			surface.isEmpty.mockReturnValue(true);

			createCard({left: 0, top: 100, right: 200, bottom: 300});

			const tracker = createPlatformTracker({kind, settleOn: '.card'});

			tracker.sync(0, VIEW.width, VIEW.height);

			const context = createContext();

			expect(tracker.render(context, ['#ffffff'], 1)).toBe(false);
			expect(surface.render).not.toHaveBeenCalled();

			tracker.destroy();
		});

		test('Rounded corners: the slope starts where the rounding begins, nothing is drawn over the arc', () => {
			const surface = createFakeSurface();
			const kind    = createKind({createSurface: () => surface});

			mockComputedRadii({borderTopLeftRadius: '8px', borderTopRightRadius: '4px'});

			createCard({left: 0, top: 100, right: 200, bottom: 300});

			const tracker = createPlatformTracker({kind, settleOn: '.card'});

			tracker.sync(0, VIEW.width, VIEW.height);

			const context = createContext();

			tracker.render(context, ['#ffffff'], 1);

			// Низ скоса - в начале скругления (8 px слева, 4 px справа), верх - на полной высоте крыши
			expect(context.moveTo).toHaveBeenCalledWith(8, 100);
			expect(context.quadraticCurveTo.mock.calls).toEqual([
				[18, 90, 28, 90],
				[186, 90, 196, 100],
			]);
			expect(getLines(context)).toEqual([[28, 0], [176, 0], [176, 90]]);
			// Над скруглением снега нет: путь не заходит левее 8 и правее 196, дугу не обводит
			expect(getPathXs(context).every((x) => (8 <= x && 196 >= x))).toBe(true);
			expect(context.arc).not.toHaveBeenCalled();

			tracker.destroy();
		});

		test('A narrow element gets a shorter slope so the slopes from both edges never meet', () => {
			const surface = createFakeSurface();
			const kind    = createKind({createSurface: () => surface});

			createCard({left: 0, top: 100, right: 10, bottom: 300});

			const tracker = createPlatformTracker({kind, settleOn: '.card'});

			tracker.sync(0, VIEW.width, VIEW.height);

			const context = createContext();

			tracker.render(context, ['#ffffff'], 1);

			// На 10 px ширины скос короче: 5 px с каждого края, посередине они сходятся
			expect(context.quadraticCurveTo.mock.calls).toEqual([
				[2.5, 90, 5, 90],
				[7.5, 90, 10, 100],
			]);
			expect(getLines(context)).toEqual([[5, 0], [5, 0], [5, 90]]);

			tracker.destroy();
		});

		test('A thicker roof gets a longer slope', () => {
			const surface = createFakeSurface();
			const kind    = createKind({createSurface: () => surface});

			createCard({left: 0, top: 100, right: 200, bottom: 300});

			const tracker = createPlatformTracker({kind, settleOn: {selectors: '.card', maxHeight: 20}});

			tracker.sync(0, VIEW.width, VIEW.height);

			const context = createContext();

			tracker.render(context, ['#ffffff'], 1);

			// Крыша в 20 px: скос 40 px, потолок клипа - край слоя при любом положении элемента
			expect(context.quadraticCurveTo).toHaveBeenCalledWith(20, 80, 40, 80);
			expect(getLines(context)).toEqual([[40, 0], [160, 0], [160, 80]]);
			expect(context.translate).toHaveBeenCalledWith(0, 80);

			tracker.destroy();
		});

		test('Reads pixel radii once per roof and treats other units as square corners', () => {
			const surface = createFakeSurface();
			const kind    = createKind({createSurface: () => surface});

			const styleSpy = mockComputedRadii({borderTopLeftRadius: '50%', borderTopRightRadius: ''});

			const card = createCard({left: 0, top: 100, right: 200, bottom: 300});

			const tracker = createPlatformTracker({kind, settleOn: '.card'});

			tracker.sync(0, VIEW.width, VIEW.height);
			tracker.sync(1, VIEW.width, VIEW.height);

			expect(styleSpy).toHaveBeenCalledTimes(1);

			setBoxes(card, {left: 0, top: 300, right: 200, bottom: 500});
			tracker.sync(2, VIEW.width, VIEW.height);

			expect(styleSpy).toHaveBeenCalledTimes(2);

			const context = createContext();

			tracker.render(context, ['#ffffff'], 1);

			// Проценты и пустые значения - прямые углы: скос начинается от края элемента
			expect(context.moveTo).toHaveBeenCalledWith(0, 300);

			tracker.destroy();
		});
	});

	describe('settings and melting', () => {
		test('Melts every roof each frame', () => {
			const surface = createFakeSurface();
			const kind    = createKind({createSurface: () => surface});

			createCard({left: 0, top: 100, right: 200, bottom: 300});

			const tracker = createPlatformTracker({kind, settleOn: '.card'});

			tracker.sync(0, VIEW.width, VIEW.height);
			tracker.melt(0.016, false);

			// Таяние крыши мягче земляного: баланс 1.2 вместо 1.5 - тонкая крыша не переливается волнами
			expect(surface.melt).toHaveBeenCalledWith(0.016, false, 1.2);

			tracker.destroy();
		});

		test('A cover material may ask for its own roof balance: the tracker melts the roof by it', () => {
			const surface = createFakeSurface();

			// Как ковёр из крупных частиц: на трекерском балансе его топит сразу после посадки
			surface.roofMeltBalance = 0.5;

			const kind    = createKind({createSurface: () => surface});

			createCard({left: 0, top: 100, right: 200, bottom: 300});

			const tracker = createPlatformTracker({kind, settleOn: '.card'});

			tracker.sync(0, VIEW.width, VIEW.height);
			tracker.melt(0.016, false);

			expect(surface.melt).toHaveBeenCalledWith(0.016, false, 0.5);

			tracker.destroy();
		});

		test('update({settleOn}) reconfigures covers in place while the selectors stay', () => {
			const surface = createFakeSurface();
			const kind    = createKind({createSurface: () => surface});

			createCard({left: 0, top: 100, right: 200, bottom: 300});

			const tracker = createPlatformTracker({kind, settleOn: '.card'});

			tracker.sync(0, VIEW.width, VIEW.height);
			tracker.setSettleOn({selectors: '.card', maxHeight: 20});

			expect(surface.update).toHaveBeenCalledWith(expect.objectContaining({maxHeight: 20}));

			// Крыша стала выше: translate уходит на top - 20
			const context = createContext();

			tracker.render(context, ['#ffffff'], 1);

			expect(context.translate).toHaveBeenCalledWith(0, 80);

			tracker.destroy();
		});

		test('update({settleOn}) with other selectors shakes the old roofs off', () => {
			const surface = createFakeSurface();
			const kind    = createKind({createSurface: () => surface});

			createCard({left: 0, top: 100, right: 200, bottom: 300});

			const tracker = createPlatformTracker({kind, settleOn: '.card'});

			tracker.sync(0, VIEW.width, VIEW.height);

			expect(tracker.calm(10)).toHaveLength(1);

			const patches = [{x: 8, y: -2, radius: 1, opacity: 1}];

			surface.shakeOff.mockReturnValue(patches);

			const shaken = tracker.setSettleOn('.other');

			// Прежние крыши уходят со своим осевшим - как при сдвиге элемента, а не исчезают молча
			expect(shaken).toHaveLength(1);
			expect(shaken[0].patches).toEqual(patches);
			expect(tracker.calm(10)).toEqual([]);
			expect(tracker.isEmpty()).toBe(true);

			tracker.destroy();
		});

		test('settleOn: null and other non-values turn the roofs off without throwing', () => {
			const kind = createKind();

			createCard({left: 0, top: 100, right: 200, bottom: 300});

			const tracker = createPlatformTracker({kind, settleOn: null});

			expect(() => {
				tracker.setSettleOn(false);
				tracker.sync(0, VIEW.width, VIEW.height);
			}).not.toThrow();

			expect(kind.createSurface).not.toHaveBeenCalled();
			expect(tracker.calm(10)).toEqual([]);

			tracker.destroy();
		});

		test('isEmpty follows the roofs', () => {
			const surface = createFakeSurface();
			const kind    = createKind({createSurface: () => surface});

			createCard({left: 0, top: 100, right: 200, bottom: 300});

			const tracker = createPlatformTracker({kind, settleOn: '.card'});

			tracker.sync(0, VIEW.width, VIEW.height);

			expect(tracker.isEmpty()).toBe(false);

			surface.isEmpty.mockReturnValue(true);

			expect(tracker.isEmpty()).toBe(true);

			tracker.destroy();
		});

		test('destroy forgets platforms and releases the document observer', () => {
			const kind = createKind();

			createCard({left: 0, top: 100, right: 200, bottom: 300});

			const tracker = createPlatformTracker({kind, settleOn: '.card'});

			tracker.sync(0, VIEW.width, VIEW.height);
			tracker.destroy();

			expect(tracker.calm(10)).toEqual([]);
			expect(tracker.sync(10, VIEW.width, VIEW.height)).toEqual([]);
		});
	});
});
