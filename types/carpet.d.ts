export function createCarpet<T, Fields = Object>(width: number, params: SettleParams, options: CarpetOptions<T, Fields>): FallSurface<T>;
export type FallSurface<T> = import("./particle.js").FallSurface<T>;
export type SettleParams = import("./snowSurface.js").SettleParams;
/**
 * Обязательные поля осевшей частицы: без них ковёр не сможет ни положить её, ни нарисовать.
 * Остальные поля - дело вида (силуэт, переворот, картинка): ковёр их не читает, только хранит.
 */
export type CarpetFields = {
    /**
     * Длина частицы, px.
     */
    size: number;
    /**
     * Индекс цвета частицы в палитре осадков.
     */
    colorIndex: number;
    /**
     * Прозрачность частицы, с которой она легла.
     */
    baseOpacity: number;
    /**
     * Насколько частица утоплена в ковёр, в долях её размера: лежит на поверхности, чуть в неё уходя.
     */
    groundSink: number;
    /**
     * Угол поворота лежащей частицы, rad.
     */
    rotation: number;
};
/**
 * Положение осевшей частицы в ковре - то, что ковёр считает сам.
 */
export type CarpetPosition = {
    /**
     * Позиция по горизонтали, px.
     */
    x: number;
    /**
     * Позиция по вертикали, px: пересчитывается при отрисовке под текущую высоту слоя.
     */
    y: number;
    /**
     * Высота над землёй, px: тонет вместе с ковром, под землёй - исчезает.
     */
    top: number;
    /**
     * Текущая прозрачность: baseOpacity, умноженная на таяние у земли.
     */
    opacity: number;
};
/**
 * Осевшая частица: положение в ковре, обязательные поля и поля вида.
 */
export type CarpetRecord<Fields = Object> = CarpetPosition & CarpetFields & Fields;
/**
 * Чем рисовать ковёр.
 */
export type CarpetPaint = {
    /**
     * Палитра осадков.
     */
    palette: string[];
    /**
     * Плотность пикселей слоя (1 - CSS-пиксели, 2 - Retina): нужна ковру из картинок.
     */
    pixelRatio: number;
    /**
     * Свой цвет ковра; null - каждая частица своим цветом палитры.
     */
    color: string | null;
    /**
     * Прозрачность ковра: множитель прозрачности каждой лежащей частицы.
     */
    opacity: number;
};
/**
 * Настройки ковра: чем ковёр одного вида отличается от другого.
 */
export type CarpetOptions<T, Fields = Object> = {
    /**
     * Какой «радиус» покрова оставляет частица, px: наращивает ковёр в своей колонке примерно на 2 px.
     */
    depositSize: number;
    /**
     * Поля осевшей частицы: обязательные (см. CarpetFields) и свои - силуэт или картинку.
     */
    settle: (particle: T) => CarpetFields & Fields;
    /**
     * Нарисовать лежащую
     * частицу в точке (record.x, record.y) с прозрачностью record.opacity × paint.opacity; контекст ковёр не настраивает.
     */
    draw: (context: CanvasRenderingContext2D, record: CarpetRecord<Fields>, paint: CarpetPaint) => void;
};
