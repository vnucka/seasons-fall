import {hasDocument} from './particle.js';

/** Длительность осадков по умолчанию, с. */
const DEFAULT_DURATION_SECONDS = 10;

/**
 * Интерфейс источника осадков, которым управляет режим с ограниченным временем: подойдёт контроллер из createSnowFall()
 * или createLeavesFall().
 *
 * @typedef {Object} TimedFallSource
 * @property {() => void} start Запустить осадки.
 * @property {() => void} finish Завершить осадки: новые частицы перестают появляться, оставшиеся улетают вниз.
 */

/**
 * Интерфейс настроек осадков, ограниченных по времени.
 *
 * @typedef {Object} TimedFallOptions
 * @property {number} [durationSeconds] Длительность в секундах, если не передана в start(). По умолчанию 10.
 * @property {() => void} [onFinish] Вызывается, когда время истекло: осадки уже завершаются (вызван finish источника),
 * новые частицы не появляются. Удобно, чтобы погасить кнопку, пока оставшиеся частицы улетают.
 */

/**
 * Интерфейс осадков, ограниченных по времени.
 *
 * @typedef {Object} TimedFall
 * @property {(durationSeconds?: number) => void} start Запустить осадки на ограниченное время: слой запускается сам,
 * если он ещё не идёт. Повторный вызов перезапускает отсчёт. Без document (сервер, SSR) таймер не ставится,
 * а isRunning() остаётся false — слой там всё равно не запускается.
 * @property {() => void} cancel Отменить запланированное завершение: осадки продолжаются, пока их не остановят.
 * @property {() => boolean} isRunning Идёт ли отсчёт: запланировано ли завершение.
 */

/**
 * Создать осадки, ограниченные по времени: снег или листья идут заданное время,
 * после чего новые частицы перестают появляться, а оставшиеся улетают вниз и исчезают.
 *
 * Надстройка над контроллером осадков: сама ничего не рисует и слой не создаёт.
 * Сначала создайте слой через createSnowFall() или createLeavesFall(), затем передайте его сюда —
 * таймер сам запускает этот слой и завершает его по истечении времени.
 *
 * @example
 * // 1. Слой снега: он рисует снежинки. Создан, но ещё не запущен
 * const snow = createSnowFall({count: 150});
 * // 2. Таймер поверх слоя: сам запускает неидущий снег и завершает его через заданное время
 * const timed = createTimedFall(snow, {onFinish: () => button.classList.remove('is-active')});
 * timed.start();     // снег выключен — он пойдёт прямо сейчас и закончится через 10 секунд (по умолчанию)
 * timed.start(30);   // или на 30 секунд
 * timed.isRunning(); // true, пока идёт отсчёт
 * timed.cancel();    // отменить запланированное завершение: снег продолжится, пока его не остановят
 *
 * @param {TimedFallSource} source
 * @param {TimedFallOptions} [options]
 *
 * @returns {TimedFall}
 */
export const createTimedFall = (source, options = {}) => {
	/**
	 * Идентификатор таймера завершения, null — завершение не запланировано.
	 *
	 * @type {ReturnType<typeof setTimeout>|null}
	 */
	let finishTimerId = null;

	/** Отменить запланированное завершение. */
	const cancel = () => {
		if (null === finishTimerId) {
			return;
		}

		clearTimeout(finishTimerId);
		finishTimerId = null;
	};

	/**
	 * Запустить осадки на ограниченное время.
	 *
	 * @param {number} [durationSeconds]
	 */
	const start = (durationSeconds = (options.durationSeconds ?? DEFAULT_DURATION_SECONDS)) => {
		cancel();

		source.start();

		if (false === hasDocument()) {
			// На сервере слой не запускается — завершать нечего, и таймер в процессе Node не нужен
			return;
		}

		finishTimerId = setTimeout(() => {
			finishTimerId = null;
			source.finish();
			options.onFinish?.();
		}, (durationSeconds * 1000));
	};

	/**
	 * Идёт ли отсчёт: запланировано ли завершение.
	 *
	 * @returns {boolean}
	 */
	const isRunning = () => {
		return (null !== finishTimerId);
	};

	return {
		start,
		cancel,
		isRunning,
	};
};
