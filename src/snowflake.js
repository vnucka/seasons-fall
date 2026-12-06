import {DEFAULT_Z_INDEX, getRandom, moveFallingParticle, pickColorIndex, resolveColorPalette, resolveRange} from './particle.js';

/** Минимальный диаметр снежинки по умолчанию, px. */
const DEFAULT_MIN_SIZE = 2;

/** Максимальный диаметр снежинки по умолчанию, px. */
const DEFAULT_MAX_SIZE = 6;

/** Минимальная скорость падения по умолчанию, px/с. */
const DEFAULT_MIN_SPEED = 20;

/** Максимальная скорость падения по умолчанию, px/с. */
const DEFAULT_MAX_SPEED = 60;

/** Сила ветра по умолчанию, px/с. */
const DEFAULT_WIND = 15;

/** Цвет снежинок по умолчанию. */
const DEFAULT_COLOR = '#ffffff';

/** Минимальная амплитуда раскачивания, px. */
const MIN_SWAY_AMPLITUDE = 10;

/** Максимальная амплитуда раскачивания, px. */
const MAX_SWAY_AMPLITUDE = 40;

/** Минимальная угловая частота раскачивания, rad/с. */
const MIN_SWAY_FREQUENCY = 0.5;

/** Максимальная угловая частота раскачивания, rad/с. */
const MAX_SWAY_FREQUENCY = 1.5;

/** Прозрачность самой маленькой снежинки: она «дальше», крупные — непрозрачны. */
const MIN_OPACITY = 0.4;

/**
 * Параметры снега по умолчанию: вид осадков «снег» подставляет их, пока не заданы свои.
 *
 * @type {import('./particle.js').KindDefaults}
 */
export const SNOW_DEFAULTS = {
	minSize:  DEFAULT_MIN_SIZE,
	maxSize:  DEFAULT_MAX_SIZE,
	minSpeed: DEFAULT_MIN_SPEED,
	maxSpeed: DEFAULT_MAX_SPEED,
	wind:     DEFAULT_WIND,
	color:    DEFAULT_COLOR,
	zIndex:   DEFAULT_Z_INDEX,
};

/**
 * Интерфейс снежинки.
 *
 * @typedef {import('./particle.js').Particle} Snowflake
 */

/**
 * Создать снежинку со случайными параметрами.
 * Снежинка появляется над верхним краем области — снег всегда заходит на экран сверху;
 * для статичного снегопада без анимации (isStatic) она распределяется по всей площади.
 *
 * @param {number} width
 * @param {number} height
 * @param {import('./particle.js').FallParams} params
 * @param {boolean} isStatic
 *
 * @returns {Snowflake}
 */
export const createSnowflake = (width, height, params, isStatic) => {
	const [minSize, maxSize]   = resolveRange((params.minSize ?? DEFAULT_MIN_SIZE), (params.maxSize ?? DEFAULT_MAX_SIZE));
	const [minSpeed, maxSpeed] = resolveRange((params.minSpeed ?? DEFAULT_MIN_SPEED), (params.maxSpeed ?? DEFAULT_MAX_SPEED));
	const diameter             = getRandom(minSize, maxSize);
	const sizeRatio            = (0 === (maxSize - minSize) ? 1 : ((diameter - minSize) / (maxSize - minSize)));
	const palette              = resolveColorPalette(params.color, DEFAULT_COLOR);

	return {
		x:             getRandom(0, width),
		// Над краем снежинки распределены так же равномерно, как по экрану, — плотность снега сразу выходит на рабочую
		y:             (isStatic ? getRandom(0, height) : getRandom(-height, -(diameter / 2))),
		radius:        (diameter / 2),
		speed:         getRandom(minSpeed, maxSpeed),
		// Мелкая снежинка «дальше» — прозрачнее, крупная непрозрачна
		opacity:       (MIN_OPACITY + ((1 - MIN_OPACITY) * sizeRatio)),
		swayAmplitude: getRandom(MIN_SWAY_AMPLITUDE, MAX_SWAY_AMPLITUDE),
		swayFrequency: getRandom(MIN_SWAY_FREQUENCY, MAX_SWAY_FREQUENCY),
		swayPhase:     getRandom(0, (2 * Math.PI)),
		colorIndex:    pickColorIndex(palette),
	};
};

/**
 * Сместить снежинку на один кадр: падение, раскачивание, снос ветром, заворот за края экрана и оседание на покрове.
 * То же, что moveFallingParticle, с документацией снегопада.
 *
 * @type {typeof moveFallingParticle}
 */
export const moveSnowflake = moveFallingParticle;
