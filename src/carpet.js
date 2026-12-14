import {resolveOpacity} from './particle.js';
import {createSnowSurface} from './snowSurface.js';

/** @template T @typedef {import('./particle.js').FallSurface<T>} FallSurface */
/** @typedef {import('./snowSurface.js').SettleParams} SettleParams */

/**
 * Обязательные поля осевшей частицы: без них ковёр не сможет ни положить её, ни нарисовать.
 * Остальные поля - дело вида (силуэт, переворот, картинка): ковёр их не читает, только хранит.
 *
 * @typedef {Object} CarpetFields
 * @property {number} size Длина частицы, px.
 * @property {number} colorIndex Индекс цвета частицы в палитре осадков.
 * @property {number} baseOpacity Прозрачность частицы, с которой она легла.
 * @property {number} groundSink Насколько частица утоплена в ковёр, в долях её размера: лежит на поверхности, чуть в неё уходя.
 * @property {number} rotation Угол поворота лежащей частицы, rad.
 */

/**
 * Положение осевшей частицы в ковре - то, что ковёр считает сам.
 *
 * @typedef {Object} CarpetPosition
 * @property {number} x Позиция по горизонтали, px.
 * @property {number} y Позиция по вертикали, px: пересчитывается при отрисовке под текущую высоту слоя.
 * @property {number} top Высота над землёй, px: тонет вместе с ковром, под землёй - исчезает.
 * @property {number} opacity Текущая прозрачность: baseOpacity, умноженная на таяние у земли.
 */

/**
 * Осевшая частица: положение в ковре, обязательные поля и поля вида.
 *
 * @template [Fields=Object] Поля вида: силуэт, переворот, картинка - что ковру не нужно, а отрисовке вида нужно.
 * @typedef {CarpetPosition & CarpetFields & Fields} CarpetRecord
 */

/**
 * Чем рисовать ковёр.
 *
 * @typedef {Object} CarpetPaint
 * @property {string[]} palette Палитра осадков.
 * @property {number} pixelRatio Плотность пикселей слоя (1 - CSS-пиксели, 2 - Retina): нужна ковру из картинок.
 * @property {string|null} color Свой цвет ковра; null - каждая частица своим цветом палитры.
 * @property {number} opacity Прозрачность ковра: множитель прозрачности каждой лежащей частицы.
 */

/**
 * Настройки ковра: чем ковёр одного вида отличается от другого.
 *
 * @template T
 * @template [Fields=Object] Поля вида (см. CarpetRecord).
 * @typedef {Object} CarpetOptions
 * @property {number} depositSize Какой «радиус» покрова оставляет частица, px: наращивает ковёр в своей колонке примерно на 2 px.
 * @property {(particle: T) => CarpetFields & Fields} settle Поля осевшей частицы: обязательные (см. CarpetFields) и свои - силуэт или картинку.
 * @property {(context: CanvasRenderingContext2D, record: CarpetRecord<Fields>, paint: CarpetPaint) => void} draw Нарисовать лежащую
 * частицу в точке (record.x, record.y) с прозрачностью record.opacity × paint.opacity; контекст ковёр не настраивает.
 */

/** Максимальная толщина ковра по умолчанию, px. */
const DEFAULT_MAX_HEIGHT = 24;

/** Минимальная скорость таяния ковра, px/с: без явного meltRate ковёр тает по приходу частиц, но не медленнее этого - без осадков тоже уходит. */
const DEFAULT_MELT_RATE = 0.04;

/**
 * Во сколько раз автоматическое таяние ковра сильнее среднего прихода частиц. Больше единицы - совсем без таяния
 * промежутков слой грубеет; меньше снежного (1.5), чтобы частицы жили дольше. Так листья лежат как в природе:
 * на первых минутах растут горки, потом ковёр разглаживается в ровный слой с плавными волнами.
 */
const CARPET_MELT_BALANCE = 1.1;

/** На сколько пикселей частице осталось утонуть, чтобы исчезнуть: последние пиксели над землёй она тает. */
const FADE_HEIGHT = 2;

/** Сколько осевших частиц помним. Страховка на случай явного meltRate около нуля, когда ковёр не тает сам:
 * лишние не выбрасываются, а уплотняют самую толстую колонку. */
const MAX_SETTLED = 1000;

/**
 * Дополнить настройки оседания ковра по умолчанию: толщина и скорость таяния (null - по приходу частиц).
 *
 * @param {SettleParams} params
 *
 * @returns {{maxHeight: number, meltRate: number|null}}
 */
const resolveCarpetParams = (params) => {
	return {
		maxHeight: Math.max(0, (params.maxHeight ?? DEFAULT_MAX_HEIGHT)),
		meltRate:  (undefined === params.meltRate || null === params.meltRate ? null : Math.max(0, params.meltRate)),
	};
};

/**
 * Создать ковёр из осевших частиц вдоль нижнего края экрана: долетевшие частицы ложатся на него и копятся,
 * а ковёр тает, поэтому не закрывает контент. Рельеф ковра считает тот же, что у снежного покрова, - где частицы падают
 * чаще среднего, вырастают «горки», которые со временем разглаживаются в ровный слой с волнами (CARPET_MELT_BALANCE).
 * Осевшие тонут вместе с ковром и уходят в землю; полная колонка
 * уплотняется - новая частица вытесняет нижнюю, поэтому ковёр не растёт бесконечно и не редеет снизу.
 *
 * @example
 * const carpet = createCarpet(window.innerWidth, {maxHeight: 20}, options);
 * carpet.deposit(200, particle);  // частица осела в колонке 200
 * carpet.melt(1 / 60, false);     // прошёл кадр
 *
 * @template T
 * @template [Fields=Object] Поля вида (см. CarpetRecord).
 * @param {number} width Ширина ковра, px.
 * @param {SettleParams} params Настройки оседания.
 * @param {CarpetOptions<T, Fields>} options
 *
 * @returns {FallSurface<T>}
 */
export const createCarpet = (width, params, options) => {
	const {depositSize, settle, draw} = options;

	/** Настройки оседания: толщина и скорость таяния. */
	let {maxHeight, meltRate} = resolveCarpetParams(params);

	/** Цвет ковра; null - каждая частица своим цветом палитры. */
	let color = (undefined === params.color ? null : params.color);

	/** Прозрачность ковра. */
	let opacity = resolveOpacity(params.opacity);

	/** Рельеф ковра: толщина по колонкам, таяние, пересчёт при изменении ширины. Тает сам и сообщает, на сколько. */
	const cover = createSnowSurface(width, {maxHeight, meltRate: (null === meltRate ? undefined : meltRate)});

	/**
	 * Осевшие частицы.
	 *
	 * @type {CarpetRecord<Fields>[]}
	 */
	let settled = [];

	/**
	 * Колонка рельефа по координате - та же, что у покрова: ближайший пиксель.
	 *
	 * @param {number} x
	 *
	 * @returns {number}
	 */
	const columnOf = (x) => Math.round(x);

	/**
	 * Убрать частицы, ушедшие под землю.
	 */
	const dropSunk = () => {
		settled = settled.filter((record) => (0 < record.top));
	};

	/**
	 * Уплотнить колонку: осевшие в ней опускаются на shift пикселей, ушедшие под землю исчезают.
	 *
	 * @param {number} column
	 * @param {number} shift
	 */
	const compact = (column, shift) => {
		if (0 >= shift) {
			return;
		}

		let sunk = false;

		for (const record of settled) {
			if (column === columnOf(record.x)) {
				record.top -= shift;
				sunk        = (sunk || (0 >= record.top));
			}
		}

		if (sunk) {
			dropSunk();
		}
	};

	/**
	 * Уплотнить самую толстую колонку: её нижняя частица уходит в землю, остальные опускаются на её место.
	 * Так ковёр ограничен по числу частиц, но без дыры под собой - она была бы, выброси мы нижние как есть.
	 */
	const compactThickest = () => {
		/** Самая толстая колонка: самый глубокий слой над нижней частицей. */
		let column = null;
		let depth  = (-1);
		/** Насколько опустить колонку - до земли. */
		let shift  = 0;

		for (const record of settled) {
			const buried = (cover.getHeight(record.x) - record.top);

			if (depth < buried) {
				column = columnOf(record.x);
				depth  = buried;
				shift  = record.top;
			}
		}

		if (null !== column) {
			compact(column, shift);
		}
	};

	/**
	 * Частица осела в колонке x: нарастить ковёр и запомнить частицу лежащей на его поверхности.
	 * Колонка почти полна и не приняла весь вклад - новая частица вытесняет лежащие ниже в землю: ковёр уплотняется.
	 *
	 * @param {number} x
	 * @param {T} particle
	 */
	const deposit = (x, particle) => {
		if (0 >= maxHeight) {
			return;
		}

		const before = cover.getHeight(x);

		cover.deposit(x, depositSize);

		const top = cover.getHeight(x);

		compact(columnOf(x), (depositSize - (top - before)));

		const fields = settle(particle);

		settled.push({x, y: 0, top, opacity: fields.baseOpacity, ...fields});

		if (MAX_SETTLED < settled.length) {
			compactThickest();
		}
	};

	/**
	 * Заменить настройки оседания.
	 *
	 * @param {SettleParams} newParams
	 */
	const update = (newParams) => {
		({maxHeight, meltRate} = resolveCarpetParams(newParams));

		cover.update({maxHeight, meltRate: (null === meltRate ? undefined : meltRate)});

		color   = (undefined === newParams.color ? null : newParams.color);
		opacity = resolveOpacity(newParams.opacity);
	};

	/**
	 * Растаять за прошедшее время: ковёр и осевшие опускаются на одну величину, ушедшие под землю исчезают.
	 * Без явной скорости таем по приходу частиц - как снежный покров, но мягче (CARPET_MELT_BALANCE) и не медленнее DEFAULT_MELT_RATE.
	 *
	 * @param {number} deltaSeconds
	 * @param {boolean} isFinishing
	 *
	 * @returns {number} На сколько пикселей опустился ковёр.
	 */
	const melt = (deltaSeconds, isFinishing) => {
		let amount = cover.melt(deltaSeconds, isFinishing, CARPET_MELT_BALANCE);

		if (null === meltRate) {
			const minimum = (DEFAULT_MELT_RATE * deltaSeconds);

			if (minimum > amount) {
				cover.sink((minimum - amount));
				amount = minimum;
			}
		}

		if (cover.isEmpty()) {
			settled = [];

			return amount;
		}

		if (0 >= amount) {
			return 0;
		}

		let sunk = false;

		for (const record of settled) {
			record.top -= amount;
			sunk        = (sunk || (0 >= record.top));
		}

		if (sunk) {
			dropSunk();
		}

		return amount;
	};

	/**
	 * Нарисовать лежащие частицы: каждая тонет вместе с ковром и тает в последних FADE_HEIGHT над землёй.
	 * Частицы за правым краем слоя не видны - пропускаем.
	 *
	 * @param {CanvasRenderingContext2D} context
	 * @param {number} layerWidth Ширина слоя, px.
	 * @param {number} layerHeight Высота слоя, px.
	 * @param {string[]} palette Палитра осадков.
	 * @param {number} [pixelRatio] Плотность пикселей слоя; по умолчанию 1 - как у слоя по умолчанию.
	 */
	const render = (context, layerWidth, layerHeight, palette, pixelRatio = 1) => {
			/** @type {CarpetPaint} */
		const paint = {palette, pixelRatio, color, opacity};

		for (const record of settled) {
			if (record.x >= layerWidth) {
				continue;
			}

			record.y       = (layerHeight - record.top - (record.size * record.groundSink));
			record.opacity = (record.baseOpacity * Math.min(1, Math.max(0, (record.top / FADE_HEIGHT))));
			draw(context, record, paint);
		}
	};

	/**
	 * Подогнать ковёр под новую ширину: частицы за правым краем больше не видны - убираем.
	 *
	 * @param {number} newWidth
	 */
	const resize = (newWidth) => {
		cover.resize(newWidth);
		settled = settled.filter((record) => (record.x < newWidth));
	};

	return {
		getHeight: cover.getHeight,
		deposit,
		update,
		melt,
		render,
		isEmpty:   cover.isEmpty,
		resize,
	};
};
