import {createFall} from './createFall.js';
import {LEAF_DEFAULTS, LEAF_SHAPE_TRACERS} from './leaf.js';
import {createShapeFallKind} from './shape.js';

/** Площадь экрана, приходящаяся на один лист, px²: листопад гораздо реже снегопада. */
const LEAF_AREA = 30000;

/** Минимальное количество листьев при автоматическом расчёте. */
const MIN_LEAVES_COUNT = 10;

/** Максимальное количество листьев при автоматическом расчёте. */
const MAX_LEAVES_COUNT = 80;

/**
 * Плотность листопада при автоматическом расчёте количества листьев.
 *
 * @type {import('./particle.js').FallDensity}
 */
const LEAF_DENSITY = {
	particleArea: LEAF_AREA,
	minCount:     MIN_LEAVES_COUNT,
	maxCount:     MAX_LEAVES_COUNT,
};

/** @typedef {import('./leaf.js').LeafParams} LeafParams */

/**
 * Контроллер листопада: слой осадков, чей update() принимает и параметры листьев — например, силуэты.
 *
 * @typedef {Omit<import('./createFall.js').Fall, 'update'> & {update: (params: LeafParams) => void}} LeavesFall
 */

/**
 * Вид осадков «листья»: осенние листья осенней палитры — округлые, кленовые, дубовые и берёзовые, при settle ложатся ковром.
 * Собран на ядре «падения силуэтов»; движение — значения по умолчанию ядра, они и есть нынешние листовые.
 *
 * @type {import('./createFall.js').FallKind<import('./leaf.js').Leaf>}
 */
export const leavesFallKind = createShapeFallKind({
	id:       'leaves',
	defaults: LEAF_DEFAULTS,
	density:  LEAF_DENSITY,
	shapes:   LEAF_SHAPE_TRACERS,
});

export {getLeafShapePath, LEAF_COLORS, LEAF_SHAPES} from './leaf.js';

/**
 * Создать контроллер листопада: осенние листья на canvas-слое поверх всей страницы.
 * Листья всегда начинаются сверху и плавно заполняют экран: падают, раскачиваются, крутятся и переворачиваются.
 * По умолчанию падают все четыре силуэта поровну — округлый, клён, дуб и берёза; набор силуэтов задаёт параметр shapes.
 * С параметром settle листья ложатся внизу экрана ковром - он растёт от посадок «горками» и тает, как снежный покров.
 * Не зависит от фреймворка: годится для любого приложения.
 * На сервере (без document) start() ничего не делает — безопасно для SSR.
 *
 * @example
 * import {createLeavesFall, LEAF_COLORS} from 'seasons-fall/leaves-fall';
 *
 * const leaves = createLeavesFall({wind: -20, settle: true, color: [...LEAF_COLORS, '#6b8e21']});
 * leaves.start();     // листья падают, пока их не остановят; внизу копится ковёр
 * leaves.finish();    // мягкая остановка: новые листья не появляются, оставшиеся долетают, ковёр тает
 * leaves.stop();      // снять слой сразу
 *
 * @example
 * // Только клён, покрупнее
 * createLeavesFall({shapes: ['maple'], minSize: 24, maxSize: 48}).start();
 *
 * @param {LeafParams} [params]
 * @param {import('./createFall.js').FallOptions} [options]
 *
 * @returns {LeavesFall}
 */
export const createLeavesFall = (params = {}, options = {}) => {
	return createFall(leavesFallKind, params, options);
};
