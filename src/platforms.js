import {resolveSettleOn} from './particle.js';
import {createElementResolver} from './exclusion.js';

/** @typedef {import('./particle.js').ShakeOffParticle} ShakeOffParticle */
/** @typedef {import('./particle.js').SettleOnParams} SettleOnParams */
/** @typedef {import('./snowSurface.js').SettleParams} SettleParams */

/**
 * Максимальное число платформ: крыши живут на экране, больше нескольких десятков не видно;
 * кап защищает время кадра от селектора на сотни карточек.
 */
const MAX_PLATFORMS = 32;

/** Высота крыши по умолчанию, px: тоньше земляного покрова (48), чтобы снег на элементе не закрывал контент. */
const PLATFORM_MAX_HEIGHT = 10;

/**
 * Масштаб вклада частицы в крышу по умолчанию: вдвое мельче обычного. Бугорок от снежинки (до 4.5 px) на крыше
 * в 10 px - половина всей крыши, и, тая за секунды, он «кипит»; с мелким вкладом барханы крыши спокойны, как земляные.
 */
const ROOF_DEPOSIT_SCALE = 0.5;

/**
 * Во сколько раз таяние крыши сильнее прихода снега. Мягче земляного снега (1.5), чтобы тонкая крыша не переливалась
 * волнами, но больше единицы - иначе промежутки между барханами не тают, и крыша выравнивается в полосу.
 * Баланс материалов, которым своего баланса не нужно (снег); ковры просят гораздо более мягкий
 * (FallSurface.roofMeltBalance).
 */
const PLATFORM_MELT_BALANCE = 1.2;

/** Пауза покоя по умолчанию, с: пока элемент не стоит столько на одном месте, частицы крышу пролетают. */
const DEFAULT_CALM_SECONDS = 3;

/** Верх клипа крыши - край слоя: выше крыши рисовать нечего, а частица ковра любого размера торчит над крышей сколько нужно. */
const CLIP_TOP = 0;

/** Длина скоса у края крыши в её высотах: парабола от 45° у низа к горизонтали у верха - как осыпь у края сугроба. */
const CORNER_SLOPE_REACH = 2;

/**
 * Настройки покрова платформы: дефолты платформы (тоньше и мельче земляного), поверх - пользовательские из settleOn;
 * селекторы и calmSeconds покрову не нужны. Скорость таяния не задаём - вид берёт свою, «по приходу снега»:
 * как и земляной покров, крыша от этого остаётся барханами, а не выравнивается в полосу до maxHeight.
 *
 * @param {SettleOnParams} params
 *
 * @returns {SettleParams & {maxHeight: number, depositScale: number}}
 */
const resolveSurfaceParams = (params) => {
	const {calmSeconds: _calmSeconds, selectors: _selectors, ...settleParams} = params;

	return {maxHeight: PLATFORM_MAX_HEIGHT, depositScale: ROOF_DEPOSIT_SCALE, ...settleParams};
};

/**
 * Путь клипа крыши: коробка над элементом, у краёв - плавный скос. Снег не держится ни на скруглении, ни на вертикальном
 * срезе: у начала скругления (у прямого угла - у края элемента) крыша сходит на нет, край поднимается от 45° у низа
 * к горизонтали у верха - парабола, как осыпь у края сугроба. Выше крыши клип идёт вверх до края слоя: частицы ковра
 * крупнее покрова и торчат над ним на свой размер.
 *
 * @param {CanvasRenderingContext2D} context
 * @param {import('./particle.js').Platform<T>} platform
 * @template T Частица вида.
 */
const traceRoofClip = (context, platform) => {
	const {left, top, width, maxHeight} = platform;

	const startLeft  = (left + platform.radiusLeft);
	const startRight = (left + width - platform.radiusRight);
	const ceiling    = CLIP_TOP;

	// Узкому элементу скос короче: скосы с двух краёв не должны перекрыть друг друга
	const reach = Math.max(0, Math.min((CORNER_SLOPE_REACH * maxHeight), ((startRight - startLeft) / 2)));

	context.moveTo(startLeft, top);
	context.quadraticCurveTo((startLeft + (reach / 2)), (top - maxHeight), (startLeft + reach), (top - maxHeight));
	context.lineTo((startLeft + reach), ceiling);
	context.lineTo((startRight - reach), ceiling);
	context.lineTo((startRight - reach), (top - maxHeight));
	context.quadraticCurveTo((startRight - (reach / 2)), (top - maxHeight), startRight, top);
	context.closePath();
};

/**
 * Отдать осевшее крыши патчами и очистить её - только видимый снег: колонки за началом скругления срезаны клипом,
 * сыпаться оттуда нечему.
 *
 * @param {import('./particle.js').Platform<T>} platform
 * @template T Частица вида.
 *
 * @returns {ShakeOffParticle[]}
 */
const takeShakeOff = (platform) => {
	const patches = platform.surface.shakeOff?.() ?? [];

	return patches.filter((patch) => (patch.x >= platform.radiusLeft && patch.x <= (platform.width - platform.radiusRight)));
};

/**
 * Прочитать скругления верхних углов элемента из его стилей - один раз на платформу, не каждый кадр.
 * Непиксельные величины (проценты, em) считаются прямым углом: крышам нужны обычные карточки,
 * точный профиль базовой линии отложен.
 *
 * @param {Element} element
 *
 * @returns {[number, number]} Радиусы левого и правого верхнего углов, px.
 */
const resolveCornerRadii = (element) => {
	if ('function' !== typeof window.getComputedStyle) {
		return [0, 0];
	}

	const style = window.getComputedStyle(element);

	return [readRadiusPx(style?.borderTopLeftRadius), readRadiusPx(style?.borderTopRightRadius)];
};

/**
 * Пиксельный радиус из значения стиля: первая величина, только px; всё остальное - прямой угол.
 *
 * @param {string|undefined} value
 *
 * @returns {number}
 */
const readRadiusPx = (value) => {
	if ('string' !== typeof value) {
		return 0;
	}

	const token = value.trim().split(/\s+/)[0];

	return (false === token.endsWith('px') ? 0 : Math.max(0, Number.parseFloat(token) || 0));
};

/**
 * Сырой прямоугольник элемента для построения платформ (без запаса, в отличие от exclude).
 *
 * @typedef {Object} PlatformBox
 * @property {number} left
 * @property {number} top
 * @property {number} right
 * @property {number} bottom
 * @property {Element} element
 */

/**
 * Держит ли контейнер верх прямоугольника: тот ниже верха контейнера, выше его низа и пересекается с ним по x.
 * Такую платформу пропускаем - иначе снег лёг бы на контент внутри элемента (селекторы вида `.card, .card h3`).
 *
 * @param {PlatformBox} container
 * @param {PlatformBox} box
 *
 * @returns {boolean}
 */
const holdsTop = (container, box) => {
	return (box.top > container.top && box.top < container.bottom && container.left < box.right && box.left < container.right);
};

/**
 * Интерфейс трекера платформ (параметр settleOn): «крыши» элементов, на которых оседают частицы.
 *
 * @template T Частица вида.
 *
 * @typedef {Object} PlatformTracker
 * @property {(now: number, viewWidth: number, viewHeight: number) => Array<{platform: import('./particle.js').Platform<T>, patches: ShakeOffParticle[]}>} sync
 * Переизмерить элементы и сверить платформы с кадром; возвращает платформы, ушедшие со своих мест, с их осевшим
 * содержимым (патчи shakeOff - слой превращает их в стрях). now - секунды слоя, position stableSince.
 * @property {(now: number) => import('./particle.js').Platform<T>[]} calm Платформы, простоявшие на месте calmSeconds:
 * только на них садятся частицы.
 * @property {(deltaSeconds: number, isFinishing: boolean) => void} melt Растопить крыши за кадр.
 * @property {(context: CanvasRenderingContext2D, palette: string[], pixelRatio: number) => boolean} render Нарисовать крыши;
 * true - на экране была хотя бы одна крыша (после неё чужие exclude-области нужно вытереть заново).
 * @property {(element: Element) => boolean} hasElement Есть ли платформа, построенная по этому элементу.
 * @property {() => boolean} isEmpty Пусты ли все крыши.
 * @property {(value: string|string[]|import('./particle.js').SettleOnParams|undefined) => Array<{platform: import('./particle.js').Platform<T>, patches: ShakeOffParticle[]}>} setSettleOn
 * Заменить параметр settleOn. Другие селекторы - прежние крыши стряхиваются: возвращает их с осевшим содержимым,
 * как sync; те же селекторы - меняются только настройки покровов.
 * @property {() => void} destroy Забыть платформы и отключить наблюдение за документом.
 */

/**
 * Создать трекер платформ - «крыш» элементов из параметра settleOn.
 *
 * Платформы привязаны к позиции, а не к элементу: ключ - округлённые left, top, width. Ключ пропал - крыша
 * уходит со своим осевшим (стряхивание), на новой позиции крыша пустая. Один механизм покрывает скролл,
 * layout shift, CSS-анимацию и замену узла при перерисовке.
 *
 * @example
 * const platforms = createPlatformTracker({kind: snowFallKind, settleOn: '.card'});
 * for (const {platform, patches} of platforms.sync(elapsedSeconds, width, height)) {
 * 	shakeOff(platform, patches);
 * }
 *
 * @template T Частица вида.
 * @param {Object} options
 * @param {import('./createFall.js').FallKind<T>} options.kind Вид осадков: его покровом станет крыша.
 * @param {string|string[]|import('./particle.js').SettleOnParams|undefined} [options.settleOn] Параметр settleOn.
 *
 * @returns {PlatformTracker<T>}
 */
export const createPlatformTracker = ({kind, settleOn}) => {
	/** Разрешённый параметр settleOn. */
	let resolved = resolveSettleOn(settleOn);

	/** Пауза покоя, с. */
	let calmSeconds = DEFAULT_CALM_SECONDS;

	/** Настройки покрова платформы: дефолт платформы, поверх - пользовательские (calmSeconds покрову не нужен). */
	let surfaceParams = resolveSurfaceParams(resolved.params);

	/** Элементы по селекторам; наблюдение за документом - общее с exclude. */
	const resolver = createElementResolver(resolved.selectors);

	/**
	 * Платформы по ключу позиции.
	 *
	 * @type {Map<string, import('./particle.js').Platform<T>>}
	 */
	const platforms = new Map();

	/** Применить разрешённый settleOn к существующим покровам (селекторы те же - настройки меняются на лету). */
	const applyParams = () => {
		const rest = resolved.params.calmSeconds;

		calmSeconds = (undefined !== rest && Number.isFinite(rest) && 0 <= rest ? rest : DEFAULT_CALM_SECONDS);

		surfaceParams = resolveSurfaceParams(resolved.params);

		for (const platform of platforms.values()) {
			platform.surface.update(surfaceParams);
			platform.maxHeight = surfaceParams.maxHeight;
		}
	};

	// Начальные настройки: calmSeconds и покровы - из переданного settleOn, а не только из дефолтов
	applyParams();

	/**
	 * Прямоугольники элементов кадра: без пустых и за вьюпортом, с капом; вложенные не берутся.
	 *
	 * Вложенность сверяется только с уже взятыми крышами - их не больше MAX_PLATFORMS, - поэтому работа линейна
	 * по числу элементов, а не квадратична: селектор на сотни карточек не съедает кадр. Контейнер, встретившийся
	 * позже вложенного в него элемента (селекторы вида `.card h3, .card`), снимает его с крыши - место достаётся
	 * следующим элементам.
	 *
	 * @param {number} viewWidth
	 * @param {number} viewHeight
	 *
	 * @returns {PlatformBox[]}
	 */
	const measureBoxes = (viewWidth, viewHeight) => {
		/** @type {PlatformBox[]} */
		const boxes = [];

		for (const element of resolver.resolve()) {
			const box = element.getBoundingClientRect();

			// Пустой (скрытый или отсоединённый) и за вьюпортом - пропускаем: крыши за экраном не рисуются и не тратят кадр
			if (0 >= (box.right - box.left) || 0 >= (box.bottom - box.top)) {
				continue;
			}

			if (0 >= box.right || 0 >= box.bottom || viewWidth <= box.left || viewHeight <= box.top) {
				continue;
			}

			const candidate = {left: box.left, top: box.top, right: box.right, bottom: box.bottom, element};
			let   isNested  = false;

			for (let index = (boxes.length - 1); 0 <= index; index--) {
				if (holdsTop(boxes[index], candidate)) {
					// Верх элемента внутри уже взятой крыши - перед нами её содержимое
					isNested = true;
				}
				else if (holdsTop(candidate, boxes[index])) {
					// Поздний контейнер: взятая крыша оказалась его содержимым - снимается
					boxes.splice(index, 1);
				}
			}

			if (false === isNested && MAX_PLATFORMS > boxes.length) {
				boxes.push(candidate);
			}
		}

		return boxes;
	};

	/**
	 * Создать платформу по прямоугольнику: покров вида ширины элемента, скругления углов - один раз на ключ.
	 *
	 * @param {PlatformBox} box
	 * @param {number} now Секунды слоя.
	 *
	 * @returns {import('./particle.js').Platform<T>|null} null - у вида нет покрова, платформы не бывает.
	 */
	const createPlatform = (box, now) => {
		const left  = Math.round(box.left);
		const top   = Math.round(box.top);
		const width = Math.max(1, Math.round(box.right - box.left));

		const surface = kind.createSurface?.(width, surfaceParams);

		// Вид без покрова (или чужой вид, не поддерживающий платформы) - settleOn молча не работает
		if (null == surface) {
			return null;
		}

		const [radiusLeft, radiusRight] = resolveCornerRadii(box.element);
		const halfWidth                 = (width / 2);

		return {
			left,
			top,
			width,
			element: box.element,
			maxHeight: surfaceParams.maxHeight,
			// Скругление не бывает шире половины площадки: иначе прямого участка с колонками не остаётся
			radiusLeft:  Math.min(radiusLeft, halfWidth),
			radiusRight: Math.min(radiusRight, halfWidth),
			stableSince: now,
			surface,
			// Материал крыши может попросить свой баланс таяния: ковёр из крупных частиц тает по их приходу и на
			// трекерском не успевает набраться; снег просит всегда трекеровский
			meltBalance: (surface.roofMeltBalance ?? PLATFORM_MELT_BALANCE),
		};
	};

	/**
	 * Переизмерить элементы и сверить платформы: новые создать, ушедшие с места - отдать с их осевшим содержимым.
	 *
	 * @param {number} now Секунды слоя.
	 * @param {number} viewWidth
	 * @param {number} viewHeight
	 *
	 * @returns {Array<{platform: import('./particle.js').Platform<T>, patches: ShakeOffParticle[]}>}
	 */
	const sync = (now, viewWidth, viewHeight) => {
		/** @type {Array<{platform: import('./particle.js').Platform<T>, patches: ShakeOffParticle[]}>} */
		const shakenOff = [];

		/** Ключи позиций этого кадра. */
		const currentKeys = new Set();

		for (const box of measureBoxes(viewWidth, viewHeight)) {
			const key = `${Math.round(box.left)},${Math.round(box.top)},${Math.max(1, Math.round(box.right - box.left))}`;

			currentKeys.add(key);

			const existing = platforms.get(key);

			if (undefined !== existing) {
				// Тот же бокс - другой узел (перерисовка списка): помним новый элемент, крыша остаётся
				existing.element = box.element;

				continue;
			}

			const platform = createPlatform(box, now);

			if (null !== platform) {
				platforms.set(key, platform);
			}
		}

		for (const [key, platform] of platforms) {
			if (false === currentKeys.has(key)) {
				shakenOff.push({platform, patches: takeShakeOff(platform)});
				platforms.delete(key);
			}
		}

		return shakenOff;
	};

	/**
	 * Платформы, простоявшие на месте calmSeconds: только на них садятся частицы - крыша движущегося элемента
	 * всё равно стряхнулась бы в ближайшем кадре.
	 *
	 * @param {number} now Секунды слоя.
	 *
	 * @returns {import('./particle.js').Platform<T>[]}
	 */
	const calm = (now) => {
		/** @type {import('./particle.js').Platform<T>[]} */
		const resting = [];

		for (const platform of platforms.values()) {
			if (now >= (platform.stableSince + calmSeconds)) {
				resting.push(platform);
			}
		}

		return resting;
	};

	/**
	 * Растопить крыши за кадр (таяние - в реальном времени, как у земли, но мягче - см. PLATFORM_MELT_BALANCE
	 * и meltBalance платформы).
	 *
	 * @param {number} deltaSeconds
	 * @param {boolean} isFinishing
	 */
	const melt = (deltaSeconds, isFinishing) => {
		for (const platform of platforms.values()) {
			platform.surface.melt(deltaSeconds, isFinishing, platform.meltBalance);
		}
	};

	/**
	 * Нарисовать крыши: покров того же вида, что у земли, но перенесённый на край элемента через translate;
	 * клип-скос не даёт снегу зайти внутрь элемента и на скругление, у краёв крыша сходит на нет плавно.
	 *
	 * @param {CanvasRenderingContext2D} context
	 * @param {string[]} palette Палитра осадков: цвет крыши по умолчанию.
	 * @param {number} pixelRatio Плотность пикселей слоя.
	 *
	 * @returns {boolean} Нарисована ли хотя бы одна крыша.
	 */
	const render = (context, palette, pixelRatio) => {
		/** Нарисована ли хотя бы одна крыша: пустая не меняет кадр. */
		let drew = false;

		for (const platform of platforms.values()) {
			if (true === platform.surface.isEmpty()) {
				continue;
			}

			drew = true;

			const {left, top, width, maxHeight} = platform;

			context.save();
			context.beginPath();
			traceRoofClip(context, platform);
			context.clip();
			// Покров рисуется «вдоль нижнего края» - виртуальный низ это верх элемента
			context.translate(left, (top - maxHeight));
			platform.surface.render(context, width, maxHeight, palette, pixelRatio);
			context.restore();
		}

		return drew;
	};

	/**
	 * Есть ли платформа, построенная по этому элементу: её собственное exclude-прямоугольник
	 * не вытирается второй раз, чтобы крыша не лишилась нижнего пикселя.
	 *
	 * @param {Element} element
	 *
	 * @returns {boolean}
	 */
	const hasElement = (element) => {
		for (const platform of platforms.values()) {
			if (platform.element === element) {
				return true;
			}
		}

		return false;
	};

	/**
	 * Пусты ли все крыши.
	 *
	 * @returns {boolean}
	 */
	const isEmpty = () => {
		for (const platform of platforms.values()) {
			if (false === platform.surface.isEmpty()) {
				return false;
			}
		}

		return true;
	};

	/**
	 * Заменить параметр settleOn: другие селекторы - прежние крыши стряхиваются (уходят со своим осевшим),
	 * те же - меняются только настройки покровов.
	 *
	 * @param {string|string[]|import('./particle.js').SettleOnParams|undefined} value
	 *
	 * @returns {Array<{platform: import('./particle.js').Platform<T>, patches: ShakeOffParticle[]}>}
	 */
	const setSettleOn = (value) => {
		const next     = resolveSettleOn(value);
		const sameKeys = (next.selectors.join('\n') === resolved.selectors.join('\n'));

		resolved = next;
		resolver.setSelectors(next.selectors);

		/** @type {Array<{platform: import('./particle.js').Platform<T>, patches: ShakeOffParticle[]}>} */
		const shakenOff = [];

		if (false === sameKeys) {
			// Элементы другие - для прежних крыш их владельцев больше нет: снег с них падает, как при сдвиге
			for (const platform of platforms.values()) {
				shakenOff.push({platform, patches: takeShakeOff(platform)});
			}

			platforms.clear();
		}

		applyParams();

		return shakenOff;
	};

	/** Забыть платформы и отключить наблюдение за документом. */
	const destroy = () => {
		platforms.clear();
		resolver.destroy();
	};

	return {
		sync,
		calm,
		melt,
		render,
		hasElement,
		isEmpty,
		setSettleOn,
		destroy,
	};
};
