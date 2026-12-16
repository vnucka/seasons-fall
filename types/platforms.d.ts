export function createPlatformTracker<T>({ kind, settleOn }: {
    kind: import("./createFall.js").FallKind<T>;
    settleOn?: string | string[] | import("./particle.js").SettleOnParams | undefined;
}): PlatformTracker<T>;
export type ShakeOffParticle = import("./particle.js").ShakeOffParticle;
export type SettleOnParams = import("./particle.js").SettleOnParams;
export type SettleParams = import("./snowSurface.js").SettleParams;
/**
 * Сырой прямоугольник элемента для построения платформ (без запаса, в отличие от exclude).
 */
export type PlatformBox = {
    left: number;
    top: number;
    right: number;
    bottom: number;
    element: Element;
};
/**
 * Интерфейс трекера платформ (параметр settleOn): «крыши» элементов, на которых оседают частицы.
 */
export type PlatformTracker<T> = {
    /**
     * Переизмерить элементы и сверить платформы с кадром; возвращает платформы, ушедшие со своих мест, с их осевшим
     * содержимым (патчи shakeOff - слой превращает их в стрях). now - секунды слоя, position stableSince.
     */
    sync: (now: number, viewWidth: number, viewHeight: number) => Array<{
        platform: import("./particle.js").Platform<T>;
        patches: ShakeOffParticle[];
    }>;
    /**
     * Платформы, простоявшие на месте calmSeconds:
     * только на них садятся частицы.
     */
    calm: (now: number) => import("./particle.js").Platform<T>[];
    /**
     * Растопить крыши за кадр.
     */
    melt: (deltaSeconds: number, isFinishing: boolean) => void;
    /**
     * Нарисовать крыши;
     * true - на экране была хотя бы одна крыша (после неё чужие exclude-области нужно вытереть заново).
     */
    render: (context: CanvasRenderingContext2D, palette: string[], pixelRatio: number) => boolean;
    /**
     * Есть ли платформа, построенная по этому элементу.
     */
    hasElement: (element: Element) => boolean;
    /**
     * Пусты ли все крыши.
     */
    isEmpty: () => boolean;
    /**
     * Заменить параметр settleOn. Другие селекторы - прежние крыши стряхиваются: возвращает их с осевшим содержимым,
     * как sync; те же селекторы - меняются только настройки покровов.
     */
    setSettleOn: (value: string | string[] | import("./particle.js").SettleOnParams | undefined) => Array<{
        platform: import("./particle.js").Platform<T>;
        patches: ShakeOffParticle[];
    }>;
    /**
     * Забыть платформы и отключить наблюдение за документом.
     */
    destroy: () => void;
};
