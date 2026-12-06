export function createLeafCarpet(width: number, params?: import("./snowSurface.js").SettleParams): LeafCarpet;
/**
 * Интерфейс осевшего листа: лежит в ковре и исчезает вместе с ним.
 */
export type SettledLeaf = {
    /**
     * Позиция по горизонтали, px.
     */
    x: number;
    /**
     * Позиция по вертикали, px: пересчитывается при отрисовке под текущую высоту слоя.
     */
    y: number;
    /**
     * Толщина ковра в колонке листа в момент, когда он лёг: на этой высоте лист и лежит.
     */
    top: number;
    /**
     * Длина листа, px.
     */
    size: number;
    /**
     * Силуэт листа.
     */
    shape: import("./leaf.js").LeafShapeId;
    /**
     * Угол поворота листа, rad.
     */
    rotation: number;
    /**
     * Видимая ширина листа и сторона к зрителю (см. drawLeaf).
     */
    flip: number;
    /**
     * Индекс цвета листа в палитре.
     */
    colorIndex: number;
    /**
     * Прозрачность листа, с которой он лёг.
     */
    baseOpacity: number;
    /**
     * Текущая прозрачность: baseOpacity, умноженная на таяние ковра.
     */
    opacity: number;
};
/**
 * Интерфейс ковра из листьев — та же форма, что у снежного покрова, поэтому слой работает с ним одинаково.
 */
export type LeafCarpet = import("./particle.js").FallSurface<import("./leaf.js").Leaf>;
