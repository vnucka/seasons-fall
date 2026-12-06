import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {createTimedFall} from '../src/createTimedFall.js';

/** Создать источник осадков, который лишь считает вызовы. */
const createSource = () => ({
	start:  vi.fn(),
	finish: vi.fn(),
});

describe('TimedFall', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	test('Starts the fall at once and finishes it after 10 seconds by default', () => {
		const source = createSource();
		const timed  = createTimedFall(source);

		timed.start();

		expect(source.start).toHaveBeenCalledTimes(1);

		vi.advanceTimersByTime(9999);

		expect(source.finish).not.toHaveBeenCalled();

		vi.advanceTimersByTime(1);

		expect(source.finish).toHaveBeenCalledTimes(1);
	});

	test('Takes duration from options and from the start() argument', () => {
		const source = createSource();
		const timed  = createTimedFall(source, {durationSeconds: 3});

		timed.start();
		vi.advanceTimersByTime(3000);

		expect(source.finish).toHaveBeenCalledTimes(1);

		// Аргумент важнее настройки
		timed.start(5);
		vi.advanceTimersByTime(4999);

		expect(source.finish).toHaveBeenCalledTimes(1);

		vi.advanceTimersByTime(1);

		expect(source.finish).toHaveBeenCalledTimes(2);
	});

	test('Repeated start() restarts the countdown', () => {
		const source = createSource();
		const timed  = createTimedFall(source, {durationSeconds: 10});

		timed.start();
		vi.advanceTimersByTime(8000);
		timed.start();
		vi.advanceTimersByTime(8000);

		expect(source.finish).not.toHaveBeenCalled();

		vi.advanceTimersByTime(2000);

		expect(source.finish).toHaveBeenCalledTimes(1);
	});

	test('cancel() prevents the scheduled finish', () => {
		const source = createSource();
		const timed  = createTimedFall(source);

		timed.start();
		vi.advanceTimersByTime(1000);
		timed.cancel();
		vi.advanceTimersByTime(60000);

		expect(source.start).toHaveBeenCalledTimes(1);
		expect(source.finish).not.toHaveBeenCalled();
	});

	test('cancel() without a scheduled finish does nothing', () => {
		const source = createSource();
		const timed  = createTimedFall(source);

		expect(() => timed.cancel()).not.toThrow();
	});

	test('isRunning() reports the countdown and drops once the time is up', () => {
		const source = createSource();
		const timed  = createTimedFall(source, {durationSeconds: 2});

		expect(timed.isRunning()).toBe(false);

		timed.start();

		expect(timed.isRunning()).toBe(true);

		vi.advanceTimersByTime(2000);

		expect(timed.isRunning()).toBe(false);

		timed.start(1);
		timed.cancel();

		expect(timed.isRunning()).toBe(false);
	});

	test('onFinish fires after the source has been finished', () => {
		const order    = [];
		const onFinish = vi.fn(() => order.push('onFinish'));
		const source   = {
			start:  vi.fn(),
			finish: vi.fn(() => order.push('finish')),
		};

		createTimedFall(source, {durationSeconds: 1, onFinish}).start();
		vi.advanceTimersByTime(1000);

		expect(onFinish).toHaveBeenCalledTimes(1);
		expect(order).toEqual(['finish', 'onFinish']);
	});
});
