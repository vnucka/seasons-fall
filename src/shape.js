import {getRandom, moveFallingParticle, pickColorIndex, resolveColorPalette, resolveRange} from './particle.js';
import {createCarpet, resolveLyingRotation, TOUCH_SINK} from './carpet.js';

/** @typedef {import('./particle.js').KindDefaults} KindDefaults */
/** @typedef {import('./particle.js').FallDensity} FallDensity */
/** @template T @typedef {import('./particle.js').FallSurface<T>} FallSurface */
/** @template T @typedef {import('./createFall.js').FallKind<T>} FallKind */

/**
 * Идентификатор силуэта: в ядре не сужается - набор силуэтов задаёт надстройка (листья, лепестки)
 * и свои идентификаторы (`oval`, `petal-1`…) держит у себя.
 *
 * @typedef {string} ShapeId
 */

/**
 * Интерфейс частицы-силуэта: всё, что нужно слою от частицы (см. Particle), плюс вращение и переворот самого силуэта.
 *
 * @template [Id=ShapeId] Тип идентификатора силуэта: надстройка сужает его до своих (LeafShapeId, SakuraShapeId).
 * @typedef {Object} Shape
 * @property {number} x Позиция по горизонтали, px.
 * @property {number} y Позиция по вертикали, px.
 * @property {number} radius Половина длины силуэта, px: по нему считаются края экрана и оседание.
 * @property {number} size Длина силуэта, px.
 * @property {number} speed Скорость падения, px/с.
 * @property {number} swayAmplitude Амплитуда раскачивания, px.
 * @property {number} swayFrequency Угловая частота раскачивания, rad/с.
 * @property {number} swayPhase Фаза раскачивания, rad.
 * @property {number} rotation Угол поворота силуэта в плоскости экрана, rad.
 * @property {number} rotationSpeed Угловая скорость поворота, rad/с.
 * @property {number} flipPhase Фаза переворота силуэта вокруг продольной оси, rad.
 * @property {number} flipFrequency Угловая скорость переворота, rad/с.
 * @property {number} flip Переворот: косинус фазы. Модуль - видимая ширина силуэта (1 - всей плоскостью, 0 - ребром),
 * знак - какой стороной силуэт к зрителю.
 * @property {number} colorIndex Индекс цвета частицы в палитре осадков (см. resolveColorPalette).
 * @property {number} opacity Прозрачность: от 0 (невидим) до 1 (непрозрачен).
 * @property {Id} shape Силуэт частицы.
 */

/**
 * Интерфейс рисуемого силуэта - то, что нужно для отрисовки: подходит и падающей частице, и осевшей.
 *
 * @template [Id=ShapeId] Тип идентификатора силуэта (см. Shape).
 * @typedef {Object} DrawableShape
 * @property {number} x Позиция по горизонтали, px.
 * @property {number} y Позиция по вертикали, px.
 * @property {number} size Длина силуэта, px.
 * @property {number} rotation Угол поворота силуэта в плоскости экрана, rad.
 * @property {number} flip Видимая ширина силуэта и сторона к зрителю (см. Shape.flip).
 * @property {number} opacity Прозрачность: от 0 (невидим) до 1 (непрозрачен).
 * @property {Id} shape Силуэт частицы.
 */

/**
 * Приёмник контура: команды, которыми обводится силуэт. Подходит контекст canvas, подходит и накопитель команд
 * SVG-пути - кнопки осадков рисуются тем же контуром, что падает на экран.
 *
 * @typedef {Object} ShapePathSink
 * @property {() => void} beginPath Начать новый путь.
 * @property {(x: number, y: number) => void} moveTo Перейти в точку.
 * @property {(x: number, y: number) => void} lineTo Прямая до точки.
 * @property {(cx1: number, cy1: number, cx2: number, cy2: number, x: number, y: number) => void} bezierCurveTo Кубическая кривая до точки.
 * @property {() => void} closePath Замкнуть путь.
 */

/**
 * Силуэт: контур в единичных координатах и масштаб, в котором он рисуется.
 *
 * @typedef {Object} ShapeTracer
 * @property {(sink: ShapePathSink) => void} trace Обводит контур: длина 1, кончик вверху, основание внизу.
 * @property {number} scale Масштаб силуэта в долях длины частицы: частица рисуется длиной size × scale.
 */

/**
 * Отрезок контура: кубическая кривая Безье [cx1, cy1, cx2, cy2, x, y] в единичных координатах.
 *
 * @typedef {[number, number, number, number, number, number]} ShapeOutlineSegment
 */

/**
 * Диапазон случайных значений: [минимум, максимум].
 *
 * @typedef {[number, number]} ShapeRange
 */

/**
 * Настройки движения частицы-силуэта: диапазоны, из которых частица при рождении берёт раскачивание,
 * вращение, переворот и прозрачность. По умолчанию - как у осеннего листа.
 *
 * @typedef {Object} ShapeMotion
 * @property {ShapeRange} [swayAmplitude] Амплитуда раскачивания, px. По умолчанию [24, 70].
 * @property {ShapeRange} [swayFrequency] Угловая частота раскачивания, rad/с. По умолчанию [0.4, 1.1].
 * @property {ShapeRange} [rotationSpeed] Угловая скорость вращения в плоскости экрана, rad/с, - по модулю;
 * направление выбирается случайно. По умолчанию [0.3, 1.8].
 * @property {ShapeRange} [flipFrequency] Угловая скорость переворота вокруг продольной оси, rad/с. По умолчанию [0.8, 2.2].
 * @property {number} [minOpacity] Прозрачность самой маленькой частицы: она «дальше», крупные непрозрачны. По умолчанию 0.7.
 * @property {number} [minFlipWidth] Минимальная видимая ширина при перевороте, в долях полной: частица не исчезает ребром,
 * а сужается. По умолчанию 0.35.
 */

/**
 * Интерфейс параметров падения силуэтов: общие параметры осадков (см. FallParams) плюс силуэты частиц.
 *
 * @typedef {import('./particle.js').FallParams & {shapes?: ShapeId[]}} ShapeParams
 */

/**
 * Интерфейс осевшего силуэта: лежит в ковре, тонет вместе с ним и исчезает под землёй.
 *
 * @template [Id=ShapeId] Тип идентификатора силуэта (см. Shape).
 * @typedef {import('./carpet.js').CarpetRecord<{shape: Id, flip: number}>} SettledShape
 */

/**
 * Интерфейс ковра из осевших силуэтов - та же форма, что у снежного покрова, поэтому слой работает с ним одинаково.
 *
 * @template [Id=ShapeId] Тип идентификатора силуэта (см. Shape).
 * @typedef {FallSurface<Shape<Id>>} ShapeCarpet
 */

/**
 * Интерфейс настроек вида «падения силуэтов»: чем один такой вид отличается от другого.
 *
 * @template [Id=ShapeId] Тип идентификатора силуэта (см. Shape).
 * @typedef {Object} ShapeFallKindOptions
 * @property {string} id Имя вида: отличает один вид от другого.
 * @property {KindDefaults} defaults Параметры по умолчанию: размеры, скорости, ветер, цвет, z-index.
 * @property {FallDensity} density Плотность частиц: как считать их количество по площади экрана, если count не задан.
 * @property {Map<Id, ShapeTracer>} shapes Реестр силуэтов вида: первым стоит запасной для незнакомого идентификатора.
 * @property {ShapeMotion} [motion] Движение частицы: раскачивание, вращение, переворот, прозрачность. По умолчанию - как у листа.
 * @property {'carpet'|null} [surface='carpet'] Покров, на который частицы оседают при settle: 'carpet' - ковёр из самих
 * частиц (ложатся на землю своими контурами и тают вместе с ковром); null - покрова нет, частицы улетают за нижний край,
 * settle ни на что не влияет.
 */

/** Минимальная амплитуда раскачивания по умолчанию, px: лист «парит» шире снежинки. */
const DEFAULT_MIN_SWAY_AMPLITUDE = 24;

/** Максимальная амплитуда раскачивания по умолчанию, px. */
const DEFAULT_MAX_SWAY_AMPLITUDE = 70;

/** Минимальная угловая частота раскачивания по умолчанию, rad/с. */
const DEFAULT_MIN_SWAY_FREQUENCY = 0.4;

/** Максимальная угловая частота раскачивания по умолчанию, rad/с. */
const DEFAULT_MAX_SWAY_FREQUENCY = 1.1;

/** Минимальная угловая скорость вращения по умолчанию, rad/с: частица всегда хоть немного крутится. */
const DEFAULT_MIN_ROTATION_SPEED = 0.3;

/** Максимальная угловая скорость вращения по умолчанию, rad/с. */
const DEFAULT_MAX_ROTATION_SPEED = 1.8;

/** Минимальная угловая скорость переворота по умолчанию, rad/с. */
const DEFAULT_MIN_FLIP_FREQUENCY = 0.8;

/** Максимальная угловая скорость переворота по умолчанию, rad/с. */
const DEFAULT_MAX_FLIP_FREQUENCY = 2.2;

/** Прозрачность самой маленькой частицы по умолчанию: она «дальше», крупные непрозрачны. */
const DEFAULT_MIN_OPACITY = 0.7;

/** Минимальная видимая ширина при перевороте по умолчанию, в долях полной: частица не исчезает ребром, а сужается. */
const DEFAULT_MIN_FLIP_WIDTH = 0.35;

/** Какой «радиус» покрова оставляет силуэт: наращивает ковёр в своей колонке примерно на 2 px. */
const SHAPE_DEPOSIT_SIZE = 1.4;

/** Насколько силуэт утоплен в ковёр, в долях длины: лежит на поверхности, чуть в неё уходя. */
const GROUND_SINK = 0.15;

/** Разброс угла лежащего силуэта вокруг горизонтали, rad. */
const MAX_GROUND_TILT = 0.5;

/** Минимальная видимая ширина лежащего силуэта, в долях полной: лежит плашмя любой стороной, но не ребром. */
const MIN_LYING_FLIP = 0.6;

/**
 * Округлить координату пути до тысячных: в единичных координатах этого хватает с запасом, а путь остаётся коротким.
 *
 * @param {number} value
 *
 * @returns {string}
 */
const formatPathCoordinate = (value) => String((Math.round(value * 1000) / 1000));

/**
 * Отсилуэтить контур из реестра: неизвестный идентификатор берёт первый силуэт набора -
 * Map сохраняет порядок вставки, поэтому надстройка держит эталонный контур первым.
 *
 * @template [Id=ShapeId] Тип идентификатора силуэта (см. Shape).
 * @param {Map<Id, ShapeTracer>} tracers
 * @param {Id} shape
 *
 * @returns {ShapeTracer}
 */
const resolveTracer = (tracers, shape) => {
	const known = tracers.get(shape);

	return (undefined === known ? /** @type {ShapeTracer} */ (tracers.values().next().value) : known);
};

/**
 * Отобрать силуэты из параметра shapes: неизвестные отсеиваются; пустой список или не список - все известные.
 * Повторённый силуэт выпадает чаще - список используется как «веса».
 *
 * @template {string} Id Идентификаторы реестра вида.
 * @param {ShapeId[]|undefined} shapes
 * @param {Id[]} knownIds Идентификаторы реестра вида по порядку.
 *
 * @returns {Id[]} Только идентификаторы реестра, в его порядке и с повторами - это «веса» силуэта.
 */
export const resolveShapeIds = (shapes, knownIds) => {
	if (false === Array.isArray(shapes)) {
		return knownIds;
	}

	// Незнакомый строковый идентификатор сужается до Id только здесь: всё, что прошло фильтр, - из реестра
	const known = shapes.filter((shape) => knownIds.includes(/** @type {Id} */ (shape)));

	return (0 === known.length ? knownIds : /** @type {Id[]} */ (known));
};

/**
 * Создать функцию рождения частицы-силуэта: размер, скорость, палитра и силуэт - из диапазонов и набора параметров,
 * раскачивание, вращение и переворот - из motion вида. Частица появляется над верхним краем области - всегда заходит
 * на экран сверху; для статичного вида без анимации (isStatic) она распределяется по всей площади.
 *
 * @template {string} Id Тип идентификатора силуэта: надстройка передаёт реестр со своими идентификаторами.
 * @example
 * // Только кленовые листья длиной 40 px
 * createShapeParticleFactory({defaults: LEAF_DEFAULTS, shapes: LEAF_SHAPE_TRACERS})(1920, 1080, {shapes: ['maple'], minSize: 40, maxSize: 40}, false);
 *
 * @param {Object} kind Вид частиц: параметры по умолчанию, реестр силуэтов и движение.
 * @param {KindDefaults} kind.defaults
 * @param {Map<Id, ShapeTracer>} kind.shapes
 * @param {ShapeMotion} [kind.motion]
 *
 * @returns {(width: number, height: number, params: ShapeParams, isStatic: boolean) => Shape<Id>}
 */
export const createShapeParticleFactory = ({defaults, shapes, motion = {}}) => {
	const knownIds                                = Array.from(shapes.keys());
	const [minSwayAmplitude, maxSwayAmplitude]    = (motion.swayAmplitude ?? [DEFAULT_MIN_SWAY_AMPLITUDE, DEFAULT_MAX_SWAY_AMPLITUDE]);
	const [minSwayFrequency, maxSwayFrequency]    = (motion.swayFrequency ?? [DEFAULT_MIN_SWAY_FREQUENCY, DEFAULT_MAX_SWAY_FREQUENCY]);
	const [minRotationSpeed, maxRotationSpeed]    = (motion.rotationSpeed ?? [DEFAULT_MIN_ROTATION_SPEED, DEFAULT_MAX_ROTATION_SPEED]);
	const [minFlipFrequency, maxFlipFrequency]    = (motion.flipFrequency ?? [DEFAULT_MIN_FLIP_FREQUENCY, DEFAULT_MAX_FLIP_FREQUENCY]);
	const minOpacity                              = (motion.minOpacity ?? DEFAULT_MIN_OPACITY);
	/** @type {ShapeRange} */
	const swayAmplitudeRange                      = resolveRange(minSwayAmplitude, maxSwayAmplitude);
	/** @type {ShapeRange} */
	const swayFrequencyRange                      = resolveRange(minSwayFrequency, maxSwayFrequency);
	/** @type {ShapeRange} */
	const rotationSpeedRange                      = resolveRange(minRotationSpeed, maxRotationSpeed);
	/** @type {ShapeRange} */
	const flipFrequencyRange                      = resolveRange(minFlipFrequency, maxFlipFrequency);

	return (width, height, params, isStatic) => {
		const [minSize, maxSize]   = resolveRange((params.minSize ?? defaults.minSize), (params.maxSize ?? defaults.maxSize));
		const [minSpeed, maxSpeed] = resolveRange((params.minSpeed ?? defaults.minSpeed), (params.maxSpeed ?? defaults.maxSpeed));
		const size                 = getRandom(minSize, maxSize);
		const sizeRatio            = (0 === (maxSize - minSize) ? 1 : ((size - minSize) / (maxSize - minSize)));
		const palette              = resolveColorPalette(params.color, defaults.color);
		// resolveShapeIds оставляет только идентификаторы реестра - значит это они, Id, а не любые строки
		const chosen               = /** @type {Id[]} */ (resolveShapeIds(params.shapes, knownIds));
		const rotationSpeed        = (rotationSpeedRange[0] + getRandom(0, (rotationSpeedRange[1] - rotationSpeedRange[0])));

		return {
			x: getRandom(0, width),
			// Над краем частицы распределены так же равномерно, как по экрану, - плотность осадков сразу выходит на рабочую
			y: (isStatic ? getRandom(0, height) : getRandom(-height, -(size / 2))),
			radius:        (size / 2),
			size,
			speed:         getRandom(minSpeed, maxSpeed),
			// Мелкая частица «дальше» - прозрачнее, крупная непрозрачна
			opacity:       (minOpacity + ((1 - minOpacity) * sizeRatio)),
			swayAmplitude: getRandom(...swayAmplitudeRange),
			swayFrequency: getRandom(...swayFrequencyRange),
			swayPhase:     getRandom(0, (2 * Math.PI)),
			// Крутится в обе стороны с равной вероятностью
			rotation:      getRandom(0, (2 * Math.PI)),
			rotationSpeed: ((0 === rotationSpeed || 0.5 > Math.random()) ? rotationSpeed : (-rotationSpeed)),
			flipPhase:     getRandom(0, (2 * Math.PI)),
			flipFrequency: getRandom(...flipFrequencyRange),
			// Только родилась - лежит всей плоскостью к зрителю
			flip:          1,
			colorIndex:    pickColorIndex(palette),
			shape:         chosen[Math.floor(Math.random() * chosen.length)],
		};
	};
};

/**
 * Сместить частицу-силуэт на один кадр: падение, раскачивание, снос ветром, вращение и переворот, заворот за края экрана,
 * оседание на ковре.
 *
 * @template [Id=ShapeId] Тип идентификатора силуэта (см. Shape).
 * @param {Shape<Id>} particle
 * @param {number} deltaSeconds
 * @param {number} wind
 * @param {number} width
 * @param {number} height
 * @param {boolean} [isSpawning] Появляются ли новые частицы.
 * @param {FallSurface<Shape<Id>>|null} [surface] Покров, на который оседает частица; null - улетает за край экрана.
 * @param {import('./particle.js').Platform<Shape<Id>>[]} [platforms] Спокойные платформы кадра (settleOn).
 *
 * @returns {boolean} Осталась ли частица в потоке: false - улетела за нижнюю границу и не будет перерождена.
 */
export const moveShapeParticle = (particle, deltaSeconds, wind, width, height, isSpawning = true, surface = null, platforms = []) => {
	particle.rotation  = (particle.rotation + (particle.rotationSpeed * deltaSeconds));
	particle.flipPhase = (particle.flipPhase + (particle.flipFrequency * deltaSeconds));
	particle.flip      = Math.cos(particle.flipPhase);

	return moveFallingParticle(particle, deltaSeconds, wind, width, height, isSpawning, surface, platforms);
};

/**
 * Нарисовать силуэт: залитый контур своего реестра - повёрнутый на shape.rotation и суженный переворотом shape.flip.
 * Силуэт переводится в единичные координаты (длина 1), поэтому масштабируется на shape.size с учётом масштаба
 * трассировщика: широкие силуэты при той же длине рисуются мельче, чтобы не выбиваться из потока.
 * Незнакомый силуэт рисуется первым контуром реестра.
 *
 * @template [Id=ShapeId] Тип идентификатора силуэта (см. Shape).
 * @param {CanvasRenderingContext2D} context
 * @param {DrawableShape<Id>} shape
 * @param {string} color
 * @param {Map<Id, ShapeTracer>} tracers Реестр силуэтов вида.
 * @param {number} [opacity] Множитель прозрачности частицы: прозрачность слоя при отрисовке (1 - частица со своей прозрачностью).
 * @param {number} [minFlipWidth] Минимальная видимая ширина при перевороте (см. ShapeMotion.minFlipWidth).
 */
export const drawShape = (context, shape, color, tracers, opacity = 1, minFlipWidth = DEFAULT_MIN_FLIP_WIDTH) => {
	// Видимая ширина меняется по перевороту - от minFlipWidth до полной
	const flipWidth = (minFlipWidth + ((1 - minFlipWidth) * Math.abs(shape.flip)));
	const tracer    = resolveTracer(tracers, shape.shape);
	const drawSize  = (shape.size * tracer.scale);

	context.globalAlpha = (shape.opacity * opacity);
	context.fillStyle   = color;
	context.save();
	context.translate(shape.x, shape.y);
	context.rotate(shape.rotation);
	// Отрицательный масштаб по горизонтали отражает силуэт: частица повернулась другой стороной
	context.scale((flipWidth * drawSize * (0 <= shape.flip ? 1 : -1)), drawSize);
	tracer.trace(context);
	context.fill();
	context.restore();
};

/**
 * Нарисовать все частицы-силуэты: каждая - залитым контуром своего реестра, в повороте, с переворотом и со своей
 * прозрачностью; прозрачность умножается на прозрачность слоя.
 *
 * @template [Id=ShapeId] Тип идентификатора силуэта (см. Shape).
 * @param {CanvasRenderingContext2D} context
 * @param {Shape<Id>[]} particles
 * @param {string[]} palette
 * @param {Map<Id, ShapeTracer>} tracers Реестр силуэтов вида.
 * @param {number} [_pixelRatio] Не используется: силуэты рисуются путями в CSS-пикселях. Нужен для сигнатуры renderParticles.
 * @param {number} [opacity] Прозрачность слоя (параметр opacity), множитель прозрачности частицы.
 * @param {number} [minFlipWidth] Минимальная видимая ширина при перевороте (см. ShapeMotion.minFlipWidth).
 */
export const renderShapes = (context, particles, palette, tracers, _pixelRatio = 1, opacity = 1, minFlipWidth = DEFAULT_MIN_FLIP_WIDTH) => {
	for (const particle of particles) {
		drawShape(context, particle, palette[particle.colorIndex % palette.length], tracers, opacity, minFlipWidth);
	}
};

/**
 * SVG-путь трассировщика - в тех же единичных координатах, что и на canvas (длина 1), поэтому иконке хватает
 * viewBox вокруг контура. Контур тот же, что рисует падающие частицы, - кнопки осадков рисуются тем же силуэтом.
 *
 * @example
 * <svg viewBox="-0.55 -0.55 1.1 1.1"><path :d="getShapePath(tracer)" /></svg>
 *
 * @param {ShapeTracer} tracer
 *
 * @returns {string} Атрибут d элемента <path>.
 */
export const getShapePath = (tracer) => {
	/** Команды пути по порядку. */
	const commands = /** @type {string[]} */ ([]);

	tracer.trace({
		beginPath:     () => {},
		moveTo:        (x, y) => commands.push(`M${formatPathCoordinate(x)} ${formatPathCoordinate(y)}`),
		lineTo:        (x, y) => commands.push(`L${formatPathCoordinate(x)} ${formatPathCoordinate(y)}`),
		bezierCurveTo: (cx1, cy1, cx2, cy2, x, y) => commands.push(`C${formatPathCoordinate(cx1)} ${formatPathCoordinate(cy1)} ${formatPathCoordinate(cx2)} ${formatPathCoordinate(cy2)} ${formatPathCoordinate(x)} ${formatPathCoordinate(y)}`),
		closePath:     () => commands.push('Z'),
	});

	return commands.join(' ');
};

/**
 * Создать ковёр из осевших силуэтов вдоль нижнего края экрана: долетевшие частицы ложатся на него своими контурами
 * и копятся, а ковёр тает, поэтому не закрывает контент. Рельеф - как у снежного покрова: где частицы падают чаще,
 * вырастают «горки», а промежутки тают; осевшие тонут вместе с ковром и уходят в землю, полная колонка уплотняется
 * (см. createCarpet).
 *
 * @template [Id=ShapeId] Тип идентификатора силуэта (см. Shape).
 * @example
 * const carpet = createShapeCarpet(window.innerWidth, {maxHeight: 20}, tracers);
 * carpet.deposit(200, particle); // частица осела в колонке 200
 * carpet.melt(1 / 60, false);    // прошёл кадр
 *
 * @param {number} width Ширина ковра, px.
 * @param {import('./snowSurface.js').SettleParams} params Настройки оседания.
 * @param {Map<Id, ShapeTracer>} tracers Реестр силуэтов вида: осевшие рисуются своими контурами.
 *
 * @returns {ShapeCarpet<Id>}
 */
export const createShapeCarpet = (width, params, tracers) => {
	/** @type {import('./carpet.js').CarpetOptions<Shape<Id>, {shape: Id, flip: number}>} */
	const options = {
		depositSize: SHAPE_DEPOSIT_SIZE,
		// Поза покоя продолжает посадочную: в момент касания ковра частица не «щёлкает» в случайную позу, а мягко
		// доваливается до неё за доезд (createCarpet transition)
		settle: (particle) => ({
			size:        particle.size,
			shape:       particle.shape,
			colorIndex:  particle.colorIndex,
			baseOpacity: particle.opacity,
			groundSink:  GROUND_SINK,
			// Горизонтально, с небольшим наклоном в любую сторону; вершиной влево или вправо - как ближе к посадочной
			// позе, чтобы доваливаться меньше чем на четверть оборота
			rotation:    resolveLyingRotation(particle.rotation, MAX_GROUND_TILT),
			// Плашмя, той стороной, какой частица была повёрнута в момент касания
			flip:        ((particle.flip < 0 ? -1 : 1) * getRandom(MIN_LYING_FLIP, 1)),
			// Касание: центр в радиусе над ковром; переворот и утопленность едут до покоя без своей скорости
			from:        {rotation: particle.rotation, flip: particle.flip, groundSink: TOUCH_SINK},
			// Вращение в касании - как у падающего листа: доезд гасит его плавно, без рывка
			fromSpeed:   {rotation: particle.rotationSpeed},
		}),
		// Прозрачность частицы (с таянием у земли) и ковра перемножаются внутри drawShape
		draw:   (context, record, paint) => drawShape(context, record, (null === paint.color ? paint.palette[record.colorIndex % paint.palette.length] : paint.color), tracers, paint.opacity),
	};

	return createCarpet(width, params, options);
};

/**
 * Создать вид осадков из векторных силуэтов - «ядро падения плоских контуров»: частицы рождаются и движутся как лист
 * (падение, раскачивание, ветер, края экрана, вращение, переворот вокруг продольной оси, мягкое завершение),
 * а рисуются залитыми контурами из реестра - так из одного ядра получаются новые виды: осень (листья), весна (лепестки),
 * достаточно заменить реестр контуров, палитру и движение.
 *
 * @example
 * import {createFall, createShapeFallKind} from 'seasons-fall';
 *
 * const kind = createShapeFallKind({id: 'petals', defaults, density, shapes: petalTracers});
 *
 * createFall(kind).start();
 *
 * @template {string} Id Тип идентификатора силуэта: надстройка передаёт реестр со своими идентификаторами.
 * @param {ShapeFallKindOptions<Id>} options
 *
 * @returns {FallKind<Shape<Id>>}
 */
export const createShapeFallKind = ({id, defaults, density, shapes, motion = {}, surface = 'carpet'}) => {
	const minFlipWidth = (motion.minFlipWidth ?? DEFAULT_MIN_FLIP_WIDTH);

	return {
		id,
		defaults,
		density,

		createParticle: createShapeParticleFactory({defaults, shapes, motion}),
		moveParticle:   moveShapeParticle,

		/** Нарисовать все частицы залитыми контурами - в повороте, с переворотом и со своей прозрачностью. */
		renderParticles: (context, particles, palette, pixelRatio = 1, opacity = 1) => renderShapes(context, particles, palette, shapes, pixelRatio, opacity, minFlipWidth),

		/** На что частицы оседают при settle: ковёр из самих частиц (по умолчанию) либо ничего. */
		createSurface: ('carpet' === surface
			? (width, settleParams) => createShapeCarpet(width, settleParams, shapes)
			: undefined),
	};
};
