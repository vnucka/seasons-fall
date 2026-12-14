/**
 * Розовая палитра лепестков по умолчанию: три цвета заливки из sakura-petals.svg плюс светлый -
 * «воздушная перспектива», палитра из четырёх цветов даёт глубину, как осенняя.
 */
export const SAKURA_COLORS: string[];
/**
 * Идентификатор силуэта лепестка: `petal-1` … `petal-8` - по номерам <symbol> в sakura-petals.svg.
 *
 * @typedef {'petal-1'|'petal-2'|'petal-3'|'petal-4'|'petal-5'|'petal-6'|'petal-7'|'petal-8'} SakuraShapeId
 */
/**
 * Силуэты лепестков по умолчанию: все восемь попадаются одинаково часто.
 *
 * @type {SakuraShapeId[]}
 */
export const SAKURA_SHAPES: SakuraShapeId[];
/**
 * Лепесток сакуры по умолчанию: вид осадков «сакура» подставляет эти значения, пока не заданы свои.
 *
 * @type {import('./particle.js').KindDefaults}
 */
export const SAKURA_DEFAULTS: import("./particle.js").KindDefaults;
/**
 * Силуэты лепестков по идентификатору: восемь контуров из sakura-petals.svg, все рисуются с масштабом PETAL_SCALE.
 * Первый лепесток стоит первым - он рисуется, когда идентификатор незнаком реестру.
 *
 * @type {Map<SakuraShapeId, import('./shape.js').ShapeTracer>}
 */
export const SAKURA_SHAPE_TRACERS: Map<SakuraShapeId, import("./shape.js").ShapeTracer>;
export function getSakuraShapePath(shape: SakuraShapeId): string;
/**
 * Идентификатор силуэта лепестка: `petal-1` … `petal-8` - по номерам <symbol> в sakura-petals.svg.
 */
export type SakuraShapeId = "petal-1" | "petal-2" | "petal-3" | "petal-4" | "petal-5" | "petal-6" | "petal-7" | "petal-8";
/**
 * Интерфейс лепестка: всё, что нужно слою от частицы (см. Particle), плюс вращение и переворот самого лепестка.
 * Идентификатор силуэта - лепестковый: ядро параметризовано им, поэтому форма не «растекается» до string.
 */
export type Sakura = import("./shape.js").Shape<SakuraShapeId>;
/**
 * Контур лепестка: шесть кубических кривых в единичных координатах.
 */
export type PetalOutline = import("./shape.js").ShapeOutlineSegment[];
