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
export const sakuraFallKind: import("./createFall.js").FallKind<import("./sakura.js").Sakura>;
export function createSakuraFall(params?: SakuraParams, options?: import("./createFall.js").FallOptions): SakuraFall;
/**
 * Интерфейс параметров сакуры: общие параметры осадков (см. FallParams) плюс силуэты лепестков.
 */
export type SakuraParams = import("./particle.js").FallParams & {
    shapes?: import("./sakura.js").SakuraShapeId[];
};
/**
 * Контроллер сакуры: слой осадков, чей update() принимает и параметры лепестков - например, силуэты.
 */
export type SakuraFall = Omit<import("./createFall.js").Fall, "update"> & {
    update: (params: SakuraParams) => void;
};
export { getSakuraShapePath, SAKURA_COLORS, SAKURA_SHAPES } from "./sakura.js";
