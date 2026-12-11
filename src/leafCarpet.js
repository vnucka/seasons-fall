import {drawLeaf} from './leaf.js';
import {getRandom, resolveOpacity} from './particle.js';
import {createSnowSurface} from './snowSurface.js';

/** Максимальная толщина ковра по умолчанию, px. */
const DEFAULT_MAX_HEIGHT = 24;

/** Скорость таяния ковра по умолчанию, px/с: ковёр медленно оседает, пока листья падают, и не копится бесконечно. */
const DEFAULT_MELT_RATE = 0.04;

/** Какой «радиус» покрова оставляет лист: наращивает ковёр в своей колонке примерно на 2 px. */
const LEAF_DEPOSIT_SIZE = 1.4;

/** На сколько пикселей должен опуститься ковёр под листом, чтобы лист полностью исчез. */
const FADE_HEIGHT = 2;

/** Насколько лист утоплен в ковёр, в долях длины: лежит на поверхности, чуть в неё уходя. */
const GROUND_SINK = 0.15;

/** Разброс угла лежащего листа вокруг горизонтали, rad. */
const MAX_GROUND_TILT = 0.5;

/** Сколько осевших листьев помним: лишние уходят первыми — они в самом низу ковра и не видны. */
const MAX_SETTLED_LEAVES = 600;

/**
 * Интерфейс осевшего листа: лежит в ковре и исчезает вместе с ним.
 *
 * @typedef {Object} SettledLeaf
 * @property {number} x Позиция по горизонтали, px.
 * @property {number} y Позиция по вертикали, px: пересчитывается при отрисовке под текущую высоту слоя.
 * @property {number} top Толщина ковра в колонке листа в момент, когда он лёг: на этой высоте лист и лежит.
 * @property {number} size Длина листа, px.
 * @property {import('./leaf.js').LeafShapeId} shape Силуэт листа.
 * @property {number} rotation Угол поворота листа, rad.
 * @property {number} flip Видимая ширина листа и сторона к зрителю (см. drawLeaf).
 * @property {number} colorIndex Индекс цвета листа в палитре.
 * @property {number} baseOpacity Прозрачность листа, с которой он лёг.
 * @property {number} opacity Текущая прозрачность: baseOpacity, умноженная на таяние ковра.
 */

/**
 * Интерфейс ковра из листьев — та же форма, что у снежного покрова, поэтому слой работает с ним одинаково.
 *
 * @typedef {import('./particle.js').FallSurface<import('./leaf.js').Leaf>} LeafCarpet
 */

/**
 * Дополнить настройки оседания настройками ковра по умолчанию.
 *
 * @param {import('./snowSurface.js').SettleParams} params
 *
 * @returns {import('./snowSurface.js').SettleParams}
 */
const resolveCarpetParams = (params) => {
	return {
		maxHeight: (params.maxHeight ?? DEFAULT_MAX_HEIGHT),
		meltRate:  (params.meltRate ?? DEFAULT_MELT_RATE),
	};
};

/**
 * Создать ковёр из листьев вдоль нижнего края экрана: долетевшие листья ложатся на него и копятся,
 * а ковёр медленно тает, поэтому не закрывает контент.
 * Толщину ковра считает тот же рельеф, что и у снежного покрова, — листья скапливаются «сугробками».
 *
 * @example
 * const carpet = createLeafCarpet(window.innerWidth, {maxHeight: 20});
 * carpet.deposit(200, leaf);  // лист осел в колонке 200
 * carpet.melt(1 / 60, false); // прошёл кадр
 *
 * @param {number} width Ширина ковра, px.
 * @param {import('./snowSurface.js').SettleParams} [params]
 *
 * @returns {LeafCarpet}
 */
export const createLeafCarpet = (width, params = {}) => {
	/** Рельеф ковра: толщина по колонкам, таяние, пересчёт при изменении ширины. */
	const cover = createSnowSurface(width, resolveCarpetParams(params));

	/** Цвет ковра; null — каждый лист своим цветом палитры. */
	let color = (undefined === params.color ? null : params.color);

	/** Прозрачность ковра. */
	let opacity = resolveOpacity(params.opacity);

	/**
	 * Осевшие листья.
	 *
	 * @type {SettledLeaf[]}
	 */
	let leaves = [];

	/**
	 * Лист осел в колонке x: нарастить ковёр и запомнить лист лежащим на его поверхности.
	 *
	 * @param {number} x
	 * @param {import('./leaf.js').Leaf} leaf
	 */
	const deposit = (x, leaf) => {
		cover.deposit(x, LEAF_DEPOSIT_SIZE);

		leaves.push({
			x,
			y:           0,
			top:         cover.getHeight(x),
			size:        leaf.size,
			shape:       leaf.shape,
			rotation:    ((Math.PI / 2) + getRandom(-MAX_GROUND_TILT, MAX_GROUND_TILT)),
			flip:        ((0.5 > Math.random() ? 1 : -1) * getRandom(0.6, 1)),
			colorIndex:  leaf.colorIndex,
			baseOpacity: leaf.opacity,
			opacity:     leaf.opacity,
		});

		if (MAX_SETTLED_LEAVES < leaves.length) {
			leaves = leaves.slice((leaves.length - MAX_SETTLED_LEAVES));
		}
	};

	/**
	 * Заменить настройки оседания.
	 *
	 * @param {import('./snowSurface.js').SettleParams} newParams
	 */
	const update = (newParams) => {
		cover.update(resolveCarpetParams(newParams));

		color   = (undefined === newParams.color ? null : newParams.color);
		opacity = resolveOpacity(newParams.opacity);
	};

	/**
	 * Растаять за прошедшее время; лист исчезает, когда ковёр под ним опустился на FADE_HEIGHT.
	 *
	 * @param {number} deltaSeconds
	 * @param {boolean} isFinishing
	 */
	const melt = (deltaSeconds, isFinishing) => {
		cover.melt(deltaSeconds, isFinishing);

		if (cover.isEmpty()) {
			leaves = [];

			return;
		}

		if (leaves.some((leaf) => cover.getHeight(leaf.x) <= (leaf.top - FADE_HEIGHT))) {
			leaves = leaves.filter((leaf) => cover.getHeight(leaf.x) > (leaf.top - FADE_HEIGHT));
		}
	};

	/**
	 * Нарисовать лежащие листья: каждый тает, когда ковёр опускается под ним. Листья за правым краем слоя не видны — пропускаем.
	 *
	 * @param {CanvasRenderingContext2D} context
	 * @param {number} layerWidth Ширина слоя, px.
	 * @param {number} height
	 * @param {string[]} palette
	 */
	const render = (context, layerWidth, height, palette) => {
		for (const leaf of leaves) {
			if (leaf.x >= layerWidth) {
				continue;
			}

			const coverHeight = cover.getHeight(leaf.x);
			const fade        = Math.min(1, Math.max(0, ((coverHeight - (leaf.top - FADE_HEIGHT)) / FADE_HEIGHT)));

			leaf.y       = (height - leaf.top - (leaf.size * GROUND_SINK));
			leaf.opacity = (leaf.baseOpacity * fade);
			drawLeaf(context, leaf, (null === color ? palette[leaf.colorIndex % palette.length] : color), opacity);
		}
	};

	/**
	 * Подогнать ковёр под новую ширину: листья за правым краем больше не видны — убираем.
	 *
	 * @param {number} newWidth
	 */
	const resize = (newWidth) => {
		cover.resize(newWidth);
		leaves = leaves.filter((leaf) => leaf.x < newWidth);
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
