export function resolveShapeIds<Id extends string>(shapes: ShapeId[] | undefined, knownIds: Id[]): Id[];
export function createShapeParticleFactory<Id extends string>({ defaults, shapes, motion }: {
    defaults: KindDefaults;
    shapes: Map<Id, ShapeTracer>;
    motion?: ShapeMotion | undefined;
}): (width: number, height: number, params: ShapeParams, isStatic: boolean) => Shape<Id>;
export function moveShapeParticle<Id = string>(particle: Shape<Id>, deltaSeconds: number, wind: number, width: number, height: number, isSpawning?: boolean, surface?: FallSurface<Shape<Id>> | null, platforms?: import("./particle.js").Platform<Shape<Id>>[]): boolean;
export function drawShape<Id = string>(context: CanvasRenderingContext2D, shape: DrawableShape<Id>, color: string, tracers: Map<Id, ShapeTracer>, opacity?: number, minFlipWidth?: number): void;
export function renderShapes<Id = string>(context: CanvasRenderingContext2D, particles: Shape<Id>[], palette: string[], tracers: Map<Id, ShapeTracer>, _pixelRatio?: number, opacity?: number, minFlipWidth?: number): void;
export function getShapePath(tracer: ShapeTracer): string;
export function createShapeCarpet<Id = string>(width: number, params: import("./snowSurface.js").SettleParams, tracers: Map<Id, ShapeTracer>): ShapeCarpet<Id>;
export function createShapeFallKind<Id extends string>({ id, defaults, density, shapes, motion, surface }: ShapeFallKindOptions<Id>): FallKind<Shape<Id>>;
export type KindDefaults = import("./particle.js").KindDefaults;
export type FallDensity = import("./particle.js").FallDensity;
export type FallSurface<T> = import("./particle.js").FallSurface<T>;
export type FallKind<T> = import("./createFall.js").FallKind<T>;
/**
 * Идентификатор силуэта: в ядре не сужается - набор силуэтов задаёт надстройка (листья, лепестки)
 * и свои идентификаторы (`oval`, `petal-1`…) держит у себя.
 */
export type ShapeId = string;
/**
 * Интерфейс частицы-силуэта: всё, что нужно слою от частицы (см. Particle), плюс вращение и переворот самого силуэта.
 */
export type Shape<Id = string> = {
    /**
     * Позиция по горизонтали, px.
     */
    x: number;
    /**
     * Позиция по вертикали, px.
     */
    y: number;
    /**
     * Половина длины силуэта, px: по нему считаются края экрана и оседание.
     */
    radius: number;
    /**
     * Длина силуэта, px.
     */
    size: number;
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
     * Угол поворота силуэта в плоскости экрана, rad.
     */
    rotation: number;
    /**
     * Угловая скорость поворота, rad/с.
     */
    rotationSpeed: number;
    /**
     * Фаза переворота силуэта вокруг продольной оси, rad.
     */
    flipPhase: number;
    /**
     * Угловая скорость переворота, rad/с.
     */
    flipFrequency: number;
    /**
     * Переворот: косинус фазы. Модуль - видимая ширина силуэта (1 - всей плоскостью, 0 - ребром),
     * знак - какой стороной силуэт к зрителю.
     */
    flip: number;
    /**
     * Индекс цвета частицы в палитре осадков (см. resolveColorPalette).
     */
    colorIndex: number;
    /**
     * Прозрачность: от 0 (невидим) до 1 (непрозрачен).
     */
    opacity: number;
    /**
     * Силуэт частицы.
     */
    shape: Id;
};
/**
 * Интерфейс рисуемого силуэта - то, что нужно для отрисовки: подходит и падающей частице, и осевшей.
 */
export type DrawableShape<Id = string> = {
    /**
     * Позиция по горизонтали, px.
     */
    x: number;
    /**
     * Позиция по вертикали, px.
     */
    y: number;
    /**
     * Длина силуэта, px.
     */
    size: number;
    /**
     * Угол поворота силуэта в плоскости экрана, rad.
     */
    rotation: number;
    /**
     * Видимая ширина силуэта и сторона к зрителю (см. Shape.flip).
     */
    flip: number;
    /**
     * Прозрачность: от 0 (невидим) до 1 (непрозрачен).
     */
    opacity: number;
    /**
     * Силуэт частицы.
     */
    shape: Id;
};
/**
 * Приёмник контура: команды, которыми обводится силуэт. Подходит контекст canvas, подходит и накопитель команд
 * SVG-пути - кнопки осадков рисуются тем же контуром, что падает на экран.
 */
export type ShapePathSink = {
    /**
     * Начать новый путь.
     */
    beginPath: () => void;
    /**
     * Перейти в точку.
     */
    moveTo: (x: number, y: number) => void;
    /**
     * Прямая до точки.
     */
    lineTo: (x: number, y: number) => void;
    /**
     * Кубическая кривая до точки.
     */
    bezierCurveTo: (cx1: number, cy1: number, cx2: number, cy2: number, x: number, y: number) => void;
    /**
     * Замкнуть путь.
     */
    closePath: () => void;
};
/**
 * Силуэт: контур в единичных координатах и масштаб, в котором он рисуется.
 */
export type ShapeTracer = {
    /**
     * Обводит контур: длина 1, кончик вверху, основание внизу.
     */
    trace: (sink: ShapePathSink) => void;
    /**
     * Масштаб силуэта в долях длины частицы: частица рисуется длиной size × scale.
     */
    scale: number;
};
/**
 * Отрезок контура: кубическая кривая Безье [cx1, cy1, cx2, cy2, x, y] в единичных координатах.
 */
export type ShapeOutlineSegment = [number, number, number, number, number, number];
/**
 * Диапазон случайных значений: [минимум, максимум].
 */
export type ShapeRange = [number, number];
/**
 * Настройки движения частицы-силуэта: диапазоны, из которых частица при рождении берёт раскачивание,
 * вращение, переворот и прозрачность. По умолчанию - как у осеннего листа.
 */
export type ShapeMotion = {
    /**
     * Амплитуда раскачивания, px. По умолчанию [24, 70].
     */
    swayAmplitude?: ShapeRange | undefined;
    /**
     * Угловая частота раскачивания, rad/с. По умолчанию [0.4, 1.1].
     */
    swayFrequency?: ShapeRange | undefined;
    /**
     * Угловая скорость вращения в плоскости экрана, rad/с, - по модулю;
     * направление выбирается случайно. По умолчанию [0.3, 1.8].
     */
    rotationSpeed?: ShapeRange | undefined;
    /**
     * Угловая скорость переворота вокруг продольной оси, rad/с. По умолчанию [0.8, 2.2].
     */
    flipFrequency?: ShapeRange | undefined;
    /**
     * Прозрачность самой маленькой частицы: она «дальше», крупные непрозрачны. По умолчанию 0.7.
     */
    minOpacity?: number | undefined;
    /**
     * Минимальная видимая ширина при перевороте, в долях полной: частица не исчезает ребром,
     * а сужается. По умолчанию 0.35.
     */
    minFlipWidth?: number | undefined;
};
/**
 * Интерфейс параметров падения силуэтов: общие параметры осадков (см. FallParams) плюс силуэты частиц.
 */
export type ShapeParams = import("./particle.js").FallParams & {
    shapes?: ShapeId[];
};
/**
 * Интерфейс осевшего силуэта: лежит в ковре, тонет вместе с ним и исчезает под землёй.
 */
export type SettledShape<Id = string> = import("./carpet.js").CarpetRecord<{
    shape: Id;
    flip: number;
}>;
/**
 * Интерфейс ковра из осевших силуэтов - та же форма, что у снежного покрова, поэтому слой работает с ним одинаково.
 */
export type ShapeCarpet<Id = string> = FallSurface<Shape<Id>>;
/**
 * Интерфейс настроек вида «падения силуэтов»: чем один такой вид отличается от другого.
 */
export type ShapeFallKindOptions<Id = string> = {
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
     * Реестр силуэтов вида: первым стоит запасной для незнакомого идентификатора.
     */
    shapes: Map<Id, ShapeTracer>;
    /**
     * Движение частицы: раскачивание, вращение, переворот, прозрачность. По умолчанию - как у листа.
     */
    motion?: ShapeMotion | undefined;
    /**
     * Покров, на который частицы оседают при settle: 'carpet' - ковёр из самих
     * частиц (ложатся на землю своими контурами и тают вместе с ковром); null - покрова нет, частицы улетают за нижний край,
     * settle ни на что не влияет.
     */
    surface?: "carpet" | null | undefined;
};
