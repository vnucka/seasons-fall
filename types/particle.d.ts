/** z-index слоя осадков по умолчанию: выше контента, ниже модальных окон. */
export const DEFAULT_Z_INDEX: 1000;
/**
 * Максимальное количество частиц для явно заданного count. 2000 — это уже «пурга» снега и «лавина» листьев
 * (листьям комфортно до ~500), а десятки тысяч частиц занимают весь кадр и вешают страницу. Автоматический счёт
 * ограничен плотностью вида (FallDensity.maxCount) и до этого предела не доходит.
 */
export const MAX_COUNT: 2000;
export function hasDocument(): boolean;
export function getRandom(min: number, max: number): number;
export function resolveRange(min: number, max: number): [number, number];
export function resolveSpeedMultiplier(multiplier: number | undefined): number;
export function resolvePixelRatio(pixelRatio: number | undefined): number;
export function resolveFps(fps: number | undefined): number;
export function skipUndefinedParams(params: FallParams): FallParams;
export function resolveCount(count: number | undefined, width: number, height: number, density: FallDensity): number;
export function resolveColorPalette(color: string | string[] | undefined, defaultColor: string | string[]): string[];
export function pickColorIndex(palette: string[]): number;
export function moveFallingParticle<T extends Particle>(particle: T, deltaSeconds: number, wind: number, width: number, height: number, isSpawning?: boolean, surface?: FallSurface<T> | null): boolean;
/**
 * Интерфейс частицы осадков — общее для снежинки, листа и любого другого вида:
 * именно это нужно слою, чтобы двигать частицу, заворачивать за края экрана и осаждать её.
 */
export type Particle = {
    /**
     * Позиция по горизонтали, px.
     */
    x: number;
    /**
     * Позиция по вертикали, px.
     */
    y: number;
    /**
     * Радиус частицы, px: половина диаметра снежинки, половина длины листа. По нему считаются края экрана и оседание.
     */
    radius: number;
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
     * Индекс цвета частицы в палитре осадков (см. resolveColorPalette).
     */
    colorIndex: number;
    /**
     * Прозрачность: от 0 (невидима) до 1 (непрозрачна).
     */
    opacity: number;
};
/**
 * Интерфейс параметров осадков — общий для всех видов (снег, листья, пух).
 * Значения по умолчанию, кроме speedMultiplier и zIndex, у каждого вида свои.
 */
export type FallParams = {
    /**
     * Количество частиц (снежинок, листьев, пушинок). Если не задано — рассчитывается по площади экрана.
     * Явное значение обрезается до 0…MAX_COUNT (2000) — предел защищает страницу от случайной перегрузки: десятки тысяч частиц
     * занимают весь кадр. Меняется на лету.
     */
    count?: number | undefined;
    /**
     * Оседают ли частицы внизу экрана:
     * снег — «барханами», листья и пух — ковром. Осевшее наращивает покров, который тает со временем и не вырастает выше заданного максимума.
     * true — с настройками по умолчанию, объект — с настройками (максимальная толщина, скорость таяния).
     * По умолчанию выключено: частицы улетают за нижний край. У вида без покрова (surface: null) параметр ни на что не влияет.
     */
    settle?: boolean | import("./snowSurface.js").SettleParams | undefined;
    /**
     * Минимальный размер частицы, px: для снежинки — диаметр, для листа — длина, для пушинки — размер. По умолчанию зависит от вида.
     */
    minSize?: number | undefined;
    /**
     * Максимальный размер частицы, px. По умолчанию зависит от вида.
     */
    maxSize?: number | undefined;
    /**
     * Минимальная скорость падения, px/с. По умолчанию зависит от вида.
     */
    minSpeed?: number | undefined;
    /**
     * Максимальная скорость падения, px/с. По умолчанию зависит от вида.
     */
    maxSpeed?: number | undefined;
    /**
     * Множитель скорости осадков: 1 — как задано minSpeed/maxSpeed, 2 — вдвое быстрее,
     * 0.5 — вдвое медленнее. Масштабирует всё движение частиц (падение, раскачивание, снос ветром, вращение), поэтому траектории
     * остаются теми же. Неположительные и неконечные значения считаются равными 1. По умолчанию 1.
     */
    speedMultiplier?: number | undefined;
    /**
     * Ветер, px/с. Число — постоянная сила: положительная — вправо,
     * отрицательная — влево; дует порывами — нарастает и стихает, не меняя направления. Объект {min, max} — «гуляющий» ветер:
     * случайно то усиливается, то стихает и меняет направление, оставаясь в диапазоне от min до max (см. createRandomWind).
     * По умолчанию зависит от вида.
     */
    wind?: number | import("./wind.js").WindRange | undefined;
    /**
     * Цвет частиц (любой CSS-цвет) либо палитра — тогда цвет каждой частицы выбирается из неё случайно.
     * По умолчанию зависит от вида.
     */
    color?: string | string[] | undefined;
    /**
     * z-index слоя осадков. По умолчанию 1000: выше контента, ниже модальных окон.
     */
    zIndex?: number | undefined;
    /**
     * Плотность пикселей слоя: во сколько раз canvas крупнее своих CSS-размеров — 1 рисует
     * в CSS-пикселях, 2 в Retina-чёткости. Это предел: плотность не бывает выше экранной, поэтому на обычном экране слой
     * всегда рисуется как 1, а на Retina — не выше заданного. Конечные значения обрезаются до 1…2, всё остальное — как 1.
     * По умолчанию 1 — самый дешёвый режим: память под canvas растёт как квадрат плотности (слой 1440 × 900 — около 5 МБ
     * при 1 и около 21 МБ при 2), поэтому плотность 2 включают, когда чёткость важнее памяти. Меняется на лету.
     */
    pixelRatio?: number | undefined;
    /**
     * Предел кадров в секунду: 60 — как у большинства анимаций, 120 — плавнее на экранах 120 Гц;
     * на экране 60 Гц значение 120 ничего не меняет — кадров не больше частоты экрана. Кадры чаще предела пропускаются,
     * а движение считается по времени, поэтому траектории те же. Конечные положительные значения обрезаются до 20…120,
     * всё остальное — как 60. Чем ниже предел, тем меньше нагрузка на процессор. По умолчанию 60. Меняется на лету.
     */
    fps?: number | undefined;
};
/**
 * Интерфейс параметров вида осадков по умолчанию: подставляется, пока пользователь не задал свои.
 */
export type KindDefaults = {
    /**
     * Минимальный размер частицы, px.
     */
    minSize: number;
    /**
     * Максимальный размер частицы, px.
     */
    maxSize: number;
    /**
     * Минимальная скорость падения, px/с.
     */
    minSpeed: number;
    /**
     * Максимальная скорость падения, px/с.
     */
    maxSpeed: number;
    /**
     * Сила ветра, px/с.
     */
    wind: number;
    /**
     * Цвет частиц либо палитра.
     */
    color: string | string[];
    /**
     * z-index слоя осадков.
     */
    zIndex: number;
};
/**
 * Интерфейс плотности частиц вида: как считать их количество по площади экрана, если count не задан.
 */
export type FallDensity = {
    /**
     * Площадь экрана, приходящаяся на одну частицу, px².
     */
    particleArea: number;
    /**
     * Минимальное количество частиц при автоматическом расчёте.
     */
    minCount: number;
    /**
     * Максимальное количество частиц при автоматическом расчёте.
     */
    maxCount: number;
};
/**
 * Интерфейс того, на что оседают частицы: снежный покров («барханы»), ковёр из листьев.
 * Одинаков по форме у всех видов, поэтому слой работает с любым покровом одинаково.
 */
export type FallSurface<T> = {
    /**
     * Толщина покрова в колонке x, px.
     */
    getHeight: (x: number) => number;
    /**
     * Частица осела в колонке x: оставить на покрове свой вклад.
     */
    deposit: (x: number, particle: T) => void;
    /**
     * Заменить настройки оседания (не заданные — по умолчанию).
     */
    update: (params: import("./snowSurface.js").SettleParams) => void;
    /**
     * Уменьшиться за deltaSeconds; когда осадки закончились (isFinishing), покров тает быстрее.
     */
    melt: (deltaSeconds: number, isFinishing: boolean) => void;
    /**
     * Нарисовать
     * покров вдоль нижнего края слоя; pixelRatio — плотность пикселей слоя (1 — CSS-пиксели, 2 — Retina): нужна покрову
     * из картинок, чтобы подобрать спрайты, покровам из путей — нет.
     */
    render: (context: CanvasRenderingContext2D, width: number, height: number, palette: string[], pixelRatio: number) => void;
    /**
     * Есть ли на покрове осадки.
     */
    isEmpty: () => boolean;
    /**
     * Подогнать покров под новую ширину экрана, сохранив осевшее.
     */
    resize: (width: number) => void;
};
