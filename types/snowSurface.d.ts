export function createSnowSurface(width: number, params?: SettleParams): SnowSurface;
/**
 * Интерфейс настроек оседания снега.
 */
export type SettleParams = {
    /**
     * Максимальная толщина покрова, px: выше снег не растёт, чтобы не закрывать контент. По умолчанию 48.
     */
    maxHeight?: number | undefined;
    /**
     * Скорость таяния покрова, px/с. По умолчанию подбирается сама — пропорционально интенсивности
     * снегопада, поэтому на любой плотности снега остаются отдельные барханы, а не сплошная полоса.
     */
    meltRate?: number | undefined;
};
/**
 * Интерфейс снежного покрова, на который оседают снежинки.
 */
export type SnowSurface = {
    /**
     * Толщина покрова в колонке x, px.
     */
    getHeight: (x: number) => number;
    /**
     * Снежинка радиусом size осела в колонке x: оставить на покрове бугорок.
     */
    deposit: (x: number, size: number) => void;
    /**
     * Заменить настройки оседания (не заданные — по умолчанию).
     */
    update: (params: SettleParams) => void;
    /**
     * Растаять за deltaSeconds; когда снег закончился (isFinishing), покров тает быстрее.
     */
    melt: (deltaSeconds: number, isFinishing: boolean) => void;
    /**
     * Нарисовать покров вдоль нижнего края слоя.
     */
    render: (context: CanvasRenderingContext2D, width: number, height: number, color: string) => void;
    /**
     * Есть ли на покрове снег.
     */
    isEmpty: () => boolean;
    /**
     * Подогнать покров под новую ширину экрана, сохранив осевший снег.
     */
    resize: (width: number) => void;
};
