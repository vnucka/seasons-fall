import {describe, expect, test, vi} from 'vitest';
import {createSnowSurface} from '../src/snowSurface.js';

/** Создать мок контекста canvas: собирает вызовы отрисовки и выдаёт мок градиента. */
const createMockContext = () => {
	const gradient = {addColorStop: vi.fn()};

	return {
		gradient,
		context: {
			globalAlpha:          1,
			fillStyle:            '',
			createLinearGradient: vi.fn(() => gradient),
			beginPath:            vi.fn(),
			moveTo:               vi.fn(),
			lineTo:               vi.fn(),
			closePath:            vi.fn(),
			fill:                 vi.fn(),
		},
	};
};

describe('snow surface', () => {
	describe('deposit', () => {
		test('Is empty until flakes settle', () => {
			const surface = createSnowSurface(100);

			expect(surface.isEmpty()).toBe(true);
			expect(surface.getHeight(50)).toBe(0);
			expect(surface.getHeight(-10)).toBe(0);
			expect(surface.getHeight(500)).toBe(0);
		});

		test('Leaves a mound centered at the flake, fading to the sides', () => {
			const surface = createSnowSurface(100, {meltRate: 0});

			surface.deposit(50, 2);

			expect(surface.isEmpty()).toBe(false);
			// Высота бугорка в центре: радиус 2 × коэффициент 1.5
			expect(surface.getHeight(50)).toBeCloseTo(3, 5);
			expect(surface.getHeight(58)).toBeCloseTo((3 * Math.exp(-0.5)), 5);
			expect(surface.getHeight(58)).toBeGreaterThan(surface.getHeight(64));
			// Дальше 2.5 сигм вклада нет
			expect(surface.getHeight(29)).toBe(0);
			expect(surface.getHeight(71)).toBe(0);
		});

		test('Higher snow catches more: a mound grows faster than flat ground', () => {
			const grown  = createSnowSurface(100, {meltRate: 0});
			const onFlat = createSnowSurface(100, {meltRate: 0});

			grown.deposit(50, 2);

			const firstMound = grown.getHeight(50);

			grown.deposit(50, 2);

			const secondMound = (grown.getHeight(50) - firstMound);

			onFlat.deposit(50, 2);

			expect(secondMound).toBeGreaterThan(onFlat.getHeight(50));
		});

		test('Never grows above maxHeight, keeping rounded tops', () => {
			const surface = createSnowSurface(100, {meltRate: 0, maxHeight: 20});

			// Крупные снежинки: без ограничения бугорок вырос бы выше 20 px
			for (let i = 0; i < 5; i++) {
				surface.deposit(50, 3);
			}

			expect(surface.getHeight(50)).toBeLessThanOrEqual(20);
			expect(surface.getHeight(50)).toBeGreaterThan(19);
			// Вершина округлая: склон не дошёл до максимума
			expect(surface.getHeight(56)).toBeLessThan(surface.getHeight(50));
			expect(surface.getHeight(56)).toBeGreaterThan(0);
		});

		test('Ignores deposits when maxHeight is zero', () => {
			const surface = createSnowSurface(100, {maxHeight: 0});

			surface.deposit(50, 2);

			expect(surface.isEmpty()).toBe(true);
			expect(surface.getHeight(50)).toBe(0);
		});

		test('depositScale shrinks the flake contribution: half-scale mound is half as tall', () => {
			const full = createSnowSurface(100, {meltRate: 0});
			const roof = createSnowSurface(100, {meltRate: 0, depositScale: 0.5});

			full.deposit(50, 2);
			roof.deposit(50, 2);

			// Тонкой крыше бугорок вдвое мельче: радиус 2 × коэффициент 1.5 × масштаб 0.5
			expect(roof.getHeight(50)).toBeCloseTo(1.5, 5);
		});

		test('Zero depositScale takes no snow', () => {
			const sealed = createSnowSurface(100, {depositScale: 0});

			sealed.deposit(50, 2);

			expect(sealed.isEmpty()).toBe(true);
		});

		test('Automatic melt follows the scaled inflow: a half-scale cover melts half as fast', () => {
			const full = createSnowSurface(100);
			const roof = createSnowSurface(100, {depositScale: 0.5});

			for (let i = 0; i < 20; i++) {
				full.deposit(50, 2);
				roof.deposit(50, 2);
			}

			// Приход и таяние считаем от одного вклада: при половинном вкладе и тает вдвое медленнее
			expect(roof.melt(1, false)).toBeCloseTo(0.5 * full.melt(1, false), 5);
		});
	});

	describe('melt', () => {
		test('Removes exactly meltRate per second while snow is falling', () => {
			const surface = createSnowSurface(100, {meltRate: 2});

			surface.deposit(50, 2);
			surface.melt(1, false);

			expect(surface.getHeight(50)).toBeCloseTo(1, 5);
			expect(surface.isEmpty()).toBe(false);

			surface.melt(1, false);

			expect(surface.getHeight(50)).toBe(0);
			expect(surface.isEmpty()).toBe(true);
		});

		test('Melts at least a thirtieth of maxHeight per second once the snow has stopped', () => {
			const surface = createSnowSurface(100, {meltRate: 0});

			for (let i = 0; i < 10; i++) {
				surface.deposit(50, 3);
			}

			const before = surface.getHeight(50);

			surface.melt(1, true);

			const after = surface.getHeight(50);

			// Float32 хранит высоты с погрешностью — допускаем тысячную px
			expect(before - after).toBeGreaterThanOrEqual((48 / 30) - (10 ** -3));
		});

		test('Nothing melts with zero meltRate while snow is falling', () => {
			const surface = createSnowSurface(100, {meltRate: 0});

			surface.deposit(50, 3);

			const before = surface.getHeight(50);

			surface.melt(1, false);

			expect(surface.getHeight(50)).toBe(before);
		});

		test('Adapts the rate to the snowfall intensity when meltRate is not set', () => {
			const surface = createSnowSurface(100);

			surface.deposit(50, 2);
			surface.melt(30, false);

			const height = surface.getHeight(50);

			// Таяние есть, но одна посадка за 30 с не смыла бугорок целиком: интенсивность снега низкая
			expect(height).toBeGreaterThan(1.5);
			expect(height).toBeLessThan(2.9);
		});

		test('Ignores non-positive time without breaking the heights', () => {
			const surface = createSnowSurface(100);

			surface.deposit(50, 2);
			surface.melt(0, false);
			surface.melt(-1, false);

			expect(surface.getHeight(50)).toBeCloseTo(3, 5);
		});
	});

	describe('update', () => {
		test('Applies the new maxHeight to the existing snow', () => {
			const surface = createSnowSurface(100, {meltRate: 0});

			surface.update({maxHeight: 10});

			for (let i = 0; i < 100; i++) {
				surface.deposit(50, 3);
			}

			expect(surface.getHeight(50)).toBeLessThanOrEqual(10);
			expect(surface.getHeight(50)).toBeGreaterThan(9);
		});

		test('Resets unset values to defaults', () => {
			const heightReset = createSnowSurface(100, {maxHeight: 10, meltRate: 0});
			const rateReset   = createSnowSurface(100, {meltRate: 2});

			heightReset.update({});
			rateReset.update({});

			for (let i = 0; i < 100; i++) {
				heightReset.deposit(50, 3);
			}

			// Снова default maxHeight = 48
			expect(heightReset.getHeight(50)).toBeGreaterThan(40);
			expect(heightReset.getHeight(50)).toBeLessThanOrEqual(48);

			rateReset.deposit(50, 2);
			rateReset.melt(1, false);

			// Таяние снова адаптивное: одна посадка даёт куда меньше 2 px/с (с явными 2 px/с осталось бы 1)
			expect(rateReset.getHeight(50)).toBeGreaterThan(2.5);
			expect(rateReset.getHeight(50)).toBeLessThan(3);
		});

		test('Switches the deposit scale on the fly', () => {
			const surface = createSnowSurface(100, {meltRate: 0, depositScale: 0.5});

			surface.deposit(50, 2);

			expect(surface.getHeight(50)).toBeCloseTo(1.5, 5);

			surface.update({depositScale: 1});

			const before = surface.getHeight(50);

			surface.deposit(50, 2);

			// Вклад снова обычный: прирост на полной силе (ещё и с обратной связью), больше удвоенного первого бугорка
			expect(surface.getHeight(50) - before).toBeGreaterThan(2 * before);
		});
	});

	describe('resize', () => {
		test('Stretches the settled snow over the new width', () => {
			const surface = createSnowSurface(100, {meltRate: 0});

			surface.deposit(50, 3);
			surface.resize(200);

			expect(surface.isEmpty()).toBe(false);
			expect(surface.getHeight(100)).toBeCloseTo(4.5, 5);
			expect(surface.getHeight(0)).toBe(0);
			expect(surface.getHeight(199)).toBe(0);
		});

		test('Shrinks without losing the mound', () => {
			const surface = createSnowSurface(100, {meltRate: 0});

			surface.deposit(50, 3);
			surface.resize(50);

			expect(surface.isEmpty()).toBe(false);
			// Центр бугорка приходится на колонку 51 — на сигму правее исходного центра
			expect(surface.getHeight(25)).toBeCloseTo((4.5 * Math.exp((-0.5 / 64))), 5);
		});
	});

	describe('render', () => {
		test('Draws nothing while empty', () => {
			const surface = createSnowSurface(100);
			const {context} = createMockContext();

			surface.render(context, 100, 500, '#ffffff');

			expect(context.createLinearGradient).not.toHaveBeenCalled();
			expect(context.beginPath).not.toHaveBeenCalled();
			expect(context.fill).not.toHaveBeenCalled();
		});

		test('Fills the profile with the snow color and a depth gradient', () => {
			const surface = createSnowSurface(100, {meltRate: 0});
			const {context, gradient} = createMockContext();

			surface.deposit(50, 2);
			context.globalAlpha = 0.4;
			surface.render(context, 100, 500, '#ffffff');

			expect(context.globalAlpha).toBe(1);
			expect(context.beginPath).toHaveBeenCalledTimes(1);
			expect(context.moveTo).toHaveBeenCalledWith(-1, 500);
			// Начальная точка у левого края, 99 колонок слева направо и замыкающая точка за правым краем
			expect(context.lineTo).toHaveBeenCalledTimes(101);
			// Край бугорка (колонка 29 — вне 2.5 сигм) ещё на земле, центр поднят на высоту бугорка
			expect(context.lineTo).toHaveBeenCalledWith(29, 500);
			expect(context.lineTo).toHaveBeenCalledWith(50, 497);
			expect(context.lineTo).toHaveBeenLastCalledWith(101, 500);
			expect(context.closePath).toHaveBeenCalledTimes(1);
			// Дважды: цветом снега и затемнением у земли
			expect(context.fill).toHaveBeenCalledTimes(2);
			expect(context.fillStyle).toBe(gradient);
			expect(context.createLinearGradient).toHaveBeenCalledWith(0, 452, 0, 500);
			expect(gradient.addColorStop).toHaveBeenCalledTimes(2);
		});

		test('Caches the depth gradient until the layer is resized', () => {
			const surface = createSnowSurface(100, {meltRate: 0});
			const {context} = createMockContext();

			surface.deposit(50, 2);
			surface.render(context, 100, 500, '#ffffff');
			surface.render(context, 100, 500, '#ffffff');

			expect(context.createLinearGradient).toHaveBeenCalledTimes(1);

			surface.resize(200);
			surface.render(context, 200, 500, '#ffffff');

			expect(context.createLinearGradient).toHaveBeenCalledTimes(2);
		});

		test('Fills with its own color when the cover style sets one', () => {
			const surface = createSnowSurface(100, {meltRate: 0, color: '#dbeafe'});
			const {context} = createMockContext();

			// Заливки идут подряд: запоминаем fillStyle в момент каждой
			const styles = [];

			context.fill.mockImplementation(() => styles.push(context.fillStyle));

			surface.deposit(50, 2);
			surface.render(context, 100, 500, '#ffffff');

			// Первая заливка — своим цветом, а не цветом осадков; вторая — затемнение у земли
			expect(styles).toEqual(['#dbeafe', context.createLinearGradient.mock.results[0].value]);
		});

		test('Draws the cover with its own opacity and restores the context after', () => {
			const surface = createSnowSurface(100, {meltRate: 0, opacity: 0.5});
			const {context} = createMockContext();

			// Заливки проходят под слоем заданной прозрачности: фиксируем alpha в момент каждой
			const alphas = [];

			context.fill.mockImplementation(() => alphas.push(context.globalAlpha));

			surface.deposit(50, 2);
			surface.render(context, 100, 500, '#ffffff');

			expect(alphas).toEqual([0.5, 0.5]);
			expect(context.globalAlpha).toBe(1);
		});

		test('update() restyles the cover on the fly and unset style falls back to defaults', () => {
			const surface = createSnowSurface(100, {meltRate: 0});
			const {context} = createMockContext();

			// Запоминаем и цвет, и alpha каждой заливки
			const paints = [];

			context.fill.mockImplementation(() => paints.push([context.fillStyle, context.globalAlpha]));

			surface.deposit(50, 2);

			surface.update({meltRate: 0, color: '#dbeafe', opacity: 0.25});
			surface.render(context, 100, 500, '#ffffff');

			// Без своих настроек — снова цвет осадков и полная непрозрачность
			surface.update({meltRate: 0});
			surface.render(context, 100, 500, '#ffffff');

			expect(paints[0][0]).toBe('#dbeafe');
			expect(paints.map(([, alpha]) => alpha)).toEqual([0.25, 0.25, 1, 1]);
			expect(paints[2][0]).toBe('#ffffff');
		});
	});

	test('Full cycle: dunes grow, then melt away after the snow stops', () => {
		const surface = createSnowSurface(1000, {maxHeight: 48});

		// Имитируем интенсивный снег: посадки каждые 40 мс в случайные колонки
		for (let i = 0; i < (60 * 120); i++) {
			surface.deposit((Math.random() * 1000), (1 + (Math.random() * 2)));
			surface.melt((1 / 25), false);
		}

		let maxHeight = 0;

		for (let column = 0; column < 1000; column++) {
			maxHeight = Math.max(maxHeight, surface.getHeight(column));
		}

		// За 2 минуты выросли барханы, но не выше максимума
		expect(surface.isEmpty()).toBe(false);
		expect(maxHeight).toBeGreaterThan(8);
		expect(maxHeight).toBeLessThanOrEqual(48);

		// Снег закончился: покров тает (не дольше FINISH_MELT_SECONDS для самого высокого бархана)
		for (let i = 0; i < (60 * 40); i++) {
			surface.melt((1 / 60), true);
		}

		expect(surface.isEmpty()).toBe(true);
	});

	describe('shakeOff', () => {
		test('Hands the snow over as particle patches and empties the cover', () => {
			const surface = createSnowSurface(100);

			for (let column = 0; column < 100; column += 4) {
				surface.deposit(column, 20);
			}

			const patches = surface.shakeOff();

			// Часть отдаётся на каждые 4 px колонки: сугроб шириной 100 px - 25 частиц (колонки 0…96)
			expect(patches).toHaveLength(25);
			// Крошка мельче падающих снежинок: радиус не больше 2 даже у высокого сугроба
			expect(patches[0]).toMatchObject({x: 0, radius: 2});
			// y - от верха платформы вверх, т.е. отрицательный: середина толщины колонки
			expect(patches[0].y).toBeLessThan(0);

			expect(surface.isEmpty()).toBe(true);
			expect(surface.getHeight(50)).toBe(0);
		});

		test('Thin spots give nothing: only columns past the minimum height shake off', () => {
			const surface = createSnowSurface(100);

			// Одна мелкая снежинка - бугорок ниже порога, стряхивать нечего
			surface.deposit(50, 0.05);

			expect(surface.shakeOff()).toEqual([]);

			for (let i = 0; i < 200; i++) {
				surface.deposit(50, 5);
			}

			const patches = surface.shakeOff();

			expect(0 < patches.length).toBe(true);
			expect(patches.every((patch) => (0 > patch.y))).toBe(true);
		});

		test('Radius follows the column thickness and stays finer than the falling flakes', () => {
			const thin = createSnowSurface(64);
			const deep = createSnowSurface(64);

			thin.deposit(0, 3);

			for (let i = 0; i < 400; i++) {
				deep.deposit(0, 40);
			}

			const thinRadius = thin.shakeOff()[0]?.radius;
			const deepRadius = deep.shakeOff()[0].radius;

			// Толстый сугроб даёт более крупные частицы, но стрях - крошка мельче падающих снежинок (радиус 1…3)
			expect(thinRadius).toBeGreaterThanOrEqual(0.6);
			expect(thinRadius).toBeLessThan(deepRadius);
			expect(deepRadius).toBe(2);
		});
	});
});
