/**
 * Прямоугольник исключённой области в координатах слоя, px. Слой fixed и совпадает с вьюпортом,
 * поэтому координаты getBoundingClientRect пересчитывать не нужно.
 *
 * @typedef {Object} ExclusionRect
 * @property {number} x Левый край, px.
 * @property {number} y Верхний край, px.
 * @property {number} width Ширина, px.
 * @property {number} height Высота, px.
 * @property {Element} element Элемент, из которого получен прямоугольник: слой, рисующий поверх элемента
 * (платформа settleOn), отличает свою дырку от чужой.
 */

/**
 * Запас исключённой области, px: при дробном pixelRatio край вытирания сглаживается, и без запаса на контенте
 * оставалась бы тонкая кромка частиц.
 */
const EXCLUSION_MARGIN = 1;

/**
 * Значение параметра exclude (селектор либо массив) в список селекторов; пустое и некорректное (в том числе null) - пустой список.
 *
 * @param {string|string[]|null|undefined} selectors
 *
 * @returns {string[]}
 */
export const resolveExclusionSelectors = (selectors) => {
	if ('string' === typeof selectors) {
		return ('' === selectors.trim() ? [] : [selectors]);
	}

	if (Array.isArray(selectors)) {
		return selectors.filter((selector) => ('string' === typeof selector && '' !== selector.trim()));
	}

	return [];
};

/**
 * Интерфейс резолвера элементов: «селекторы -> живые элементы». Общий для трекера исключений (exclude)
 * и трекера платформ (settleOn): обоим нужен один и тот же механизм наблюдения за документом.
 *
 * @typedef {Object} ElementResolver
 * @property {(selectors: string|string[]|undefined) => void} setSelectors Заменить список селекторов.
 * @property {() => Element[]} resolve Элементы всех селекторов без повторов; перепроверяются по мутациям
 * документа и при сходе узлов с DOM.
 * @property {() => void} destroy Отключить наблюдение за документом и забыть селекторы.
 */

/**
 * Создать резолвер элементов по селекторам.
 *
 * Селекторы выполняются лениво - при ближайшем обращении - и перепроверяются по мутациям документа
 * (новые и заменённые узлы); наблюдение нужно, только когда селекторы есть.
 *
 * @example
 * const resolver = createElementResolver(['#header', '.news-card']);
 * const elements = resolver.resolve(); // в момент измерения
 *
 * @param {string|string[]|undefined} selectors CSS-селекторы.
 *
 * @returns {ElementResolver}
 */
export const createElementResolver = (selectors) => {
	/** Текущий список селекторов. */
	let selectorList = resolveExclusionSelectors(selectors);

	/**
	 * Найденные элементы; null - не выполнены либо устарели, перепроверить при ближайшем обращении.
	 *
	 * @type {Element[]|null}
	 */
	let elements = null;

	/**
	 * Наблюдатель за мутациями документа; null - не подключён.
	 *
	 * @type {MutationObserver|null}
	 */
	let observer = null;

	/** Селекторы выполнить заново при ближайшем обращении. */
	const invalidate = () => {
		elements = null;
	};

	/**
	 * Элементы всех селекторов без повторов.
	 *
	 * @returns {Element[]}
	 */
	const resolveElements = () => {
		/** @type {Set<Element>} */
		const seen = new Set();

		/** @type {Element[]} */
		const found = [];

		for (const selector of selectorList) {
			let matches;

			try {
				matches = document.querySelectorAll(selector);
			}
			catch {
				// Некорректный селектор пропускаем
				continue;
			}

			for (const match of matches) {
				if (false === seen.has(match)) {
					seen.add(match);
					found.push(match);
				}
			}
		}

		return found;
	};

	/** Наблюдение нужно, только когда есть селекторы. */
	const syncObserver = () => {
		const shouldObserve = (0 < selectorList.length && 'function' === typeof MutationObserver);

		if (shouldObserve && null === observer) {
			observer = new MutationObserver(invalidate);
			observer.observe(document.body, {childList: true, subtree: true});
		}
		else if (false === shouldObserve && null !== observer) {
			observer.disconnect();
			observer = null;
		}
	};

	syncObserver();

	/**
	 * Заменить список селекторов.
	 *
	 * @param {string|string[]|undefined} newSelectors
	 */
	const setSelectors = (newSelectors) => {
		selectorList = resolveExclusionSelectors(newSelectors);
		invalidate();
		syncObserver();
	};

	/**
	 * Элементы всех селекторов; устаревший список (мутация либо сход узла с DOM) выполняется заново.
	 *
	 * @returns {Element[]}
	 */
	const resolve = () => {
		if (0 === selectorList.length) {
			return [];
		}

		if (null === elements || elements.some((element) => (false === element.isConnected))) {
			elements = resolveElements();
		}

		return elements;
	};

	/** Отключить наблюдение и забыть селекторы. */
	const destroy = () => {
		selectorList = [];
		observer?.disconnect();
		observer = null;
		elements = null;
	};

	return {
		setSelectors,
		resolve,
		destroy,
	};
};

/**
 * Интерфейс трекера исключённых областей; живёт вместе со слоем осадков.
 *
 * @typedef {Object} ExclusionTracker
 * @property {(selectors: string|string[]|undefined) => void} setSelectors Заменить список селекторов.
 * @property {(width: number, height: number) => ExclusionRect[]} getRects Прямоугольники исключённых элементов
 * для текущего кадра: с запасом, без пустых и невидимых.
 * @property {() => void} destroy Отключить наблюдение за документом и забыть селекторы.
 */

/**
 * Создать трекер исключённых областей - элементов, поверх которых слой не рисуется.
 *
 * Прямоугольники измеряются в момент отрисовки, а не кэшируются: так области следуют за элементами при любом
 * скролле и ресайзе без слушателей. За элементами следит createElementResolver.
 *
 * @example
 * const exclusion = createExclusionTracker(['#header', '.news-card']);
 * const rects = exclusion.getRects(width, height); // в момент отрисовки
 *
 * @param {string|string[]|undefined} selectors CSS-селекторы исключённых элементов.
 *
 * @returns {ExclusionTracker}
 */
export const createExclusionTracker = (selectors) => {
	const resolver = createElementResolver(selectors);

	/**
	 * Прямоугольники исключённых элементов для кадра.
	 *
	 * @param {number} width Ширина слоя, px.
	 * @param {number} height Высота слоя, px.
	 *
	 * @returns {ExclusionRect[]}
	 */
	const getRects = (width, height) => {
		const rects = [];

		for (const element of resolver.resolve()) {
			const box = element.getBoundingClientRect();

			// Пустой прямоугольник (скрытый или отсоединённый элемент) пропускаем до запаса: иначе нули станут пятном
			if (0 >= (box.right - box.left) || 0 >= (box.bottom - box.top)) {
				continue;
			}

			// Округляем наружу с запасом - не задевать край элемента
			const left   = Math.floor(box.left) - EXCLUSION_MARGIN;
			const top    = Math.floor(box.top) - EXCLUSION_MARGIN;
			const right  = Math.ceil(box.right) + EXCLUSION_MARGIN;
			const bottom = Math.ceil(box.bottom) + EXCLUSION_MARGIN;

			// За краями слоя - пропускаем
			if (0 >= right || 0 >= bottom || width <= left || height <= top) {
				continue;
			}

			rects.push({x: left, y: top, width: (right - left), height: (bottom - top), element});
		}

		return rects;
	};

	return {
		setSelectors: resolver.setSelectors,
		getRects,
		destroy: resolver.destroy,
	};
};
