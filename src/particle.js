/** z-index слоя осадков по умолчанию: выше контента, ниже модальных окон. */
export const DEFAULT_Z_INDEX = 1000;

/** Множитель скорости осадков по умолчанию: 1 — частицы падают со скоростью из параметров. */
const DEFAULT_SPEED_MULTIPLIER = 1;

/** Плотность пикселей слоя по умолчанию: 1 — canvas в CSS-пикселях, без Retina-масштабирования. */
const DEFAULT_PIXEL_RATIO = 1;

/** Максимальная плотность пикселей слоя: 2 — Retina; плотнее экраны не делают, а память под canvas растёт как квадрат плотности. */
const MAX_PIXEL_RATIO = 2;

/** Предел кадров в секунду по умолчанию. */
const DEFAULT_FPS = 60;

/** Минимальный предел кадров в секунду: кадр длиннее 0.05 с слой уже не отсчитывает целиком, поэтому ниже движение замедлялось бы. */
const MIN_FPS = 20;

/** Максимальный предел кадров в секунду: чаще refresh rate экранов не бывает, а нагрузку на процессор он растит. */
const MAX_FPS = 120;

/** Прозрачность слоя частиц по умолчанию: 1 — осадки непрозрачны. */
const DEFAULT_OPACITY = 1;

/**
 * Максимальное количество частиц для явно заданного count. 2000 — это уже «пурга» снега и «лавина» листьев
 * (листьям комфортно до ~500), а десятки тысяч частиц занимают весь кадр и вешают страницу. Автоматический счёт
 * ограничен плотностью вида (FallDensity.maxCount) и до этого предела не доходит.
 */
export const MAX_COUNT = 2000;

/**
 * Есть ли в окружении документ: осадки рисуются на canvas и не запускаются там, где документа нет (сервер, SSR).
 *
 * @returns {boolean}
 */
export const hasDocument = () => {
	return ('undefined' !== typeof document && 'undefined' !== typeof window);
};

/**
 * Интерфейс частицы осадков — общее для снежинки, листа и любого другого вида:
 * именно это нужно слою, чтобы двигать частицу, заворачивать за края экрана и осаждать её.
 *
 * @typedef {Object} Particle
 * @property {number} x Позиция по горизонтали, px.
 * @property {number} y Позиция по вертикали, px.
 * @property {number} radius Радиус частицы, px: половина диаметра снежинки, половина длины листа. По нему считаются края экрана и оседание.
 * @property {number} speed Скорость падения, px/с.
 * @property {number} swayAmplitude Амплитуда раскачивания, px.
 * @property {number} swayFrequency Угловая частота раскачивания, rad/с.
 * @property {number} swayPhase Фаза раскачивания, rad.
 * @property {number} colorIndex Индекс цвета частицы в палитре осадков (см. resolveColorPalette).
 * @property {number} opacity Прозрачность: от 0 (невидима) до 1 (непрозрачна).
 */

/**
 * Интерфейс параметров осадков — общий для всех видов (снег, листья, пух).
 * Значения по умолчанию, кроме speedMultiplier и zIndex, у каждого вида свои.
 *
 * @typedef {Object} FallParams
 * @property {number} [count] Количество частиц (снежинок, листьев, пушинок). Если не задано — рассчитывается по площади экрана.
 * Явное значение обрезается до 0…MAX_COUNT (2000) — предел защищает страницу от случайной перегрузки: десятки тысяч частиц
 * занимают весь кадр. Меняется на лету.
 * @property {boolean|import('./snowSurface.js').SettleParams} [settle] Оседают ли частицы внизу экрана:
 * снег — «барханами», листья и пух — ковром. Осевшее наращивает покров, который тает со временем и не вырастает выше заданного максимума.
 * true — с настройками по умолчанию, объект — с настройками (максимальная толщина, скорость таяния).
 * По умолчанию выключено: частицы улетают за нижний край. У вида без покрова (surface: null) параметр ни на что не влияет.
 * @property {number} [minSize] Минимальный размер частицы, px: для снежинки — диаметр, для листа — длина, для пушинки — размер. По умолчанию зависит от вида.
 * @property {number} [maxSize] Максимальный размер частицы, px. По умолчанию зависит от вида.
 * @property {number} [minSpeed] Минимальная скорость падения, px/с. По умолчанию зависит от вида.
 * @property {number} [maxSpeed] Максимальная скорость падения, px/с. По умолчанию зависит от вида.
 * @property {number} [speedMultiplier] Множитель скорости осадков: 1 — как задано minSpeed/maxSpeed, 2 — вдвое быстрее,
 * 0.5 — вдвое медленнее. Масштабирует всё движение частиц (падение, раскачивание, снос ветром, вращение), поэтому траектории
 * остаются теми же. Неположительные и неконечные значения считаются равными 1. По умолчанию 1.
 * @property {number|import('./wind.js').WindRange} [wind] Ветер, px/с. Число — постоянная сила: положительная — вправо,
 * отрицательная — влево; дует порывами — нарастает и стихает, не меняя направления. Объект {min, max} — «гуляющий» ветер:
 * случайно то усиливается, то стихает и меняет направление, оставаясь в диапазоне от min до max (см. createRandomWind).
 * По умолчанию зависит от вида.
 * @property {string|string[]} [color] Цвет частиц (любой CSS-цвет) либо палитра — тогда цвет каждой частицы выбирается из неё случайно.
 * По умолчанию зависит от вида.
 * @property {number} [opacity] Прозрачность падающих частиц: 1 — непрозрачны, 0.5 — вполовину прозрачны. Это множитель
 * прозрачности каждой частицы, поэтому игра «мелкая частица дальше — прозрачнее» сохраняется: слой лишь бледнеет целиком.
 * На покров при оседании (settle) не влияет — у покрова своя прозрачность в его настройках. Конечные значения обрезаются
 * до 0…1, всё остальное — как 1. По умолчанию 1. Меняется на лету.
 * @property {number} [zIndex] z-index слоя осадков. По умолчанию 1000: выше контента, ниже модальных окон.
 * @property {number} [pixelRatio] Плотность пикселей слоя: во сколько раз canvas крупнее своих CSS-размеров — 1 рисует
 * в CSS-пикселях, 2 в Retina-чёткости. Это предел: плотность не бывает выше экранной, поэтому на обычном экране слой
 * всегда рисуется как 1, а на Retina — не выше заданного. Конечные значения обрезаются до 1…2, всё остальное — как 1.
 * По умолчанию 1 — самый дешёвый режим: память под canvas растёт как квадрат плотности (слой 1440 × 900 — около 5 МБ
 * при 1 и около 21 МБ при 2), поэтому плотность 2 включают, когда чёткость важнее памяти. Меняется на лету.
 * @property {number} [fps] Предел кадров в секунду: 60 — как у большинства анимаций, 120 — плавнее на экранах 120 Гц;
 * на экране 60 Гц значение 120 ничего не меняет — кадров не больше частоты экрана. Кадры чаще предела пропускаются,
 * а движение считается по времени, поэтому траектории те же. Конечные положительные значения обрезаются до 20…120,
 * всё остальное — как 60. Чем ниже предел, тем меньше нагрузка на процессор. По умолчанию 60. Меняется на лету.
 * @property {string|string[]} [exclude] CSS-селекторы элементов, над которыми осадки не рисуются: один селектор либо массив.
 * Прямоугольники измеряются каждый кадр, поэтому области следуют за элементами при любом скролле и ресайзе. Ненайденные
 * элементы и некорректные селекторы игнорируются. По умолчанию выключено: слой рисуется по всему экрану. Меняется на лету.
 */

/**
 * Интерфейс параметров вида осадков по умолчанию: подставляется, пока пользователь не задал свои.
 *
 * @typedef {Object} KindDefaults
 * @property {number} minSize Минимальный размер частицы, px.
 * @property {number} maxSize Максимальный размер частицы, px.
 * @property {number} minSpeed Минимальная скорость падения, px/с.
 * @property {number} maxSpeed Максимальная скорость падения, px/с.
 * @property {number} wind Сила ветра, px/с.
 * @property {string|string[]} color Цвет частиц либо палитра.
 * @property {number} zIndex z-index слоя осадков.
 */

/**
 * Интерфейс плотности частиц вида: как считать их количество по площади экрана, если count не задан.
 *
 * @typedef {Object} FallDensity
 * @property {number} particleArea Площадь экрана, приходящаяся на одну частицу, px².
 * @property {number} minCount Минимальное количество частиц при автоматическом расчёте.
 * @property {number} maxCount Максимальное количество частиц при автоматическом расчёте.
 */

/**
 * Интерфейс того, на что оседают частицы: снежный покров («барханы»), ковёр из листьев.
 * Одинаков по форме у всех видов, поэтому слой работает с любым покровом одинаково.
 *
 * @template T Частица вида, которая оседает на покрове.
 *
 * @typedef {Object} FallSurface
 * @property {(x: number) => number} getHeight Толщина покрова в колонке x, px.
 * @property {(x: number, particle: T) => void} deposit Частица осела в колонке x: оставить на покрове свой вклад.
 * @property {(params: import('./snowSurface.js').SettleParams) => void} update Заменить настройки оседания (не заданные — по умолчанию).
 * @property {(deltaSeconds: number, isFinishing: boolean) => void} melt Уменьшиться за deltaSeconds; когда осадки закончились (isFinishing), покров тает быстрее.
 * @property {(context: CanvasRenderingContext2D, width: number, height: number, palette: string[], pixelRatio: number) => void} render Нарисовать
 * покров вдоль нижнего края слоя; pixelRatio — плотность пикселей слоя (1 — CSS-пиксели, 2 — Retina): нужна покрову
 * из картинок, чтобы подобрать спрайты, покровам из путей — нет.
 * @property {() => boolean} isEmpty Есть ли на покрове осадки.
 * @property {(width: number) => void} resize Подогнать покров под новую ширину экрана, сохранив осевшее.
 */

/**
 * Случайное число в диапазоне [min, max).
 *
 * @param {number} min
 * @param {number} max
 *
 * @returns {number}
 */
export const getRandom = (min, max) => {
	return (min + (Math.random() * (max - min)));
};

/**
 * Разрешить границы диапазона «минимум–максимум», защищаясь от перепутанных значений.
 *
 * @param {number} min
 * @param {number} max
 *
 * @returns {[number, number]}
 */
export const resolveRange = (min, max) => {
	return (min <= max ? [min, max] : [max, min]);
};

/**
 * Привести множитель скорости осадков к допустимому значению: конечное положительное число используется как есть,
 * всё остальное (не задано, ноль, отрицательное, бесконечность) — как 1, чтобы осадки не остановились и не прыгали.
 *
 * @param {number|undefined} multiplier
 *
 * @returns {number}
 */
export const resolveSpeedMultiplier = (multiplier) => {
	const value = (multiplier ?? DEFAULT_SPEED_MULTIPLIER);

	return (Number.isFinite(value) && 0 < value ? value : DEFAULT_SPEED_MULTIPLIER);
};

/**
 * Привести плотность пикселей слоя к допустимой: конечное число обрезается до 1…2, всё остальное (не задано, NaN,
 * бесконечность) — как 1. Ноль и отрицательные значения попадают под обрезку и тоже дают 1.
 *
 * @param {number|undefined} pixelRatio
 *
 * @returns {number}
 */
export const resolvePixelRatio = (pixelRatio) => {
	const value = (pixelRatio ?? DEFAULT_PIXEL_RATIO);

	return (Number.isFinite(value) ? Math.min(Math.max(value, DEFAULT_PIXEL_RATIO), MAX_PIXEL_RATIO) : DEFAULT_PIXEL_RATIO);
};

/**
 * Привести предел кадров в секунду к допустимому: конечное положительное число обрезается до 20…120, всё остальное
 * (не задано, ноль, отрицательное, NaN, бесконечность) — как 60.
 *
 * @param {number|undefined} fps
 *
 * @returns {number}
 */
export const resolveFps = (fps) => {
	const value = (fps ?? DEFAULT_FPS);

	return (Number.isFinite(value) && 0 < value ? Math.min(Math.max(value, MIN_FPS), MAX_FPS) : DEFAULT_FPS);
};

/**
 * Привести прозрачность слоя частиц к допустимой: конечное число обрезается до 0…1, всё остальное (не задано, NaN,
 * бесконечность) — как 1, чтобы осадки не исчезли от опечатки.
 *
 * @param {number|undefined} opacity
 *
 * @returns {number}
 */
export const resolveOpacity = (opacity) => {
	const value = (opacity ?? DEFAULT_OPACITY);

	return (Number.isFinite(value) ? Math.min(Math.max(value, 0), DEFAULT_OPACITY) : DEFAULT_OPACITY);
};

/**
 * Отбросить не заданные значения, чтобы они не перетирали уже установленные параметры.
 * Пригодится обёрткам над слоем (кнопкам, своим контроллерам): например, update(skipUndefinedParams({wind, settle}))
 * меняет только то, что действительно передали, а не заданное оставляет как было.
 *
 * @param {FallParams} params
 *
 * @returns {FallParams}
 */
export const skipUndefinedParams = (params) => {
	const definedEntries = Object.entries(params).filter(([, value]) => undefined !== value);

	return Object.fromEntries(definedEntries);
};

/**
 * Рассчитать количество частиц: явное значение, обрезанное до 0…MAX_COUNT (защита страницы от случайной перегрузки),
 * либо площадь экрана, делённая на площадь одной частицы, в пределах плотности вида.
 *
 * @param {number|undefined} count
 * @param {number} width
 * @param {number} height
 * @param {FallDensity} density
 *
 * @returns {number}
 */
export const resolveCount = (count, width, height, density) => {
	if (undefined !== count) {
		return (Number.isFinite(count) ? Math.min(Math.max(0, Math.floor(count)), MAX_COUNT) : 0);
	}

	const autoCount = ((width * height) / density.particleArea);

	return Math.round(Math.min(density.maxCount, Math.max(density.minCount, autoCount)));
};

/**
 * Разрешить палитру осадков: цвет из параметров (один или массив) либо палитра вида по умолчанию.
 *
 * @param {string|string[]|undefined} color
 * @param {string|string[]} defaultColor
 *
 * @returns {string[]}
 */
export const resolveColorPalette = (color, defaultColor) => {
	const source  = (undefined === color ? defaultColor : color);
	const palette = (Array.isArray(source) ? source : [source]);

	if (0 < palette.length) {
		return palette;
	}

	return (Array.isArray(defaultColor) ? defaultColor : [defaultColor]);
};

/**
 * Выбрать случайный индекс цвета в палитре — цвет, с которым родится частица.
 *
 * @param {string[]} palette
 *
 * @returns {number}
 */
export const pickColorIndex = (palette) => {
	return Math.floor((Math.random() * palette.length));
};

/**
 * Сместить падающую частицу на один кадр (падение, раскачивание, снос ветром) и завернуть за границы области,
 * чтобы осадки шли непрерывно. Нижняя граница — край экрана либо верх покрова (surface) в колонке частицы.
 * Пока появляются новые частицы, частица с покровом садится на него, как только её нижняя точка коснулась покрова,
 * и оставляет на нём свой вклад — остаётся лежать в точке касания, а не тонет в покрове на весь свой размер;
 * без покрова она уходит за край экрана целиком. Севшая (или ушедшая за край) частица возвращается наверх.
 * Если новые не появляются (осадки завершаются) — частица уходит за нижнюю границу целиком, ничего не оставляя
 * на тающем покрове, и покидает экран насовсем.
 *
 * @template {Particle} T Частица вида: падающая снежинка, лист, пушинка.
 * @param {T} particle
 * @param {number} deltaSeconds
 * @param {number} wind
 * @param {number} width
 * @param {number} height
 * @param {boolean} [isSpawning] Появляются ли новые частицы.
 * @param {FallSurface<T>|null} [surface] Покров, на который оседает частица; null — частица улетает за край экрана.
 *
 * @returns {boolean} Осталась ли частица в потоке: false — улетела за нижнюю границу и не будет перерождена.
 */
export const moveFallingParticle = (particle, deltaSeconds, wind, width, height, isSpawning = true, surface = null) => {
	const previousPhase = particle.swayPhase;

	particle.swayPhase = (previousPhase + (particle.swayFrequency * deltaSeconds));

	// Смещение от раскачивания — точный интеграл скорости A·cos(φ), поэтому не зависит от частоты кадров
	const swayOffset = (particle.swayAmplitude * (Math.sin(particle.swayPhase) - Math.sin(previousPhase)));

	particle.x += ((wind * deltaSeconds) + swayOffset);
	particle.y += (particle.speed * deltaSeconds);

	// Низ области: край экрана, а с покровом — его верх в колонке частицы
	const ground = (height - (null === surface ? 0 : surface.getHeight(particle.x)));

	// Пока появляются новые частицы, частица с покровом садится на него в момент касания — нижней точкой
	const isLanding = (null !== surface) && isSpawning && ((particle.y + particle.radius) >= ground);

	// Целиком за нижней границей: так частица уходит без покрова и при завершении осадков
	const hasLeft = ((particle.y - particle.radius) > ground);

	if (isLanding || hasLeft) {
		if (false === isSpawning) {
			return false;
		}

		// Частица села на покров — оставляет на нём свой вклад
		surface?.deposit(particle.x, particle);

		particle.y = -particle.radius;
	}

	// Ушедшую за боковой край частицу переносим на противоположную сторону
	if (particle.x + particle.radius < 0) {
		particle.x += (width + (2 * particle.radius));
	}
	else if (particle.x - particle.radius > width) {
		particle.x -= (width + (2 * particle.radius));
	}

	return true;
};
