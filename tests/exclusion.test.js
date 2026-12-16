import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {createExclusionTracker, resolveExclusionSelectors} from '../src/exclusion.js';
import {setBoxes} from './helpers.js';

/** Создать div с указанным id или классом и заданными границами, добавить в документ. */
const createBoxed = (selector, box) => {
	const element = document.createElement('div');

	if (selector.startsWith('#')) {
		element.id = selector.slice(1);
	}
	else {
		element.className = selector.slice(1);
	}

	document.body.appendChild(element);
	setBoxes(element, box);

	return element;
};

describe('exclude selectors', () => {
	test('Accepts a single selector or an array of selectors', () => {
		expect(resolveExclusionSelectors('#hero')).toEqual(['#hero']);
		expect(resolveExclusionSelectors(['.card', '#header'])).toEqual(['.card', '#header']);
	});

	test('Ignores empty selectors and values of the wrong kind', () => {
		expect(resolveExclusionSelectors(undefined)).toEqual([]);
		expect(resolveExclusionSelectors('   ')).toEqual([]);
		expect(resolveExclusionSelectors(42)).toEqual([]);
		expect(resolveExclusionSelectors(['.card', '', '  ', null, 7])).toEqual(['.card']);
	});
});

describe('exclusion tracker', () => {
	beforeEach(() => {
		document.body.innerHTML = '';
	});

	afterEach(() => {
		document.body.innerHTML = '';
	});

	test('Measures nothing without selectors and attaches no observers', () => {
		const observerSpy = vi.spyOn(globalThis, 'MutationObserver');

		const exclusion = createExclusionTracker(undefined);

		expect(exclusion.getRects(1280, 720)).toEqual([]);
		expect(observerSpy).not.toHaveBeenCalled();

		observerSpy.mockRestore();
	});

	test('Measures found elements, rounding the box outward with a margin', () => {
		const hero = createBoxed('#hero', {left: 10.2, top: 20.4, right: 110.6, bottom: 60.8});

		const exclusion = createExclusionTracker('#hero');

		// Запас 1 px и округление наружу: 10.2…110.6 × 20.4…60.8 -> 9…112 × 19…62; элемент - источник прямоугольника
		expect(exclusion.getRects(1280, 720)).toEqual([{x: 9, y: 19, width: 103, height: 43, element: hero}]);
	});

	test('Lists each element once even when several selectors match it', () => {
		const element = document.createElement('div');

		element.id        = 'hero';
		element.className = 'block';

		document.body.appendChild(element);
		setBoxes(element, {left: 0, top: 0, right: 100, bottom: 50});

		const exclusion = createExclusionTracker(['#hero', '.block']);

		expect(exclusion.getRects(1280, 720)).toHaveLength(1);
	});

	test('Skips empty and off-screen boxes', () => {
		const hidden = createBoxed('#hidden', {left: 0, top: 0, right: 0, bottom: 0});
		const above  = createBoxed('#above', {left: 10, top: -200, right: 110, bottom: -100});
		const aside  = createBoxed('#aside', {left: 1300, top: 10, right: 1400, bottom: 60});

		createBoxed('#visible', {left: 10, top: 20, right: 110, bottom: 70});

		const exclusion = createExclusionTracker(['#hidden', '#above', '#aside', '#visible']);

		expect(exclusion.getRects(1280, 720)).toEqual([expect.objectContaining({x: 9, y: 19, width: 102, height: 52})]);
		expect(hidden.isConnected).toBe(true);
	});

	test('Ignores an invalid selector instead of throwing', () => {
		createBoxed('#good', {left: 10, top: 20, right: 110, bottom: 70});

		const exclusion = createExclusionTracker(['[[не селектор', '#good']);

		expect(exclusion.getRects(1280, 720)).toHaveLength(1);
	});

	test('Follows the document: newly added elements join the exclusion', async () => {
		createBoxed('.card', {left: 0, top: 0, right: 100, bottom: 50});

		const exclusion = createExclusionTracker('.card');

		expect(exclusion.getRects(1280, 720)).toHaveLength(1);

		createBoxed('.card', {left: 0, top: 100, right: 100, bottom: 150});

		// Наблюдатель срабатывает микрозадачей: таймаут гарантирует, что она выполнена
		await new Promise((resolve) => setTimeout(resolve, 0));

		expect(exclusion.getRects(1280, 720)).toHaveLength(2);
	});

	test('Follows the document: a replaced element is measured anew', () => {
		const oldCard = createBoxed('#card', {left: 0, top: 0, right: 100, bottom: 50});

		const exclusion = createExclusionTracker('#card');

		exclusion.getRects(1280, 720);

		// Vue перерисовал карточку с новым :key: старый узел сошёл с DOM, на его месте другой
		oldCard.remove();
		const newCard = createBoxed('#card', {left: 0, top: 300, right: 100, bottom: 350});

		expect(exclusion.getRects(1280, 720)).toEqual([{x: -1, y: 299, width: 102, height: 52, element: newCard}]);
		expect(newCard.isConnected).toBe(true);
	});

	test('Follows the selector list changed on the fly', () => {
		createBoxed('#a', {left: 0, top: 0, right: 100, bottom: 50});
		createBoxed('#b', {left: 200, top: 0, right: 300, bottom: 50});

		const exclusion = createExclusionTracker('#a');

		expect(exclusion.getRects(1280, 720)).toHaveLength(1);

		exclusion.setSelectors(['#b']);

		expect(exclusion.getRects(1280, 720)).toEqual([expect.objectContaining({x: 199, y: -1, width: 102, height: 52})]);

		exclusion.setSelectors([]);

		expect(exclusion.getRects(1280, 720)).toEqual([]);
	});

	test('Stops observing the document when destroyed', async () => {
		const disconnectSpy = vi.spyOn(MutationObserver.prototype, 'disconnect');

		const exclusion = createExclusionTracker('.card');

		exclusion.destroy();

		expect(disconnectSpy).toHaveBeenCalledTimes(1);

		createBoxed('.card', {left: 0, top: 0, right: 100, bottom: 50});

		await new Promise((resolve) => setTimeout(resolve, 0));

		// destroy забыл селекторы - новых элементов трекер не увидит, что бы ни происходило с документом
		expect(exclusion.getRects(1280, 720)).toEqual([]);

		disconnectSpy.mockRestore();
	});
});
