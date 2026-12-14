import {createFall} from './createFall.js';
import {SAKURA_DEFAULTS, SAKURA_SHAPE_TRACERS} from './sakura.js';
import {createShapeFallKind} from './shape.js';

/** Площадь экрана, приходящаяся на один лепесток, px²: лепесток мельче листа, поэтому его больше. */
const SAKURA_AREA = 22000;

/** Минимальное количество лепестков при автоматическом расчёте. */
const MIN_SAKURA_COUNT = 15;

/** Максимальное количество лепестков при автоматическом расчёте. */
const MAX_SAKURA_COUNT = 100;

/**
 * Плотность сакуры при автоматическом расчёте количества лепестков.
 *
 * @type {import('./particle.js').FallDensity}
 */
const SAKURA_DENSITY = {
	particleArea: SAKURA_AREA,
	minCount:     MIN_SAKURA_COUNT,
	maxCount:     MAX_SAKURA_COUNT,
};

/**
 * Движение лепестка: он тоньше листа - шире «парит» и чаще переворачивается.
 *
 * @type {import('./shape.js').ShapeMotion}
 */
const SAKURA_MOTION = {
	swayAmplitude: [30, 80],
	swayFrequency: [0.5, 1.3],
	rotationSpeed: [0.4, 2.2],
	flipFrequency: [1.2, 3.2],
	minOpacity:    0.75,
};

/**
 * Интерфейс параметров сакуры: общие параметры осадков (см. FallParams) плюс силуэты лепестков.
 *
 * @typedef {import('./particle.js').FallParams & {shapes?: import('./sakura.js').SakuraShapeId[]}} SakuraParams
 */

/**
 * Контроллер сакуры: слой осадков, чей update() принимает и параметры лепестков - например, силуэты.
 *
 * @typedef {Omit<import('./createFall.js').Fall, 'update'> & {update: (params: SakuraParams) => void}} SakuraFall
 */

/**
 * Вид осадков «сакура»: лепестки сакуры розовой палитры - восемь силуэтов, при settle ложатся ковром.
 * Собран на ядре «падения силуэтов», как листопад; ковёр общий - у ковра нет видовой специфики, кроме реестра контуров.
 *
 * @type {import('./createFall.js').FallKind<import('./sakura.js').Sakura>}
 */
export const sakuraFallKind = createShapeFallKind({
	id:       'sakura',
	defaults: SAKURA_DEFAULTS,
	density:  SAKURA_DENSITY,
	shapes:   SAKURA_SHAPE_TRACERS,
	motion:   SAKURA_MOTION,
});

export {getSakuraShapePath, SAKURA_COLORS, SAKURA_SHAPES} from './sakura.js';

/**
 * Создать контроллер сакуры: лепестки сакуры на canvas-слое поверх всей страницы.
 * Лепестки всегда начинаются сверху и плавно заполняют экран: падают, раскачиваются, крутятся и трепещут -
 * переворачиваются, показывая то одну, то другую сторону.
 * По умолчанию летят все восемь силуэтов поровну; набор силуэтов задаёт параметр shapes.
 * С параметром settle лепестки ложатся внизу экрана ковром - он растёт от посадок «горками» и тает, как снежный покров.
 * Не зависит от фреймворка: годится для любого приложения.
 * На сервере (без document) start() ничего не делает - безопасно для SSR.
 *
 * @example
 * import {createSakuraFall, SAKURA_COLORS} from 'seasons-fall/sakura-fall';
 *
 * const sakura = createSakuraFall({wind: 40, settle: true});
 * sakura.start();     // лепестки падают, пока их не остановят; внизу копится ковёр
 * sakura.finish();    // мягкая остановка: новые лепестки не появляются, оставшиеся долетают, ковёр тает
 * sakura.stop();      // снять слой сразу
 *
 * @example
 * // Только широкие лепестки покрупнее
 * createSakuraFall({shapes: ['petal-3'], minSize: 16, maxSize: 32}).start();
 *
 * @param {SakuraParams} [params]
 * @param {import('./createFall.js').FallOptions} [options]
 *
 * @returns {SakuraFall}
 */
export const createSakuraFall = (params = {}, options = {}) => {
	return createFall(sakuraFallKind, params, options);
};
