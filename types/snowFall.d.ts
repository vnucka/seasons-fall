/**
 * Вид осадков «снег»: белые круглые снежинки, при settle оседают внизу «барханами».
 *
 * @type {import('./createFall.js').FallKind<import('./snowflake.js').Snowflake>}
 */
export const snowFallKind: import("./createFall.js").FallKind<import("./snowflake.js").Snowflake>;
export { createSnowSurface };
export function createSnowFall(params?: import("./particle.js").FallParams, options?: import("./createFall.js").FallOptions): import("./createFall.js").Fall;
import { createSnowSurface } from './snowSurface.js';
