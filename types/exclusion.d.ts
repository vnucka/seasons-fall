export function resolveExclusionSelectors(selectors: string | string[] | null | undefined): string[];
export function createElementResolver(selectors: string | string[] | undefined): ElementResolver;
export function createExclusionTracker(selectors: string | string[] | undefined): ExclusionTracker;
/**
 * Прямоугольник исключённой области в координатах слоя, px. Слой fixed и совпадает с вьюпортом,
 * поэтому координаты getBoundingClientRect пересчитывать не нужно.
 */
export type ExclusionRect = {
    /**
     * Левый край, px.
     */
    x: number;
    /**
     * Верхний край, px.
     */
    y: number;
    /**
     * Ширина, px.
     */
    width: number;
    /**
     * Высота, px.
     */
    height: number;
    /**
     * Элемент, из которого получен прямоугольник: слой, рисующий поверх элемента
     * (платформа settleOn), отличает свою дырку от чужой.
     */
    element: Element;
};
/**
 * Интерфейс резолвера элементов: «селекторы -> живые элементы». Общий для трекера исключений (exclude)
 * и трекера платформ (settleOn): обоим нужен один и тот же механизм наблюдения за документом.
 */
export type ElementResolver = {
    /**
     * Заменить список селекторов.
     */
    setSelectors: (selectors: string | string[] | undefined) => void;
    /**
     * Элементы всех селекторов без повторов; перепроверяются по мутациям
     * документа и при сходе узлов с DOM.
     */
    resolve: () => Element[];
    /**
     * Отключить наблюдение за документом и забыть селекторы.
     */
    destroy: () => void;
};
/**
 * Интерфейс трекера исключённых областей; живёт вместе со слоем осадков.
 */
export type ExclusionTracker = {
    /**
     * Заменить список селекторов.
     */
    setSelectors: (selectors: string | string[] | undefined) => void;
    /**
     * Прямоугольники исключённых элементов
     * для текущего кадра: с запасом, без пустых и невидимых.
     */
    getRects: (width: number, height: number) => ExclusionRect[];
    /**
     * Отключить наблюдение за документом и забыть селекторы.
     */
    destroy: () => void;
};
