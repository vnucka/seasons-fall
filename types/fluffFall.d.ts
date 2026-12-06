/**
 * Вид осадков «пух»: тополиный пух — кисточки от семени и растрёпы — на ядре снега: частицы рождаются и движутся как снежинки,
 * а рисуются спрайтами-пушинками. При settle оседает внизу ковром, как листья: пушинки ложатся на землю своими картинками.
 *
 * @type {import('./createFall.js').FallKind<import('./sprite.js').SpriteParticle>}
 */
export const fluffFallKind: import("./createFall.js").FallKind<import("./sprite.js").SpriteParticle>;
export function createFluffFall(params?: import("./particle.js").FallParams, options?: import("./createFall.js").FallOptions): import("./createFall.js").Fall;
import { createFluffSprites } from './fluff.js';
import { FLUFF_DEFAULTS } from './fluff.js';
import { FLUFF_SHAPES } from './fluff.js';
import { getFluffShape } from './fluff.js';
export { createFluffSprites, FLUFF_DEFAULTS, FLUFF_SHAPES, getFluffShape };
