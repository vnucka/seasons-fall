/**
 * Параметры снега по умолчанию: вид осадков «снег» подставляет их, пока не заданы свои.
 *
 * @type {import('./particle.js').KindDefaults}
 */
export const SNOW_DEFAULTS: import("./particle.js").KindDefaults;
export function createSnowflake(width: number, height: number, params: import("./particle.js").FallParams, isStatic: boolean): Snowflake;
/**
 * Сместить снежинку на один кадр: падение, раскачивание, снос ветром, заворот за края экрана и оседание на покрове.
 * То же, что moveFallingParticle, с документацией снегопада.
 *
 * @type {typeof moveFallingParticle}
 */
export const moveSnowflake: typeof moveFallingParticle;
/**
 * Интерфейс снежинки.
 */
export type Snowflake = import("./particle.js").Particle;
import { moveFallingParticle } from './particle.js';
