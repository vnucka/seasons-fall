/** Осенняя палитра листьев по умолчанию: от золотого до багряного. */
export const LEAF_COLORS: string[];
/**
 * Идентификатор силуэта листа: `oval` — округлый лист, `maple` — клён, `oak` — дуб с округлыми лопастями,
 * `birch` — вытянутый лист с зубчатым краем (берёза, лещина).
 *
 * @typedef {'oval'|'maple'|'oak'|'birch'} LeafShapeId
 */
/**
 * Силуэты листьев по умолчанию: все четыре попадаются одинаково часто.
 *
 * @type {LeafShapeId[]}
 */
export const LEAF_SHAPES: LeafShapeId[];
/**
 * Параметры листьев по умолчанию: вид осадков «листья» подставляет их, пока не заданы свои.
 *
 * @type {import('./particle.js').KindDefaults}
 */
export const LEAF_DEFAULTS: import("./particle.js").KindDefaults;
/**
 * Силуэты листьев по идентификатору. Округлый и берёзовый рисуются в свою длину (масштаб 1).
 * Округлый стоит первым — он рисуется, когда идентификатор незнаком реестру.
 *
 * @type {Map<LeafShapeId, import('./shape.js').ShapeTracer>}
 */
export const LEAF_SHAPE_TRACERS: Map<LeafShapeId, import("./shape.js").ShapeTracer>;
/**
 * Создать лист со случайными параметрами: размер, скорость, палитра и силуэт — из диапазонов и набора параметров.
 * Лист появляется над верхним краем области — листья всегда заходят на экран сверху;
 * для статичного листопада без анимации (isStatic) он распределяется по всей площади.
 *
 * @example
 * // Только кленовые листья длиной 40 px
 * createLeaf(1920, 1080, {shapes: ['maple'], minSize: 40, maxSize: 40}, false);
 *
 * @type {(width: number, height: number, params: LeafParams, isStatic: boolean) => Leaf}
 */
export const createLeaf: (width: number, height: number, params: LeafParams, isStatic: boolean) => Leaf;
/**
 * Сместить лист на один кадр: падение, раскачивание, снос ветром, вращение и переворот, заворот за края экрана,
 * оседание на ковре.
 *
 * @type {(leaf: Leaf, deltaSeconds: number, wind: number, width: number, height: number, isSpawning?: boolean, surface?: import('./particle.js').FallSurface<Leaf>|null) => boolean}
 */
export const moveLeaf: (leaf: Leaf, deltaSeconds: number, wind: number, width: number, height: number, isSpawning?: boolean, surface?: import("./particle.js").FallSurface<Leaf> | null) => boolean;
export function drawLeaf(context: CanvasRenderingContext2D, leaf: LeafShape, color: string, opacity?: number): void;
export function getLeafShapePath(shape: LeafShapeId): string;
/**
 * Идентификатор силуэта листа: `oval` — округлый лист, `maple` — клён, `oak` — дуб с округлыми лопастями,
 * `birch` — вытянутый лист с зубчатым краем (берёза, лещина).
 */
export type LeafShapeId = "oval" | "maple" | "oak" | "birch";
/**
 * Интерфейс параметров листопада: общие параметры осадков (см. FallParams) плюс силуэты листьев.
 */
export type LeafParams = import("./particle.js").FallParams & {
    shapes?: LeafShapeId[];
};
/**
 * Интерфейс листа: всё, что нужно слою от частицы (см. Particle), плюс вращение и переворот самого листа.
 * Идентификатор силуэта - листовой: ядро параметризовано им, поэтому форма листа не «растекается» до string.
 */
export type Leaf = import("./shape.js").Shape<LeafShapeId>;
/**
 * Интерфейс рисуемого листа — то, что нужно для отрисовки: подходит и падающему листу, и осевшему.
 */
export type LeafShape = import("./shape.js").DrawableShape<LeafShapeId>;
export type LeafPathSink = import("./shape.js").ShapePathSink;
export type LeafShapeTracer = import("./shape.js").ShapeTracer;
export type LeafOutlineSegment = import("./shape.js").ShapeOutlineSegment;
/**
 * Правая половина контура листа без округлого: кубические кривые Безье от кончика (0, −0.5) вниз
 * до верха черешка (STEM_HALF_WIDTH, y). Левая половина зеркальна.
 * Контуры перерисованы по референсам: опорные точки сняты с них и заново соединены кривыми.
 */
export type LeafHalfOutline = import("./shape.js").ShapeOutlineSegment[];
