export function resolveSpriteSize(target: number): number;
export function createSpriteAtlas(factory: SpriteFactory): SpriteAtlas;
export function moveSpriteParticle(particle: SpriteParticle, deltaSeconds: number, wind: number, width: number, height: number, isSpawning?: boolean, surface?: FallSurface<SpriteParticle> | null): boolean;
export function renderSprites(context: CanvasRenderingContext2D, particles: SpriteParticle[], palette: string[], atlas: SpriteAtlas, pixelRatio?: number, opacity?: number): void;
export function createSpriteCarpet(width: number, params: import("./snowSurface.js").SettleParams, atlas: SpriteAtlas): FallSurface<SpriteParticle>;
export function createSpriteFallKind({ id, defaults, density, sprites, motion, surface }: SpriteFallKindOptions): FallKind<SpriteParticle>;
export type KindDefaults = import("./particle.js").KindDefaults;
export type FallDensity = import("./particle.js").FallDensity;
export type FallSurface<T> = import("./particle.js").FallSurface<T>;
export type FallKind<T> = import("./createFall.js").FallKind<T>;
/**
 * Картинка частицы — спрайт: всё, что принимает drawImage, — canvas, img (в том числе SVG), ImageBitmap, OffscreenCanvas.
 */
export type SpriteSource = CanvasImageSource;
/**
 * Фабрика спрайтов вида: картинки частиц цвета color, отрисованные квадратом size × size px (в пикселях слоя — слой
 * учитывает плотность пикселей); частица размером size px рисуется этим квадратом как есть. Для каждого цвета палитры
 * и каждого размера из линейки вызывается один раз, результат кэшируется. Число картинок одинаково для любого цвета и размера.
 * Вызывается уже в браузере, где есть document; пустой массив — частицу нечем нарисовать, и она пропускается.
 */
export type SpriteFactory = (color: string, size: number, pixelRatio: number) => SpriteSource[];
/**
 * Диапазон случайных значений: [минимум, максимум].
 */
export type SpriteRange = [number, number];
/**
 * Настройки движения частицы-картинки: диапазоны, из которых частица при рождении случайным образом берёт раскачивание,
 * вращение и прозрачность. По умолчанию — как у снежинки, без вращения: вид «снег с другой картинкой» получается пустым motion.
 */
export type SpriteMotion = {
    /**
     * Амплитуда раскачивания, px. По умолчанию [10, 40].
     */
    swayAmplitude?: SpriteRange | undefined;
    /**
     * Угловая частота раскачивания, rad/с. По умолчанию [0.5, 1.5].
     */
    swayFrequency?: SpriteRange | undefined;
    /**
     * Угловая скорость вращения картинки в плоскости экрана, rad/с, — по модулю;
     * направление выбирается случайно. По умолчанию [0, 0] — картинка не вращается.
     */
    rotationSpeed?: SpriteRange | undefined;
    /**
     * Прозрачность самой маленькой частицы: она «дальше», крупные непрозрачны. По умолчанию 0.4.
     */
    minOpacity?: number | undefined;
};
/**
 * Интерфейс частицы-картинки: всё, что нужно слою от частицы (см. Particle), плюс поворот картинки и её выбор из набора.
 */
export type SpriteParticle = {
    /**
     * Позиция по горизонтали, px.
     */
    x: number;
    /**
     * Позиция по вертикали, px.
     */
    y: number;
    /**
     * Половина размера картинки, px: по нему считаются края экрана и оседание.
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
     * Угол поворота картинки в плоскости экрана, rad.
     */
    rotation: number;
    /**
     * Угловая скорость поворота, rad/с.
     */
    rotationSpeed: number;
    /**
     * Прозрачность: от 0 (невидима) до 1 (непрозрачна).
     */
    opacity: number;
    /**
     * Индекс цвета частицы в палитре осадков (см. resolveColorPalette) — под этот цвет создан набор спрайтов.
     */
    colorIndex: number;
    /**
     * Доля [0, 1), по которой при отрисовке выбирается картинка из набора: номер — floor(spritePick × число
     * картинок). Число картинок известно только после создания набора — в браузере, поэтому частица хранит долю, а не номер.
     */
    spritePick: number;
};
/**
 * Интерфейс набора спрайтов: хранит картинки по цветам и размерам, а недостающие создаёт фабрикой при первом обращении.
 */
export type SpriteAtlas = {
    /**
     * Картинки цвета color под частицу
     * размером target px (в пикселях слоя): берётся ближайший размер линейки не меньше target, поэтому картинка только
     * уменьшается. pixelRatio — плотность пикселей слоя (по умолчанию 1): передаётся фабрике, а при его смене кэш сбрасывается —
     * картинки созданы для другой плотности.
     */
    resolve: (color: string, target: number, pixelRatio?: number) => SpriteSource[];
};
/**
 * Интерфейс настроек вида осадков из картинок: чем один такой вид отличается от другого.
 */
export type SpriteFallKindOptions = {
    /**
     * Имя вида: отличает один вид от другого.
     */
    id: string;
    /**
     * Параметры по умолчанию: размеры, скорости, ветер, цвет, z-index.
     */
    defaults: KindDefaults;
    /**
     * Плотность частиц: как считать их количество по площади экрана, если count не задан.
     */
    density: FallDensity;
    /**
     * Фабрика картинок частиц.
     */
    sprites: SpriteFactory;
    /**
     * Движение частицы: раскачивание, вращение, прозрачность. По умолчанию — как у снежинки.
     */
    motion?: SpriteMotion | undefined;
    /**
     * Покров, на который частицы оседают при settle: 'carpet' — ковёр из самих
     * картинок, как ковёр из листьев (частицы ложатся на землю и медленно тают вместе с ковром); 'drifts' — снежные «барханы»
     * первым цветом палитры, как у снега с другой картинкой; null — покрова нет, частицы улетают за нижний край, settle ни на что не влияет.
     */
    surface?: "carpet" | "drifts" | null | undefined;
};
/**
 * Осевшая частица-картинка: лежит в ковре и тает вместе с ним.
 */
export type SettledSprite = {
    /**
     * Позиция по горизонтали, px.
     */
    x: number;
    /**
     * Позиция по вертикали, px: пересчитывается при отрисовке под текущую высоту слоя.
     */
    y: number;
    /**
     * Толщина ковра в колонке частицы в момент, когда она легла: на этой высоте частица и лежит.
     */
    top: number;
    /**
     * Размер картинки (сторона квадрата), px.
     */
    size: number;
    /**
     * Угол поворота картинки, rad: частица лежит, повернувшись набок.
     */
    rotation: number;
    /**
     * Индекс цвета частицы в палитре — под этот цвет создан набор картинок.
     */
    colorIndex: number;
    /**
     * Доля [0, 1), по которой выбирается картинка из набора.
     */
    spritePick: number;
    /**
     * Прозрачность частицы, с которой она легла.
     */
    baseOpacity: number;
    /**
     * Текущая прозрачность: baseOpacity, умноженная на таяние ковра.
     */
    opacity: number;
};
