import {vi} from 'vitest';

/** Ширина мока canvas, px: как у окна 1280 × 720. */
let mockWidth = 1280;

/** Высота мока canvas, px. */
let mockHeight = 720;

/** Колбэк, который контроллер зарегистрировал через requestAnimationFrame; null — анимация не запущена. */
let frameCallback = null;

/** Последний контекст слоя осадков: мок выдаёт контекст любому canvas, но запоминает только подключённый к документу. */
let lastContext = null;

/**
 * Все контексты в порядке создания — слой осадков и временные canvas спрайтов вида (они не подключаются к документу).
 *
 * @type {object[]}
 */
let contexts = [];

/** Создать мок контекста canvas: слой, частицы, покровы и спрайты вызывают только эти методы и свойства. */
export const createContext = () => {
	const gradient = {addColorStop: vi.fn()};

	return {
		clearRect:            vi.fn(),
		setTransform:         vi.fn(),
		save:                 vi.fn(),
		restore:              vi.fn(),
		translate:            vi.fn(),
		rotate:               vi.fn(),
		scale:                vi.fn(),
		beginPath:            vi.fn(),
		arc:                  vi.fn(),
		ellipse:              vi.fn(),
		bezierCurveTo:        vi.fn(),
		quadraticCurveTo:     vi.fn(),
		moveTo:               vi.fn(),
		lineTo:               vi.fn(),
		closePath:            vi.fn(),
		rect:                 vi.fn(),
		clip:                 vi.fn(),
		fill:                 vi.fn(),
		fillRect:             vi.fn(),
		stroke:               vi.fn(),
		drawImage:            vi.fn(),
		createLinearGradient: vi.fn(() => gradient),
		createRadialGradient: vi.fn(() => gradient),
		fillStyle:            '',
		strokeStyle:          '',
		lineWidth:            1,
		globalAlpha:          1,
	};
};

/**
 * Подменить браузерные API (canvas, rAF, matchMedia) управляемыми моками и сбросить состояние моков.
 *
 * @param {object} [options]
 * @param {boolean} [options.reducedMotion] Просит ли система избегать анимаций.
 * @param {boolean} [options.noCanvas] Возвращает ли canvas null вместо контекста (2d недоступен).
 */
export const installBrowserMocks = ({reducedMotion = false, noCanvas = false} = {}) => {
	vi.clearAllMocks();
	frameCallback = null;
	lastContext   = null;
	contexts      = [];

	window.matchMedia = vi.fn((query) => ({matches: reducedMotion, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn()}));
	window.requestAnimationFrame = vi.fn((callback) => {
		frameCallback = callback;

		return 1;
	});
	// Как в браузере: отменённый кадр больше не вызывается
	window.cancelAnimationFrame = vi.fn(() => {
		frameCallback = null;
	});

	Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
		configurable: true,
		writable:     true,
		value:        vi.fn(function() {
			if (noCanvas) {
				return null;
			}

			const context = createContext();

			contexts.push(context);

			// Слой осадков подключается к документу до getContext; спрайты вида рисуются на временных canvas вне документа
			if (this.isConnected) {
				lastContext = context;
			}

			return context;
		}),
	});
	Object.defineProperty(HTMLCanvasElement.prototype, 'clientWidth', {configurable: true, get: () => mockWidth});
	Object.defineProperty(HTMLCanvasElement.prototype, 'clientHeight', {configurable: true, get: () => mockHeight});
};

/** Задать размер окна (клиентский размер canvas) для проверок изменения размера. */
export const setViewportSize = (width, height) => {
	mockWidth  = width;
	mockHeight = height;
};

/**
 * Задать элементам явные границы: в happy-dom нет layout, и getBoundingClientRect без подмены всегда вернул бы нули.
 *
 * @param {Array<Element>|Element} elements
 * @param {{left: number, top: number, right: number, bottom: number}} box
 */
export const setBoxes = (elements, box) => {
	const list = Array.isArray(elements) ? elements : [elements];
	const {left, top, right, bottom} = box;

	for (const element of list) {
		element.getBoundingClientRect = () => ({left, top, right, bottom});
	}
};

/** Прокрутить анимацию на один кадр до заданного момента времени, мс. */
export const runFrame = (now) => {
	const callback = frameCallback;

	frameCallback = null;

	if (null !== callback) {
		callback(now);
	}
};

/**
 * Прокрутить анимацию на несколько кадров по stepMs, начиная с startTime.
 *
 * @param {number} count
 * @param {number} stepMs
 * @param {number} [startTime]
 */
export const runFrames = (count, stepMs, startTime = 0) => {
	for (let frame = 1; frame <= count; frame++) {
		runFrame((startTime + (frame * stepMs)));
	}
};

/** Зарегистрирован ли кадр анимации: запущен ли цикл. */
export const isLoopRunning = () => {
	return (null !== frameCallback);
};

/** Последний контекст слоя осадков; null — слой ещё не создавался. Контексты спрайтов сюда не попадают — см. getContexts. */
export const getLastContext = () => {
	return lastContext;
};

/** Все контексты в порядке создания: слой осадков и временные canvas спрайтов вида (без контекста — если 2d недоступен). */
export const getContexts = () => {
	return contexts.slice();
};

/** Слой осадков на странице; null — слой снят. */
export const getCanvas = () => {
	return document.querySelector('canvas[aria-hidden="true"]');
};

/**
 * Начать записывать присваивания globalAlpha контексту: слой после частиц сбрасывает alpha,
 * поэтому прозрачность частиц проверяют по последовательности присваиваний, а не по итоговому значению.
 *
 * @param {object} context
 *
 * @returns {number[]} Присвоенные значения globalAlpha по порядку.
 */
export const trackAlpha = (context) => {
	const alphas = [];

	Object.defineProperty(context, 'globalAlpha', {
		configurable: true,
		get: () => (0 === alphas.length ? 1 : alphas.at(-1)),
		set: (value) => alphas.push(value),
	});

	return alphas;
};
