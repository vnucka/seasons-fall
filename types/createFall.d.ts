export function createFall<T extends Particle>(kind: FallKind<T>, initialParams?: FallParams, options?: FallOptions): Fall;
export type Particle = import("./particle.js").Particle;
export type FallParams = import("./particle.js").FallParams;
export type KindDefaults = import("./particle.js").KindDefaults;
export type FallDensity = import("./particle.js").FallDensity;
export type FallSurface<T> = import("./particle.js").FallSurface<T>;
export type Platform<T> = import("./particle.js").Platform<T>;
export type ShakeOffParticle = import("./particle.js").ShakeOffParticle;
export type Debris<T> = import("./particle.js").Debris<T>;
export type SettleParams = import("./snowSurface.js").SettleParams;
export type RandomWind = import("./wind.js").RandomWind;
export type ExclusionTracker = import("./exclusion.js").ExclusionTracker;
export type PlatformTracker<T> = import("./platforms.js").PlatformTracker<T>;
/**
 * Интерфейс контроллера осадков (снегопада, листопада).
 */
export type Fall = {
    /**
     * Запустить осадки: создаёт слой поверх страницы и запускает анимацию.
     */
    start: () => void;
    /**
     * Остановить осадки и удалить слой.
     */
    stop: () => void;
    /**
     * Завершить осадки мягко: новые частицы перестают появляться, оставшиеся улетают за нижний край
     * (или оседают на покрове), осевшее тает, после чего слой снимается сам. Ничего не делает, если осадки не запущены.
     */
    finish: () => void;
    /**
     * Приостановить анимацию: частицы замирают на месте.
     */
    pause: () => void;
    /**
     * Возобновить анимацию после паузы.
     */
    resume: () => void;
    /**
     * Изменить параметры на лету: новые значения объединяются с текущими.
     */
    update: (params: FallParams) => void;
    /**
     * Активны ли осадки (слой создан и не остановлен).
     */
    isActive: () => boolean;
};
/**
 * Интерфейс настроек контроллера осадков.
 */
export type FallOptions = {
    /**
     * Вызывается, когда осадки завершились сами после finish(): последние частицы улетели,
     * осевшее растаяло и слой снят.
     */
    onFinish?: (() => void) | undefined;
};
/**
 * Интерфейс вида осадков: как выглядят, движутся и на что оседают частицы — снежинки, листья.
 * Всё общее берёт на себя слой (createFall): canvas, цикл анимации, ветер, мягкое завершение, паузу, reduced motion.
 * Вид — обычный объект, поэтому можно собрать и свой.
 */
export type FallKind<T> = {
    /**
     * Имя вида ('snow', 'leaves', 'fluff'): отличает один вид от другого.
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
     * Создать частицу
     * со случайными параметрами над верхним краем (или по всей площади — для статичного вида без анимации, isStatic).
     */
    createParticle: (width: number, height: number, params: FallParams, isStatic: boolean) => T;
    /**
     * Сместить частицу на один кадр. false — частица покинула экран и не будет перерождена. platforms - спокойные платформы
     * кадра (settleOn): частица садится на пересечённую сверху вниз крышу; чужой вид без проброса платформ не оседает на них.
     */
    moveParticle: (particle: T, deltaSeconds: number, wind: number, width: number, height: number, isSpawning: boolean, surface: FallSurface<T> | null, platforms?: Platform<T>[]) => boolean;
    /**
     * Нарисовать
     * все частицы; цвет частицы — palette[particle.colorIndex % palette.length]; pixelRatio — плотность пикселей слоя
     * (1 — CSS-пиксели, 2 — Retina): нужна виду из картинок, чтобы подобрать спрайты, виду из путей — нет; opacity — прозрачность
     * слоя (параметр FallParams.opacity, 0…1): множитель прозрачности каждой частицы, вид умножает её при отрисовке.
     */
    renderParticles: (context: CanvasRenderingContext2D, particles: T[], palette: string[], pixelRatio: number, opacity: number) => void;
    /**
     * Создать то, на что оседают частицы (settle).
     * У вида без покрова частицы не оседают, а параметр settle ни на что не влияет.
     */
    createSurface?: ((width: number, settleParams: SettleParams) => FallSurface<T>) | undefined;
};
