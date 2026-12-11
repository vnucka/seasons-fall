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
export function createLeaf(width: number, height: number, params: LeafParams, isStatic: boolean): Leaf;
export function moveLeaf(leaf: Leaf, deltaSeconds: number, wind: number, width: number, height: number, isSpawning?: boolean, surface?: import("./particle.js").FallSurface<Leaf> | null): boolean;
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
 */
export type Leaf = {
    /**
     * Позиция по горизонтали, px.
     */
    x: number;
    /**
     * Позиция по вертикали, px.
     */
    y: number;
    /**
     * Половина длины листа, px: по нему считаются края экрана и оседание.
     */
    radius: number;
    /**
     * Длина листа, px.
     */
    size: number;
    /**
     * Скорость падения, px/с.
     */
    speed: number;
    /**
     * Амплитуда раскачивания, px.
     */
    swayAmplitude: number;
    /**
     * Угловая частота раскачивания, rad/с.
     */
    swayFrequency: number;
    /**
     * Фаза раскачивания, rad.
     */
    swayPhase: number;
    /**
     * Угол поворота листа в плоскости экрана, rad.
     */
    rotation: number;
    /**
     * Угловая скорость поворота, rad/с.
     */
    rotationSpeed: number;
    /**
     * Фаза переворота листа вокруг продольной оси, rad.
     */
    flipPhase: number;
    /**
     * Угловая скорость переворота, rad/с.
     */
    flipFrequency: number;
    /**
     * Переворот: косинус фазы. Модуль — видимая ширина листа (1 — всей плоскостью, 0 — ребром),
     * знак — какой стороной лист к зрителю.
     */
    flip: number;
    /**
     * Индекс цвета листа в палитре осадков (см. resolveColorPalette).
     */
    colorIndex: number;
    /**
     * Прозрачность: от 0 (невидим) до 1 (непрозрачен).
     */
    opacity: number;
    /**
     * Силуэт листа.
     */
    shape: LeafShapeId;
};
/**
 * Интерфейс рисуемого листа — то, что нужно для отрисовки: подходит и падающему листу, и осевшему.
 */
export type LeafShape = {
    /**
     * Позиция по горизонтали, px.
     */
    x: number;
    /**
     * Позиция по вертикали, px.
     */
    y: number;
    /**
     * Длина листа, px.
     */
    size: number;
    /**
     * Угол поворота листа в плоскости экрана, rad.
     */
    rotation: number;
    /**
     * Видимая ширина листа и сторона к зрителю (см. Leaf.flip).
     */
    flip: number;
    /**
     * Прозрачность: от 0 (невидим) до 1 (непрозрачен).
     */
    opacity: number;
    /**
     * Силуэт листа.
     */
    shape: LeafShapeId;
};
/**
 * Приёмник контура: команды, которыми обводится силуэт. Подходит контекст canvas, подходит и накопитель команд
 * SVG-пути — кнопки листопада рисуются тем же клёном, что падает на экран.
 */
export type LeafPathSink = {
    /**
     * Начать новый путь.
     */
    beginPath: () => void;
    /**
     * Перейти в точку.
     */
    moveTo: (x: number, y: number) => void;
    /**
     * Прямая до точки.
     */
    lineTo: (x: number, y: number) => void;
    /**
     * Кубическая кривая до точки.
     */
    bezierCurveTo: (cx1: number, cy1: number, cx2: number, cy2: number, x: number, y: number) => void;
    /**
     * Замкнуть путь.
     */
    closePath: () => void;
};
/**
 * Силуэт листа: контур в единичных координатах и масштаб, в котором он рисуется.
 */
export type LeafShapeTracer = {
    /**
     * Обводит контур: низ черешка в точке (0, 0.5), кончик вверху (0, −0.5), длина 1.
     */
    trace: (sink: LeafPathSink) => void;
    /**
     * Масштаб силуэта в долях длины листа: лист рисуется длиной size × scale.
     */
    scale: number;
};
/**
 * Отрезок контура: кубическая кривая Безье [cx1, cy1, cx2, cy2, x, y] в единичных координатах.
 */
export type LeafOutlineSegment = [number, number, number, number, number, number];
/**
 * Правая половина контура листа без округлого: кубические кривые Безье от кончика (0, −0.5) вниз
 * до верха черешка (STEM_HALF_WIDTH, y). Левая половина зеркальна.
 * Контуры перерисованы по референсам: опорные точки сняты с них и заново соединены кривыми.
 */
export type LeafHalfOutline = LeafOutlineSegment[];
