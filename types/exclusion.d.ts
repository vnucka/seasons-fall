export function resolveExclusionSelectors(selectors: string | string[] | undefined): string[];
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
