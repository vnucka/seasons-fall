export {createFall} from './createFall.js';
export {createSnowFall, snowFallKind} from './snowFall.js';
export {createLeavesFall, leavesFallKind, getLeafShapePath, LEAF_COLORS, LEAF_SHAPES} from './leavesFall.js';
export {createFluffFall, fluffFallKind, createFluffSprites, FLUFF_DEFAULTS, FLUFF_SHAPES, getFluffShape} from './fluffFall.js';
export {createSakuraFall, sakuraFallKind, getSakuraShapePath, SAKURA_COLORS, SAKURA_SHAPES} from './sakuraFall.js';
export {createSpriteAtlas, createSpriteCarpet, createSpriteFallKind, resolveSpriteSize} from './sprite.js';
export {createShapeCarpet, createShapeFallKind, getShapePath} from './shape.js';
export {createSnowSurface} from './snowSurface.js';
export {createLeafCarpet} from './leafCarpet.js';
export {createTimedFall} from './createTimedFall.js';
export {createRandomWind} from './wind.js';
export {MAX_COUNT, resolveOpacity, skipUndefinedParams} from './particle.js';

/*
 * Типы для потребителей на TypeScript: JSDoc-типы модулей попадают в d.ts, здесь они переэкспортируются из корня пакета.
 */

/** @typedef {import('./createFall.js').Fall} Fall */
/** @typedef {import('./createFall.js').FallOptions} FallOptions */
/** @template T @typedef {import('./createFall.js').FallKind<T>} FallKind */
/** @typedef {import('./createTimedFall.js').TimedFall} TimedFall */
/** @typedef {import('./createTimedFall.js').TimedFallOptions} TimedFallOptions */
/** @typedef {import('./createTimedFall.js').TimedFallSource} TimedFallSource */
/** @typedef {import('./particle.js').Particle} Particle */
/** @typedef {import('./particle.js').FallParams} FallParams */
/** @typedef {import('./particle.js').KindDefaults} KindDefaults */
/** @typedef {import('./particle.js').FallDensity} FallDensity */
/** @template T @typedef {import('./particle.js').FallSurface<T>} FallSurface */
/** @typedef {import('./particle.js').SettleOnParams} SettleOnParams */
/** @template T @typedef {import('./particle.js').Platform<T>} Platform */
/** @typedef {import('./particle.js').ShakeOffParticle} ShakeOffParticle */
/** @template T @typedef {import('./particle.js').Debris<T>} Debris */
/** @template T @typedef {import('./platforms.js').PlatformTracker<T>} PlatformTracker */
/** @typedef {import('./wind.js').WindRange} WindRange */
/** @typedef {import('./wind.js').RandomWind} RandomWind */
/** @typedef {import('./wind.js').RandomWindOptions} RandomWindOptions */
/** @typedef {import('./exclusion.js').ExclusionRect} ExclusionRect */
/** @typedef {import('./exclusion.js').ExclusionTracker} ExclusionTracker */
/** @typedef {import('./snowflake.js').Snowflake} Snowflake */
/** @typedef {import('./leaf.js').Leaf} Leaf */
/** @typedef {import('./leaf.js').LeafShapeId} LeafShapeId */
/** @typedef {import('./leaf.js').LeafParams} LeafParams */
/** @typedef {import('./leavesFall.js').LeavesFall} LeavesFall */
/** @typedef {import('./sprite.js').SpriteParticle} SpriteParticle */
/** @typedef {import('./sprite.js').SpriteSource} SpriteSource */
/** @typedef {import('./sprite.js').SpriteFactory} SpriteFactory */
/** @typedef {import('./sprite.js').SpriteMotion} SpriteMotion */
/** @typedef {import('./sprite.js').SpriteAtlas} SpriteAtlas */
/** @typedef {import('./sprite.js').SpriteFallKindOptions} SpriteFallKindOptions */
/** @typedef {import('./sprite.js').SettledSprite} SettledSprite */
/** @typedef {import('./fluff.js').FluffShapeId} FluffShapeId */
/** @typedef {import('./fluff.js').FluffShape} FluffShape */
/** @typedef {import('./shape.js').Shape} Shape */
/** @typedef {import('./shape.js').ShapeId} ShapeId */
/** @typedef {import('./shape.js').ShapeParams} ShapeParams */
/** @typedef {import('./shape.js').ShapeTracer} ShapeTracer */
/** @typedef {import('./shape.js').ShapeMotion} ShapeMotion */
/** @typedef {import('./shape.js').ShapeCarpet} ShapeCarpet */
/** @typedef {import('./shape.js').SettledShape} SettledShape */
/** @typedef {import('./sakura.js').Sakura} Sakura */
/** @typedef {import('./sakura.js').SakuraShapeId} SakuraShapeId */
/** @typedef {import('./sakuraFall.js').SakuraParams} SakuraParams */
/** @typedef {import('./sakuraFall.js').SakuraFall} SakuraFall */
/** @typedef {import('./snowSurface.js').SettleParams} SettleParams */
/** @typedef {import('./snowSurface.js').SnowSurface} SnowSurface */
/** @typedef {import('./leafCarpet.js').LeafCarpet} LeafCarpet */
