import {getRandom, resolveDepositScale, resolveOpacity} from './particle.js';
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
 * Посадочная поза частицы (CarpetOptions.settle.from): значения полей покоя в момент касания. Ковёр забирает её
 * в transition и довозит запись до покоя - свежесевшая не «щёлкает» в случайную позу. В записи не остаётся.
 *
 * @typedef {Object.<string, number>} ArrivalPose
 */

/**
 * Скорости изменения полей посадочной позы (CarpetOptions.settle.fromSpeed), единиц поля в секунду: доезд стартует
 * с ними, чтобы вращение листа не ускорялось и не тормозило рывком в момент касания, а плавно гасло к позе покоя.
 * У поля без скорости - 0.
 *
 * @typedef {Object.<string, number>} ArrivalSpeed
 */

/**
 * Доезд свежесевшей частицы: поля записи интерполируются из посадочной позы в позу покоя.
 *
 * @typedef {Object} ArrivalTransition
 * @property {ArrivalPose} from Значения полей в момент касания.
 * @property {ArrivalSpeed} speed Скорости полей в момент касания.
 * @property {Object.<string, number>} to Значения полей покоя (снимаются с записи при посадке).
 * @property {number} left Секунды до конца доезда.
 */

/**
 * Положение осевшей частицы в ковре - то, что ковёр считает сам.
 *
 * @typedef {Object} CarpetPosition
 * @property {number} x Позиция по горизонтали, px.
 * @property {number} y Позиция по вертикали, px: пересчитывается при отрисовке под текущую высоту слоя.
 * @property {number} top Высота над землёй, px: тонет вместе с ковром, под землёй - исчезает.
 * @property {number} fadeHeight Зона таяния у земли для этой частицы, px: не больше её пути до земли, иначе свежеосевшая
 * на тонкий ковёр (крыша settleOn) частица была бы полупрозрачной в момент посадки, а не при погружении.
 * @property {ArrivalTransition|null} transition Доезд после посадки: пока идёт, поза частицы доходит из посадочной
 * в позу покоя; null - частица легла.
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
 * @property {(particle: T) => CarpetFields & Fields & {from?: ArrivalPose, fromSpeed?: ArrivalSpeed}} settle Поля осевшей частицы:
 * обязательные (см. CarpetFields) и свои - силуэт или картинку; from - посадочная поза для доезда, fromSpeed - её скорости.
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

/**
 * Баланс таяния ковра на крыше settleOn (FallSurface.roofMeltBalance). Намного мягче и земляного, и крышевого
 * снежного (1.2): частицы ковра крупные и прилетают на узкую крышу редко, таяние «по приходу» с балансом больше
 * единицы топит каждую частицу сразу, как она села, - крыша не набирается даже до ровного покрова. С балансом
 * меньше единицы приход всегда быстрее таяния: крыша копится до своей высоты, а уходит потом - по минимальной
 * скорости и при завершении осадков.
 */
const ROOF_MELT_BALANCE = 0.5;

/** На сколько пикселей частице осталось утонуть, чтобы исчезнуть: последние пиксели над землёй она тает.
 * Для частицы, севшей на более тонкий слой, зона меньше (CarpetRecord.fadeHeight) - она не больше её пути до земли. */
const FADE_HEIGHT = 2;

/** Секунды доезда после посадки: поза свежесевшей частицы доходит из посадочной в позу покоя - лист доваливается на бок, а не «щёлкает» в неё. */
const ARRIVAL_SECONDS = 0.3;

/** Утопленность частицы в момент касания, в долях размера: центр - в радиусе над поверхностью ковра, радиус - половина размера. */
export const TOUCH_SINK = 0.5;

/**
 * Угол покоя, ближайший к посадочному: лежащая частица горизонтальна (± maxTilt), а переворот на 180° для неё
 * бесплатен - тот же силуэт вершиной в другую сторону. Доезд до ближайшей из таких поз короче четверти оборота.
 *
 * @param {number} rotation Посадочный угол, rad.
 * @param {number} maxTilt Разброс угла лежащей частицы вокруг горизонтали, rad.
 *
 * @returns {number} Угол покоя, rad.
 */
export const resolveLyingRotation = (rotation, maxTilt) => {
	const lying = ((Math.PI / 2) + getRandom((-maxTilt), maxTilt));

	return (lying + (Math.round(((rotation - lying) / Math.PI)) * Math.PI));
};

/** Сколько осевших частиц помним. Страховка на случай явного meltRate около нуля, когда ковёр не тает сам:
 * лишние не выбрасываются, а уплотняют самую толстую колонку. */
const MAX_SETTLED = 1000;

/**
 * Дополнить настройки оседания ковра по умолчанию: толщина, скорость таяния (null - по приходу частиц) и масштаб вклада.
 *
 * @param {SettleParams} params
 *
 * @returns {{maxHeight: number, meltRate: number|null, depositScale: number}}
 */
const resolveCarpetParams = (params) => {
	return {
		maxHeight:    Math.max(0, (params.maxHeight ?? DEFAULT_MAX_HEIGHT)),
		meltRate:     (undefined === params.meltRate || null === params.meltRate ? null : Math.max(0, params.meltRate)),
		depositScale: resolveDepositScale(params.depositScale),
	};
};

/**
 * Начать доезд: снять позу покоя с полей записи и запомнить посадочную - доезд доведёт поля из одной до другой.
 * Едут только поля, которые есть и там, и там числом: иначе интерполяция дала бы NaN и частица исчезла бы.
 *
 * @param {Object.<string, number>} fields Поля покоя (поза, куда едем).
 * @param {ArrivalPose} from Посадочная поза.
 * @param {ArrivalSpeed|undefined} speed Скорости полей посадочной позы.
 *
 * @returns {ArrivalTransition|null} null - ехать нечего.
 */
const createArrival = (fields, from, speed) => {
	/** @type {Object.<string, number>} */
	const to    = {};
	/** @type {ArrivalSpeed} */
	const rates = {};

	for (const field in from) {
		if (Number.isFinite(from[field]) && Number.isFinite(fields[field])) {
			to[field]    = fields[field];
			rates[field] = (speed?.[field] ?? 0);
		}
	}

	return (0 === Object.keys(to).length ? null : {from, speed: rates, to, left: ARRIVAL_SECONDS});
};

/**
 * Довести позы свежесевших. Кубическая Эрмита: в момент касания поле движется со своей посадочной скоростью
 * (вращение листа не ускоряется и не тормозит рывком), к позе покоя плавно гаснет; при большой скорости лист
 * по инерции проезжает позу покоя и возвращается в неё.
 *
 * @param {CarpetRecord<Object>[]} settled
 * @param {number} deltaSeconds
 */
const animateArrivals = (settled, deltaSeconds) => {
	for (const record of settled) {
		const transition = record.transition;

		if (null === transition) {
			continue;
		}

		transition.left = Math.max(0, (transition.left - deltaSeconds));

		/** @type {Object.<string, number>} */
		const pose = /** @type {Object.<string, number>} */ (/** @type {unknown} */ (record));

		// Доехал - поля покоя точно, без остатка от интерполяции
		if (0 === transition.left) {
			Object.assign(pose, transition.to);
			record.transition = null;

			continue;
		}

		// Базис Эрмиты от пройденной доли доезда: вес посадочной позы, вес её скорости (с множителем длительности),
		// вес позы покоя
		const {from, speed, to} = transition;
		const p                 = (1 - (transition.left / ARRIVAL_SECONDS));
		const hFrom             = (((2 * p) - 3) * (p * p) + 1);
		const hSpeed            = (((p - 2) * p + 1) * p);
		const hTo               = ((3 - (2 * p)) * (p * p));

		for (const field in to) {
			pose[field] = ((hFrom * from[field]) + (hSpeed * ARRIVAL_SECONDS * speed[field]) + (hTo * to[field]));
		}
	}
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

	/** Настройки оседания: толщина, скорость таяния и масштаб вклада. */
	let {maxHeight, meltRate, depositScale} = resolveCarpetParams(params);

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

		// Вклад вида в масштабе настроек: у крыш (settleOn) мельче, чтобы тонкий ковёр не «кипел» бугорками
		const before       = cover.getHeight(x);
		const contribution = (depositSize * depositScale);

		cover.deposit(x, contribution);

		const top = cover.getHeight(x);

		compact(columnOf(x), (contribution - (top - before)));

		const {from, fromSpeed, ...fields} = settle(particle);

		// Зона таяния у земли не больше пути частицы до земли: свежеосевшая на тонкий ковёр (крыши settleOn)
		// должна быть непрозрачной и таять при погружении, а не в момент посадки
		const transition = (undefined === from ? null : createArrival(/** @type {Object.<string, number>} */ (/** @type {unknown} */ (fields)), from, fromSpeed));

		const record = {
			x,
			y: 0,
			top,
			fadeHeight: Math.min(FADE_HEIGHT, top),
			opacity: fields.baseOpacity,
			transition,
			...fields,
		};

		// Первый кадр после посадки - поза касания, дальше доезд доведёт её до покоя
		if (null !== transition) {
			/** @type {Object.<string, number>} */
			const pose = /** @type {Object.<string, number>} */ (/** @type {unknown} */ (record));

			for (const field in transition.to) {
				pose[field] = transition.from[field];
			}
		}

		settled.push(/** @type {CarpetRecord<Fields>} */ (/** @type {unknown} */ (record)));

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
		({maxHeight, meltRate, depositScale} = resolveCarpetParams(newParams));

		cover.update({maxHeight, meltRate: (null === meltRate ? undefined : meltRate)});

		color   = (undefined === newParams.color ? null : newParams.color);
		opacity = resolveOpacity(newParams.opacity);
	};

	/**
	 * Растаять за прошедшее время: ковёр и осевшие опускаются на одну величину, ушедшие под землю исчезают.
	 * Без явной скорости таем по приходу частиц - как снежный покров, но мягче (CARPET_MELT_BALANCE, или тот баланс,
	 * что просит слой: крыши settleOn тают мягче земляного снега) и не медленнее DEFAULT_MELT_RATE.
	 *
	 * @param {number} deltaSeconds
	 * @param {boolean} isFinishing
	 * @param {number} [balance] Во сколько раз автоматическое таяние сильнее прихода частиц.
	 *
	 * @returns {number} На сколько пикселей опустился ковёр.
	 */
	const melt = (deltaSeconds, isFinishing, balance = CARPET_MELT_BALANCE) => {
		// Доезд свежесевших идёт своим ходом, даже когда таяния в этом кадре нет
		if (0 < settled.length) {
			animateArrivals(settled, deltaSeconds);
		}

		let amount = cover.melt(deltaSeconds, isFinishing, balance);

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
	 * Нарисовать лежащие частицы: каждая тонет вместе с ковром и тает в своей зоне у земли (fadeHeight).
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
			record.opacity = (record.baseOpacity * Math.min(1, Math.max(0, (record.top / (record.fadeHeight || FADE_HEIGHT)))));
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

	/**
	 * Отдать осевшие частицы патчами и очиститься: по одному патчу на запись, поле в поле - только ковёр знает
	 * свои поля (силуэт, картинку, поворот несёт как есть). Рельеф ковра тоже очищается, но его патчи
	 * выбрасываются: рельеф не виден, видны частицы над ним. Локальные координаты: y от верха платформы
	 * (низ - начало ковра) вверх - отрицательный. Недоезд (transition) - внутреннее ковра, в частицу не уходит:
	 * стрях летит с той позы, в которой запись была нарисована.
	 *
	 * @returns {import('./particle.js').ShakeOffParticle[]}
	 */
	const shakeOff = () => {
		const patches = settled.map(({transition, ...record}) => ({
			...record,
			y:       (-record.top),
			radius:  (record.size / 2),
			opacity: record.baseOpacity,
		}));

		cover.shakeOff();
		settled = [];

		return patches;
	};

	return {
		getHeight: cover.getHeight,
		deposit,
		update,
		melt,
		// Крыше трекер передаст не свой, а этот баланс: иначе крупные редкие частицы топит сразу после посадки
		roofMeltBalance: ROOF_MELT_BALANCE,
		render,
		isEmpty:   cover.isEmpty,
		resize,
		shakeOff,
	};
};
