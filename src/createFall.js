import {findPlatformLanding, getRandom, hasDocument, resolveColorPalette, resolveCount, resolveFps, resolveOpacity, resolvePixelRatio, resolveSpeedMultiplier, skipUndefinedParams} from './particle.js';
import {createExclusionTracker} from './exclusion.js';
import {createPlatformTracker} from './platforms.js';
import {createRandomWind} from './wind.js';

/** @typedef {import('./particle.js').Particle} Particle */
/** @typedef {import('./particle.js').FallParams} FallParams */
/** @typedef {import('./particle.js').KindDefaults} KindDefaults */
/** @typedef {import('./particle.js').FallDensity} FallDensity */
/** @template T @typedef {import('./particle.js').FallSurface<T>} FallSurface */
/** @template T @typedef {import('./particle.js').Platform<T>} Platform */
/** @typedef {import('./particle.js').ShakeOffParticle} ShakeOffParticle */
/** @template T @typedef {import('./particle.js').Debris<T>} Debris */
/** @typedef {import('./snowSurface.js').SettleParams} SettleParams */
/** @typedef {import('./wind.js').RandomWind} RandomWind */
/** @typedef {import('./exclusion.js').ExclusionTracker} ExclusionTracker */
/** @template T @typedef {import('./platforms.js').PlatformTracker<T>} PlatformTracker */

/** Максимальная длительность кадра, с: защита от скачка частиц после возврата на вкладку. */
const MAX_DELTA_SECONDS = 0.05;

/**
 * Допуск момента кадра, мс: кадр считается наступившим на миллисекунду раньше положенного. Таймеры браузера дрожат,
 * и без допуска ровные 60 кадров/с на мониторе 60 Гц то и дело пропускали бы кадр, превращаясь в 30.
 */
const FRAME_TIME_TOLERANCE_MS = 1;

/** Угловая частота порывов ветра, rad/с. */
const WIND_GUST_FREQUENCY = 0.4;

/** Доля силы ветра в штиль, остальное добавляют порывы. */
const WIND_CALM_RATIO = 0.5;

/** Медиа-запрос системной настройки «уменьшить движение». */
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/** Скорость разлёта стряхнутого покрова, px/с: крыши частицы разлетаются в стороны до того, как пойдёт обычное падение. */
const SHAKE_BURST_SPEED = 80;

/** Постоянная времени затухания импульса стряха, с: разлёт гаснет за долю секунды, дальше работает физика осадков. */
const DEBRIS_TAU_SECONDS = 0.6;

/** Максимум частиц за одно стряхивание: крыша рассыпается заметным облаком крошки, но не превращается в пургу. */
const MAX_DEBRIS_PER_SHAKE = 240;

/** Максимум стряха на слое: излишек исчезает - «распался» не значит «сохранил массу». */
const MAX_DEBRIS = 600;

/**
 * Интерфейс контроллера осадков (снегопада, листопада).
 *
 * @typedef {Object} Fall
 * @property {() => void} start Запустить осадки: создаёт слой поверх страницы и запускает анимацию.
 * @property {() => void} stop Остановить осадки и удалить слой.
 * @property {() => void} finish Завершить осадки мягко: новые частицы перестают появляться, оставшиеся улетают за нижний край
 * (или оседают на покрове), осевшее тает, после чего слой снимается сам. Ничего не делает, если осадки не запущены.
 * @property {() => void} pause Приостановить анимацию: частицы замирают на месте.
 * @property {() => void} resume Возобновить анимацию после паузы.
 * @property {(params: FallParams) => void} update Изменить параметры на лету: новые значения объединяются с текущими.
 * @property {() => boolean} isActive Активны ли осадки (слой создан и не остановлен).
 */

/**
 * Интерфейс настроек контроллера осадков.
 *
 * @typedef {Object} FallOptions
 * @property {() => void} [onFinish] Вызывается, когда осадки завершились сами после finish(): последние частицы улетели,
 * осевшее растаяло и слой снят.
 */

/**
 * Интерфейс вида осадков: как выглядят, движутся и на что оседают частицы — снежинки, листья.
 * Всё общее берёт на себя слой (createFall): canvas, цикл анимации, ветер, мягкое завершение, паузу, reduced motion.
 * Вид — обычный объект, поэтому можно собрать и свой.
 *
 * @template T Частица вида.
 *
 * @typedef {Object} FallKind
 * @property {string} id Имя вида ('snow', 'leaves', 'fluff'): отличает один вид от другого.
 * @property {KindDefaults} defaults Параметры по умолчанию: размеры, скорости, ветер, цвет, z-index.
 * @property {FallDensity} density Плотность частиц: как считать их количество по площади экрана, если count не задан.
 * @property {(width: number, height: number, params: FallParams, isStatic: boolean) => T} createParticle Создать частицу
 * со случайными параметрами над верхним краем (или по всей площади — для статичного вида без анимации, isStatic).
 * @property {(particle: T, deltaSeconds: number, wind: number, width: number, height: number, isSpawning: boolean, surface: FallSurface<T>|null, platforms?: Platform<T>[]) => boolean} moveParticle
 * Сместить частицу на один кадр. false — частица покинула экран и не будет перерождена. platforms - спокойные платформы
 * кадра (settleOn): частица садится на пересечённую сверху вниз крышу; чужой вид без проброса платформ не оседает на них.
 * @property {(context: CanvasRenderingContext2D, particles: T[], palette: string[], pixelRatio: number, opacity: number) => void} renderParticles Нарисовать
 * все частицы; цвет частицы — palette[particle.colorIndex % palette.length]; pixelRatio — плотность пикселей слоя
 * (1 — CSS-пиксели, 2 — Retina): нужна виду из картинок, чтобы подобрать спрайты, виду из путей — нет; opacity — прозрачность
 * слоя (параметр FallParams.opacity, 0…1): множитель прозрачности каждой частицы, вид умножает её при отрисовке.
 * @property {(width: number, settleParams: SettleParams) => FallSurface<T>} [createSurface] Создать то, на что оседают частицы (settle).
 * У вида без покрова частицы не оседают, а параметр settle ни на что не влияет.
 */

/**
 * Создать контроллер осадков заданного вида: canvas-слой поверх всей страницы.
 * Частицы всегда начинаются сверху и плавно заполняют экран, без резкого появления.
 * С параметром exclude слой рисуется вокруг выбранных элементов - осадки остаются фоном за контентом.
 * С параметром settle частицы оседают внизу экрана: снег — «барханами», листья — ковром; осевшее тает со временем.
 * С параметром settleOn частицы оседают на верхнем крае выбранных элементов («крыша»); при движении элемента
 * крыша рассыпается частицами и падает вниз, после паузы покоя копится заново.
 * У вида без покрова (createSurface не задан) оседания нет — параметр settle ни на что не влияет.
 * Не зависит от фреймворка: годится для любого приложения.
 * На сервере (без document) start() ничего не делает — безопасно для SSR.
 * Явный count обрезается до MAX_COUNT, чтобы случайное значение не перегрузило страницу.
 *
 * Обычно используют готовые виды — createSnowFall(), createLeavesFall() и createFluffFall(); сюда передают вид, чтобы собрать свой.
 *
 * @example
 * import {createFall, snowFallKind} from 'seasons-fall';
 *
 * const fall = createFall(snowFallKind, {count: 150, wind: 10, settle: true});
 * fall.start();             // снег идёт, пока его не остановят; внизу растут «барханы»
 * fall.update({wind: -20}); // параметры меняются на лету
 * fall.update({wind: {min: -80, max: 80}}); // ветер «гуляет»: то усиливается, то стихает, то меняет направление
 * fall.finish();            // мягкая остановка: новые снежинки не появляются, оставшиеся улетают, покров тает
 * fall.stop();              // снять слой сразу
 *
 * @template {Particle} T Частица вида.
 * @param {FallKind<T>} kind
 * @param {FallParams} [initialParams]
 * @param {FallOptions} [options]
 *
 * @returns {Fall}
 */
export const createFall = (kind, initialParams = {}, options = {}) => {
	/** Текущие параметры осадков. */
	let params = initialParams;

	/**
	 * Canvas-слой с осадками.
	 *
	 * @type {HTMLCanvasElement|null}
	 */
	let canvas = null;

	/**
	 * Контекст отрисовки.
	 *
	 * @type {CanvasRenderingContext2D|null}
	 */
	let context = null;

	/**
	 * Частицы осадков: снежинки, листья.
	 *
	 * @type {T[]}
	 */
	let particles = [];

	/**
	 * Покров внизу экрана, на который оседают частицы («барханы», ковёр); null — частицы не оседают.
	 *
	 * @type {FallSurface<T>|null}
	 */
	let surface = null;

	/**
	 * Трекер исключённых областей (параметр exclude); null - слой не создан.
	 *
	 * @type {ExclusionTracker|null}
	 */
	let exclusion = null;

	/**
	 * Трекер платформ (параметр settleOn) - «крыш» элементов; null - слой не создан.
	 *
	 * @type {PlatformTracker<T>|null}
	 */
	let platforms = null;

	/**
	 * Стрях - частицы, сорванные платформами, с импульсом; отдельно от particles: syncCount их не режет,
	 * а moveParticles не возрождает наверху.
	 *
	 * @type {Debris<T>[]}
	 */
	let debris = [];

	/** Ширина слоя, px. */
	let width = 0;

	/** Высота слоя, px. */
	let height = 0;

	/**
	 * Плотность пикселей слоя: во сколько раз canvas крупнее своих CSS-размеров — плотность экрана, не выше параметра
	 * pixelRatio. Пересчитывается в resize().
	 */
	let pixelRatio = 1;

	/**
	 * Идентификатор raf (Request animation frame), null — анимация не запущена.
	 *
	 * @type {number|null}
	 */
	let rafId = null;

	/**
	 * Идентификатор raf перерисовки по прокрутке (пауза, reduced motion); null - перерисовка не запланирована.
	 *
	 * @type {number|null}
	 */
	let scrollRafId = null;

	/**
	 * Время последнего показанного кадра, мс; null — кадра ещё не было.
	 *
	 * @type {number|null}
	 */
	let lastTime = null;

	/**
	 * Момент следующего показанного кадра по пределу fps, мс; null — показанных кадров ещё не было (первый кадр
	 * показывается всегда). Кадры раньше этого момента пропускаются.
	 *
	 * @type {number|null}
	 */
	let nextFrameTime = null;

	/** Время с запуска анимации, с (нужно для порывов ветра). */
	let elapsedSeconds = 0;

	/**
	 * «Гуляющий» ветер для wind: {min, max}; null — ветер задан числом либо кадров ещё не было.
	 *
	 * @type {RandomWind|null}
	 */
	let randomWind = null;

	/** Сила ветра в последнем кадре, px/с: с неё «гуляющий» ветер начинает путь, чтобы включение режима не дёрнуло частицы. */
	let lastWind = 0;

	/** Приостановлена ли анимация. */
	let isPaused = false;

	/** Появляются ли новые частицы: выключается при завершении осадков (finish). */
	let isSpawning = false;

	/** Просит ли система избегать анимаций (prefers-reduced-motion). */
	let isReducedMotion = false;

	/**
	 * Медиа-запрос настройки «уменьшить движение».
	 *
	 * @type {MediaQueryList|null}
	 */
	let reducedMotionQuery = null;

	/**
	 * Рассчитать количество частиц для текущего размера слоя.
	 *
	 * @returns {number}
	 */
	const getCount = () => {
		return resolveCount(params.count, width, height, kind.density);
	};

	/**
	 * Текущий множитель скорости осадков: недопустимые значения считаются равными 1.
	 *
	 * @returns {number}
	 */
	const getSpeedMultiplier = () => {
		return resolveSpeedMultiplier(params.speedMultiplier);
	};

	/**
	 * Сила ветра в этом кадре, px/с. Число — ветер заданной силы дует порывами (нарастает и стихает, не меняя направления);
	 * диапазон {min, max} — «гуляет»: случайно то усиливается, то стихает и меняет направление.
	 *
	 * @param {number} deltaSeconds
	 *
	 * @returns {number}
	 */
	const getWind = (deltaSeconds) => {
		const wind = (params.wind ?? kind.defaults.wind);

		if ('object' === typeof wind && null !== wind) {
			if (null === randomWind) {
				// Режим только что включён — ветер начинает гулять с той силы, с которой дул в прошлом кадре
				randomWind = createRandomWind(wind, {value: lastWind});
			}

			lastWind = randomWind.step(deltaSeconds);

			return lastWind;
		}

		randomWind = null;

		// Ветер нарастает и стихает порывами
		const gust = Math.sin(elapsedSeconds * WIND_GUST_FREQUENCY);

		lastWind = (wind * (WIND_CALM_RATIO + ((1 - WIND_CALM_RATIO) * gust)));

		return lastWind;
	};

	/** Подогнать число частиц под текущий размер слоя, не трогая уже летящие. */
	const syncCount = () => {
		const targetCount  = getCount();
		const missingCount = (targetCount - particles.length);

		if (0 < missingCount) {
			if (false === isSpawning) {
				// Осадки завершаются — новые частицы не появляются
				return;
			}

			// Без анимации частицы не упадут сверху — статичный узор показываем сразу по всему экрану.
			// Частицы создаются по одной: разом через push(...массив) сотни тысяч аргументов упираются в предел движка
			for (let index = 0; index < missingCount; index++) {
				particles.push(kind.createParticle(width, height, params, isReducedMotion));
			}
		}
		else if (0 > missingCount) {
			particles = particles.slice(0, targetCount);
		}
	};

	/** Сверить покров с параметром settle: создать, перенастроить либо убрать. У вида без покрова оседания нет — settle не действует. */
	const syncSurface = () => {
		const settle = params.settle;

		if (undefined === settle || false === settle || undefined === kind.createSurface) {
			surface = null;

			return;
		}

		const settleParams = (true === settle ? {} : settle);

		if (null === surface) {
			surface = kind.createSurface(width, settleParams);

			return;
		}

		surface.update(settleParams);
	};

	/**
	 * Отрисовать кадр: частицы, земля, стрях - затем вытереть exclude-области и поверх них нарисовать крыши
	 * (settleOn) - так снег не заходит внутрь исключённого элемента. Чужие exclude-прямоугольники вытираются
	 * повторно: крыша не должна лечь на модалку поверх элемента.
	 */
	const render = () => {
		if (null === context) {
			return;
		}

		const palette      = resolveColorPalette(params.color, kind.defaults.color);
		const layerOpacity = resolveOpacity(params.opacity);

		context.clearRect(0, 0, width, height);
		kind.renderParticles(context, particles, palette, pixelRatio, layerOpacity);

		context.globalAlpha = 1;
		surface?.render(context, width, height, palette, pixelRatio);

		if (0 < debris.length) {
			kind.renderParticles(context, debris, palette, pixelRatio, layerOpacity);
			context.globalAlpha = 1;
		}

		// Исключённые области (exclude) вытираются после отрисовки: слой прозрачен, сквозь вытертое виден контент.
		// Вытирание, а не клип-маска: перекрытие двух элементов просто стирается дважды, even-odd же рисовал бы на нём.
		const rects = exclusion?.getRects(width, height) ?? [];

		for (const rect of rects) {
			context.clearRect(rect.x, rect.y, rect.width, rect.height);
		}

		if (null !== platforms) {
			// Крыша рисуется после вытирания (её нижний пиксель совпадает с верхом exclude-дырки своего элемента),
			// поэтому нарисованные крыши заставляют вытереть чужие дырки ещё раз - своя крыша остаётся,
			// модалка поверх крыши - чистой.
			if (true === platforms.render(context, palette, pixelRatio)) {
				for (const rect of rects) {
					if (false === platforms.hasElement(rect.element)) {
						context.clearRect(rect.x, rect.y, rect.width, rect.height);
					}
				}
			}
		}
	};

	/**
	 * Сместить все частицы на один кадр; покинувшие экран при завершении осадков — убрать из пула.
	 *
	 * @param {number} deltaSeconds
	 * @param {number} wind
	 * @param {Platform<T>[]} resting Платформы кадра, на которые можно сесть.
	 */
	const moveParticles = (deltaSeconds, wind, resting) => {
		if (isSpawning) {
			for (const particle of particles) {
				kind.moveParticle(particle, deltaSeconds, wind, width, height, true, surface, resting);
			}

			return;
		}

		// Осадки завершаются: улетевших за нижний край убираем без новых аллокаций
		let aliveCount = 0;

		for (const particle of particles) {
			const isAlive = kind.moveParticle(particle, deltaSeconds, wind, width, height, false, surface, resting);

			if (isAlive) {
				particles[aliveCount] = particle;
				aliveCount++;
			}
		}

		particles.length = aliveCount;
	};

	/**
	 * Рассыпать крышу платформы в стрях: патчи становятся частицами вида с импульсом в случайную сторону.
	 * Поверх капов берётся каждый k-й патч - снег сыплется по всей ширине крыши, а не только с её левого края;
	 * совсем излишек исчезает - «распался» не значит «сохранил массу».
	 *
	 * @param {Platform<T>} platform
	 * @param {ShakeOffParticle[]} patches
	 */
	const shakeOff = (platform, patches) => {
		const budget = Math.max(0, Math.min(MAX_DEBRIS_PER_SHAKE, (MAX_DEBRIS - debris.length)));
		const step   = Math.max(1, Math.ceil((patches.length / Math.max(1, budget))));
		let   taken  = 0;

		for (let index = 0; (index < patches.length) && (taken < budget); index += step) {
			// Частица вида даёт физику (скорость, раскачивание, видовые поля), патч - положение и осевшие поля вида
			const particle = Object.assign(kind.createParticle(width, height, params, false), patches[index], {
				vx: (getRandom(-1, 1) * SHAKE_BURST_SPEED),
				vy: 0,
			});

			// Патч - в локальных координатах платформы: сдвинуть к её прямоугольнику
			particle.x += platform.left;
			particle.y += platform.top;

			debris.push(particle);
			taken++;
		}
	};

	/**
	 * Проводить стрях за кадр: импульс разлёта затухает экспоненциально, дальше - обычная физика падения
	 * (движение отдаётся виду, чтобы частицы продолжали крутиться). Пересечение крыши проверяем на всём
	 * смещении кадра - импульс плюс падение, - иначе быстрые частицы (листья) пролетают крышу насквозь.
	 * Сел на спокойную платформу или на землю - оставил вклад и исчез; ушёл за нижний край - исчез.
	 *
	 * @param {number} deltaSeconds
	 * @param {number} wind
	 * @param {Platform<T>[]} resting
	 */
	const moveDebris = (deltaSeconds, wind, resting) => {
		if (0 === debris.length) {
			return;
		}

		const decay = Math.exp((-deltaSeconds / DEBRIS_TAU_SECONDS));

		/** @type {Debris<T>[]} */
		const alive = [];

		for (const particle of debris) {
			const previousY = particle.y;

			particle.vx  = (particle.vx * decay);
			particle.vy  = (particle.vy * decay);
			particle.x  += (particle.vx * deltaSeconds);
			particle.y  += (particle.vy * deltaSeconds);

			// Физика вида без покрова: false - целиком ушла за нижний край. Посадку на крышу и землю считаем сами -
			// moveFallingParticle при isSpawning = false её не делает (так задумано для finish)
			const isInside = kind.moveParticle(particle, deltaSeconds, wind, width, height, false, null);

			// Платформа: грань крыши пересечена сверху вниз за кадр
			const landing = (0 < resting.length) ? findPlatformLanding(previousY, particle, resting) : null;

			if (null !== landing) {
				const localX = Math.min(Math.max((particle.x - landing.left), landing.radiusLeft), (landing.width - landing.radiusRight));

				landing.surface.deposit(localX, particle);

				continue;
			}

			// Линия земли того же толка: верх покрова в колонке частицы; пересечённая за кадр линия тоже считается,
			// даже если частица уже целиком под ней
			if (null !== surface && (particle.y + particle.radius) >= (height - surface.getHeight(particle.x))) {
				surface.deposit(particle.x, particle);

				continue;
			}

			if (true === isInside) {
				alive.push(particle);
			}
		}

		debris = alive;
	};

	/**
	 * Закончились ли осадки: частицы и стрях улетели, осевшее на земле и на крышах растаяло.
	 *
	 * @returns {boolean}
	 */
	const isFallGone = () => {
		return (0 === particles.length) && (0 === debris.length) && (null === surface || surface.isEmpty()) &&
			(null === platforms || platforms.isEmpty());
	};

	/**
	 * Обработчик кадра анимации. Кадры чаще предела fps пропускаются: частицы не двигаются и слой не перерисовывается,
	 * а прошедшее время копится до следующего показанного кадра — тот двигает частицы сразу за всё время, поэтому
	 * движение при любом пределе то же, что и без него.
	 *
	 * @param {number} now
	 */
	const handleFrame = (now) => {
		rafId = requestAnimationFrame(handleFrame);

		if (null !== nextFrameTime && (now + FRAME_TIME_TOLERANCE_MS) < nextFrameTime) {
			return;
		}

		/** Интервал между показанными кадрами, мс. */
		const frameInterval = (1000 / resolveFps(params.fps));

		// Следующий кадр — ровно интервал после предыдущего показанного, поэтому на мониторе 144 Гц при 60 кадрах/с
		// получается 60, а не 48. Отставание больше чем на интервал (долгая задача) — отсчёт заново от текущего момента.
		if (null === nextFrameTime || now >= (nextFrameTime + frameInterval)) {
			nextFrameTime = (now + frameInterval);
		}
		else {
			nextFrameTime += frameInterval;
		}

		const deltaSeconds = (null === lastTime ? 0 : Math.min((now - lastTime) / 1000, MAX_DELTA_SECONDS));

		lastTime        = now;
		elapsedSeconds += deltaSeconds;

		// Крыши settleOn: переизмерить элементы; ушедшие со своего места отдают осевшее - оно становится стряхом
		if (null !== platforms) {
			for (const shaken of platforms.sync(elapsedSeconds, width, height)) {
				shakeOff(shaken.platform, shaken.patches);
			}
		}

		/** Платформы, простоявшие паузу покоя: только на них садятся частицы и стрях. */
		const resting = (null === platforms ? [] : platforms.calm(elapsedSeconds));

		// Множитель скорости масштабирует время движения частиц: траектории те же, падение быстрее или медленнее.
		// Покров тает в реальном времени, поэтому «барханы» при любой скорости получаются одинаковыми.
		const wind = getWind(deltaSeconds);

		moveParticles((deltaSeconds * getSpeedMultiplier()), wind, resting);
		moveDebris((deltaSeconds * getSpeedMultiplier()), wind, resting);

		surface?.melt(deltaSeconds, (false === isSpawning));
		platforms?.melt(deltaSeconds, (false === isSpawning));

		if (false === isSpawning && isFallGone()) {
			// Последняя частица улетела и покров растаял — снимаем слой
			completeFinish();

			return;
		}

		render();
	};

	/** Запустить цикл анимации, если осадки активны и не на паузе. */
	const runLoop = () => {
		if (null === canvas || isPaused || isReducedMotion || document.hidden || null !== rafId) {
			return;
		}

		lastTime      = null;
		nextFrameTime = null;
		rafId         = requestAnimationFrame(handleFrame);
	};

	/** Остановить цикл анимации. */
	const cancelLoop = () => {
		if (null === rafId) {
			return;
		}

		cancelAnimationFrame(rafId);
		rafId = null;
	};

	/**
	 * Подогнать размер canvas под окно. Плотность пикселей — плотность экрана, но не выше параметра pixelRatio:
	 * по умолчанию 1, поэтому на Retina слой рисуется в CSS-пикселях — самый дешёвый режим; с pixelRatio: 2 — чётко.
	 */
	const resize = () => {
		if (null === canvas || null === context) {
			return;
		}

		width          = canvas.clientWidth;
		height         = canvas.clientHeight;
		pixelRatio     = Math.min((window.devicePixelRatio || 1), resolvePixelRatio(params.pixelRatio));

		canvas.width  = Math.round(width * pixelRatio);
		canvas.height = Math.round(height * pixelRatio);
		context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
	};

	/** Обработчик изменения размера окна. */
	const handleResize = () => {
		resize();
		surface?.resize(width);
		syncCount();

		if (isReducedMotion || isPaused) {
			render();
		}
	};

	/** Обработчик смены видимости вкладки: не тратим кадры в фоне. */
	const handleVisibilityChange = () => {
		if (document.hidden) {
			cancelLoop();
		}
		else {
			runLoop();
		}
	};

	/**
	 * Обработчик прокрутки - окна и внутренних контейнеров: событие не всплывает, поэтому слушаем document в capture-фазе.
	 * В статичных режимах - пауза, reduced motion - кадр сам не перерисовывается, и вытертые exclude области
	 * отстают от контента: перерисовываем один кадр. В анимированном режиме области и так измеряются каждый кадр.
	 */
	const handleScroll = () => {
		if ((false === isReducedMotion && false === isPaused) || null !== scrollRafId) {
			return;
		}

		scrollRafId = requestAnimationFrame(() => {
			scrollRafId = null;
			render();
		});
	};

	/**
	 * Обработчик смены системной настройки «уменьшить движение».
	 *
	 * @param {MediaQueryListEvent} event
	 */
	const handleReducedMotionChange = (event) => {
		isReducedMotion = event.matches;

		if (isReducedMotion) {
			cancelLoop();
			render();
		}
		else {
			runLoop();
		}
	};

	/** Создать canvas-слой поверх страницы. */
	const mountCanvas = () => {
		canvas = document.createElement('canvas');
		canvas.setAttribute('aria-hidden', 'true');

		Object.assign(canvas.style, {
			position:      'fixed',
			top:           '0',
			left:          '0',
			width:         '100%',
			height:        '100%',
			display:       'block',
			pointerEvents: 'none',
			zIndex:        String(params.zIndex ?? kind.defaults.zIndex),
		});

		document.body.appendChild(canvas);

		context = canvas.getContext('2d');

		if (null === context) {
			// Canvas недоступен — осадки отключаем, ошибок не бросаем
			unmountCanvas();

			return;
		}

		resize();
	};

	/** Удалить canvas-слой из документа. */
	const unmountCanvas = () => {
		canvas?.remove();
		canvas  = null;
		context = null;
	};

	/** Подключить слушателей. */
	const addListeners = () => {
		window.addEventListener('resize', handleResize);
		document.addEventListener('visibilitychange', handleVisibilityChange);
		// passive: прокрутку не отменяем
		document.addEventListener('scroll', handleScroll, {capture: true, passive: true});
		reducedMotionQuery?.addEventListener?.('change', handleReducedMotionChange);
	};

	/** Отключить слушателей. */
	const removeListeners = () => {
		window.removeEventListener('resize', handleResize);
		document.removeEventListener('visibilitychange', handleVisibilityChange);
		document.removeEventListener('scroll', handleScroll, {capture: true});
		reducedMotionQuery?.removeEventListener?.('change', handleReducedMotionChange);
	};

	/** Запустить осадки. Если они уже завершаются (после finish) — новые частицы снова появляются. */
	const start = () => {
		if (false === hasDocument()) {
			return;
		}

		if (null !== canvas) {
			// Осадки уже идут, возможно, завершаются — возобновляем появление новых частиц
			isSpawning = true;
			syncCount();

			return;
		}

		// В старых браузерах и в тестовом окружении matchMedia может отсутствовать — тогда настройку не отслеживаем
		reducedMotionQuery = ('function' === typeof window.matchMedia ? window.matchMedia(REDUCED_MOTION_QUERY) : null);
		isReducedMotion    = (reducedMotionQuery?.matches ?? false);

		mountCanvas();

		if (null === canvas) {
			return;
		}

		exclusion = createExclusionTracker(params.exclude);
		// Платформы не зависят от settle: крыши работают и без оседания на землю
		platforms = createPlatformTracker({kind, settleOn: params.settleOn});
		syncSurface();
		isSpawning = true;
		syncCount();
		addListeners();

		if (isReducedMotion) {
			// Вместо анимации показываем статичный узор
			render();

			return;
		}

		runLoop();
	};

	/** Остановить осадки. */
	const stop = () => {
		if (null === canvas) {
			return;
		}

		cancelLoop();
		removeListeners();
		unmountCanvas();

		exclusion?.destroy();
		platforms?.destroy();

		particles      = [];
		surface        = null;
		exclusion      = null;
		platforms      = null;
		debris         = [];
		isPaused       = false;
		isSpawning     = false;
		elapsedSeconds = 0;
		randomWind     = null;
		lastWind       = 0;
	};

	/** Снять слой после завершения осадков и сообщить об этом. */
	const completeFinish = () => {
		stop();
		options.onFinish?.();
	};

	/**
	 * Завершить осадки мягко: новые частицы перестают появляться, оставшиеся улетают вниз и исчезают,
	 * осевшее тает. Частицы, ещё не зашедшие на экран (полностью скрыты над верхним краем), — это и есть «новые»:
	 * они убираются сразу, а не пролетают экран на глазах уже после остановки.
	 */
	const finish = () => {
		if (null === canvas || false === isSpawning) {
			return;
		}

		isSpawning = false;
		particles  = particles.filter((particle) => (particle.y + particle.radius > 0));

		if (isReducedMotion || isFallGone()) {
			// Без анимации частицы не улетят сами — снимаем слой сразу
			completeFinish();
		}
	};

	/** Приостановить анимацию. */
	const pause = () => {
		isPaused = true;
		cancelLoop();
	};

	/** Возобновить анимацию. */
	const resume = () => {
		isPaused = false;
		runLoop();
	};

	/**
	 * Изменить параметры на лету (до запуска — применятся при запуске).
	 *
	 * @param {FallParams} newParams
	 */
	const update = (newParams) => {
		params = {...params, ...skipUndefinedParams(newParams)};

		if (null === canvas) {
			return;
		}

		if (undefined !== newParams.zIndex) {
			canvas.style.zIndex = String(newParams.zIndex);
		}

		if (undefined !== newParams.exclude) {
			exclusion?.setSelectors(params.exclude);
		}

		if (undefined !== newParams.settleOn) {
			// Селекторы сменились - прежние крыши уходят со своим осевшим: оно падает стряхом, как при сдвиге
			for (const shaken of platforms?.setSettleOn(params.settleOn) ?? []) {
				shakeOff(shaken.platform, shaken.patches);
			}
		}

		if (undefined !== newParams.pixelRatio) {
			// Плотность меняет размер canvas — он при этом очищается, поэтому на паузе и без анимации перерисовываем сразу
			resize();
		}

		if (undefined !== newParams.fps) {
			// Новый предел действует с ближайшего кадра: расписание прежнего предела больше не мешает
			nextFrameTime = null;
		}

		const wind = params.wind;

		if (null !== randomWind && 'object' === typeof wind && null !== wind) {
			// Диапазон «гуляющего» ветра сменился — ветер идёт дальше без скачка
			randomWind.update(wind);
		}

		syncSurface();
		syncCount();

		if (isReducedMotion || isPaused) {
			render();
		}
	};

	/**
	 * Активны ли осадки.
	 *
	 * @returns {boolean}
	 */
	const isActive = () => {
		return (null !== canvas);
	};

	return {
		start,
		stop,
		finish,
		pause,
		resume,
		update,
		isActive,
	};
};
