import {createFall} from './createFall.js';
import {createFluffSprites, FLUFF_DEFAULTS, FLUFF_SHAPES, getFluffShape} from './fluff.js';
import {createSpriteFallKind} from './sprite.js';

/** Площадь экрана, приходящаяся на одну пушинку, px²: пух крупнее снежинок, но реже снегопада. */
const FLUFF_AREA = 20000;

/** Минимальное количество пушинок при автоматическом расчёте. */
const MIN_FLUFF_COUNT = 20;

/** Максимальное количество пушинок при автоматическом расчёте. */
const MAX_FLUFF_COUNT = 140;

/**
 * Плотность пуха при автоматическом расчёте количества пушинок.
 *
 * @type {import('./particle.js').FallDensity}
 */
const FLUFF_DENSITY = {
	particleArea: FLUFF_AREA,
	minCount:     MIN_FLUFF_COUNT,
	maxCount:     MAX_FLUFF_COUNT,
};

/**
 * Движение пушинки: она легче снежинки — падает медленно и «парит», а хохолок медленно вращается в плоскости экрана.
 *
 * @type {import('./sprite.js').SpriteMotion}
 */
const FLUFF_MOTION = {
	swayAmplitude: [6, 22],
	swayFrequency: [0.6, 1.6],
	rotationSpeed: [0, 1.2],
	minOpacity:    0.6,
};

/**
 * Вид осадков «пух»: тополиный пух — кисточки от семени и растрёпы — на ядре снега: частицы рождаются и движутся как снежинки,
 * а рисуются спрайтами-пушинками. При settle оседает внизу ковром, как листья: пушинки ложатся на землю своими картинками.
 *
 * @type {import('./createFall.js').FallKind<import('./sprite.js').SpriteParticle>}
 */
export const fluffFallKind = createSpriteFallKind({
	id:       'fluff',
	defaults: FLUFF_DEFAULTS,
	density:  FLUFF_DENSITY,
	sprites:  createFluffSprites,
	motion:   FLUFF_MOTION,
	// Оседает ковром из пушинок, как листья; снежные «барханы» первыми цветом палитры читались бы как снег
	surface:  'carpet',
});

export {createFluffSprites, FLUFF_DEFAULTS, FLUFF_SHAPES, getFluffShape};

/**
 * Создать контроллер пуха: тополиные пушинки на canvas-слое поверх всей страницы.
 * Пух всегда начинается сверху и плавно заполняет экран: медленно падает, раскачивается, кружится и его сносит ветром.
 * По умолчанию летят обе формы поровну — кисточка от семени и растрёпа.
 * С параметром settle пух оседает внизу экрана ковром, как листья: пушинки ложатся на землю и медленно тают вместе с ковром.
 * Не зависит от фреймворка: годится для любого приложения.
 * На сервере (без document) start() ничего не делает — безопасен для SSR.
 *
 * @example
 * import {createFluffFall} from 'seasons-fall/fluff-fall';
 *
 * const fluff = createFluffFall({wind: 30, settle: true});
 * fluff.start();      // пух летит, пока его не остановят; внизу растёт ковёр из пушинок
 * fluff.finish();     // мягкая остановка: новые пушинки не появляются, оставшиеся улетают, ковёр тает
 * fluff.stop();       // снять слой сразу
 *
 * @param {import('./particle.js').FallParams} [params]
 * @param {import('./createFall.js').FallOptions} [options]
 *
 * @returns {import('./createFall.js').Fall}
 */
export const createFluffFall = (params = {}, options = {}) => {
	return createFall(fluffFallKind, params, options);
};
