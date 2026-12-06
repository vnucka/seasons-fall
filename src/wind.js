import {resolveRange} from './particle.js';

/** Нижняя граница ветра по умолчанию, px/с. */
const DEFAULT_MIN_WIND = 0;

/** Верхняя граница ветра по умолчанию, px/с. */
const DEFAULT_MAX_WIND = 0;

/** Минимальная длительность перехода к новой силе ветра по умолчанию, с. */
const DEFAULT_MIN_CHANGE_SECONDS = 2;

/** Максимальная длительность перехода к новой силе ветра по умолчанию, с. */
const DEFAULT_MAX_CHANGE_SECONDS = 6;

/**
 * Интерфейс диапазона «гуляющего» ветра.
 *
 * @typedef {Object} WindRange
 * @property {number} [min] Минимальная сила ветра, px/с: отрицательная — влево. По умолчанию 0.
 * @property {number} [max] Максимальная сила ветра, px/с: положительная — вправо. По умолчанию 0.
 * @property {number} [minChangeSeconds] Минимальная длительность одного перехода, с: за это время ветер плавно доходит
 * до новой случайной силы. Положительное конечное число, иначе — по умолчанию. По умолчанию 2.
 * @property {number} [maxChangeSeconds] Максимальная длительность одного перехода, с. Положительное конечное число,
 * иначе — по умолчанию. По умолчанию 6.
 */

/**
 * Интерфейс диапазона «гуляющего» ветра после проверки: все границы заданы и упорядочены.
 *
 * @typedef {Object} ResolvedWindRange
 * @property {number} min Минимальная сила ветра, px/с.
 * @property {number} max Максимальная сила ветра, px/с.
 * @property {number} minChangeSeconds Минимальная длительность одного перехода, с.
 * @property {number} maxChangeSeconds Максимальная длительность одного перехода, с.
 */

/**
 * Интерфейс настроек «гуляющего» ветра.
 *
 * @typedef {Object} RandomWindOptions
 * @property {number} [value] Сила ветра, px/с, с которой ветер начинает гулять: с неё он плавно идёт к первой цели,
 * поэтому включение режима не дёргает частицы. По умолчанию 0.
 * @property {() => number} [random] Источник случайных чисел от 0 до 1. По умолчанию Math.random.
 */

/**
 * Интерфейс «гуляющего» ветра.
 *
 * @typedef {Object} RandomWind
 * @property {(deltaSeconds: number) => number} step Сместить ветер на один кадр и вернуть его текущую силу, px/с.
 * @property {(range: WindRange) => void} update Изменить диапазон и темп: ветер без скачка продолжает идти к цели
 * (за пределами нового диапазона она ограничивается его границей). Тот же диапазон ничего не меняет.
 */

/**
 * Конечное число из значения, иначе запасное.
 *
 * @param {number|undefined} value
 * @param {number} fallback
 *
 * @returns {number}
 */
const resolveFinite = (value, fallback) => {
	return ('number' === typeof value && Number.isFinite(value) ? value : fallback);
};

/**
 * Конечное положительное число из значения, иначе запасное: нулевая или отрицательная длительность остановила бы ветер.
 *
 * @param {number|undefined} value
 * @param {number} fallback
 *
 * @returns {number}
 */
const resolvePositive = (value, fallback) => {
	return ('number' === typeof value && Number.isFinite(value) && 0 < value ? value : fallback);
};

/**
 * Привести диапазон «гуляющего» ветра к расчётному виду: не заданные и неконечные границы считаются нулевыми,
 * перепутанные границы и длительности меняются местами, неположительные длительности берутся по умолчанию.
 *
 * @param {WindRange} range
 *
 * @returns {ResolvedWindRange}
 */
export const resolveWindRange = (range) => {
	const [min, max]                                 = resolveRange(resolveFinite(range.min, DEFAULT_MIN_WIND), resolveFinite(range.max, DEFAULT_MAX_WIND));
	const [minChangeSeconds, maxChangeSeconds]       = resolveRange(resolvePositive(range.minChangeSeconds, DEFAULT_MIN_CHANGE_SECONDS), resolvePositive(range.maxChangeSeconds, DEFAULT_MAX_CHANGE_SECONDS));

	return {min, max, minChangeSeconds, maxChangeSeconds};
};

/**
 * Создать «гуляющий» ветер: случайно то усиливается, то стихает и меняет направление, оставаясь в заданном диапазоне.
 * Каждые несколько секунд (от minChangeSeconds до maxChangeSeconds) ветер выбирает в диапазоне новую случайную силу
 * и плавно, без рывков, доходит до неё — так получается чередование порывов, штиля и смены направления.
 *
 * @example
 * const wind = createRandomWind({min: -80, max: 80});
 * let windForce = 0;
 *
 * // в каждом кадре анимации:
 * windForce = wind.step(deltaSeconds);
 *
 * @param {WindRange} range
 * @param {RandomWindOptions} [options]
 *
 * @returns {RandomWind}
 */
export const createRandomWind = (range, options = {}) => {
	const random = (options.random ?? Math.random);

	let {min, max, minChangeSeconds, maxChangeSeconds} = resolveWindRange(range);

	/** Случайная сила ветра в диапазоне, px/с. */
	const pickTarget = () => {
		return (min + (random() * (max - min)));
	};

	/** Случайная длительность перехода, с. */
	const pickDuration = () => {
		return (minChangeSeconds + (random() * (maxChangeSeconds - minChangeSeconds)));
	};

	/** Сила ветра, с которой начался текущий переход, px/с. */
	let from = resolveFinite(options.value, DEFAULT_MIN_WIND);

	/** Сила ветра, к которой ветер идёт, px/с. */
	let target = pickTarget();

	/** Длительность текущего перехода, с. */
	let duration = pickDuration();

	/** Время с начала текущего перехода, с. */
	let elapsed = 0;

	/** Текущая сила ветра: плавный переход от from к target, с нулевой скоростью в начале и в конце. */
	const getValue = () => {
		const progress = (elapsed / duration);

		return (from + ((target - from) * (progress * progress * (3 - (2 * progress)))));
	};

	/**
	 * Сместить ветер на один кадр.
	 *
	 * @param {number} deltaSeconds
	 *
	 * @returns {number}
	 */
	const step = (deltaSeconds) => {
		// Время не идёт назад: отрицательный шаг (сбой часов) пропускаем
		elapsed += Math.max(deltaSeconds, 0);

		// Переход закончился (за длинный кадр — возможно, несколько раз): следующий начинается с достигнутой силы
		while (elapsed >= duration) {
			elapsed -= duration;
			from     = target;
			target   = pickTarget();
			duration = pickDuration();
		}

		return getValue();
	};

	/**
	 * Изменить диапазон и темп.
	 *
	 * @param {WindRange} newRange
	 */
	const update = (newRange) => {
		const resolved = resolveWindRange(newRange);

		if (resolved.min === min && resolved.max === max && resolved.minChangeSeconds === minChangeSeconds && resolved.maxChangeSeconds === maxChangeSeconds) {
			return;
		}

		// Текущий переход начинается заново с текущей силы, чтобы ветер не скакнул; цель — в новом диапазоне
		from   = getValue();
		target = Math.min(resolved.max, Math.max(resolved.min, target));

		({min, max, minChangeSeconds, maxChangeSeconds} = resolved);

		elapsed  = 0;
		duration = pickDuration();
	};

	return {step, update};
};
