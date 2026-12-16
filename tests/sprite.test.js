import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {moveFallingParticle} from '../src/particle.js';
import {createSnowSurface} from '../src/snowSurface.js';
import {createSpriteAtlas, createSpriteFallKind, moveSpriteParticle, renderSprites, resolveSpriteSize} from '../src/sprite.js';
import {createContext, installBrowserMocks} from './helpers.js';

/** Линейка размеров спрайтов, px. */
const SPRITE_SIZES = [4, 5, 6, 7, 9, 11, 14, 17, 21, 26, 33, 41, 51, 64, 80, 100, 125, 156, 195, 244, 256];

/** Картинки набора в тестах: drawImage замокан, поэтому достаточно любых объектов. */
const IMAGES = [{id: 'a'}, {id: 'b'}, {id: 'c'}];

/** Параметры вида по умолчанию для тестов: как у пуха. */
const DEFAULTS = {minSize: 8, maxSize: 18, minSpeed: 15, maxSpeed: 45, wind: 20, color: '#ffffff', zIndex: 1000};

/** Движение вида для тестов: раскачивание и вращение. */
const MOTION = {swayAmplitude: [6, 22], swayFrequency: [0.6, 1.6], rotationSpeed: [0, 1.2], minOpacity: 0.6};

/** Плотность вида для тестов. */
const DENSITY = {particleArea: 20000, minCount: 20, maxCount: 140};

/**
 * Записывающий контекст: fillStyle и globalAlpha запоминают каждое присвоенное значение по порядку.
 *
 * @returns {object & {fillStyles: any[], alphas: number[]}}
 */
const createRecordingContext = () => {
	const context    = createContext();
	const fillStyles = [];
	const alphas     = [];

	Object.defineProperty(context, 'fillStyle', {
		get: () => fillStyles.at(-1),
		set: (value) => fillStyles.push(value),
	});
	Object.defineProperty(context, 'globalAlpha', {
		get: () => alphas.at(-1),
		set: (value) => alphas.push(value),
	});

	return Object.assign(context, {fillStyles, alphas});
};

describe('resolveSpriteSize', () => {
	test('Takes the smallest ladder size that is not smaller than the particle', () => {
		expect(resolveSpriteSize(1)).toBe(4);
		expect(resolveSpriteSize(4)).toBe(4);
		expect(resolveSpriteSize(5)).toBe(5);
		expect(resolveSpriteSize(8)).toBe(9);
		expect(resolveSpriteSize(13)).toBe(14);
		expect(resolveSpriteSize(99)).toBe(100);
		expect(resolveSpriteSize(100)).toBe(100);
	});

	test('The largest ladder size for anything bigger: a sprite is never upscaled', () => {
		expect(resolveSpriteSize(257)).toBe(256);
		expect(resolveSpriteSize(1000)).toBe(256);
	});

	test('Never returns a size below the target within the ladder: a sprite is only downscaled', () => {
		for (let target = 1; target <= 256; target++) {
			expect(resolveSpriteSize(target)).toBeGreaterThanOrEqual(target);
		}
	});

	test('Steps are about a quarter, so a sprite is downscaled by no more than a quarter', () => {
		for (let index = 1; index < SPRITE_SIZES.length - 1; index++) {
			const downscale = (1 - (SPRITE_SIZES[index - 1] / SPRITE_SIZES[index]));

			// Частица размером «размер + 1» берёт следующий спрайт и уменьшается не сильнее чем на четверть
			expect(downscale).toBeLessThanOrEqual(0.25);
			expect(downscale).toBeGreaterThan(0);
		}
	});
});

describe('createSpriteAtlas', () => {
	test('Creates the sprites lazily: nothing is drawn until the first resolve', () => {
		const factory = vi.fn(() => IMAGES);
		const atlas   = createSpriteAtlas(factory);

		expect(factory).not.toHaveBeenCalled();

		const sprites = atlas.resolve('#ffffff', 8);

		expect(sprites).toBe(IMAGES);
		expect(factory).toHaveBeenCalledTimes(1);
		expect(factory).toHaveBeenCalledWith('#ffffff', 9, 1);
	});

	test('Caches the set by color and ladder size: the factory runs once per size', () => {
		const factory = vi.fn((color, size) => [{id: `${color}-${size}`}]);
		const atlas   = createSpriteAtlas(factory);

		atlas.resolve('#ffffff', 8);
		atlas.resolve('#ffffff', 9);
		atlas.resolve('#ffffff', 14);

		expect(factory).toHaveBeenCalledTimes(2);
		// 8 и 9 попадают в один размер линейки — 9
		expect(atlas.resolve('#ffffff', 8)).toBe(atlas.resolve('#ffffff', 9));
		expect(atlas.resolve('#ffffff', 8)).toEqual([{id: '#ffffff-9'}]);
		expect(atlas.resolve('#ffffff', 14)).toEqual([{id: '#ffffff-14'}]);
	});

	test('Hands the pixel ratio to the factory and drops the cache when it changes', () => {
		const factory = vi.fn((color, size, pixelRatio) => [{id: `${color}-${size}-${pixelRatio}`}]);
		const atlas   = createSpriteAtlas(factory);

		expect(atlas.resolve('#ffffff', 8, 2)).toEqual([{id: '#ffffff-9-2'}]);
		// Та же плотность — тот же набор из кэша
		expect(atlas.resolve('#ffffff', 8, 2)).toBe(atlas.resolve('#ffffff', 9, 2));
		expect(factory).toHaveBeenCalledTimes(1);

		// Другая плотность: старые картинки нарисованы для другой чёткости — набор создаётся заново
		expect(atlas.resolve('#ffffff', 8, 1)).toEqual([{id: '#ffffff-9-1'}]);
		expect(factory).toHaveBeenCalledTimes(2);
		expect(factory).toHaveBeenLastCalledWith('#ffffff', 9, 1);
	});

	test('Keeps a separate set for every color', () => {
		const factory = vi.fn((color) => [{id: color}]);
		const atlas   = createSpriteAtlas(factory);

		expect(atlas.resolve('#ffffff', 8)).toEqual([{id: '#ffffff'}]);
		expect(atlas.resolve('#ffcc00', 8)).toEqual([{id: '#ffcc00'}]);

		expect(factory).toHaveBeenCalledTimes(2);
	});

	test('Does not cache an empty set: it costs nothing and may be temporary', () => {
		const factory = vi.fn()
			.mockReturnValueOnce([])
			.mockReturnValueOnce(IMAGES);
		const atlas = createSpriteAtlas(factory);

		expect(atlas.resolve('#ffffff', 8)).toEqual([]);
		expect(atlas.resolve('#ffffff', 8)).toBe(IMAGES);
		expect(atlas.resolve('#ffffff', 8)).toBe(IMAGES);

		expect(factory).toHaveBeenCalledTimes(2);
	});
});

describe('moveSpriteParticle', () => {
	test('Rotates the picture by its angular speed, then falls like a snowflake', () => {
		const particle = {x: 100, y: 100, radius: 5, speed: 100, swayAmplitude: 0, swayFrequency: 0, swayPhase: 0, rotation: 1, rotationSpeed: 2};

		expect(moveSpriteParticle(particle, 0.5, 0, 1280, 720)).toBe(true);

		expect(particle.rotation).toBeCloseTo(2, 10);
		expect(particle.x).toBeCloseTo(100, 10);
		expect(particle.y).toBeCloseTo(150, 10);
	});

	test('Leaves the screen for good when nothing new is spawned', () => {
		const particle = {x: 100, y: 718, radius: 5, speed: 100, swayAmplitude: 0, swayFrequency: 0, swayPhase: 0, rotation: 0, rotationSpeed: 0};

		expect(moveSpriteParticle(particle, 0.1, 0, 1280, 720, false)).toBe(false);
		expect(particle.rotation).toBe(0);
	});

	test('Hands over to the shared snowflake motion: the sway, the wind and the side wrapping are the same', () => {
		const sprite = {x: 100, y: 100, radius: 5, speed: 100, swayAmplitude: 20, swayFrequency: 1, swayPhase: 0, rotation: 0, rotationSpeed: 0};
		const flake  = {...sprite};

		moveSpriteParticle(sprite, 0.25, 30, 1280, 720);
		moveFallingParticle(flake, 0.25, 30, 1280, 720);

		expect(sprite.x).toBeCloseTo(flake.x, 10);
		expect(sprite.y).toBeCloseTo(flake.y, 10);
	});
});

describe('renderSprites', () => {
	beforeEach(() => {
		installBrowserMocks();
	});

	afterEach(() => {
		vi.restoreAllMocks();
		delete window.devicePixelRatio;
	});

	test('Draws every particle with its picture: in its place, rotation and opacity', () => {
		const context = createContext();
		const atlas   = createSpriteAtlas(() => IMAGES);

		renderSprites(context, [
			{x: 10, y: 20, radius: 4, rotation: 0.5, opacity: 0.7, colorIndex: 0, spritePick: 0.5},
			{x: 30, y: 40, radius: 6, rotation: -1, opacity: 1, colorIndex: 1, spritePick: 0},
		], ['#ffffff', '#ffcc00'], atlas);

		expect(context.translate).toHaveBeenNthCalledWith(1, 10, 20);
		expect(context.translate).toHaveBeenNthCalledWith(2, 30, 40);
		expect(context.rotate).toHaveBeenNthCalledWith(1, 0.5);
		expect(context.rotate).toHaveBeenNthCalledWith(2, -1);
		// Картинка — квадратом size × size с центром в частице
		expect(context.drawImage).toHaveBeenNthCalledWith(1, IMAGES[1], -4, -4, 8, 8);
		expect(context.drawImage).toHaveBeenNthCalledWith(2, IMAGES[0], -6, -6, 12, 12);
		expect(context.save).toHaveBeenCalledTimes(2);
		expect(context.restore).toHaveBeenCalledTimes(2);
		expect(context.globalAlpha).toBe(1);
	});

	test('Picks the picture by the share of spritePick and clamps it to the set', () => {
		const context = createContext();
		const atlas   = createSpriteAtlas(() => IMAGES);
		const picks   = [0, 0.33, 0.34, 0.66, 0.67, 0.999, 1, -0.5];

		renderSprites(context, picks.map((spritePick) => ({x: 0, y: 0, radius: 2, rotation: 0, opacity: 1, colorIndex: 0, spritePick})), ['#ffffff'], atlas);

		expect(context.drawImage.mock.calls.map(([image]) => image)).toEqual([IMAGES[0], IMAGES[0], IMAGES[1], IMAGES[1], IMAGES[2], IMAGES[2], IMAGES[2], IMAGES[0]]);
	});

	test('Asks the atlas for the color of the particle and wraps the index around the palette', () => {
		const factory = vi.fn((color) => [{id: color}]);
		const atlas   = createSpriteAtlas(factory);

		renderSprites(createContext(), [{x: 0, y: 0, radius: 2, rotation: 0, opacity: 1, colorIndex: 3, spritePick: 0}], ['#ffffff', '#ffcc00'], atlas);

		// Диаметр 4 px — первый размер линейки
		expect(factory).toHaveBeenCalledWith('#ffcc00', 4, 1);
	});

	test('Sizes the picture for the layer pixel ratio: the set is requested in device pixels', () => {
		const factory = vi.fn(() => IMAGES);
		const atlas   = createSpriteAtlas(factory);

		renderSprites(createContext(), [{x: 0, y: 0, radius: 5, rotation: 0, opacity: 1, colorIndex: 0, spritePick: 0}], ['#ffffff'], atlas, 2);

		// Диаметр 10 CSS px × 2 = 20 px устройства — линейка даёт 21
		expect(factory).toHaveBeenCalledWith('#ffffff', 21, 2);
	});

	test('Follows the layer, not the screen: without a ratio the set is in CSS pixels even on a retina screen', () => {
		Object.defineProperty(window, 'devicePixelRatio', {configurable: true, value: 2});

		const factory = vi.fn(() => IMAGES);
		const atlas   = createSpriteAtlas(factory);

		renderSprites(createContext(), [{x: 0, y: 0, radius: 5, rotation: 0, opacity: 1, colorIndex: 0, spritePick: 0}], ['#ffffff'], atlas);

		// Диаметр 10 px — линейка даёт 11
		expect(factory).toHaveBeenCalledWith('#ffffff', 11, 1);
	});

	test('Fades every sprite by the layer opacity', () => {
		const context = createContext();
		const atlas   = createSpriteAtlas(() => IMAGES);

		renderSprites(context, [{x: 10, y: 20, radius: 4, rotation: 0, opacity: 0.7, colorIndex: 0, spritePick: 0}], ['#ffffff'], atlas, 1, 0.5);

		expect(context.globalAlpha).toBeCloseTo(0.35, 10);
	});

	test('Skips a particle that has no picture to draw', () => {		const context = createContext();
		const atlas   = createSpriteAtlas((color) => ('#ffffff' === color ? [] : IMAGES));

		renderSprites(context, [
			{x: 10, y: 20, radius: 4, rotation: 0, opacity: 1, colorIndex: 0, spritePick: 0},
			{x: 30, y: 40, radius: 4, rotation: 0, opacity: 1, colorIndex: 1, spritePick: 0},
		], ['#ffffff', '#ffcc00'], atlas);

		expect(context.translate).toHaveBeenCalledTimes(1);
		expect(context.drawImage).toHaveBeenCalledTimes(1);
	});

	test('Requests each color and size once for many particles: the atlas caches', () => {
		const factory = vi.fn(() => IMAGES);
		const atlas   = createSpriteAtlas(factory);
		const context = createContext();
		const flakes  = Array.from({length: 50}, () => ({x: 0, y: 0, radius: 4, rotation: 0, opacity: 1, colorIndex: 0, spritePick: 0.5}));

		renderSprites(context, flakes, ['#ffffff'], atlas);

		expect(factory).toHaveBeenCalledTimes(1);
		expect(context.drawImage).toHaveBeenCalledTimes(50);
	});
});

describe('createSpriteFallKind', () => {
	const kind = createSpriteFallKind({id: 'fluff', defaults: DEFAULTS, density: DENSITY, sprites: () => IMAGES, motion: MOTION});

	test('Is a kind: everything but the picture is the snow core', () => {
		expect(kind.id).toBe('fluff');
		expect(kind.defaults).toBe(DEFAULTS);
		expect(kind.density).toBe(DENSITY);
		expect(kind.moveParticle).toBe(moveSpriteParticle);
		expect(typeof kind.createParticle).toBe('function');
		expect(typeof kind.renderParticles).toBe('function');
		expect(typeof kind.createSurface).toBe('function');
	});

	describe('createParticle', () => {
		beforeEach(() => {
			vi.spyOn(Math, 'random').mockReturnValue(0.5);
		});

		afterEach(() => {
			vi.restoreAllMocks();
		});

		test('Is born above the top edge with the size and speed from the ranges', () => {
			const particle = kind.createParticle(1280, 720, {}, false);

			expect(particle).toEqual({
				x:             640,
				y:             -363.25,
				radius:        6.5,
				speed:         30,
				opacity:       0.8,
				swayAmplitude: 14,
				swayFrequency: 1.1,
				swayPhase:     Math.PI,
				rotation:      Math.PI,
				rotationSpeed: -0.6,
				colorIndex:    0,
				spritePick:    0.5,
			});
		});

		test('Spins in both directions: the magnitude comes from the range, the sign from a separate roll', () => {
			const createWithRandom = (value) => {
				Math.random.mockReturnValue(value);

				return kind.createParticle(1280, 720, {}, false).rotationSpeed;
			};

			// Знак выбирается броском: меньше 0.5 — по часовой, иначе против
			expect(createWithRandom(0.49)).toBeCloseTo(0.588, 10);
			expect(createWithRandom(0.51)).toBeCloseTo(-0.612, 10);
		});

		test('Params override the defaults; the color index follows the palette', () => {
			const particle = kind.createParticle(1280, 720, {minSize: 4, maxSize: 4, minSpeed: 90, maxSpeed: 90, color: ['#ff0000', '#00ff00', '#0000ff']}, false);

			expect(particle.radius).toBe(2);
			expect(particle.speed).toBe(90);
			// Один размер — непрозрачна
			expect(particle.opacity).toBe(1);
			expect(particle.colorIndex).toBe(1);
		});

		test('Without motion the picture does not rotate and the sway is the snowflake one', () => {
			const plain = createSpriteFallKind({id: 'plain', defaults: DEFAULTS, density: DENSITY, sprites: () => IMAGES});
			const flake = createSpriteFallKind({id: 'flake', defaults: DEFAULTS, density: DENSITY, sprites: () => IMAGES, motion: {}});

			for (const sprite of [plain, flake]) {
				const particle = sprite.createParticle(1280, 720, {}, false);

				expect(Object.is(particle.rotationSpeed, 0)).toBe(true);
				expect(particle.swayAmplitude).toBe(25);
				expect(particle.swayFrequency).toBe(1);
				expect(particle.opacity).toBeCloseTo(0.7, 10);
			}
		});

		test('A static kind (no animation) spreads the particles over the whole screen', () => {
			for (let index = 0; index < 20; index++) {
				const particle = kind.createParticle(1280, 720, {}, true);

				expect(particle.y).toBeGreaterThanOrEqual(0);
				expect(particle.y).toBeLessThan(720);
			}
		});
	});

	describe('renderParticles', () => {
		test('Draws through the atlas of the kind: the factory runs in the browser, at the first frame', () => {
			installBrowserMocks();

			const factory = vi.fn(() => IMAGES);
			const sprite  = createSpriteFallKind({id: 'test', defaults: DEFAULTS, density: DENSITY, sprites: factory});
			const context = createContext();

			sprite.renderParticles(context, [{x: 10, y: 20, radius: 4, rotation: 0, opacity: 1, colorIndex: 0, spritePick: 0}], ['#ffffff']);

			expect(factory).toHaveBeenCalledWith('#ffffff', 9, 1);
			expect(context.drawImage).toHaveBeenCalledWith(IMAGES[0], -4, -4, 8, 8);
		});
	});

	describe('createSurface', () => {
		/** Частица для посадки на покров: размер 4 px (radius 2), первый цвет палитры, первая картинка набора; лежит
		 * без наклона (Math.random 0.5), а её посадочная поза совпадает с позой покоя - доезд позу не меняет. */
		const PARTICLE = {radius: 2, colorIndex: 0, spritePick: 0, opacity: 0.8, rotation: (Math.PI / 2)};

		/** Довести посадку: доезд из посадочной позы в позу покоя завершён, ковёр при этом не тает. */
		const rest = (surface) => {
			surface.update({meltRate: 0});
			surface.melt(1, false);
		};

		describe('By default the carpet: the landed particles lie down with their own pictures, like the leaf carpet', () => {
			beforeEach(() => {
				// Лежащая частица ложится набок без наклона, поворот π/2
				vi.spyOn(Math, 'random').mockReturnValue(0.5);
			});

			afterEach(() => {
				vi.restoreAllMocks();
			});

			test('A landed particle deposits a fixed share of the carpet and lies on it with its picture', () => {
				const surface = kind.createSurface(100, {meltRate: 0});
				const context = createContext();

				surface.deposit(50, PARTICLE);

				// Как у ковра из листьев: одна частица наращивает свою колонку примерно на 2 px
				expect(surface.getHeight(50)).toBeCloseTo(2.1, 5);
				expect(surface.isEmpty()).toBe(false);

				surface.render(context, 100, 720, ['#abcdef', '#123456']);

				// Лежит у самой земли своей картинкой, набок — без заливок, в отличие от снежных «барханов»
				expect(context.translate).toHaveBeenCalledTimes(1);
				expect(context.rotate).toHaveBeenCalledWith((Math.PI / 2));
				expect(context.drawImage).toHaveBeenCalledWith(IMAGES[0], -2, -2, 4, 4);
				expect(context.fill).not.toHaveBeenCalled();

				const [, y] = context.translate.mock.calls[0];

				expect(y).toBeGreaterThan(700);
				expect(y).toBeLessThanOrEqual(720);
			});

			test('The lying particle is drawn with its own picture: the color and the pick of the particle choose the sprite', () => {
				const surface = kind.createSurface(100, {meltRate: 0});
				const context = createContext();

				// Второй цвет палитры с единственной картинкой, pick 0.9 → последняя картинка набора
				surface.deposit(50, {...PARTICLE, colorIndex: 1, spritePick: 0.9});

				surface.render(context, 100, 720, ['#abcdef', '#123456']);

				expect(context.drawImage).toHaveBeenCalledWith(IMAGES[2], -2, -2, 4, 4);
			});

			test('The lying particle sinks with the melting carpet, fades over the last pixels above the ground and is gone with it', () => {
				const surface = kind.createSurface(100, {meltRate: 1});
				const context = createRecordingContext();

				surface.deposit(50, PARTICLE);

				// Ковёр осел на 1 px из ~2 - частица утонула на столько же: до земли 1.1 px, тает в последних 2 px
				surface.melt(1, false);
				surface.render(context, 100, 720, ['#abcdef']);

				expect(context.drawImage).toHaveBeenCalledTimes(1);
				expect(context.alphas[0]).toBeCloseTo((0.8 * 0.55), 5);
				// Картинка 4 px утоплена в ковёр на четверть - 1 px
				expect(context.translate.mock.calls[0][1]).toBeCloseTo((720 - 1.1 - 1), 5);

				// Ковёр растаял полностью - вместе с ним исчезла и частица
				surface.melt(2, false);
				context.drawImage.mockClear();
				surface.render(context, 100, 720, ['#abcdef']);

				expect(surface.isEmpty()).toBe(true);
				expect(context.drawImage).not.toHaveBeenCalled();
			});

			test('The carpet fades the lying particles by its style opacity', () => {
				const surface = kind.createSurface(100, {meltRate: 0, opacity: 0.5});
				const context = createRecordingContext();

				surface.deposit(50, PARTICLE);
				surface.render(context, 100, 720, ['#abcdef']);

				// Прозрачность легшей частицы 0.8, ковра — 0.5
				expect(context.alphas[0]).toBeCloseTo(0.4, 5);
			});

			test('Melts faster once the fall is finishing, meltRate or not: the whole carpet in half a minute', () => {
				const surface = kind.createSurface(100, {meltRate: 0});

				surface.deposit(50, PARTICLE);

				// Обычное таяние выключено; завершающее тает так, чтобы весь ковёр исчез за 30 секунд
				surface.melt(3, true);

				expect(surface.isEmpty()).toBe(true);
			});

			test('A full column compacts: a new particle pushes the lowest ones into the ground instead of piling up higher', () => {
				const surface = kind.createSurface(100, {meltRate: 0, maxHeight: 5});
				const context = createContext();

				for (let i = 0; i < 20; i++) {
					surface.deposit(50, PARTICLE);
				}

				// Довести посадку до позы покоя, не растапливая ковёр
				rest(surface);

				surface.render(context, 100, 720, ['#abcdef']);

				// От земли до верхушки помещается слой от 0.8 до 5 px - четыре частицы через 1.4 px, старшие ушли в землю;
				// картинка 4 px утоплена в ковёр на четверть - 1 px
				const ys = context.translate.mock.calls.map(([, y]) => y).sort((a, b) => (b - a));

				expect(ys).toEqual([0.8, 2.2, 3.6, 5].map((top) => expect.closeTo((720 - top - 1), 5)));
			});

			test('A landed particle eases from its falling pose into lying down instead of snapping to it', () => {
				const surface = kind.createSurface(100, {meltRate: 0});
				const context = createContext();

				/** Углы поворота лежащей картинки в последнем кадре. */
				const readAngles = () => {
					context.rotate.mockClear();
					surface.render(context, 100, 720, ['#abcdef']);

					return context.rotate.mock.calls.map(([angle]) => angle);
				};

				surface.deposit(50, {...PARTICLE, rotation: 0.3});

				// Первый кадр после посадки - тот же поворот, что в падении: никакого щелчка
				expect(readAngles()).toEqual([0.3]);

				// Половина доезда (0.15 из 0.3 с): без своей скорости поле проходит половину пути
				surface.melt(0.15, false);

				expect(readAngles()[0]).toBeCloseTo((0.3 + ((Math.PI / 2) - 0.3) / 2), 6);

				surface.melt(0.2, false);

				// Доехал до позы покоя - ближайшей из лежачих (без разворота на 180°)
				expect(readAngles()[0]).toBeCloseTo((Math.PI / 2), 6);
			});

			test('Keeps up to a thousand lying particles: the limit is a safety net, not a routine', () => {
				const surface = kind.createSurface(2000, {meltRate: 0});
				const context = createContext();

				for (let i = 0; i < 1001; i++) {
					surface.deposit(i, PARTICLE);
				}

				surface.render(context, 2000, 720, ['#abcdef']);

				expect(context.translate).toHaveBeenCalledTimes(1000);
			});

			test('update() changes the carpet height limit on the fly; resize() forgets the particles beyond the new width', () => {
				const surface = kind.createSurface(100, {meltRate: 0});
				const context = createContext();

				surface.update({maxHeight: 5});

				for (let i = 0; i < 40; i++) {
					surface.deposit(50, PARTICLE);
				}

				expect(surface.getHeight(50)).toBe(5);

				surface.resize(40);
				surface.render(context, 40, 720, ['#abcdef']);

				// Все частицы легли в колонке 50 — за новым правым краем они не видны
				expect(context.translate).not.toHaveBeenCalled();
			});
		});

		describe('With surface drifts: the snow cover for a kind with another picture', () => {
			const driftsKind = createSpriteFallKind({id: 'flakes', defaults: DEFAULTS, density: DENSITY, sprites: () => IMAGES, surface: 'drifts'});

			test('Adapts the snow cover: a particle deposits its radius', () => {
				const surface = driftsKind.createSurface(100, {meltRate: 0});
				const snow    = createSnowSurface(100, {meltRate: 0});

				surface.deposit(50, {radius: 2});
				snow.deposit(50, 2);

				expect(surface.getHeight(50)).toBeCloseTo(3, 5);
				expect(surface.getHeight(50)).toBe(snow.getHeight(50));
				expect(surface.isEmpty()).toBe(false);
			});

			test('Renders the cover in the first palette color', () => {
				const surface = driftsKind.createSurface(100, {meltRate: 0});
				const context = createRecordingContext();

				surface.deposit(50, {radius: 2});

				surface.render(context, 100, 720, ['#abcdef', '#123456']);

				// Первый цвет палитры, затем затемнение у земли
				expect(context.fill).toHaveBeenCalledTimes(2);
				expect(context.fillStyles[0]).toBe('#abcdef');
			});

			test('Passes the settings through update(), melts and resizes like snow', () => {
				const surface = driftsKind.createSurface(100, {meltRate: 1});

				surface.update({maxHeight: 5, meltRate: 0});
				surface.deposit(50, {radius: 2});
				surface.deposit(50, {radius: 2});
				surface.deposit(50, {radius: 2});

				expect(surface.getHeight(50)).toBe(5);

				surface.resize(200);
				surface.update({meltRate: 1});
				surface.melt(10, false);

				expect(surface.isEmpty()).toBe(true);
			});
		});

		test('Is off with surface null: the kind has no cover, so nothing can settle', () => {
			const bareKind = createSpriteFallKind({id: 'fluff', defaults: DEFAULTS, density: DENSITY, sprites: () => IMAGES, surface: null});

			expect(bareKind.createSurface).toBeUndefined();
			expect(bareKind.moveParticle).toBe(moveSpriteParticle);
			expect(typeof bareKind.renderParticles).toBe('function');
		});
	});
});
