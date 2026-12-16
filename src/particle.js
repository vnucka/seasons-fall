import {resolveExclusionSelectors} from './exclusion.js';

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

/** Масштаб вклада частицы в покров по умолчанию: 1 - как задано видом, без уменьшения. */
const DEFAULT_DEPOSIT_SCALE = 1;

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
 * @property {string|string[]|SettleOnParams} [settleOn] CSS-селекторы элементов, на которых оседают частицы («крыша»):
 * один селектор либо массив, либо объект с настройками (см. SettleOnParams). Снег копится на верхнем крае элемента,
 * а когда элемент сдвигается (скролл, layout, анимация) - крыша срывается частицами и падает вниз; после паузы покоя
 * копится заново. Работает вместе с settle и без него; до `maxHeight` (по умолчанию 10 px), тает по приходу снега,
 * как земляной покров, - оттого остаётся барханами, а не ровной полосой. У вида без покрова (createSurface не задан)
 * параметр ни на что не влияет. Меняется на лету.
 */

/**
 * Интерфейс настроек оседания на элементы (параметр settleOn): настройки покрова (см. SettleParams)
 * плюс селекторы элементов и пауза покоя.
 *
 * Покров платформы по умолчанию тоньше земляного (maxHeight 10 px) и принимает вклад частиц вдвое мельче (depositScale 0.5),
 * а тает по приходу снега, как и он, только мягче (meltRate подбирается сам): крыша держится барханами, пока идут осадки,
 * и не «кипит» волнами; meltRate 0 - не тает до завершения (finish).
 *
 * @typedef {Object} SettleOnParams
 * @property {string|string[]} selectors CSS-селекторы элементов-платформ: один селектор либо массив.
 * @property {number} [calmSeconds] Секунды покоя элемента, после которых на нём начинает копиться крыша:
 * пока элемент движется (скролл, layout, анимация), частицы платформу пролетают. По умолчанию 3.
 * @property {number} [maxHeight] Максимальная высота крыши, px (см. SettleParams.maxHeight). По умолчанию 10.
 * @property {number} [meltRate] Скорость таяния крыши, px/с (см. SettleParams.meltRate). По умолчанию подбирается сама -
 * по приходу снега, как у земляного покрова: крыша остаётся барханами, а не выравнивается в полосу. 0 - не тает до finish.
 * @property {string} [color] Цвет крыши (см. SettleParams.color). По умолчанию - цвет осадков.
 * @property {number} [opacity] Прозрачность крыши (см. SettleParams.opacity). По умолчанию 1.
 * @property {number} [depositScale] Масштаб вклада частицы в крышу (см. SettleParams.depositScale). По умолчанию 0.5:
 * на тонкой крыше бугорок обычного размера - половина всей крыши, и рельеф «кипит»; с мелким вкладом крыша спокойна.
 */

/**
 * Интерфейс платформы - «крыши» элемента, на которую оседают частицы (параметр settleOn).
 * Позиция - в координатах слоя, поверхность - в локальных координатах платформы (колонки от 0 до width,
 * верх крыши на y = 0, снег над крышей - с отрицательным y).
 *
 * @template T Частица вида, оседающая на платформе.
 *
 * @typedef {Object} Platform
 * @property {number} left Левый край, px.
 * @property {number} top Верхний край («крыша»), px.
 * @property {number} width Ширина, px: число колонок покрова.
 * @property {Element} element Элемент, с которого взята позиция.
 * @property {number} maxHeight Максимальная высота крыши, px: смещение при отрисовке.
 * @property {number} radiusLeft Скругление левого верхнего угла элемента, px: посадка клэмпится к прямому участку.
 * @property {number} radiusRight Скругление правого верхнего угла, px.
 * @property {number} stableSince Секунда слоя, с которой платформа стоит на этом месте (для паузы покоя).
 * @property {FallSurface<T>} surface Покров платформы: тот же, что у земли, но платформы ширины элемента.
 * @property {number} meltBalance Баланс автоматического таяния крыши: тот, что попросил покров (roofMeltBalance),
 * либо трекерский; трекер передаёт его в surface.melt.
 */

/**
 * Патч осевшей частицы, которым покров отдаёт своё содержимое при стряхивании (FallSurface.shakeOff):
 * набор полей для kind.createParticle в локальных координатах платформы (x от 0 до width, y от верха крыши).
 * Слою нужны только эти поля; остальные - поля вида (силуэт, картинка, поворот).
 *
 * @typedef {Object} ShakeOffParticle
 * @property {number} x Позиция по горизонтали, px.
 * @property {number} y Позиция по вертикали от верха платформы, px: отрицательная - над крышей.
 * @property {number} radius Радиус частицы, px.
 * @property {number} opacity Прозрачность частицы.
 */

/**
 * Стрях с платформы: частица с импульсом, летящая по физике осадков плюс затухающий толчок.
 *
 * @template T Частица вида.
 *
 * @typedef {T & {vx: number, vy: number}} Debris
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
 * @property {(deltaSeconds: number, isFinishing: boolean, balance?: number) => void} melt Уменьшиться за deltaSeconds; когда осадки закончились (isFinishing), покров тает быстрее.
 * balance - во сколько раз автоматическое таяние сильнее прихода частиц (крыши settleOn тают мягче земляного покрова).
 * @property {number} [roofMeltBalance] Баланс автоматического таяния на крыше settleOn, который просит материал
 * покрова: трекер передаёт его в melt вместо своего. Не задан - трекерский (у снега барханы держит именно он;
 * ковру нужно гораздо мягче - см. carpet.js).
 * @property {(context: CanvasRenderingContext2D, width: number, height: number, palette: string[], pixelRatio: number) => void} render Нарисовать
 * покров вдоль нижнего края слоя; pixelRatio — плотность пикселей слоя (1 — CSS-пиксели, 2 — Retina): нужна покрову
 * из картинок, чтобы подобрать спрайты, покровам из путей — нет.
 * @property {() => boolean} isEmpty Есть ли на покрове осадки.
 * @property {(width: number) => void} resize Подогнать покров под новую ширину экрана, сохранив осевшее.
 * @property {(() => ShakeOffParticle[])|undefined} [shakeOff] Отдать осевшее патчами частиц (в локальных координатах
 * поверхности) и очиститься: пользуется слой, когда владельца поверхности больше нет на её месте (сдвиг платформы
 * settleOn). Чужие покровы могут не иметь метода - тогда осевшее просто теряется.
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
 * Привести масштаб вклада частицы в покров (SettleParams.depositScale) к допустимому: конечные значения - от 0
 * (0 - покров не принимает снег), всё остальное (не задано, NaN, бесконечность) - как 1, чтобы покров не исчез от опечатки.
 *
 * @param {number|undefined} scale
 *
 * @returns {number}
 */
export const resolveDepositScale = (scale) => {
	const value = (scale ?? DEFAULT_DEPOSIT_SCALE);

	return (Number.isFinite(value) ? Math.max(value, 0) : DEFAULT_DEPOSIT_SCALE);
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
 * Разрешить параметр settleOn в список селекторов и настройки оседания платформ:
 * строка либо массив - только селекторы с настройками по умолчанию, объект - селекторы и настройки,
 * всё остальное (undefined, null, false) - выключено.
 *
 * @param {string|string[]|SettleOnParams|null|undefined} value
 *
 * @returns {{selectors: string[], params: SettleOnParams}}
 */
export const resolveSettleOn = (value) => {
	if (null === value || 'object' !== typeof value || Array.isArray(value)) {
		return {selectors: resolveExclusionSelectors(value), params: {selectors: []}};
	}

	const selectors = resolveExclusionSelectors(value.selectors);

	return {selectors, params: {...value, selectors}};
};

/**
 * Пустой список платформ: значение по умолчанию, чтобы вызов на каждую частицу не выделял массив.
 *
 * @type {Platform<any>[]}
 */
const NO_PLATFORMS = [];

/**
 * Найти платформу, на которую частица села в этом кадре: из платформ, чей диапазон x содержит частицу,
 * верхняя линия которой (top минус толщина покрова в колонке) пересечена частицей сверху вниз.
 * Пересечение грани, а не касание точки: шаг кадра бывает достаточно велик, чтобы частица пролетела крышу насквозь.
 *
 * @template {Particle} T Частица вида.
 * @param {number} previousY Положение частицы до смещения, px.
 * @param {T} particle
 * @param {Platform<T>[]} platforms Спокойные платформы кадра.
 *
 * @returns {Platform<T>|null} Верхняя из пересечённых платформ либо null - касания нет.
 */
export const findPlatformLanding = (previousY, particle, platforms) => {
	/** @type {Platform<T>|null} */
	let landing = null;

	/** Высота крыши-кандидата: берём верхнюю из пересечённых. */
	let landingLine = Number.POSITIVE_INFINITY;

	for (const platform of platforms) {
		if (particle.x < platform.left || particle.x > (platform.left + platform.width)) {
			continue;
		}

		const line           = (platform.top - platform.surface.getHeight(particle.x - platform.left));
		const previousBottom = (previousY + particle.radius);

		if ((previousBottom <= line) && ((particle.y + particle.radius) >= line) && (line < landingLine)) {
			landing     = platform;
			landingLine = line;
		}
	}

	return landing;
};

/**
 * Сместить падающую частицу на один кадр (падение, раскачивание, снос ветром) и завернуть за границы области,
 * чтобы осадки шли непрерывно. Нижняя граница — край экрана либо верх покрова (surface) в колонке частицы.
 * Пока появляются новые частицы, частица с покровом садится на него, как только её нижняя точка коснулась покрова,
 * и оставляет на нём свой вклад — остаётся лежать в точке касания, а не тонет в покрове на весь свой размер;
 * без покрова она уходит за край экрана целиком. Севшая (или ушедшая за край) частица возвращается наверх.
 * Если новые не появляются (осадки завершаются) — частица уходит за нижнюю границу целиком, ничего не оставляя
 * на тающем покрове, и покидает экран насовсем.
 * Спокойные платформы (settleOn) - необязательный параметр: частица садится и на пересечённую сверху вниз крышу
 * элемента, оставляя вклад на её покрове; при завершении осадок платформы не действуют.
 *
 * @template {Particle} T Частица вида: падающая снежинка, лист, пушинка.
 * @param {T} particle
 * @param {number} deltaSeconds
 * @param {number} wind
 * @param {number} width
 * @param {number} height
 * @param {boolean} [isSpawning] Появляются ли новые частицы.
 * @param {FallSurface<T>|null} [surface] Покров, на который оседает частица; null — частица улетает за край экрана.
 * @param {Platform<T>[]} [platforms] Спокойные платформы кадра (settleOn); по умолчанию - нет платформ.
 *
 * @returns {boolean} Осталась ли частица в потоке: false — улетела за нижнюю границу и не будет перерождена.
 */
export const moveFallingParticle = (particle, deltaSeconds, wind, width, height, isSpawning = true, surface = null, platforms = NO_PLATFORMS) => {
	const previousY     = particle.y;
	const previousPhase = particle.swayPhase;

	particle.swayPhase = (previousPhase + (particle.swayFrequency * deltaSeconds));

	// Смещение от раскачивания — точный интеграл скорости A·cos(φ), поэтому не зависит от частоты кадров
	const swayOffset = (particle.swayAmplitude * (Math.sin(particle.swayPhase) - Math.sin(previousPhase)));

	particle.x += ((wind * deltaSeconds) + swayOffset);
	particle.y += (particle.speed * deltaSeconds);

	// Крыша элемента: частица садится на платформу, грань которой пересечена в этом кадре, - раньше земли
	const landing = (true === isSpawning && 0 < platforms.length)
		? findPlatformLanding(previousY, particle, platforms)
		: null;

	if (null !== landing) {
		// Посадку клэмпим к прямому участку крыши: в зоне скруглённого угла колонки нет
		const localX = Math.min(Math.max((particle.x - landing.left), landing.radiusLeft), (landing.width - landing.radiusRight));

		landing.surface.deposit(localX, particle);

		particle.y = -particle.radius;
	}
	else {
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
