import {LEAF_SHAPE_TRACERS} from './leaf.js';
import {createShapeCarpet} from './shape.js';

/**
 * Интерфейс осевшего листа: лежит в ковре, тонет вместе с ним и исчезает под землёй.
 *
 * @typedef {import('./shape.js').SettledShape<import('./leaf.js').LeafShapeId>} SettledLeaf
 */

/**
 * Интерфейс ковра из листьев — та же форма, что у снежного покрова, поэтому слой работает с ним одинаково.
 *
 * @typedef {import('./shape.js').ShapeCarpet<import('./leaf.js').LeafShapeId>} LeafCarpet
 */

/**
 * Создать ковёр из листьев вдоль нижнего края экрана: долетевшие листья ложатся на него и копятся,
 * а ковёр тает, поэтому не закрывает контент. Рельеф - как у снежного покрова: где листья падают чаще,
 * вырастают «горки», а промежутки тают; осевшие тонут вместе с ковром, полная колонка уплотняется.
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
export const createLeafCarpet = (width, params = {}) => createShapeCarpet(width, params, LEAF_SHAPE_TRACERS);
