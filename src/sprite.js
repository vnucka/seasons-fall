import {getRandom, moveFallingParticle, pickColorIndex, resolveColorPalette, resolveOpacity, resolveRange} from './particle.js';
import {createSnowSurface} from './snowSurface.js';

/** @typedef {import('./particle.js').KindDefaults} KindDefaults */
/** @typedef {import('./particle.js').FallDensity} FallDensity */
/** @template T @typedef {import('./particle.js').FallSurface<T>} FallSurface */
/** @template T @typedef {import('./createFall.js').FallKind<T>} FallKind */

/**
 * Картинка частицы — спрайт: всё, что принимает drawImage, — canvas, img (в том числе SVG), ImageBitmap, OffscreenCanvas.
 *
 * @typedef {CanvasImageSource} SpriteSource
 */

/**
 * Фабрика спрайтов вида: картинки частиц цвета color, отрисованные квадратом size × size px (в пикселях слоя — слой
 * учитывает плотность пикселей); частица размером size px рисуется этим квадратом как есть. Для каждого цвета палитры
 * и каждого размера из линейки вызывается один раз, результат кэшируется. Число картинок одинаково для любого цвета и размера.
 * Вызывается уже в браузере, где есть document; пустой массив — частицу нечем нарисовать, и она пропускается.
 *
 * @callback SpriteFactory
 * @param {string} color Цвет частиц — из палитры осадков.
 * @param {number} size Сторона квадрата спрайта, px.
 * @param {number} pixelRatio Плотность пикселей слоя, для которого рисуется спрайт: 1 — спрайт в CSS-пикселях, 2 — Retina.
 * Нужна фабрикам с деталями тоньше пикселя (ворсинки пуха), которые масштабируются плотностью; фабрике, которая рисует
 * только размером size, не нужна.
 *
 * @returns {SpriteSource[]}
 */

/**
 * Диапазон случайных значений: [минимум, максимум].
 *
 * @typedef {[number, number]} SpriteRange
 */

/**
 * Настройки движения частицы-картинки: диапазоны, из которых частица при рождении случайным образом берёт раскачивание,
 * вращение и прозрачность. По умолчанию — как у снежинки, без вращения: вид «снег с другой картинкой» получается пустым motion.
 *
 * @typedef {Object} SpriteMotion
 * @property {SpriteRange} [swayAmplitude] Амплитуда раскачивания, px. По умолчанию [10, 40].
 * @property {SpriteRange} [swayFrequency] Угловая частота раскачивания, rad/с. По умолчанию [0.5, 1.5].
 * @property {SpriteRange} [rotationSpeed] Угловая скорость вращения картинки в плоскости экрана, rad/с, — по модулю;
 * направление выбирается случайно. По умолчанию [0, 0] — картинка не вращается.
 * @property {number} [minOpacity] Прозрачность самой маленькой частицы: она «дальше», крупные непрозрачны. По умолчанию 0.4.
 */

/**
 * Интерфейс частицы-картинки: всё, что нужно слою от частицы (см. Particle), плюс поворот картинки и её выбор из набора.
 *
 * @typedef {Object} SpriteParticle
 * @property {number} x Позиция по горизонтали, px.
 * @property {number} y Позиция по вертикали, px.
 * @property {number} radius Половина размера картинки, px: по нему считаются края экрана и оседание.
 * @property {number} speed Скорость падения, px/с.
 * @property {number} swayAmplitude Амплитуда раскачивания, px.
 * @property {number} swayFrequency Угловая частота раскачивания, rad/с.
 * @property {number} swayPhase Фаза раскачивания, rad.
 * @property {number} rotation Угол поворота картинки в плоскости экрана, rad.
 * @property {number} rotationSpeed Угловая скорость поворота, rad/с.
 * @property {number} opacity Прозрачность: от 0 (невидима) до 1 (непрозрачна).
 * @property {number} colorIndex Индекс цвета частицы в палитре осадков (см. resolveColorPalette) — под этот цвет создан набор спрайтов.
 * @property {number} spritePick Доля [0, 1), по которой при отрисовке выбирается картинка из набора: номер — floor(spritePick × число
 * картинок). Число картинок известно только после создания набора — в браузере, поэтому частица хранит долю, а не номер.
 */

/**
 * Интерфейс набора спрайтов: хранит картинки по цветам и размерам, а недостающие создаёт фабрикой при первом обращении.
 *
 * @typedef {Object} SpriteAtlas
 * @property {(color: string, target: number, pixelRatio?: number) => SpriteSource[]} resolve Картинки цвета color под частицу
 * размером target px (в пикселях слоя): берётся ближайший размер линейки не меньше target, поэтому картинка только
 * уменьшается. pixelRatio — плотность пикселей слоя (по умолчанию 1): передаётся фабрике, а при его смене кэш сбрасывается —
 * картинки созданы для другой плотности.
 */

/**
 * Интерфейс настроек вида осадков из картинок: чем один такой вид отличается от другого.
 *
 * @typedef {Object} SpriteFallKindOptions
 * @property {string} id Имя вида: отличает один вид от другого.
 * @property {KindDefaults} defaults Параметры по умолчанию: размеры, скорости, ветер, цвет, z-index.
 * @property {FallDensity} density Плотность частиц: как считать их количество по площади экрана, если count не задан.
 * @property {SpriteFactory} sprites Фабрика картинок частиц.
 * @property {SpriteMotion} [motion] Движение частицы: раскачивание, вращение, прозрачность. По умолчанию — как у снежинки.
 * @property {'carpet'|'drifts'|null} [surface='carpet'] Покров, на который частицы оседают при settle: 'carpet' — ковёр из самих
 * картинок, как ковёр из листьев (частицы ложатся на землю и медленно тают вместе с ковром); 'drifts' — снежные «барханы»
 * первым цветом палитры, как у снега с другой картинкой; null — покрова нет, частицы улетают за нижний край, settle ни на что не влияет.
 */

/** Амплитуда раскачивания по умолчанию, px — как у снежинки. */
const DEFAULT_SWAY_AMPLITUDE = [10, 40];

/** Угловая частота раскачивания по умолчанию, rad/с — как у снежинки. */
const DEFAULT_SWAY_FREQUENCY = [0.5, 1.5];

/** Прозрачность самой маленькой частицы по умолчанию — как у снежинки. */
const DEFAULT_MIN_OPACITY = 0.4;

/** Угловая скорость вращения по умолчанию, rad/с: картинка не вращается. */
const DEFAULT_ROTATION_SPEED = [0, 0];

/**
 * Линейка размеров спрайтов, px, с шагом ≈ ×1.25: под частицу берётся наименьший, не меньше нужного, — картинка только
 * уменьшается и не сильнее чем на четверть, поэтому тонкие детали (ворсинки пуха) не мылятся.
 *
 * @type {number[]}
 */
const SPRITE_SIZES = [4, 5, 6, 7, 9, 11, 14, 17, 21, 26, 33, 41, 51, 64, 80, 100, 125, 156, 195, 244, 256];

/**
 * Разрешить размер спрайта под частицу размером target px: наименьший из линейки, не меньше target; крупнее самого большого
 * из линейки — самый большой.
 *
 * @param {number} target
 *
 * @returns {number}
 */
export const resolveSpriteSize = (target) => {
	const size = SPRITE_SIZES.find((candidate) => (candidate >= target));

	return (undefined === size ? SPRITE_SIZES[SPRITE_SIZES.length - 1] : size);
};

/**
 * Создать набор спрайтов вида: картинки создаются фабрикой при первом обращении — уже в браузере, где есть document
 * (на сервере слой не создаётся, и спрайты не нужны). Пустой набор не запоминается: он ничего не стоит и может получиться
 * только временно.
 *
 * @param {SpriteFactory} factory
 *
 * @returns {SpriteAtlas}
 */
export const createSpriteAtlas = (factory) => {
	/**
	 * Картинки по цвету и размеру.
	 *
	 * @type {Map<string, Map<number, SpriteSource[]>>}
	 */
	const cache = new Map();

	/**
	 * Плотность пикселей, для которой созданы картинки в кэше; null — кэш пуст.
	 * Фабрика может зависеть от плотности (толщина волосков пуха), поэтому при её смене кэш сбрасывается.
	 *
	 * @type {number|null}
	 */
	let cachedPixelRatio = null;

	/**
	 * Картинки цвета color под частицу размером target px.
	 *
	 * @param {string} color
	 * @param {number} target
	 * @param {number} [pixelRatio]
	 *
	 * @returns {SpriteSource[]}
	 */
	const resolve = (color, target, pixelRatio = 1) => {
		if (cachedPixelRatio !== pixelRatio) {
			cache.clear();
			cachedPixelRatio = pixelRatio;
		}

		const size    = resolveSpriteSize(target);
		const bySize  = (cache.get(color) ?? new Map());
		const cached  = bySize.get(size);

		if (undefined !== cached) {
			return cached;
		}

		const created = factory(color, size, pixelRatio);

		if (0 === created.length) {
			return created;
		}

		bySize.set(size, created);
		cache.set(color, bySize);

		return created;
	};

	return {resolve};
};

/**
 * Создать функцию рождения частицы-картинки: как снежинка (размер, скорость, раскачивание — из диапазонов параметров и вида),
 * плюс случайная картинка из набора и случайный начальный поворот. Частица появляется над верхним краем области — всегда заходит
 * на экран сверху; для статичного вида без анимации (isStatic) распределяется по всей площади.
 *
 * @param {Object} kind Вид частицы: параметры по умолчанию, движение и набор спрайтов.
 * @param {KindDefaults} kind.defaults
 * @param {SpriteMotion} kind.motion
 *
 * @returns {(width: number, height: number, params: import('./particle.js').FallParams, isStatic: boolean) => SpriteParticle}
 */
const createSpriteParticleFactory = ({defaults, motion}) => {
	const [minSwayAmplitude, maxSwayAmplitude] = (motion.swayAmplitude ?? DEFAULT_SWAY_AMPLITUDE);
	const [minSwayFrequency, maxSwayFrequency] = (motion.swayFrequency ?? DEFAULT_SWAY_FREQUENCY);
	const [minRotationSpeed, maxRotationSpeed] = (motion.rotationSpeed ?? DEFAULT_ROTATION_SPEED);
	const minOpacity                            = (motion.minOpacity ?? DEFAULT_MIN_OPACITY);
	/** @type {SpriteRange} */
	const swayAmplitudeRange                    = resolveRange(minSwayAmplitude, maxSwayAmplitude);
	/** @type {SpriteRange} */
	const swayFrequencyRange                    = resolveRange(minSwayFrequency, maxSwayFrequency);
	/** @type {SpriteRange} */
	const rotationSpeedRange                    = resolveRange(minRotationSpeed, maxRotationSpeed);

	return (width, height, params, isStatic) => {
		const [minSize, maxSize]   = resolveRange((params.minSize ?? defaults.minSize), (params.maxSize ?? defaults.maxSize));
		const [minSpeed, maxSpeed] = resolveRange((params.minSpeed ?? defaults.minSpeed), (params.maxSpeed ?? defaults.maxSpeed));
		const size                 = getRandom(minSize, maxSize);
		const sizeRatio            = (0 === (maxSize - minSize) ? 1 : ((size - minSize) / (maxSize - minSize)));
		const palette              = resolveColorPalette(params.color, defaults.color);
		const rotationSpeed        = (rotationSpeedRange[0] + getRandom(0, (rotationSpeedRange[1] - rotationSpeedRange[0])));

		return {
			x:             getRandom(0, width),
			// Над краем частицы распределены так же равномерно, как по экрану, — плотность сразу выходит на рабочую
			y:             (isStatic ? getRandom(0, height) : getRandom(-height, -(size / 2))),
			radius:        (size / 2),
			speed:         getRandom(minSpeed, maxSpeed),
			// Мелкая частица «дальше» — прозрачнее, крупная непрозрачна
			opacity:       (minOpacity + ((1 - minOpacity) * sizeRatio)),
			swayAmplitude: getRandom(...swayAmplitudeRange),
			swayFrequency: getRandom(...swayFrequencyRange),
			swayPhase:     getRandom(0, (2 * Math.PI)),
			// Картинка рождается в случайном повороте и крутится в обе стороны с равной вероятностью
			rotation:      getRandom(0, (2 * Math.PI)),
			rotationSpeed: ((0 === rotationSpeed || 0.5 > Math.random()) ? rotationSpeed : (-rotationSpeed)),
			colorIndex:    pickColorIndex(palette),
			spritePick:    Math.random(),
		};
	};
};

/**
 * Сместить частицу-картинку на один кадр: вращение картинки, затем падение, раскачивание, снос ветром, заворот за края экрана
 * и оседание на покрове — как у снежинки.
 *
 * @param {SpriteParticle} particle
 * @param {number} deltaSeconds
 * @param {number} wind
 * @param {number} width
 * @param {number} height
 * @param {boolean} [isSpawning] Появляются ли новые частицы.
 * @param {FallSurface<SpriteParticle>|null} [surface] Покров, на который оседает частица; null — улетает за край экрана.
 *
 * @returns {boolean} Осталась ли частица в потоке: false — улетела за нижнюю границу и не будет перерождена.
 */
export const moveSpriteParticle = (particle, deltaSeconds, wind, width, height, isSpawning = true, surface = null) => {
	particle.rotation = (particle.rotation + (particle.rotationSpeed * deltaSeconds));

	return moveFallingParticle(particle, deltaSeconds, wind, width, height, isSpawning, surface);
};

/**
 * Нарисовать частицы спрайтами: каждая — своей картинкой из набора, в своём повороте и со своей прозрачностью.
 * Цвет частицы — palette[particle.colorIndex % palette.length], под него набор и создан; размер картинки подбирается
 * под размер частицы в пикселях слоя (CSS-пиксели × pixelRatio). Частицу без картинок в наборе нечем нарисовать — она пропускается.
 *
 * @param {CanvasRenderingContext2D} context
 * @param {SpriteParticle[]} particles
 * @param {string[]} palette
 * @param {SpriteAtlas} atlas
 * @param {number} [pixelRatio] Плотность пикселей слоя; по умолчанию 1 — как у слоя по умолчанию.
 * @param {number} [opacity] Прозрачность слоя (параметр opacity), множитель прозрачности частицы.
 */
export const renderSprites = (context, particles, palette, atlas, pixelRatio = 1, opacity = 1) => {
	for (const particle of particles) {
		const size    = (particle.radius * 2);
		const sprites = atlas.resolve(palette[particle.colorIndex % palette.length], (size * pixelRatio), pixelRatio);

		if (0 === sprites.length) {
			continue;
		}

		const index = Math.max(0, Math.min((sprites.length - 1), Math.floor(particle.spritePick * sprites.length)));

		context.globalAlpha = (particle.opacity * opacity);
		context.save();
		context.translate(particle.x, particle.y);
		context.rotate(particle.rotation);
		context.drawImage(sprites[index], (-size / 2), (-size / 2), size, size);
		context.restore();
	}
};

/**
 * Покров «барханами» для частиц-картинок: снежный покров, которому частица отдаёт свой радиус, а рисуется он первым цветом палитры.
 *
 * @param {number} width
 * @param {import('./snowSurface.js').SettleParams} settleParams
 *
 * @returns {FallSurface<SpriteParticle>}
 */
const createSpriteSurface = (width, settleParams) => {
	const surface = createSnowSurface(width, settleParams);

	return {
		...surface,
		deposit: (x, particle) => surface.deposit(x, particle.radius),
		render:  (context, layerWidth, layerHeight, palette) => surface.render(context, layerWidth, layerHeight, palette[0]),
	};
};

/**
 * Осевшая частица-картинка: лежит в ковре и тает вместе с ним.
 *
 * @typedef {Object} SettledSprite
 * @property {number} x Позиция по горизонтали, px.
 * @property {number} y Позиция по вертикали, px: пересчитывается при отрисовке под текущую высоту слоя.
 * @property {number} top Толщина ковра в колонке частицы в момент, когда она легла: на этой высоте частица и лежит.
 * @property {number} size Размер картинки (сторона квадрата), px.
 * @property {number} rotation Угол поворота картинки, rad: частица лежит, повернувшись набок.
 * @property {number} colorIndex Индекс цвета частицы в палитре — под этот цвет создан набор картинок.
 * @property {number} spritePick Доля [0, 1), по которой выбирается картинка из набора.
 * @property {number} baseOpacity Прозрачность частицы, с которой она легла.
 * @property {number} opacity Текущая прозрачность: baseOpacity, умноженная на таяние ковра.
 */

/** Максимальная толщина ковра из картинок по умолчанию, px — как у ковра из листьев. */
const DEFAULT_CARPET_MAX_HEIGHT = 24;

/** Скорость таяния ковра по умолчанию, px/с — как у ковра из листьев: ковёр медленно оседает, пока частицы падают, и не копится бесконечно. */
const DEFAULT_CARPET_MELT_RATE = 0.04;

/** Какой «радиус» покрова оставляет частица: наращивает ковёр в своей колонке примерно на 2 px. */
const CARPET_DEPOSIT_SIZE = 1.4;

/** На сколько пикселей должен опуститься ковёр под частицей, чтобы она полностью исчезла. */
const CARPET_FADE_HEIGHT = 2;

/** Насколько частица утоплена в ковёр, в долях размера картинки: лежит на поверхности, чуть в неё уходя. */
const CARPET_GROUND_SINK = 0.25;

/** Разброс угла лежащей частицы вокруг горизонтали, rad. */
const CARPET_MAX_TILT = 0.5;

/** Сколько осевших частиц помним: лишние уходят первыми — они в самом низу ковра и не видны. */
const MAX_SETTLED_SPRITES = 600;

/** Дополнить настройки оседания настройками ковра по умолчанию.
 *
 * @param {import('./snowSurface.js').SettleParams} params
 *
 * @returns {import('./snowSurface.js').SettleParams}
 */
const resolveCarpetParams = (params) => {
	return {
		maxHeight: (params.maxHeight ?? DEFAULT_CARPET_MAX_HEIGHT),
		meltRate:  (params.meltRate ?? DEFAULT_CARPET_MELT_RATE),
	};
};

/**
 * Создать ковёр из частиц-картинок вдоль нижнего края экрана — как ковёр из листьев: долетевшие частицы ложатся на него
 * своими картинками, повернувшись набок, и копятся, а ковёр медленно тает, поэтому не закрывает контент.
 * Толщину ковра считает тот же рельеф, что и у снежного покрова, — частицы скапливаются «кучками».
 *
 * @example
 * const carpet = createSpriteCarpet(window.innerWidth, {maxHeight: 20}, atlas);
 * carpet.deposit(200, particle);  // частица осела в колонке 200
 * carpet.melt(1 / 60, false);     // прошёл кадр
 *
 * @param {number} width Ширина ковра, px.
 * @param {import('./snowSurface.js').SettleParams} params Настройки оседания.
 * @param {SpriteAtlas} atlas Набор картинок вида: ковёр рисует частицы теми же картинками, что и слой.
 *
 * @returns {FallSurface<SpriteParticle>}
 */
export const createSpriteCarpet = (width, params, atlas) => {
	/** Рельеф ковра: толщина по колонкам, таяние, пересчёт при изменении ширины. */
	const cover = createSnowSurface(width, resolveCarpetParams(params));

	/** Прозрачность ковра; цвет ковра задать нельзя — частицы рисуются своими картинками, они не перекрашиваются. */
	let opacity = resolveOpacity(params.opacity);

	/**
	 * Осевшие частицы.
	 *
	 * @type {SettledSprite[]}
	 */
	let settled = [];

	/**
	 * Частица осела в колонке x: нарастить ковёр и запомнить частицу лежащей на его поверхности.
	 *
	 * @param {number} x Колонка.
	 * @param {SpriteParticle} particle Частица.
	 */
	const deposit = (x, particle) => {
		cover.deposit(x, CARPET_DEPOSIT_SIZE);

		settled.push({
			x,
			y:           0,
			top:         cover.getHeight(x),
			size:        (particle.radius * 2),
			// Лежит набок, ворсом в любую из сторон, с небольшим наклоном — как лежащий лист
			rotation:    ((0.5 > Math.random() ? 1 : -1) * ((Math.PI / 2) + getRandom(-CARPET_MAX_TILT, CARPET_MAX_TILT))),
			colorIndex:  particle.colorIndex,
			spritePick:  particle.spritePick,
			baseOpacity: particle.opacity,
			opacity:     particle.opacity,
		});

		if (MAX_SETTLED_SPRITES < settled.length) {
			settled = settled.slice((settled.length - MAX_SETTLED_SPRITES));
		}
	};

	/**
	 * Заменить настройки оседания.
	 *
	 * @param {import('./snowSurface.js').SettleParams} newParams
	 */
	const update = (newParams) => {
		cover.update(resolveCarpetParams(newParams));

		opacity = resolveOpacity(newParams.opacity);
	};

	/**
	 * Растаять за прошедшее время; частица исчезает, когда ковёр под ней опустился на CARPET_FADE_HEIGHT.
	 *
	 * @param {number} deltaSeconds
	 * @param {boolean} isFinishing
	 */
	const melt = (deltaSeconds, isFinishing) => {
		cover.melt(deltaSeconds, isFinishing);

		if (cover.isEmpty()) {
			settled = [];

			return;
		}

		if (settled.some((sprite) => cover.getHeight(sprite.x) <= (sprite.top - CARPET_FADE_HEIGHT))) {
			settled = settled.filter((sprite) => cover.getHeight(sprite.x) > (sprite.top - CARPET_FADE_HEIGHT));
		}
	};

	/**
	 * Нарисовать лежащие частицы их картинками: каждая тает, когда ковёр опускается под ней.
	 * Частицы за правым краем слоя не видны — пропускаем.
	 *
	 * @param {CanvasRenderingContext2D} context Контекст отрисовки.
	 * @param {number} layerWidth Ширина слоя, px.
	 * @param {number} layerHeight Высота слоя, px.
	 * @param {string[]} palette Палитра осадков.
	 * @param {number} [pixelRatio] Плотность пикселей слоя; по умолчанию 1 — как у слоя по умолчанию.
	 */
	const render = (context, layerWidth, layerHeight, palette, pixelRatio = 1) => {
		for (const sprite of settled) {
			if (sprite.x >= layerWidth) {
				continue;
			}

			const coverHeight = cover.getHeight(sprite.x);
			const fade        = Math.min(1, Math.max(0, ((coverHeight - (sprite.top - CARPET_FADE_HEIGHT)) / CARPET_FADE_HEIGHT)));
			const sprites     = atlas.resolve(palette[sprite.colorIndex % palette.length], (sprite.size * pixelRatio), pixelRatio);

			if (0 === sprites.length) {
				continue;
			}

			const index = Math.max(0, Math.min((sprites.length - 1), Math.floor(sprite.spritePick * sprites.length)));

			sprite.y       = (layerHeight - sprite.top - (sprite.size * CARPET_GROUND_SINK));
			sprite.opacity = (sprite.baseOpacity * fade);

			context.globalAlpha = (sprite.opacity * opacity);
			context.save();
			context.translate(sprite.x, sprite.y);
			context.rotate(sprite.rotation);
			context.drawImage(sprites[index], (-sprite.size / 2), (-sprite.size / 2), sprite.size, sprite.size);
			context.restore();
		}

		context.globalAlpha = 1;
	};

	/**
	 * Подогнать ковёр под новую ширину: частицы за правым краем больше не видны — убираем.
	 *
	 * @param {number} newWidth
	 */
	const resize = (newWidth) => {
		cover.resize(newWidth);
		settled = settled.filter((sprite) => (sprite.x < newWidth));
	};

	return {
		getHeight: cover.getHeight,
		deposit,
		update,
		melt,
		render,
		isEmpty:   cover.isEmpty,
		resize,
	};
};

/**
 * Создать вид осадков из картинок — «ядро снега с заменённой картинкой частицы»: частицы рождаются и движутся как снежинки
 * (падение, раскачивание, ветер, края экрана, мягкое завершение), а рисуются спрайтами — любыми картинками, отрисованными
 * фабрикой под цвет и размер. Так из одного ядра получаются новые виды — пух, лепестки, конфетти, — достаточно заменить картинку;
 * движение при необходимости настраивается motion, а покров при settle — surface: ковёр из картинок (по умолчанию, как у пуха),
 * снежные «барханы» или ничего.
 *
 * @example
 * import {createFall, createSpriteFallKind, snowFallKind} from 'seasons-fall';
 *
 * // Снег с картинкой-снежинкой из SVG: оседает «барханами», как снег
 * const image = new Image();
 * image.src = 'flake.svg';
 * const kind = createSpriteFallKind({id: 'flakes', defaults: snowFallKind.defaults, density: snowFallKind.density, sprites: () => [image], surface: 'drifts'});
 *
 * createFall(kind).start();
 *
 * @param {SpriteFallKindOptions} options
 *
 * @returns {FallKind<SpriteParticle>}
 */
export const createSpriteFallKind = ({id, defaults, density, sprites, motion = {}, surface = 'carpet'}) => {
	const atlas = createSpriteAtlas(sprites);

	return {
		id,
		defaults,
		density,
		createParticle: createSpriteParticleFactory({defaults, motion}),
		moveParticle:   moveSpriteParticle,

		/** Нарисовать все частицы их спрайтами — в повороте и со своей прозрачностью, спрайты под плотность пикселей слоя. */
		renderParticles: (context, particles, palette, pixelRatio = 1, opacity = 1) => renderSprites(context, particles, palette, atlas, pixelRatio, opacity),

		/** На что частицы оседают при settle: ковёр из картинок (по умолчанию), снежные «барханы» либо ничего. */
		createSurface: ('carpet' === surface
			? (width, settleParams) => createSpriteCarpet(width, settleParams, atlas)
			: ('drifts' === surface ? createSpriteSurface : undefined)),
	};
};
