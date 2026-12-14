export function createLeafCarpet(width: number, params?: import("./snowSurface.js").SettleParams): LeafCarpet;
/**
 * Интерфейс осевшего листа: лежит в ковре, тонет вместе с ним и исчезает под землёй.
 */
export type SettledLeaf = import("./shape.js").SettledShape<import("./leaf.js").LeafShapeId>;
/**
 * Интерфейс ковра из листьев — та же форма, что у снежного покрова, поэтому слой работает с ним одинаково.
 */
export type LeafCarpet = import("./shape.js").ShapeCarpet<import("./leaf.js").LeafShapeId>;
