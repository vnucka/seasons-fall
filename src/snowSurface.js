import {resolveDepositScale, resolveOpacity} from './particle.js';

/** Максимальная толщина снежного покрова по умолчанию, px. */
const DEFAULT_MAX_HEIGHT = 48;

/** Разброс бугорка, который оставляет снежинка (сигма), px: чем шире, тем плавнее барханы. */
const DEPOSIT_SIGMA = 8;

/** Высота бугорка на 1 px радиуса снежинки, px. */
const DEPOSIT_GAIN = 1.5;

/** Насколько сильнее высокий снег ловит новый: так случайные бугорки перерастают в барханы. */
const DEPOSIT_FEEDBACK = 4;

/** Во сколько раз таяние сильнее среднего прихода снега: больше 1 — тонкий снег и промежутки между барханами тают. */
const MELT_BALANCE = 1.5;

/** Постоянная времени сглаживания прихода снега, с. */
const INFLOW_TAU_SECONDS = 5;

/** За сколько секунд после остановки снега растает самый высокий бархан. */
const FINISH_MELT_SECONDS = 30;

/** Затемнение покрова у земли: даёт барханам объём. */
const DEPTH_ALPHA = 0.12;

/** Площадь бугорка единичной высоты, px²: переводит объём снежинок в среднюю толщину покрова. */
const DEPOSIT_UNIT_AREA = (DEPOSIT_SIGMA * Math.sqrt(2 * Math.PI));

/** Шаг стряхивания, px колонок: вдвое чаще обычного снегопада - стрях мельче и плотнее него, разлетевшаяся крошка. */
const SHAKE_STEP = 4;

/** Толщина колонки, дающая частицу при стряхивании, px: тонкое место снега не отдаёт. */
const SHAKE_MIN_HEIGHT = 0.5;

/** Радиус стряхнутой снежинки на 1 px толщины колонки, px: выше сугроб - крупнее частица. */
const SHAKE_RADIUS_GAIN = 0.3;

/** Границы радиуса стряха, px: мельче падающих снежинок (1…3) - крыша рассыпается крошкой, а не тем же снегом. */
const SHAKE_RADIUS_MIN = 0.6;
const SHAKE_RADIUS_MAX = 2;

/** Дальность бугорка от центра, колонок: 2.5 сигмы, дальше вклад незаметен. */
const DEPOSIT_SPREAD = Math.ceil(DEPOSIT_SIGMA * 2.5);

/**
 * Интерфейс настроек оседания снега.
 *
 * @typedef {Object} SettleParams
 * @property {number} [maxHeight] Максимальная толщина покрова, px: выше снег не растёт, чтобы не закрывать контент. По умолчанию 48.
 * @property {number} [meltRate] Скорость таяния покрова, px/с. По умолчанию подбирается сама — пропорционально интенсивности
 * снегопада, поэтому на любой плотности снега остаются отдельные барханы, а не сплошная полоса. У ковра из осевших частиц
 * (листья, пух, лепестки) - так же, по интенсивности осадков, но не медленнее 0.04 px/с: без осадков ковёр тоже уходит.
 * @property {string} [color] Цвет покрова (любой CSS-цвет): покров может отличаться от падающих частиц.
 * По умолчанию — цвет осадков (первый цвет палитры). У ковра из картинок цвет задать нельзя — он рисуется спрайтами частиц.
 * @property {number} [opacity] Прозрачность покрова: 1 — непрозрачен, 0.5 — вполовину прозрачен. Конечные значения обрезаются
 * до 0…1, всё остальное — как 1. По умолчанию 1.
 * @property {number} [depositScale] Масштаб вклада частицы в покров: меньше 1 - бугорки от частиц мельче, покров растёт
 * медленнее, а с автоматическим таянием (meltRate не задан) и тает медленнее - барханы не «кипят». Крыши settleOn
 * по умолчанию берут 0.5: на тонкой крыше бугорок обычного размера - половина всей крыши. Конечные значения от 0,
 * всё остальное - как 1. По умолчанию 1.
 */

/**
 * Интерфейс снежного покрова, на который оседают снежинки.
 *
 * @typedef {Object} SnowSurface
 * @property {(x: number) => number} getHeight Толщина покрова в колонке x, px.
 * @property {(x: number, size: number) => void} deposit Снежинка радиусом size осела в колонке x: оставить на покрове бугорок.
 * @property {(params: SettleParams) => void} update Заменить настройки оседания (не заданные — по умолчанию).
 * @property {(deltaSeconds: number, isFinishing: boolean, balance?: number) => number} melt Растаять за deltaSeconds; когда снег закончился (isFinishing), покров тает быстрее.
 * Возвращает, на сколько пикселей похудел покров, - ковры из частиц опускают осевшие на ту же величину. balance - во сколько раз
 * автоматическое таяние сильнее прихода; по умолчанию - как у снега, ковры передают свой, поменьше.
 * @property {(amount: number) => void} sink Похудеть на amount пикселей во всех колонках; таяние сводится к этому.
 * @property {(context: CanvasRenderingContext2D, width: number, height: number, defaultColor: string) => void} render Нарисовать покров вдоль нижнего края слоя; defaultColor — цвет осадков, если у покрова свой не задан.
 * @property {() => boolean} isEmpty Есть ли на покрове снег.
 * @property {(width: number) => void} resize Подогнать покров под новую ширину экрана, сохранив осевший снег.
 * @property {() => import('./particle.js').ShakeOffParticle[]} shakeOff Отдать осевший снег патчами частиц и очиститься (см. FallSurface.shakeOff).
 */

/**
 * Создать снежный покров: столбики снега по всей ширине экрана, растущие от долетевших снежинок
 * и тающие со временем. Бугорки от посадок перерастают в «барханы», а таяние не даёт им закрыть контент.
 *
 * @example
 * const surface = createSnowSurface(window.innerWidth, {maxHeight: 40});
 * surface.deposit(200, 3);    // снежинка радиусом 3 px осела в колонке 200
 * surface.melt(1 / 60, false); // прошёл кадр
 *
 * @param {number} width Ширина покрова, px.
 * @param {SettleParams} [params]
 *
 * @returns {SnowSurface}
 */
export const createSnowSurface = (width, params = {}) => {
	/** Максимальная толщина покрова, px. */
	let maxHeight = Math.max(0, (params.maxHeight ?? DEFAULT_MAX_HEIGHT));

	/** Скорость таяния, px/с; null — подбирается по интенсивности снегопада. */
	let meltRate = (undefined === params.meltRate ? null : Math.max(0, params.meltRate));

	/** Цвет покрова; null — цвет осадков (первый цвет палитры). */
	let color = (undefined === params.color ? null : params.color);

	/** Прозрачность покрова. */
	let opacity = resolveOpacity(params.opacity);

	/** Масштаб вклада частицы в покров. */
	let depositScale = resolveDepositScale(params.depositScale);

	/** Толщина снега по колонкам, px. */
	let heights = new Float32Array(Math.max(1, Math.round(width)));

	/** Сглаженный приход снега на колонку, px/с. */
	let inflow = 0;

	/** Площадь снега, осевшая с последнего таяния, px². */
	let pendingArea = 0;

	/**
	 * Затемнение у земли для объёма; null — строится заново при смене размера или настроек.
	 *
	 * @type {CanvasGradient|null}
	 */
	let depthGradient = null;

	/** Высота слоя, для которой построено затемнение, px. */
	let depthGradientHeight = -1;

	/**
	 * Номер колонки по координате: за краями экрана берётся крайняя колонка.
	 *
	 * @param {number} x
	 *
	 * @returns {number}
	 */
	const getColumn = (x) => {
		return Math.min((heights.length - 1), Math.max(0, Math.round(x)));
	};

	/**
	 * Толщина покрова в колонке x.
	 *
	 * @param {number} x
	 *
	 * @returns {number}
	 */
	const getHeight = (x) => {
		return heights[getColumn(x)];
	};

	/**
	 * Оставить бугорок от снежинки: высокий снег ловит новый сильнее, у максимума — места для нового меньше.
	 *
	 * @param {number} x
	 * @param {number} size
	 */
	const deposit = (x, size) => {
		if (0 >= maxHeight) {
			return;
		}

		// Вклад частицы с учётом масштаба: бугорок и приход считаем от одной величины, чтобы таяние оставалось
		// пропорционально приходу при любом масштабе
		const gain      = (size * DEPOSIT_GAIN * depositScale);
		const center    = getColumn(x);
		const feedback  = (DEPOSIT_FEEDBACK * (heights[center] / maxHeight));
		const amplitude = (gain * (1 + feedback));
		const from      = Math.max(0, (center - DEPOSIT_SPREAD));
		const to        = Math.min((heights.length - 1), (center + DEPOSIT_SPREAD));

		// Приход считаем без обратной связи — по «чистому» объёму снежинки, иначе барханы задушат таянием сами себя
		pendingArea += (gain * DEPOSIT_UNIT_AREA);

		for (let column = from; column <= to; column++) {
			const distance = ((column - center) / DEPOSIT_SIGMA);
			const room     = Math.max(0, (1 - (heights[column] / maxHeight)));

			heights[column] = Math.min(maxHeight, (heights[column] + (amplitude * Math.exp((-0.5 * distance * distance)) * room)));
		}
	};

	/**
	 * Заменить настройки оседания.
	 *
	 * @param {SettleParams} newParams
	 */
	const update = (newParams) => {
		maxHeight           = Math.max(0, (newParams.maxHeight ?? DEFAULT_MAX_HEIGHT));
		meltRate            = (undefined === newParams.meltRate ? null : Math.max(0, newParams.meltRate));
		color               = (undefined === newParams.color ? null : newParams.color);
		opacity             = resolveOpacity(newParams.opacity);
		depositScale        = resolveDepositScale(newParams.depositScale);
		depthGradient       = null;
		depthGradientHeight = -1;
	};

	/**
	 * Похудеть на amount пикселей во всех колонках, не ниже нуля.
	 *
	 * @param {number} amount
	 */
	const sink = (amount) => {
		for (const column of heights.keys()) {
			if (0 < heights[column]) {
				heights[column] = Math.max(0, (heights[column] - amount));
			}
		}
	};

	/**
	 * Растаять за прошедшее время; после остановки снега — так, чтобы самый высокий бархан исчез за FINISH_MELT_SECONDS.
	 *
	 * @param {number} deltaSeconds
	 * @param {boolean} isFinishing
	 * @param {number} [balance] Во сколько раз автоматическое таяние сильнее прихода снега; по умолчанию — как у снега
	 * (MELT_BALANCE). Ковры из частиц тают мягче: их видимый покров — сами частицы, им нужно жить дольше, чтобы «горки» успели вырасти.
	 *
	 * @returns {number} На сколько пикселей похудел покров.
	 */
	const melt = (deltaSeconds, isFinishing, balance = MELT_BALANCE) => {
		if (0 >= deltaSeconds) {
			return 0;
		}

		// Приводим накопленную площадь к толщине в секунду и сглаживаем, чтобы таяние не дёргалось от каждой посадки
		const inflowNow = (pendingArea / deltaSeconds / heights.length);
		const smoothing = (1 - Math.exp((-deltaSeconds / INFLOW_TAU_SECONDS)));

		pendingArea = 0;
		inflow += ((inflowNow - inflow) * smoothing);

		const baseRate = (null === meltRate ? (balance * inflow) : meltRate);
		const amount   = ((isFinishing ? Math.max(baseRate, (maxHeight / FINISH_MELT_SECONDS)) : baseRate) * deltaSeconds);

		sink(amount);

		return amount;
	};

	/**
	 * Есть ли на покрове снег.
	 *
	 * @returns {boolean}
	 */
	const isEmpty = () => {
		for (const height of heights) {
			if (0 < height) {
				return false;
			}
		}

		return true;
	};

	/**
	 * Отдать осевший снег патчами частиц и очиститься: снежный покров - высоты, а не частицы, поэтому частица
	 * рождается на каждые SHAKE_STEP px колонки с заметной толщиной. Локальные координаты: x - колонка,
	 * y от верха платформы (низ - начало покрова) вверх - отрицательный: середина толщины.
	 *
	 * @returns {import('./particle.js').ShakeOffParticle[]}
	 */
	const shakeOff = () => {
		/** @type {import('./particle.js').ShakeOffParticle[]} */
		const patches = [];

		for (let column = 0; column < heights.length; column += SHAKE_STEP) {
			const height = heights[column];

			if (SHAKE_MIN_HEIGHT > height) {
				continue;
			}

			patches.push({
				x:       column,
				y:       (-height / 2),
				radius:  Math.min(SHAKE_RADIUS_MAX, Math.max(SHAKE_RADIUS_MIN, (height * SHAKE_RADIUS_GAIN))),
				opacity: 1,
			});
		}

		heights.fill(0);
		pendingArea = 0;

		return patches;
	};

	/**
	 * Построить затемнение у земли под текущую высоту слоя.
	 *
	 * @param {CanvasRenderingContext2D} context
	 * @param {number} height
	 *
	 * @returns {CanvasGradient}
	 */
	const ensureDepthGradient = (context, height) => {
		if (null === depthGradient || height !== depthGradientHeight) {
			depthGradient       = context.createLinearGradient(0, (height - maxHeight), 0, height);
			depthGradientHeight = height;

			depthGradient.addColorStop(0, 'rgba(0, 0, 0, 0)');
			depthGradient.addColorStop(1, `rgba(0, 0, 0, ${DEPTH_ALPHA})`);
		}

		return depthGradient;
	};

	/**
	 * Нарисовать покров вдоль нижнего края слоя: контур по толщинам, заливка цветом покрова (своим либо цветом осадков)
	 * и лёгкое затемнение у земли; всё — с прозрачностью покрова.
	 *
	 * @param {CanvasRenderingContext2D} context
	 * @param {number} width
	 * @param {number} height
	 * @param {string} defaultColor Цвет покрова по умолчанию — цвет осадков (первый цвет палитры)
	 */
	const render = (context, width, height, defaultColor) => {
		if (isEmpty()) {
			return;
		}

		context.globalAlpha = opacity;
		context.beginPath();
		context.moveTo((-1), height);
		context.lineTo((-1), (height - heights[0]));

		for (let column = 1; column < heights.length; column++) {
			context.lineTo(column, (height - heights[column]));
		}

		context.lineTo((width + 1), height);
		context.closePath();
		context.fillStyle = (null === color ? defaultColor : color);
		context.fill();
		context.fillStyle = ensureDepthGradient(context, height);
		context.fill();
		context.globalAlpha = 1;
	};

	/**
	 * Подогнать покров под новую ширину, пересчитав толщины по колонкам.
	 *
	 * @param {number} newWidth
	 */
	const resize = (newWidth) => {
		const next = new Float32Array(Math.max(1, Math.round(newWidth)));

		for (let column = 0; column < next.length; column++) {
			const sourceX = ((column * (heights.length - 1)) / Math.max(1, (next.length - 1)));

			next[column] = heights[getColumn(sourceX)];
		}

		heights              = next;
		depthGradient       = null;
		depthGradientHeight = -1;
	};

	return {
		getHeight,
		deposit,
		update,
		melt,
		sink,
		render,
		isEmpty,
		resize,
		shakeOff,
	};
};
