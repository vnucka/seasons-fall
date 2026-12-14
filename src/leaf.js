import {DEFAULT_Z_INDEX} from './particle.js';
import {createShapeParticleFactory, drawShape, getShapePath, moveShapeParticle} from './shape.js';

/** Осенняя палитра листьев по умолчанию: от золотого до багряного. */
export const LEAF_COLORS = ['#f2c14e', '#e8a33d', '#d97b29', '#c9552b', '#b83b1e', '#8f3a1f'];

/**
 * Идентификатор силуэта листа: `oval` — округлый лист, `maple` — клён, `oak` — дуб с округлыми лопастями,
 * `birch` — вытянутый лист с зубчатым краем (берёза, лещина).
 *
 * @typedef {'oval'|'maple'|'oak'|'birch'} LeafShapeId
 */

/**
 * Силуэты листьев по умолчанию: все четыре попадаются одинаково часто.
 *
 * @type {LeafShapeId[]}
 */
export const LEAF_SHAPES = ['oval', 'maple', 'oak', 'birch'];

/** Минимальная длина листа по умолчанию, px. */
const DEFAULT_MIN_SIZE = 14;

/** Максимальная длина листа по умолчанию, px. */
const DEFAULT_MAX_SIZE = 32;

/** Минимальная скорость падения по умолчанию, px/с. */
const DEFAULT_MIN_SPEED = 30;

/** Максимальная скорость падения по умолчанию, px/с. */
const DEFAULT_MAX_SPEED = 70;

/** Сила ветра по умолчанию, px/с: листья легче снежинок, ветер сносит их сильнее. */
const DEFAULT_WIND = 25;

/** Кончик листа в единичных координатах: верх пластинки, к нему сходятся обе стороны. */
const TIP_Y = (-0.5);

/** Низ черешка в единичных координатах листа. */
const STEM_BOTTOM = 0.5;

/**
 * Верх черешка округлого листа в единичных координатах: выше начинается пластинка.
 */
const STEM_TOP = 0.32;

/**
 * Половина ширины черешка в единичных координатах листа.
 */
const STEM_HALF_WIDTH = 0.03;

/**
 * Параметры листьев по умолчанию: вид осадков «листья» подставляет их, пока не заданы свои.
 *
 * @type {import('./particle.js').KindDefaults}
 */
export const LEAF_DEFAULTS = {
	minSize:  DEFAULT_MIN_SIZE,
	maxSize:  DEFAULT_MAX_SIZE,
	minSpeed: DEFAULT_MIN_SPEED,
	maxSpeed: DEFAULT_MAX_SPEED,
	wind:     DEFAULT_WIND,
	color:    LEAF_COLORS,
	zIndex:   DEFAULT_Z_INDEX,
};

/**
 * Интерфейс параметров листопада: общие параметры осадков (см. FallParams) плюс силуэты листьев.
 *
 * @typedef {import('./particle.js').FallParams & {shapes?: LeafShapeId[]}} LeafParams
 */

/**
 * Интерфейс листа: всё, что нужно слою от частицы (см. Particle), плюс вращение и переворот самого листа.
 * Идентификатор силуэта - листовой: ядро параметризовано им, поэтому форма листа не «растекается» до string.
 *
 * @typedef {import('./shape.js').Shape<LeafShapeId>} Leaf
 */

/**
 * Интерфейс рисуемого листа — то, что нужно для отрисовки: подходит и падающему листу, и осевшему.
 *
 * @typedef {import('./shape.js').DrawableShape<LeafShapeId>} LeafShape
 */

/** @typedef {import('./shape.js').ShapePathSink} LeafPathSink */
/** @typedef {import('./shape.js').ShapeTracer} LeafShapeTracer */
/** @typedef {import('./shape.js').ShapeOutlineSegment} LeafOutlineSegment */

/**
 * Правая половина контура листа без округлого: кубические кривые Безье от кончика (0, −0.5) вниз
 * до верха черешка (STEM_HALF_WIDTH, y). Левая половина зеркальна.
 * Контуры перерисованы по референсам: опорные точки сняты с них и заново соединены кривыми.
 *
 * @typedef {import('./shape.js').ShapeOutlineSegment[]} LeafHalfOutline
 */

/**
 * Правая половина контура кленового листа: высокая верхняя лопасть, широкая боковая и нижняя лопасть,
 * между ними выемки; низ боковой и верхней лопастей — прямые, как у настоящего клёна.
 *
 * @type {LeafHalfOutline}
 */
const MAPLE_HALF = [
	// Правая сторона верхней лопасти — до выемки
	[0.121, -0.44, 0.183, -0.339, 0.218, -0.218],
	// Выемка — и выход на верхний край боковой лопасти
	[0.227, -0.193, 0.246, -0.177, 0.273, -0.174],
	// Верхний край боковой лопасти
	[0.333, -0.17, 0.388, -0.142, 0.435, -0.105],
	// К кончику боковой лопасти — самой широкой точке листа
	[0.46, -0.085, 0.503, -0.045, 0.5, -0.026],
	// Нижний край боковой лопасти — прямой, внутрь
	[0.46, 0.035, 0.414, 0.093, 0.356, 0.138],
	// К талии — плавной выемке между боковой и нижней лопастями
	[0.311, 0.173, 0.287, 0.226, 0.288, 0.282],
	// Нижний наружный угол лопасти
	[0.288, 0.32, 0.275, 0.382, 0.241, 0.382],
	// Нижний край лопасти — к черешку
	[0.15, 0.383, 0.085, 0.345, STEM_HALF_WIDTH, 0.26],
];

/**
 * Правая половина контура дубового листа: круглая верхняя лопасть и три пары округлых лопастей,
 * каждая — с прямым нижним краем и глубокими выемками между ними.
 *
 * @type {LeafHalfOutline}
 */
const OAK_HALF = [
	// Верхняя лопасть — круглая, с вертикальной правой стороной
	[0.051, -0.498, 0.092, -0.43, 0.092, -0.39],
	// Небольшой уступ наружу и выемка
	[0.092, -0.368, 0.108, -0.358, 0.129, -0.362],
	// Верхний край верхней боковой лопасти — выпуклый
	[0.165, -0.382, 0.25, -0.425, 0.293, -0.388],
	// Скруглённый угол и правая сторона лопасти
	[0.315, -0.36, 0.315, -0.325, 0.292, -0.297],
	// Нижний край лопасти — прямой, к глубокой выемке
	[0.256, -0.256, 0.19, -0.182, 0.184, -0.168],
	// Верхний край нижней боковой лопасти — самой широкой
	[0.215, -0.17, 0.305, -0.215, 0.365, -0.166],
	// Скруглённый угол и правая сторона лопасти
	[0.388, -0.129, 0.383, -0.086, 0.35, -0.057],
	// Нижний край лопасти — длинный прямой, к выемке
	[0.28, 0, 0.19, 0.075, 0.14, 0.143],
	// Верхний край нижней лопасти
	[0.17, 0.138, 0.225, 0.126, 0.26, 0.161],
	// Скруглённый угол и правая сторона лопасти
	[0.272, 0.186, 0.268, 0.211, 0.248, 0.232],
	// Нижний край лопасти — прямой
	[0.21, 0.268, 0.171, 0.304, 0.131, 0.341],
	// К черешку
	[0.099, 0.37, 0.06, 0.387, STEM_HALF_WIDTH, 0.392],
];

/**
 * Правая половина контура берёзового листа: узкий кончик, край ступенями — каждый зуб выступает наружу
 * больше предыдущего, самое широкое место в нижней трети, снизу — плавный свод к черешку.
 *
 * @type {LeafHalfOutline}
 */
const BIRCH_HALF = [
	// Кончик
	[0.014, -0.488, 0.023, -0.466, 0.029, -0.448],
	// Зуб 1
	[0.036, -0.448, 0.049, -0.437, 0.049, -0.429],
	[0.046, -0.41, 0.045, -0.388, 0.051, -0.367],
	// Зуб 2
	[0.058, -0.367, 0.071, -0.358, 0.072, -0.351],
	[0.071, -0.33, 0.079, -0.308, 0.095, -0.295],
	// Зуб 3
	[0.103, -0.296, 0.119, -0.288, 0.12, -0.281],
	[0.12, -0.259, 0.123, -0.235, 0.139, -0.22],
	// Зуб 4
	[0.152, -0.213, 0.18, -0.203, 0.181, -0.197],
	[0.181, -0.173, 0.188, -0.148, 0.206, -0.132],
	// Зуб 5
	[0.222, -0.124, 0.252, -0.118, 0.256, -0.11],
	[0.259, -0.082, 0.267, -0.039, 0.292, -0.021],
	// Зуб 6
	[0.3, -0.023, 0.313, -0.019, 0.315, -0.015],
	[0.327, 0.009, 0.326, 0.038, 0.324, 0.064],
	// Зуб 7 — самый широкий
	[0.325, 0.075, 0.334, 0.09, 0.335, 0.098],
	// Свод основания — к черешку
	[0.2, 0.27, 0.07, 0.318, STEM_HALF_WIDTH, 0.4],
];

/**
 * Обвести контур округлого листа в единичных координатах: низ черешка в точке (0, 0.5), кончик вверху (0, −0.5), длина 1.
 * Черешок — узкий хвостик внизу: по нему лист узнаётся даже в мелком размере. Пластинка с округлым основанием,
 * самым широким местом чуть ниже середины и острым кончиком.
 *
 * @param {import('./shape.js').ShapePathSink} sink
 */
const traceOvalLeaf = (sink) => {
	sink.beginPath();

	// Черешок
	sink.moveTo((-STEM_HALF_WIDTH), STEM_BOTTOM);
	sink.lineTo((-STEM_HALF_WIDTH), STEM_TOP);

	// Левая сторона
	sink.bezierCurveTo(-0.3, 0.22, -0.2, -0.18, 0, TIP_Y);

	// Правая сторона чуть выпуклее левой: лист слегка изогнут, чтобы переворот на другую сторону был заметен
	sink.bezierCurveTo(0.24, -0.18, 0.38, 0.24, STEM_HALF_WIDTH, STEM_TOP);
	sink.lineTo(STEM_HALF_WIDTH, STEM_BOTTOM);
	sink.closePath();
};

/**
 * Отразить правую половину контура на левую: кривые идут в обратном порядке, x меняет знак,
 * рулевые точки меняются местами — кривая, ведущая в точку, остаётся кривой, ведущей в точку.
 *
 * @param {LeafHalfOutline} half
 *
 * @returns {LeafHalfOutline}
 */
const mirrorHalfOutline = (half) => {
	/** Все точки контура по порядку — от кончика до верха черешка. */
	const points = [[0, TIP_Y], ...half.map((segment) => [segment[4], segment[5]])];

	/**
	 * Зеркальный отрезок: та же кривая, но идущая в обратную сторону — в точку, где она начиналась.
	 *
	 * @param {import('./shape.js').ShapeOutlineSegment} segment
	 * @param {number} index Порядковый номер отрезка в обратном порядке.
	 *
	 * @returns {import('./shape.js').ShapeOutlineSegment}
	 */
	const mirrorSegment = (segment, index) => {
		const end = points[half.length - index - 1];

		return [(-segment[2]), segment[3], (-segment[0]), segment[1], (-end[0]), end[1]];
	};

	return half.slice().reverse().map(mirrorSegment);
};

/**
 * Обвести контур листа по правой половине: кончик, правая сторона, черешок, зеркальная левая сторона.
 *
 * @param {import('./shape.js').ShapePathSink} sink
 * @param {LeafHalfOutline} half
 */
const traceHalfOutlineLeaf = (sink, half) => {
	sink.beginPath();
	sink.moveTo(0, TIP_Y);

	for (const segment of half) {
		sink.bezierCurveTo(...segment);
	}

	// Черешок
	sink.lineTo(STEM_HALF_WIDTH, STEM_BOTTOM);
	sink.lineTo((-STEM_HALF_WIDTH), STEM_BOTTOM);
	sink.lineTo((-STEM_HALF_WIDTH), half[half.length - 1][5]);

	for (const segment of mirrorHalfOutline(half)) {
		sink.bezierCurveTo(...segment);
	}

	sink.closePath();
};

/**
 * Масштаб кленового листа: он единственный столь же широк, сколь длинен, — площадь у него вдвое больше, чем у округлого
 * листа той же длины, и в листопаде он сильно выбивался. Рисуется мельче, чтобы по площади сравняться с берёзовым листом.
 */
const MAPLE_SCALE = 0.8;

/**
 * Масштаб дубового листа: тоже шире остальных, но ненамного — чуть мельче, чтобы не казаться крупней.
 */
const OAK_SCALE = 0.9;

/**
 * Силуэт округлого листа — эталон: его длина и есть длина листа; им рисуется и незнакомый силуэт.
 *
 * @type {import('./shape.js').ShapeTracer}
 */
const OVAL_LEAF = {trace: traceOvalLeaf, scale: 1};

/**
 * Силуэты листьев по идентификатору. Округлый и берёзовый рисуются в свою длину (масштаб 1).
 * Округлый стоит первым — он рисуется, когда идентификатор незнаком реестру.
 *
 * @type {Map<LeafShapeId, import('./shape.js').ShapeTracer>}
 */
export const LEAF_SHAPE_TRACERS = new Map([
	['oval', OVAL_LEAF],
	['maple', {trace: (context) => traceHalfOutlineLeaf(context, MAPLE_HALF), scale: MAPLE_SCALE}],
	['oak', {trace: (context) => traceHalfOutlineLeaf(context, OAK_HALF), scale: OAK_SCALE}],
	['birch', {trace: (context) => traceHalfOutlineLeaf(context, BIRCH_HALF), scale: 1}],
]);

/**
 * Создать лист со случайными параметрами: размер, скорость, палитра и силуэт — из диапазонов и набора параметров.
 * Лист появляется над верхним краем области — листья всегда заходят на экран сверху;
 * для статичного листопада без анимации (isStatic) он распределяется по всей площади.
 *
 * @example
 * // Только кленовые листья длиной 40 px
 * createLeaf(1920, 1080, {shapes: ['maple'], minSize: 40, maxSize: 40}, false);
 *
 * @type {(width: number, height: number, params: LeafParams, isStatic: boolean) => Leaf}
 */
export const createLeaf = createShapeParticleFactory({defaults: LEAF_DEFAULTS, shapes: LEAF_SHAPE_TRACERS});

/**
 * Сместить лист на один кадр: падение, раскачивание, снос ветром, вращение и переворот, заворот за края экрана,
 * оседание на ковре.
 *
 * @type {(leaf: Leaf, deltaSeconds: number, wind: number, width: number, height: number, isSpawning?: boolean, surface?: import('./particle.js').FallSurface<Leaf>|null) => boolean}
 */
export const moveLeaf = moveShapeParticle;

/**
 * Нарисовать лист: сплошной силуэт своего очертания — с черешком, без прожилков, — повёрнутый на leaf.rotation
 * и суженный переворотом leaf.flip. Лист переводится в единичные координаты (длина 1), поэтому масштабируется на leaf.size
 * с учётом масштаба силуэта: широкий клён и дуб при той же длине рисуются мельче, чтобы не выбиваться из листопада.
 * Незнакомый силуэт рисуется округлым листом.
 *
 * @param {CanvasRenderingContext2D} context
 * @param {LeafShape} leaf
 * @param {string} color
 * @param {number} [opacity] Множитель прозрачности листа: прозрачность слоя при отрисовке (1 — лист со своей прозрачностью).
 */
export const drawLeaf = (context, leaf, color, opacity = 1) => drawShape(context, leaf, color, LEAF_SHAPE_TRACERS, opacity);

/**
 * SVG-путь силуэта листа — в тех же единичных координатах, что и на canvas: кончик в (0, −0.5), низ черешка в (0, 0.5),
 * длина 1, поэтому хватает viewBox="-0.55 -0.55 1.1 1.1". Контур тот же, что рисует падающие листья, — кнопки листопада
 * рисуются своим же клёном. Незнакомый силуэт — округлый лист.
 *
 * @example
 * <svg viewBox="-0.55 -0.55 1.1 1.1"><path :d="getLeafShapePath('maple')" /></svg>
 *
 * @param {LeafShapeId} shape
 *
 * @returns {string} Атрибут d элемента <path>.
 */
export const getLeafShapePath = (shape) => getShapePath(LEAF_SHAPE_TRACERS.get(shape) ?? OVAL_LEAF);
