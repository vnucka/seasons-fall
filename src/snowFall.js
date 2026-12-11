import {createFall} from './createFall.js';
import {createSnowflake, moveSnowflake, SNOW_DEFAULTS} from './snowflake.js';
import {createSnowSurface} from './snowSurface.js';

/** Площадь экрана, приходящаяся на одну снежинку, px². */
const FLAKE_AREA = 9000;

/** Минимальное количество снежинок при автоматическом расчёте. */
const MIN_FLAKES_COUNT = 30;

/** Максимальное количество снежинок при автоматическом расчёте. */
const MAX_FLAKES_COUNT = 250;

/**
 * Плотность снегопада при автоматическом расчёте количества снежинок.
 *
 * @type {import('./particle.js').FallDensity}
 */
const SNOW_DENSITY = {
	particleArea: FLAKE_AREA,
	minCount:     MIN_FLAKES_COUNT,
	maxCount:     MAX_FLAKES_COUNT,
};

/**
 * Вид осадков «снег»: белые круглые снежинки, при settle оседают внизу «барханами».
 *
 * @type {import('./createFall.js').FallKind<import('./snowflake.js').Snowflake>}
 */
export const snowFallKind = {
	id:       'snow',
	defaults: SNOW_DEFAULTS,
	density:  SNOW_DENSITY,

	/**
	 * Нарисовать все снежинки кругами их цветов; прозрачность каждой умножается на прозрачность слоя.
	 *
	 * @param {CanvasRenderingContext2D} context
	 * @param {import('./snowflake.js').Snowflake[]} flakes
	 * @param {string[]} palette
	 * @param {number} [_pixelRatio] Не используется: снег рисуется в CSS-пикселях.
	 * @param {number} [opacity] Прозрачность слоя (параметр opacity), множитель прозрачности снежинки.
	 */
	renderParticles: (context, flakes, palette, _pixelRatio = 1, opacity = 1) => {
		for (const flake of flakes) {
			context.globalAlpha = (flake.opacity * opacity);
			context.fillStyle   = palette[flake.colorIndex % palette.length];
			context.beginPath();
			context.arc(flake.x, flake.y, flake.radius, 0, (2 * Math.PI));
			context.fill();
		}
	},

	createParticle: createSnowflake,
	moveParticle:   moveSnowflake,

	/**
	 * Снежный покров «барханами»: слой передаёт ему снежинку (её радиус) и палитру (цвет снега — первый в ней).
	 *
	 * @param {number} width
	 * @param {import('./snowSurface.js').SettleParams} settleParams
	 *
	 * @returns {import('./particle.js').FallSurface<import('./snowflake.js').Snowflake>}
	 */
	createSurface: (width, settleParams) => {
		const surface = createSnowSurface(width, settleParams);

		return {
			...surface,
			deposit: (x, flake) => surface.deposit(x, flake.radius),
			render:  (context, layerWidth, layerHeight, palette) => surface.render(context, layerWidth, layerHeight, palette[0]),
		};
	},
};

export {createSnowSurface};

/**
 * Создать контроллер снегопада: белые снежинки на canvas-слое поверх всей страницы.
 * Снег всегда начинается сверху и плавно заполняет экран, без резкого появления снежинок.
 * С параметром settle снег оседает внизу экрана «барханами» — снежный покров растёт от посадок и тает со временем.
 * Не зависит от фреймворка: годится для любого приложения.
 * На сервере (без document) start() ничего не делает — безопасно для SSR.
 *
 * @example
 * import {createSnowFall, createTimedFall} from 'seasons-fall/snow-fall';
 *
 * const snow = createSnowFall({count: 150, wind: 10, settle: true});
 * snow.start();                        // снег идёт, пока его не остановят; внизу растут «барханы»
 * snow.update({speedMultiplier: 0.5}); // снег падает вдвое медленнее (по умолчанию 1)
 * snow.finish();                       // мягкая остановка: новые снежинки не появляются, оставшиеся улетают, покров тает
 * snow.stop();                         // снять слой сразу
 *
 * @param {import('./particle.js').FallParams} [params]
 * @param {import('./createFall.js').FallOptions} [options]
 *
 * @returns {import('./createFall.js').Fall}
 */
export const createSnowFall = (params = {}, options = {}) => {
	return createFall(snowFallKind, params, options);
};
