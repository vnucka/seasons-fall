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
export const leavesFallKind: import("./createFall.js").FallKind<import("./leaf.js").Leaf>;
export function createLeavesFall(params?: LeafParams, options?: import("./createFall.js").FallOptions): LeavesFall;
export type LeafParams = import("./leaf.js").LeafParams;
/**
 * Контроллер листопада: слой осадков, чей update() принимает и параметры листьев — например, силуэты.
 */
export type LeavesFall = Omit<import("./createFall.js").Fall, "update"> & {
    update: (params: LeafParams) => void;
};
export { getLeafShapePath, LEAF_COLORS, LEAF_SHAPES } from "./leaf.js";
