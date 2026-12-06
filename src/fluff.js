import {DEFAULT_Z_INDEX} from './particle.js';

/** Полный оборот, rad. */
const TAU = (Math.PI * 2);

/**
 * Идентификатор формы пушинки: `tuft` — кисточка, хохолок веером от семечка, как у настоящего тополя;
 * `curl` — растрёпа, взъерошенные волнистые волоски во все стороны.
 *
 * @typedef {'tuft'|'curl'} FluffShapeId
 */

/**
 * Формы пушинок: обе попадаются одинаково часто.
 *
 * @type {FluffShapeId[]}
 */
export const FLUFF_SHAPES = ['tuft', 'curl'];

/** Минимальный размер пушинки по умолчанию, px. */
const DEFAULT_MIN_SIZE = 8;

/** Максимальный размер пушинки по умолчанию, px. */
const DEFAULT_MAX_SIZE = 18;

/** Минимальная скорость падения по умолчанию, px/с. */
const DEFAULT_MIN_SPEED = 15;

/** Максимальная скорость падения по умолчанию, px/с. */
const DEFAULT_MAX_SPEED = 45;

/** Сила ветра по умолчанию, px/с: пух легче снежинок, ветер сносит его сильнее. */
const DEFAULT_WIND = 20;

/** Цвет пушинок по умолчанию. */
const DEFAULT_COLOR = '#ffffff';

/** Цвет семечка в основании кисточки. */
const SEED_COLOR = 'rgba(110, 85, 60, 0.95)';

/** Число спрайтов в наборе: кисточки и растрёпы вперемешку, у каждого своё семя — своя пушинка. */
const FLUFF_SPRITE_COUNT = 6;

/** Число волосков у пушинки. */
const HAIR_COUNT = 60;

/** Ширина волоска в долях размера пушинки. */
const HAIR_WIDTH_RATIO = 0.014;

/**
 * Минимальная ширина волоска на canvas, CSS px: тоньше волосок исчезает между пикселями.
 */
const MIN_HAIR_WIDTH = 0.5;

/** Половина угла веера кисточки, rad (≈80°). */
const TUFT_SPREAD = 1.4;

/**
 * Параметры пуха по умолчанию: вид осадков «пух» подставляет их, пока не заданы свои.
 *
 * @type {import('./particle.js').KindDefaults}
 */
export const FLUFF_DEFAULTS = {
	minSize:  DEFAULT_MIN_SIZE,
	maxSize:  DEFAULT_MAX_SIZE,
	minSpeed: DEFAULT_MIN_SPEED,
	maxSpeed: DEFAULT_MAX_SPEED,
	wind:     DEFAULT_WIND,
	color:    DEFAULT_COLOR,
	zIndex:   DEFAULT_Z_INDEX,
};

/**
 * Приёмник контура: команды, которыми обводится фигура волоска. Подходит контекст canvas, подходит и накопитель команд
 * SVG-пути — кнопки пуха рисуются той же кисточкой, что падает на экран.
 *
 * @typedef {Object} FluffPathSink
 * @property {() => void} beginPath Начать новый путь.
 * @property {(x: number, y: number) => void} moveTo Перейти в точку.
 * @property {(cpx: number, cpy: number, x: number, y: number) => void} quadraticCurveTo Квадратичная кривая до точки.
 * @property {() => void} closePath Замкнуть путь.
 * @property {() => void} fill Залить путь текущим цветом.
 */

/**
 * Кисть, которой обводятся волоски: масштаб и случайность одной пушинки.
 *
 * @typedef {Object} FluffBrush
 * @property {number} size Диаметр пушинки в координатах приёмника: px на canvas, 1 — для SVG-пути в единичных координатах.
 * @property {() => number} random Детерминированный генератор случайных чисел [0, 1): по одному семени получается одна и та же пушинка.
 * @property {number} minHairWidth Минимальная ширина волоска в координатах приёмника: на canvas не тоньше 0.5 px, иначе волоски
 * исчезают; для SVG-пути — 0.
 */

/**
 * Мягкое ядро пушинки — сгущение у основания волосков: заливается радиальным градиентом от прозрачности alpha в центре
 * до edgeAlpha на половине радиуса и на нет к краю.
 *
 * @typedef {Object} FluffCore
 * @property {number} x Смещение центра по горизонтали.
 * @property {number} y Смещение центра по вертикали.
 * @property {number} radius Радиус.
 * @property {number} alpha Прозрачность в центре.
 * @property {number} edgeAlpha Прозрачность на половине радиуса.
 */

/**
 * Семечко пушинки — маленькое вытянутое тёмное зёрнышко.
 *
 * @typedef {Object} FluffSeed
 * @property {number} x Смещение центра по горизонтали.
 * @property {number} y Смещение центра по вертикали.
 * @property {number} radiusX Горизонтальная полуось.
 * @property {number} radiusY Вертикальная полуось.
 */

/**
 * Форма пушинки: как обвести её волоски и где у неё ядро и семечко. Ядро и семечко — в долях радиуса пушинки.
 *
 * @typedef {Object} FluffShapeTracer
 * @property {(sink: FluffPathSink, brush: FluffBrush) => void} traceHairs Обводит и заливает волоски: пушинка диаметром brush.size
 * с центром в (0, 0), цвет — текущий fillStyle приёмника.
 * @property {number} hairAlpha Прозрачность волосков: их много, и в массе они дают мягкий комок.
 * @property {FluffCore} core Мягкое ядро.
 * @property {FluffSeed|null} seed Семечко; null — семечка нет.
 */

/**
 * Описание пушинки в единичных координатах — диаметр 1, центр в (0, 0): хватает viewBox="-0.55 -0.55 1.1 1.1".
 * Годится для собственной кнопки-пушинки или иконки рядом с осадками.
 *
 * @typedef {Object} FluffShape
 * @property {FluffShapeId} id Идентификатор формы.
 * @property {string} path SVG-путь волосков — атрибут d элемента <path>; волоски заливаются одним цветом с прозрачностью hairAlpha.
 * @property {number} hairAlpha Прозрачность волосков.
 * @property {FluffCore} core Мягкое ядро: круг радиусом core.radius с прозрачностью core.alpha в центре.
 * @property {FluffSeed|null} seed Семечко: эллипс; null — семечка нет.
 */

/**
 * Создать детерминированный генератор случайных чисел [0, 1): по одному семени получается одна и та же пушинка —
 * как от одного спрайта в слое, поэтому пух в полёте не «переливается» от кадра к кадру.
 *
 * @param {number} seed
 *
 * @returns {() => number}
 */
const createRandom = (seed) => {
	let state = (Math.abs(Math.floor(seed)) % 2147483647);

	if (0 === state) {
		state = 1;
	}

	return () => {
		state = ((state * 16807) % 2147483647);

		return ((state - 1) / 2147483646);
	};
};

/**
 * Ширина волоска в координатах приёмника: у крупной пушинки волосок тонкий, как шёлк, но не тоньше минимума кисти.
 *
 * @param {FluffBrush} brush
 *
 * @returns {number}
 */
const getHairWidth = (brush) => {
	return Math.max(brush.minHairWidth, (brush.size * HAIR_WIDTH_RATIO));
};

/**
 * Обвести и залить волосок: от основания на расстоянии inner до кончика на outer вдоль луча angle из точки (originX, originY),
 * у основания шириной baseWidth, к кончику сходит на нет. Волосок изгибается двумя звеньями: bendNear — прогиб у основания,
 * bendFar — у кончика, в сторону перпендикуляра к лучу; одинаковые знаки дают дугу, разные — S-образный прогиб.
 * Волосок — залитая фигура из двух сторон, поэтому сужается плавно; линия одной ширины выглядела бы проволокой.
 *
 * @param {FluffPathSink} sink Цвет волоска — текущий fillStyle приёмника.
 * @param {number} angle
 * @param {number} inner
 * @param {number} outer
 * @param {number} baseWidth
 * @param {number} bendNear
 * @param {number} bendFar
 * @param {number} originX
 * @param {number} originY
 */
const drawHair = (sink, angle, inner, outer, baseWidth, bendNear, bendFar, originX, originY) => {
	const cos       = Math.cos(angle);
	const sin       = Math.sin(angle);
	// Перпендикуляр к лучу — в его сторону отклоняются рулевые точки
	const perpX     = (-sin);
	const perpY     = cos;
	const baseX     = (originX + (cos * inner));
	const baseY     = (originY + (sin * inner));
	const tipX      = (originX + (cos * outer));
	const tipY      = (originY + (sin * outer));
	// Рулевые точки оси волоска — на четверти и трёх четвертях хорды; звенья сходятся в середине оси
	const nearX     = ((baseX + ((tipX - baseX) / 4)) + (perpX * bendNear));
	const nearY     = ((baseY + ((tipY - baseY) / 4)) + (perpY * bendNear));
	const farX      = ((baseX + (((tipX - baseX) * 3) / 4)) + (perpX * bendFar));
	const farY      = ((baseY + (((tipY - baseY) * 3) / 4)) + (perpY * bendFar));
	const jointX    = (((baseX + tipX) / 2) + (perpX * ((bendNear + bendFar) / 2)));
	const jointY    = (((baseY + tipY) / 2) + (perpY * ((bendNear + bendFar) / 2)));
	const halfWidth = (baseWidth / 2);
	// Рулевые точки сторон смещаем на ширину волоска: кривая проходит вдвое ближе к рулевой, поэтому сторона держит полуширину
	const offset    = baseWidth;

	// Одна сторона — от основания к кончику, другая — обратно
	sink.beginPath();
	sink.moveTo((baseX + (perpX * halfWidth)), (baseY + (perpY * halfWidth)));
	sink.quadraticCurveTo((nearX + (perpX * offset)), (nearY + (perpY * offset)), (jointX + (perpX * halfWidth)), (jointY + (perpY * halfWidth)));
	sink.quadraticCurveTo((farX + (perpX * offset)), (farY + (perpY * offset)), tipX, tipY);
	sink.quadraticCurveTo((farX - (perpX * offset)), (farY - (perpY * offset)), (jointX - (perpX * halfWidth)), (jointY - (perpY * halfWidth)));
	sink.quadraticCurveTo((nearX - (perpX * offset)), (nearY - (perpY * offset)), (baseX - (perpX * halfWidth)), (baseY - (perpY * halfWidth)));
	sink.closePath();
	sink.fill();
};

/**
 * Обвести волоски кисточки: 60 тонких полупрозрачных волосков веером от семечка. Веер широкий, почти полкруга;
 * волосок ближе к оси длиннее, наружные — короче и слегка загибаются наружу; каждый волосок чуть волнистый,
 * поэтому кисточка мягкая, а не перо с ровными стрелками. Семечко внизу, из него волоски идут вверх.
 *
 * @param {FluffPathSink} sink
 * @param {FluffBrush} brush
 */
const traceTuftHairs = (sink, brush) => {
	const radius = (brush.size / 2);
	const baseY  = (radius * 0.75);

	for (let index = 0; index < HAIR_COUNT; index++) {
		// Положение волоска в веере: −1 — край слева, 1 — край справа; к оси волосков больше
		const offset = ((brush.random() + brush.random()) - 1);
		const length = (radius * (0.85 + (0.3 * brush.random())) * (1 - (0.15 * Math.abs(offset))));
		const curve  = ((0 > offset ? -1 : 1) * length * (0.03 + (0.05 * Math.abs(offset))) * (0.5 + brush.random()));
		const wave   = ((brush.random() - 0.5) * length * 0.08);

		drawHair(sink, ((-Math.PI / 2) + (offset * TUFT_SPREAD)), (radius * 0.06), length, getHairWidth(brush), (curve + wave), (curve - wave), 0, baseY);
	}
};

/**
 * Обвести волоски растрёпы: 60 тонких полупрозрачных волосков во все стороны, длинных и волнистых — волосок идёт волной,
 * но без петель; волосков много и они просвечивают, поэтому в массе это мягкий взъерошенный комок, а не клубок ниток.
 *
 * @param {FluffPathSink} sink
 * @param {FluffBrush} brush
 */
const traceCurlHairs = (sink, brush) => {
	const radius = (brush.size / 2);

	for (let index = 0; index < HAIR_COUNT; index++) {
		const angle  = (((index + brush.random()) / HAIR_COUNT) * TAU);
		const length = (radius * (0.65 + (0.35 * brush.random())));
		const bend   = ((0 > (brush.random() - 0.5) ? -1 : 1) * length * (0.06 + (0.12 * brush.random())));

		drawHair(sink, angle, (radius * 0.1), length, getHairWidth(brush), bend, (-bend * 0.5), 0, 0);
	}
};

/**
 * Кисточка: над семечком волоски сходятся — там мягкое сгущение; семечко внизу, в основании веера.
 *
 * @type {FluffShapeTracer}
 */
const TUFT_TRACER = {traceHairs: traceTuftHairs, hairAlpha: 0.5, core: {x: 0, y: 0.5, radius: 0.4, alpha: 0.6, edgeAlpha: 0.25}, seed: {x: 0, y: 0.75, radiusX: 0.05, radiusY: 0.11}};

/**
 * Растрёпа: взъерошенный комок с плотным ядром, без семечка.
 *
 * @type {FluffShapeTracer}
 */
const CURL_TRACER = {traceHairs: traceCurlHairs, hairAlpha: 0.4, core: {x: 0, y: 0, radius: 0.32, alpha: 0.85, edgeAlpha: 0.35}, seed: null};

/**
 * Формы пушинок по идентификатору.
 *
 * @type {Map<FluffShapeId, FluffShapeTracer>}
 */
const FLUFF_SHAPE_TRACERS = new Map([
	['tuft', TUFT_TRACER],
	['curl', CURL_TRACER],
]);

/**
 * Найти форму пушинки по идентификатору; незнакомый идентификатор — кисточка.
 *
 * @param {FluffShapeId} shape
 *
 * @returns {FluffShapeTracer}
 */
const getFluffTracer = (shape) => {
	return (FLUFF_SHAPE_TRACERS.get(shape) ?? TUFT_TRACER);
};

/**
 * Залить мягкий диск белым с заданной прозрачностью: радиальный градиент от alpha в центре до edgeAlpha на половине радиуса,
 * сходящий на нет к краю. Цвет пуха наводится позже, поверх всего спрайта.
 *
 * @param {CanvasRenderingContext2D} context
 * @param {FluffCore} core Ядро в долях радиуса пушинки.
 * @param {number} radius Радиус пушинки, px.
 */
const fillSoftDisc = (context, core, radius) => {
	const x         = (core.x * radius);
	const y         = (core.y * radius);
	const gradient  = context.createRadialGradient(x, y, 0, x, y, (core.radius * radius));

	gradient.addColorStop(0, `rgba(255, 255, 255, ${core.alpha})`);
	gradient.addColorStop(0.5, `rgba(255, 255, 255, ${core.edgeAlpha})`);
	gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');

	context.fillStyle = gradient;
	context.beginPath();
	context.arc(x, y, (core.radius * radius), 0, TAU);
	context.fill();
};

/**
 * Нарисовать спрайт пушинки на контексте size × size: волоски и ядро белыми, затем всё нарисованное окрашивается в цвет пуха
 * с сохранением прозрачности, а семечко рисуется поверх — оно остаётся тёмным при любом цвете пуха.
 *
 * @param {CanvasRenderingContext2D} context
 * @param {string} color Цвет пуха — любой CSS-цвет.
 * @param {number} size Сторона спрайта, px.
 * @param {FluffShapeTracer} shape
 * @param {FluffBrush} brush
 */
const drawFluffSprite = (context, color, size, shape, brush) => {
	const radius = (size / 2);

	context.translate(radius, radius);

	context.fillStyle = `rgba(255, 255, 255, ${shape.hairAlpha})`;
	shape.traceHairs(context, brush);
	fillSoftDisc(context, shape.core, radius);

	// Окрашиваем всё нарисованное, сохраняя его прозрачность
	context.globalCompositeOperation = 'source-in';
	context.fillStyle               = color;
	context.fillRect((-radius), (-radius), size, size);
	context.globalCompositeOperation = 'source-over';

	if (null !== shape.seed) {
		context.fillStyle = SEED_COLOR;
		context.beginPath();
		context.ellipse((shape.seed.x * radius), (shape.seed.y * radius), Math.max(0.4, (shape.seed.radiusX * radius)), Math.max(0.5, (shape.seed.radiusY * radius)), 0, 0, TAU);
		context.fill();
	}
};

/**
 * Создать canvas под спрайт size × size с контекстом 2d; null — документа или canvas нет (сервер).
 *
 * @param {number} size
 *
 * @returns {{canvas: HTMLCanvasElement, context: CanvasRenderingContext2D}|null}
 */
const createSpriteTarget = (size) => {
	if ('undefined' === typeof document) {
		return null;
	}

	const canvas = document.createElement('canvas');

	canvas.width  = size;
	canvas.height = size;

	const context = canvas.getContext('2d');

	return (null === context ? null : {canvas, context});
};

/**
 * Фабрика спрайтов пуха: шесть картинок размера size × size — кисточки и растрёпы вперемешку, у каждой своё семя.
 * Вызывается слоем уже в браузере, для каждого цвета палитры и размера из линейки — один раз. На сервере набора нет.
 *
 * @param {string} color Цвет пуха — любой CSS-цвет.
 * @param {number} size Сторона спрайта, px.
 * @param {number} [pixelRatio] Плотность пикселей слоя, для которого рисуется спрайт (по умолчанию 1): спрайт в пикселях
 * слоя, поэтому минимум ширины волоска задан в CSS-пикселях и умножается на неё.
 *
 * @returns {HTMLCanvasElement[]}
 */
export const createFluffSprites = (color, size, pixelRatio = 1) => {
	/**
	 * Спрайты набора.
	 *
	 * @type {HTMLCanvasElement[]}
	 */
	const sprites = [];

	// Спрайт рисуется в пикселях слоя, поэтому минимум ширины волоска (0.5 CSS px) умножаем на плотность пикселей
	const minHairWidth = (MIN_HAIR_WIDTH * pixelRatio);

	for (let index = 0; index < FLUFF_SPRITE_COUNT; index++) {
		const shape  = getFluffTracer(FLUFF_SHAPES[index % FLUFF_SHAPES.length]);
		const target = createSpriteTarget(size);

		if (null === target) {
			break;
		}

		// У каждой формы свои семена: 1, 2, 3… — пушинки одной формы разные, но всегда одни и те же
		drawFluffSprite(target.context, color, size, shape, {size, random: createRandom((1 + Math.floor(index / FLUFF_SHAPES.length))), minHairWidth});
		sprites.push(target.canvas);
	}

	return sprites;
};

/**
 * Округлить координату пути до тысячных: в единичных координатах пушинки этого хватает с запасом, а путь остаётся коротким.
 *
 * @param {number} value
 *
 * @returns {string}
 */
const formatPathCoordinate = (value) => String((Math.round(value * 1000) / 1000));

/**
 * Перевести ядро из долей радиуса в единичные координаты (радиус пушинки — 0.5); прозрачности те же.
 *
 * @param {FluffCore} core
 *
 * @returns {FluffCore}
 */
const toUnitCore = (core) => {
	return {x: (core.x / 2), y: (core.y / 2), radius: (core.radius / 2), alpha: core.alpha, edgeAlpha: core.edgeAlpha};
};

/**
 * Перевести семечко из долей радиуса в единичные координаты (радиус пушинки — 0.5).
 *
 * @param {FluffSeed} seed
 *
 * @returns {FluffSeed}
 */
const toUnitSeed = (seed) => {
	return {x: (seed.x / 2), y: (seed.y / 2), radiusX: (seed.radiusX / 2), radiusY: (seed.radiusY / 2)};
};

/**
 * Описать пушинку в единичных координатах — диаметр 1, центр в (0, 0): SVG-путь волосков (тот же контур, что рисует спрайты),
 * ядро и семечко. Незнакомый идентификатор — кисточка.
 *
 * @example
 * <svg viewBox="-0.55 -0.55 1.1 1.1">
 * 	<path :d="fluff.path" :fill-opacity="fluff.hairAlpha" />
 * 	<circle :cx="fluff.core.x" :cy="fluff.core.y" :r="fluff.core.radius" />
 * </svg>
 *
 * @param {FluffShapeId} shape
 * @param {number} [seed] Семя формы: по одному семени одна и та же пушинка. Первый спрайт слоя — кисточка с семенем 1.
 *
 * @returns {FluffShape}
 */
export const getFluffShape = (shape, seed = 1) => {
	/** Форма пушинки. */
	const tracer = getFluffTracer(shape);
	/**
	 * Команды пути по порядку.
	 *
	 * @type {string[]}
	 */
	const commands = /** @type {string[]} */ ([]);

	tracer.traceHairs({
		beginPath:        () => {},
		moveTo:           (x, y) => commands.push(`M${formatPathCoordinate(x)} ${formatPathCoordinate(y)}`),
		quadraticCurveTo: (cpx, cpy, x, y) => commands.push(`Q${formatPathCoordinate(cpx)} ${formatPathCoordinate(cpy)} ${formatPathCoordinate(x)} ${formatPathCoordinate(y)}`),
		closePath:        () => commands.push('Z'),
		fill:             () => {},
	}, {size: 1, random: createRandom(seed), minHairWidth: 0});

	return {
		id:        (FLUFF_SHAPE_TRACERS.has(shape) ? shape : 'tuft'),
		path:      commands.join(''),
		hairAlpha: tracer.hairAlpha,
		core:      toUnitCore(tracer.core),
		seed:      (null === tracer.seed ? null : toUnitSeed(tracer.seed)),
	};
};
