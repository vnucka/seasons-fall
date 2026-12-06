/**
 * Идентификатор формы пушинки: `tuft` — кисточка, хохолок веером от семечка, как у настоящего тополя;
 * `curl` — растрёпа, взъерошенные волнистые волоски во все стороны.
 *
 * @typedef {'tuft'|'curl'} FluffShapeId
 */
/**
 * Формы пушинок: обе попадаются одинаково часто.
 *
 * @type {FluffShapeId[]}
 */
export const FLUFF_SHAPES: FluffShapeId[];
/**
 * Параметры пуха по умолчанию: вид осадков «пух» подставляет их, пока не заданы свои.
 *
 * @type {import('./particle.js').KindDefaults}
 */
export const FLUFF_DEFAULTS: import("./particle.js").KindDefaults;
export function createFluffSprites(color: string, size: number, pixelRatio?: number): HTMLCanvasElement[];
export function getFluffShape(shape: FluffShapeId, seed?: number): FluffShape;
/**
 * Идентификатор формы пушинки: `tuft` — кисточка, хохолок веером от семечка, как у настоящего тополя;
 * `curl` — растрёпа, взъерошенные волнистые волоски во все стороны.
 */
export type FluffShapeId = "tuft" | "curl";
/**
 * Приёмник контура: команды, которыми обводится фигура волоска. Подходит контекст canvas, подходит и накопитель команд
 * SVG-пути — кнопки пуха рисуются той же кисточкой, что падает на экран.
 */
export type FluffPathSink = {
    /**
     * Начать новый путь.
     */
    beginPath: () => void;
    /**
     * Перейти в точку.
     */
    moveTo: (x: number, y: number) => void;
    /**
     * Квадратичная кривая до точки.
     */
    quadraticCurveTo: (cpx: number, cpy: number, x: number, y: number) => void;
    /**
     * Замкнуть путь.
     */
    closePath: () => void;
    /**
     * Залить путь текущим цветом.
     */
    fill: () => void;
};
/**
 * Кисть, которой обводятся волоски: масштаб и случайность одной пушинки.
 */
export type FluffBrush = {
    /**
     * Диаметр пушинки в координатах приёмника: px на canvas, 1 — для SVG-пути в единичных координатах.
     */
    size: number;
    /**
     * Детерминированный генератор случайных чисел [0, 1): по одному семени получается одна и та же пушинка.
     */
    random: () => number;
    /**
     * Минимальная ширина волоска в координатах приёмника: на canvas не тоньше 0.5 px, иначе волоски
     * исчезают; для SVG-пути — 0.
     */
    minHairWidth: number;
};
/**
 * Мягкое ядро пушинки — сгущение у основания волосков: заливается радиальным градиентом от прозрачности alpha в центре
 * до edgeAlpha на половине радиуса и на нет к краю.
 */
export type FluffCore = {
    /**
     * Смещение центра по горизонтали.
     */
    x: number;
    /**
     * Смещение центра по вертикали.
     */
    y: number;
    /**
     * Радиус.
     */
    radius: number;
    /**
     * Прозрачность в центре.
     */
    alpha: number;
    /**
     * Прозрачность на половине радиуса.
     */
    edgeAlpha: number;
};
/**
 * Семечко пушинки — маленькое вытянутое тёмное зёрнышко.
 */
export type FluffSeed = {
    /**
     * Смещение центра по горизонтали.
     */
    x: number;
    /**
     * Смещение центра по вертикали.
     */
    y: number;
    /**
     * Горизонтальная полуось.
     */
    radiusX: number;
    /**
     * Вертикальная полуось.
     */
    radiusY: number;
};
/**
 * Форма пушинки: как обвести её волоски и где у неё ядро и семечко. Ядро и семечко — в долях радиуса пушинки.
 */
export type FluffShapeTracer = {
    /**
     * Обводит и заливает волоски: пушинка диаметром brush.size
     * с центром в (0, 0), цвет — текущий fillStyle приёмника.
     */
    traceHairs: (sink: FluffPathSink, brush: FluffBrush) => void;
    /**
     * Прозрачность волосков: их много, и в массе они дают мягкий комок.
     */
    hairAlpha: number;
    /**
     * Мягкое ядро.
     */
    core: FluffCore;
    /**
     * Семечко; null — семечка нет.
     */
    seed: FluffSeed | null;
};
/**
 * Описание пушинки в единичных координатах — диаметр 1, центр в (0, 0): хватает viewBox="-0.55 -0.55 1.1 1.1".
 * Годится для собственной кнопки-пушинки или иконки рядом с осадками.
 */
export type FluffShape = {
    /**
     * Идентификатор формы.
     */
    id: FluffShapeId;
    /**
     * SVG-путь волосков — атрибут d элемента <path>; волоски заливаются одним цветом с прозрачностью hairAlpha.
     */
    path: string;
    /**
     * Прозрачность волосков.
     */
    hairAlpha: number;
    /**
     * Мягкое ядро: круг радиусом core.radius с прозрачностью core.alpha в центре.
     */
    core: FluffCore;
    /**
     * Семечко: эллипс; null — семечка нет.
     */
    seed: FluffSeed | null;
};
