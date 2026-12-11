/*! seasons-fall v1.4.0 - MIT License - Copyright (c) 2026 Александр Галюк - https://github.com/vnucka/seasons-fall */
"use strict";
var SeasonsFall = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/index.js
  var index_exports = {};
  __export(index_exports, {
    FLUFF_DEFAULTS: () => FLUFF_DEFAULTS,
    FLUFF_SHAPES: () => FLUFF_SHAPES,
    LEAF_COLORS: () => LEAF_COLORS,
    LEAF_SHAPES: () => LEAF_SHAPES,
    MAX_COUNT: () => MAX_COUNT,
    createFall: () => createFall,
    createFluffFall: () => createFluffFall,
    createFluffSprites: () => createFluffSprites,
    createLeafCarpet: () => createLeafCarpet,
    createLeavesFall: () => createLeavesFall,
    createRandomWind: () => createRandomWind,
    createSnowFall: () => createSnowFall,
    createSnowSurface: () => createSnowSurface,
    createSpriteAtlas: () => createSpriteAtlas,
    createSpriteCarpet: () => createSpriteCarpet,
    createSpriteFallKind: () => createSpriteFallKind,
    createTimedFall: () => createTimedFall,
    fluffFallKind: () => fluffFallKind,
    getFluffShape: () => getFluffShape,
    getLeafShapePath: () => getLeafShapePath,
    leavesFallKind: () => leavesFallKind,
    resolveOpacity: () => resolveOpacity,
    resolveSpriteSize: () => resolveSpriteSize,
    skipUndefinedParams: () => skipUndefinedParams,
    snowFallKind: () => snowFallKind
  });

  // src/particle.js
  var DEFAULT_Z_INDEX = 1e3;
  var DEFAULT_SPEED_MULTIPLIER = 1;
  var DEFAULT_PIXEL_RATIO = 1;
  var MAX_PIXEL_RATIO = 2;
  var DEFAULT_FPS = 60;
  var MIN_FPS = 20;
  var MAX_FPS = 120;
  var DEFAULT_OPACITY = 1;
  var MAX_COUNT = 2e3;
  var hasDocument = () => {
    return "undefined" !== typeof document && "undefined" !== typeof window;
  };
  var getRandom = (min, max) => {
    return min + Math.random() * (max - min);
  };
  var resolveRange = (min, max) => {
    return min <= max ? [min, max] : [max, min];
  };
  var resolveSpeedMultiplier = (multiplier) => {
    const value = multiplier != null ? multiplier : DEFAULT_SPEED_MULTIPLIER;
    return Number.isFinite(value) && 0 < value ? value : DEFAULT_SPEED_MULTIPLIER;
  };
  var resolvePixelRatio = (pixelRatio) => {
    const value = pixelRatio != null ? pixelRatio : DEFAULT_PIXEL_RATIO;
    return Number.isFinite(value) ? Math.min(Math.max(value, DEFAULT_PIXEL_RATIO), MAX_PIXEL_RATIO) : DEFAULT_PIXEL_RATIO;
  };
  var resolveFps = (fps) => {
    const value = fps != null ? fps : DEFAULT_FPS;
    return Number.isFinite(value) && 0 < value ? Math.min(Math.max(value, MIN_FPS), MAX_FPS) : DEFAULT_FPS;
  };
  var resolveOpacity = (opacity) => {
    const value = opacity != null ? opacity : DEFAULT_OPACITY;
    return Number.isFinite(value) ? Math.min(Math.max(value, 0), DEFAULT_OPACITY) : DEFAULT_OPACITY;
  };
  var skipUndefinedParams = (params) => {
    const definedEntries = Object.entries(params).filter(([, value]) => void 0 !== value);
    return Object.fromEntries(definedEntries);
  };
  var resolveCount = (count, width, height, density) => {
    if (void 0 !== count) {
      return Number.isFinite(count) ? Math.min(Math.max(0, Math.floor(count)), MAX_COUNT) : 0;
    }
    const autoCount = width * height / density.particleArea;
    return Math.round(Math.min(density.maxCount, Math.max(density.minCount, autoCount)));
  };
  var resolveColorPalette = (color, defaultColor) => {
    const source = void 0 === color ? defaultColor : color;
    const palette = Array.isArray(source) ? source : [source];
    if (0 < palette.length) {
      return palette;
    }
    return Array.isArray(defaultColor) ? defaultColor : [defaultColor];
  };
  var pickColorIndex = (palette) => {
    return Math.floor(Math.random() * palette.length);
  };
  var moveFallingParticle = (particle, deltaSeconds, wind, width, height, isSpawning = true, surface = null) => {
    const previousPhase = particle.swayPhase;
    particle.swayPhase = previousPhase + particle.swayFrequency * deltaSeconds;
    const swayOffset = particle.swayAmplitude * (Math.sin(particle.swayPhase) - Math.sin(previousPhase));
    particle.x += wind * deltaSeconds + swayOffset;
    particle.y += particle.speed * deltaSeconds;
    const ground = height - (null === surface ? 0 : surface.getHeight(particle.x));
    const isLanding = null !== surface && isSpawning && particle.y + particle.radius >= ground;
    const hasLeft = particle.y - particle.radius > ground;
    if (isLanding || hasLeft) {
      if (false === isSpawning) {
        return false;
      }
      surface == null ? void 0 : surface.deposit(particle.x, particle);
      particle.y = -particle.radius;
    }
    if (particle.x + particle.radius < 0) {
      particle.x += width + 2 * particle.radius;
    } else if (particle.x - particle.radius > width) {
      particle.x -= width + 2 * particle.radius;
    }
    return true;
  };

  // src/exclusion.js
  var EXCLUSION_MARGIN = 1;
  var resolveExclusionSelectors = (selectors) => {
    if ("string" === typeof selectors) {
      return "" === selectors.trim() ? [] : [selectors];
    }
    if (Array.isArray(selectors)) {
      return selectors.filter((selector) => "string" === typeof selector && "" !== selector.trim());
    }
    return [];
  };
  var createExclusionTracker = (selectors) => {
    let selectorList = resolveExclusionSelectors(selectors);
    let elements = null;
    let observer = null;
    const invalidate = () => {
      elements = null;
    };
    const resolveElements = () => {
      const seen = /* @__PURE__ */ new Set();
      const found = [];
      for (const selector of selectorList) {
        let matches;
        try {
          matches = document.querySelectorAll(selector);
        } catch (e) {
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
    const syncObserver = () => {
      const shouldObserve = 0 < selectorList.length && "function" === typeof MutationObserver;
      if (shouldObserve && null === observer) {
        observer = new MutationObserver(invalidate);
        observer.observe(document.body, { childList: true, subtree: true });
      } else if (false === shouldObserve && null !== observer) {
        observer.disconnect();
        observer = null;
      }
    };
    syncObserver();
    const setSelectors = (newSelectors) => {
      selectorList = resolveExclusionSelectors(newSelectors);
      invalidate();
      syncObserver();
    };
    const getRects = (width, height) => {
      if (0 === selectorList.length) {
        return [];
      }
      if (null === elements || elements.some((element) => false === element.isConnected)) {
        elements = resolveElements();
      }
      const rects = [];
      for (const element of elements) {
        const box = element.getBoundingClientRect();
        if (0 >= box.right - box.left || 0 >= box.bottom - box.top) {
          continue;
        }
        const left = Math.floor(box.left) - EXCLUSION_MARGIN;
        const top = Math.floor(box.top) - EXCLUSION_MARGIN;
        const right = Math.ceil(box.right) + EXCLUSION_MARGIN;
        const bottom = Math.ceil(box.bottom) + EXCLUSION_MARGIN;
        if (0 >= right || 0 >= bottom || width <= left || height <= top) {
          continue;
        }
        rects.push({ x: left, y: top, width: right - left, height: bottom - top });
      }
      return rects;
    };
    const destroy = () => {
      selectorList = [];
      observer == null ? void 0 : observer.disconnect();
      observer = null;
      elements = null;
    };
    return {
      setSelectors,
      getRects,
      destroy
    };
  };

  // src/wind.js
  var DEFAULT_MIN_WIND = 0;
  var DEFAULT_MAX_WIND = 0;
  var DEFAULT_MIN_CHANGE_SECONDS = 2;
  var DEFAULT_MAX_CHANGE_SECONDS = 6;
  var resolveFinite = (value, fallback) => {
    return "number" === typeof value && Number.isFinite(value) ? value : fallback;
  };
  var resolvePositive = (value, fallback) => {
    return "number" === typeof value && Number.isFinite(value) && 0 < value ? value : fallback;
  };
  var resolveWindRange = (range) => {
    const [min, max] = resolveRange(resolveFinite(range.min, DEFAULT_MIN_WIND), resolveFinite(range.max, DEFAULT_MAX_WIND));
    const [minChangeSeconds, maxChangeSeconds] = resolveRange(resolvePositive(range.minChangeSeconds, DEFAULT_MIN_CHANGE_SECONDS), resolvePositive(range.maxChangeSeconds, DEFAULT_MAX_CHANGE_SECONDS));
    return { min, max, minChangeSeconds, maxChangeSeconds };
  };
  var createRandomWind = (range, options = {}) => {
    var _a;
    const random = (_a = options.random) != null ? _a : Math.random;
    let { min, max, minChangeSeconds, maxChangeSeconds } = resolveWindRange(range);
    const pickTarget = () => {
      return min + random() * (max - min);
    };
    const pickDuration = () => {
      return minChangeSeconds + random() * (maxChangeSeconds - minChangeSeconds);
    };
    let from = resolveFinite(options.value, DEFAULT_MIN_WIND);
    let target = pickTarget();
    let duration = pickDuration();
    let elapsed = 0;
    const getValue = () => {
      const progress = elapsed / duration;
      return from + (target - from) * (progress * progress * (3 - 2 * progress));
    };
    const step = (deltaSeconds) => {
      elapsed += Math.max(deltaSeconds, 0);
      while (elapsed >= duration) {
        elapsed -= duration;
        from = target;
        target = pickTarget();
        duration = pickDuration();
      }
      return getValue();
    };
    const update = (newRange) => {
      const resolved = resolveWindRange(newRange);
      if (resolved.min === min && resolved.max === max && resolved.minChangeSeconds === minChangeSeconds && resolved.maxChangeSeconds === maxChangeSeconds) {
        return;
      }
      from = getValue();
      target = Math.min(resolved.max, Math.max(resolved.min, target));
      ({ min, max, minChangeSeconds, maxChangeSeconds } = resolved);
      elapsed = 0;
      duration = pickDuration();
    };
    return { step, update };
  };

  // src/createFall.js
  var MAX_DELTA_SECONDS = 0.05;
  var FRAME_TIME_TOLERANCE_MS = 1;
  var WIND_GUST_FREQUENCY = 0.4;
  var WIND_CALM_RATIO = 0.5;
  var REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
  var createFall = (kind, initialParams = {}, options = {}) => {
    let params = initialParams;
    let canvas = null;
    let context = null;
    let particles = [];
    let surface = null;
    let exclusion = null;
    let width = 0;
    let height = 0;
    let pixelRatio = 1;
    let rafId = null;
    let scrollRafId = null;
    let lastTime = null;
    let nextFrameTime = null;
    let elapsedSeconds = 0;
    let randomWind = null;
    let lastWind = 0;
    let isPaused = false;
    let isSpawning = false;
    let isReducedMotion = false;
    let reducedMotionQuery = null;
    const getCount = () => {
      return resolveCount(params.count, width, height, kind.density);
    };
    const getSpeedMultiplier = () => {
      return resolveSpeedMultiplier(params.speedMultiplier);
    };
    const getWind = (deltaSeconds) => {
      var _a;
      const wind = (_a = params.wind) != null ? _a : kind.defaults.wind;
      if ("object" === typeof wind && null !== wind) {
        if (null === randomWind) {
          randomWind = createRandomWind(wind, { value: lastWind });
        }
        lastWind = randomWind.step(deltaSeconds);
        return lastWind;
      }
      randomWind = null;
      const gust = Math.sin(elapsedSeconds * WIND_GUST_FREQUENCY);
      lastWind = wind * (WIND_CALM_RATIO + (1 - WIND_CALM_RATIO) * gust);
      return lastWind;
    };
    const syncCount = () => {
      const targetCount = getCount();
      const missingCount = targetCount - particles.length;
      if (0 < missingCount) {
        if (false === isSpawning) {
          return;
        }
        for (let index = 0; index < missingCount; index++) {
          particles.push(kind.createParticle(width, height, params, isReducedMotion));
        }
      } else if (0 > missingCount) {
        particles = particles.slice(0, targetCount);
      }
    };
    const syncSurface = () => {
      const settle = params.settle;
      if (void 0 === settle || false === settle || void 0 === kind.createSurface) {
        surface = null;
        return;
      }
      const settleParams = true === settle ? {} : settle;
      if (null === surface) {
        surface = kind.createSurface(width, settleParams);
        return;
      }
      surface.update(settleParams);
    };
    const render = () => {
      var _a;
      if (null === context) {
        return;
      }
      const palette = resolveColorPalette(params.color, kind.defaults.color);
      const layerOpacity = resolveOpacity(params.opacity);
      context.clearRect(0, 0, width, height);
      kind.renderParticles(context, particles, palette, pixelRatio, layerOpacity);
      context.globalAlpha = 1;
      surface == null ? void 0 : surface.render(context, width, height, palette, pixelRatio);
      for (const rect of (_a = exclusion == null ? void 0 : exclusion.getRects(width, height)) != null ? _a : []) {
        context.clearRect(rect.x, rect.y, rect.width, rect.height);
      }
    };
    const moveParticles = (deltaSeconds, wind) => {
      if (isSpawning) {
        for (const particle of particles) {
          kind.moveParticle(particle, deltaSeconds, wind, width, height, true, surface);
        }
        return;
      }
      let aliveCount = 0;
      for (const particle of particles) {
        const isAlive = kind.moveParticle(particle, deltaSeconds, wind, width, height, false, surface);
        if (isAlive) {
          particles[aliveCount] = particle;
          aliveCount++;
        }
      }
      particles.length = aliveCount;
    };
    const isFallGone = () => {
      return 0 === particles.length && (null === surface || surface.isEmpty());
    };
    const handleFrame = (now) => {
      rafId = requestAnimationFrame(handleFrame);
      if (null !== nextFrameTime && now + FRAME_TIME_TOLERANCE_MS < nextFrameTime) {
        return;
      }
      const frameInterval = 1e3 / resolveFps(params.fps);
      if (null === nextFrameTime || now >= nextFrameTime + frameInterval) {
        nextFrameTime = now + frameInterval;
      } else {
        nextFrameTime += frameInterval;
      }
      const deltaSeconds = null === lastTime ? 0 : Math.min((now - lastTime) / 1e3, MAX_DELTA_SECONDS);
      lastTime = now;
      elapsedSeconds += deltaSeconds;
      moveParticles(deltaSeconds * getSpeedMultiplier(), getWind(deltaSeconds));
      surface == null ? void 0 : surface.melt(deltaSeconds, false === isSpawning);
      if (false === isSpawning && isFallGone()) {
        completeFinish();
        return;
      }
      render();
    };
    const runLoop = () => {
      if (null === canvas || isPaused || isReducedMotion || document.hidden || null !== rafId) {
        return;
      }
      lastTime = null;
      nextFrameTime = null;
      rafId = requestAnimationFrame(handleFrame);
    };
    const cancelLoop = () => {
      if (null === rafId) {
        return;
      }
      cancelAnimationFrame(rafId);
      rafId = null;
    };
    const resize = () => {
      if (null === canvas || null === context) {
        return;
      }
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      pixelRatio = Math.min(window.devicePixelRatio || 1, resolvePixelRatio(params.pixelRatio));
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    };
    const handleResize = () => {
      resize();
      surface == null ? void 0 : surface.resize(width);
      syncCount();
      if (isReducedMotion || isPaused) {
        render();
      }
    };
    const handleVisibilityChange = () => {
      if (document.hidden) {
        cancelLoop();
      } else {
        runLoop();
      }
    };
    const handleScroll = () => {
      if (false === isReducedMotion && false === isPaused || null !== scrollRafId) {
        return;
      }
      scrollRafId = requestAnimationFrame(() => {
        scrollRafId = null;
        render();
      });
    };
    const handleReducedMotionChange = (event) => {
      isReducedMotion = event.matches;
      if (isReducedMotion) {
        cancelLoop();
        render();
      } else {
        runLoop();
      }
    };
    const mountCanvas = () => {
      var _a;
      canvas = document.createElement("canvas");
      canvas.setAttribute("aria-hidden", "true");
      Object.assign(canvas.style, {
        position: "fixed",
        top: "0",
        left: "0",
        width: "100%",
        height: "100%",
        display: "block",
        pointerEvents: "none",
        zIndex: String((_a = params.zIndex) != null ? _a : kind.defaults.zIndex)
      });
      document.body.appendChild(canvas);
      context = canvas.getContext("2d");
      if (null === context) {
        unmountCanvas();
        return;
      }
      resize();
    };
    const unmountCanvas = () => {
      canvas == null ? void 0 : canvas.remove();
      canvas = null;
      context = null;
    };
    const addListeners = () => {
      var _a;
      window.addEventListener("resize", handleResize);
      document.addEventListener("visibilitychange", handleVisibilityChange);
      document.addEventListener("scroll", handleScroll, { capture: true, passive: true });
      (_a = reducedMotionQuery == null ? void 0 : reducedMotionQuery.addEventListener) == null ? void 0 : _a.call(reducedMotionQuery, "change", handleReducedMotionChange);
    };
    const removeListeners = () => {
      var _a;
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      document.removeEventListener("scroll", handleScroll, { capture: true });
      (_a = reducedMotionQuery == null ? void 0 : reducedMotionQuery.removeEventListener) == null ? void 0 : _a.call(reducedMotionQuery, "change", handleReducedMotionChange);
    };
    const start = () => {
      var _a;
      if (false === hasDocument()) {
        return;
      }
      if (null !== canvas) {
        isSpawning = true;
        syncCount();
        return;
      }
      reducedMotionQuery = "function" === typeof window.matchMedia ? window.matchMedia(REDUCED_MOTION_QUERY) : null;
      isReducedMotion = (_a = reducedMotionQuery == null ? void 0 : reducedMotionQuery.matches) != null ? _a : false;
      mountCanvas();
      if (null === canvas) {
        return;
      }
      exclusion = createExclusionTracker(params.exclude);
      syncSurface();
      isSpawning = true;
      syncCount();
      addListeners();
      if (isReducedMotion) {
        render();
        return;
      }
      runLoop();
    };
    const stop = () => {
      if (null === canvas) {
        return;
      }
      cancelLoop();
      removeListeners();
      unmountCanvas();
      exclusion == null ? void 0 : exclusion.destroy();
      particles = [];
      surface = null;
      exclusion = null;
      isPaused = false;
      isSpawning = false;
      elapsedSeconds = 0;
      randomWind = null;
      lastWind = 0;
    };
    const completeFinish = () => {
      var _a;
      stop();
      (_a = options.onFinish) == null ? void 0 : _a.call(options);
    };
    const finish = () => {
      if (null === canvas || false === isSpawning) {
        return;
      }
      isSpawning = false;
      particles = particles.filter((particle) => particle.y + particle.radius > 0);
      if (isReducedMotion || isFallGone()) {
        completeFinish();
      }
    };
    const pause = () => {
      isPaused = true;
      cancelLoop();
    };
    const resume = () => {
      isPaused = false;
      runLoop();
    };
    const update = (newParams) => {
      params = { ...params, ...skipUndefinedParams(newParams) };
      if (null === canvas) {
        return;
      }
      if (void 0 !== newParams.zIndex) {
        canvas.style.zIndex = String(newParams.zIndex);
      }
      if (void 0 !== newParams.exclude) {
        exclusion == null ? void 0 : exclusion.setSelectors(params.exclude);
      }
      if (void 0 !== newParams.pixelRatio) {
        resize();
      }
      if (void 0 !== newParams.fps) {
        nextFrameTime = null;
      }
      const wind = params.wind;
      if (null !== randomWind && "object" === typeof wind && null !== wind) {
        randomWind.update(wind);
      }
      syncSurface();
      syncCount();
      if (isReducedMotion || isPaused) {
        render();
      }
    };
    const isActive = () => {
      return null !== canvas;
    };
    return {
      start,
      stop,
      finish,
      pause,
      resume,
      update,
      isActive
    };
  };

  // src/snowflake.js
  var DEFAULT_MIN_SIZE = 2;
  var DEFAULT_MAX_SIZE = 6;
  var DEFAULT_MIN_SPEED = 20;
  var DEFAULT_MAX_SPEED = 60;
  var DEFAULT_WIND = 15;
  var DEFAULT_COLOR = "#ffffff";
  var MIN_SWAY_AMPLITUDE = 10;
  var MAX_SWAY_AMPLITUDE = 40;
  var MIN_SWAY_FREQUENCY = 0.5;
  var MAX_SWAY_FREQUENCY = 1.5;
  var MIN_OPACITY = 0.4;
  var SNOW_DEFAULTS = {
    minSize: DEFAULT_MIN_SIZE,
    maxSize: DEFAULT_MAX_SIZE,
    minSpeed: DEFAULT_MIN_SPEED,
    maxSpeed: DEFAULT_MAX_SPEED,
    wind: DEFAULT_WIND,
    color: DEFAULT_COLOR,
    zIndex: DEFAULT_Z_INDEX
  };
  var createSnowflake = (width, height, params, isStatic) => {
    var _a, _b, _c, _d;
    const [minSize, maxSize] = resolveRange((_a = params.minSize) != null ? _a : DEFAULT_MIN_SIZE, (_b = params.maxSize) != null ? _b : DEFAULT_MAX_SIZE);
    const [minSpeed, maxSpeed] = resolveRange((_c = params.minSpeed) != null ? _c : DEFAULT_MIN_SPEED, (_d = params.maxSpeed) != null ? _d : DEFAULT_MAX_SPEED);
    const diameter = getRandom(minSize, maxSize);
    const sizeRatio = 0 === maxSize - minSize ? 1 : (diameter - minSize) / (maxSize - minSize);
    const palette = resolveColorPalette(params.color, DEFAULT_COLOR);
    return {
      x: getRandom(0, width),
      // Над краем снежинки распределены так же равномерно, как по экрану, — плотность снега сразу выходит на рабочую
      y: isStatic ? getRandom(0, height) : getRandom(-height, -(diameter / 2)),
      radius: diameter / 2,
      speed: getRandom(minSpeed, maxSpeed),
      // Мелкая снежинка «дальше» — прозрачнее, крупная непрозрачна
      opacity: MIN_OPACITY + (1 - MIN_OPACITY) * sizeRatio,
      swayAmplitude: getRandom(MIN_SWAY_AMPLITUDE, MAX_SWAY_AMPLITUDE),
      swayFrequency: getRandom(MIN_SWAY_FREQUENCY, MAX_SWAY_FREQUENCY),
      swayPhase: getRandom(0, 2 * Math.PI),
      colorIndex: pickColorIndex(palette)
    };
  };
  var moveSnowflake = moveFallingParticle;

  // src/snowSurface.js
  var DEFAULT_MAX_HEIGHT = 48;
  var DEPOSIT_SIGMA = 8;
  var DEPOSIT_GAIN = 1.5;
  var DEPOSIT_FEEDBACK = 4;
  var MELT_BALANCE = 1.5;
  var INFLOW_TAU_SECONDS = 5;
  var FINISH_MELT_SECONDS = 30;
  var DEPTH_ALPHA = 0.12;
  var DEPOSIT_UNIT_AREA = DEPOSIT_SIGMA * Math.sqrt(2 * Math.PI);
  var DEPOSIT_SPREAD = Math.ceil(DEPOSIT_SIGMA * 2.5);
  var createSnowSurface = (width, params = {}) => {
    var _a;
    let maxHeight = Math.max(0, (_a = params.maxHeight) != null ? _a : DEFAULT_MAX_HEIGHT);
    let meltRate = void 0 === params.meltRate ? null : Math.max(0, params.meltRate);
    let color = void 0 === params.color ? null : params.color;
    let opacity = resolveOpacity(params.opacity);
    let heights = new Float32Array(Math.max(1, Math.round(width)));
    let inflow = 0;
    let pendingArea = 0;
    let depthGradient = null;
    let depthGradientHeight = -1;
    const getColumn = (x) => {
      return Math.min(heights.length - 1, Math.max(0, Math.round(x)));
    };
    const getHeight = (x) => {
      return heights[getColumn(x)];
    };
    const deposit = (x, size) => {
      if (0 >= maxHeight) {
        return;
      }
      const center = getColumn(x);
      const feedback = DEPOSIT_FEEDBACK * (heights[center] / maxHeight);
      const amplitude = size * DEPOSIT_GAIN * (1 + feedback);
      const from = Math.max(0, center - DEPOSIT_SPREAD);
      const to = Math.min(heights.length - 1, center + DEPOSIT_SPREAD);
      pendingArea += size * DEPOSIT_GAIN * DEPOSIT_UNIT_AREA;
      for (let column = from; column <= to; column++) {
        const distance = (column - center) / DEPOSIT_SIGMA;
        const room = Math.max(0, 1 - heights[column] / maxHeight);
        heights[column] = Math.min(maxHeight, heights[column] + amplitude * Math.exp(-0.5 * distance * distance) * room);
      }
    };
    const update = (newParams) => {
      var _a2;
      maxHeight = Math.max(0, (_a2 = newParams.maxHeight) != null ? _a2 : DEFAULT_MAX_HEIGHT);
      meltRate = void 0 === newParams.meltRate ? null : Math.max(0, newParams.meltRate);
      color = void 0 === newParams.color ? null : newParams.color;
      opacity = resolveOpacity(newParams.opacity);
      depthGradient = null;
      depthGradientHeight = -1;
    };
    const melt = (deltaSeconds, isFinishing) => {
      if (0 >= deltaSeconds) {
        return;
      }
      const inflowNow = pendingArea / deltaSeconds / heights.length;
      const smoothing = 1 - Math.exp(-deltaSeconds / INFLOW_TAU_SECONDS);
      pendingArea = 0;
      inflow += (inflowNow - inflow) * smoothing;
      const baseRate = null === meltRate ? MELT_BALANCE * inflow : meltRate;
      const amount = (isFinishing ? Math.max(baseRate, maxHeight / FINISH_MELT_SECONDS) : baseRate) * deltaSeconds;
      for (const column of heights.keys()) {
        if (0 < heights[column]) {
          heights[column] = Math.max(0, heights[column] - amount);
        }
      }
    };
    const isEmpty = () => {
      for (const height of heights) {
        if (0 < height) {
          return false;
        }
      }
      return true;
    };
    const ensureDepthGradient = (context, height) => {
      if (null === depthGradient || height !== depthGradientHeight) {
        depthGradient = context.createLinearGradient(0, height - maxHeight, 0, height);
        depthGradientHeight = height;
        depthGradient.addColorStop(0, "rgba(0, 0, 0, 0)");
        depthGradient.addColorStop(1, `rgba(0, 0, 0, ${DEPTH_ALPHA})`);
      }
      return depthGradient;
    };
    const render = (context, width2, height, defaultColor) => {
      if (isEmpty()) {
        return;
      }
      context.globalAlpha = opacity;
      context.beginPath();
      context.moveTo(-1, height);
      context.lineTo(-1, height - heights[0]);
      for (let column = 1; column < heights.length; column++) {
        context.lineTo(column, height - heights[column]);
      }
      context.lineTo(width2 + 1, height);
      context.closePath();
      context.fillStyle = null === color ? defaultColor : color;
      context.fill();
      context.fillStyle = ensureDepthGradient(context, height);
      context.fill();
      context.globalAlpha = 1;
    };
    const resize = (newWidth) => {
      const next = new Float32Array(Math.max(1, Math.round(newWidth)));
      for (let column = 0; column < next.length; column++) {
        const sourceX = column * (heights.length - 1) / Math.max(1, next.length - 1);
        next[column] = heights[getColumn(sourceX)];
      }
      heights = next;
      depthGradient = null;
      depthGradientHeight = -1;
    };
    return {
      getHeight,
      deposit,
      update,
      melt,
      render,
      isEmpty,
      resize
    };
  };

  // src/snowFall.js
  var FLAKE_AREA = 9e3;
  var MIN_FLAKES_COUNT = 30;
  var MAX_FLAKES_COUNT = 250;
  var SNOW_DENSITY = {
    particleArea: FLAKE_AREA,
    minCount: MIN_FLAKES_COUNT,
    maxCount: MAX_FLAKES_COUNT
  };
  var snowFallKind = {
    id: "snow",
    defaults: SNOW_DEFAULTS,
    density: SNOW_DENSITY,
    /**
     * Нарисовать все снежинки кругами их цветов; прозрачность каждой умножается на прозрачность слоя.
     *
     * @param {CanvasRenderingContext2D} context
     * @param {import('./snowflake.js').Snowflake[]} flakes
     * @param {string[]} palette
     * @param {number} [_pixelRatio] Не используется: снег рисуется в CSS-пикселях.
     * @param {number} [opacity] Прозрачность слоя (параметр opacity), множитель прозрачности снежинки.
     */
    renderParticles: (context, flakes, palette, _pixelRatio = 1, opacity = 1) => {
      for (const flake of flakes) {
        context.globalAlpha = flake.opacity * opacity;
        context.fillStyle = palette[flake.colorIndex % palette.length];
        context.beginPath();
        context.arc(flake.x, flake.y, flake.radius, 0, 2 * Math.PI);
        context.fill();
      }
    },
    createParticle: createSnowflake,
    moveParticle: moveSnowflake,
    /**
     * Снежный покров «барханами»: слой передаёт ему снежинку (её радиус) и палитру (цвет снега — первый в ней).
     *
     * @param {number} width
     * @param {import('./snowSurface.js').SettleParams} settleParams
     *
     * @returns {import('./particle.js').FallSurface<import('./snowflake.js').Snowflake>}
     */
    createSurface: (width, settleParams) => {
      const surface = createSnowSurface(width, settleParams);
      return {
        ...surface,
        deposit: (x, flake) => surface.deposit(x, flake.radius),
        render: (context, layerWidth, layerHeight, palette) => surface.render(context, layerWidth, layerHeight, palette[0])
      };
    }
  };
  var createSnowFall = (params = {}, options = {}) => {
    return createFall(snowFallKind, params, options);
  };

  // src/leaf.js
  var LEAF_COLORS = ["#f2c14e", "#e8a33d", "#d97b29", "#c9552b", "#b83b1e", "#8f3a1f"];
  var LEAF_SHAPES = ["oval", "maple", "oak", "birch"];
  var DEFAULT_MIN_SIZE2 = 14;
  var DEFAULT_MAX_SIZE2 = 32;
  var DEFAULT_MIN_SPEED2 = 30;
  var DEFAULT_MAX_SPEED2 = 70;
  var DEFAULT_WIND2 = 25;
  var MIN_SWAY_AMPLITUDE2 = 24;
  var MAX_SWAY_AMPLITUDE2 = 70;
  var MIN_SWAY_FREQUENCY2 = 0.4;
  var MAX_SWAY_FREQUENCY2 = 1.1;
  var MIN_ROTATION_SPEED = 0.3;
  var MAX_ROTATION_SPEED = 1.8;
  var MIN_FLIP_FREQUENCY = 0.8;
  var MAX_FLIP_FREQUENCY = 2.2;
  var MIN_FLIP_WIDTH = 0.35;
  var MIN_OPACITY2 = 0.7;
  var TIP_Y = -0.5;
  var STEM_BOTTOM = 0.5;
  var STEM_TOP = 0.32;
  var STEM_HALF_WIDTH = 0.03;
  var LEAF_DEFAULTS = {
    minSize: DEFAULT_MIN_SIZE2,
    maxSize: DEFAULT_MAX_SIZE2,
    minSpeed: DEFAULT_MIN_SPEED2,
    maxSpeed: DEFAULT_MAX_SPEED2,
    wind: DEFAULT_WIND2,
    color: LEAF_COLORS,
    zIndex: DEFAULT_Z_INDEX
  };
  var MAPLE_HALF = [
    // Правая сторона верхней лопасти — до выемки
    [0.121, -0.44, 0.183, -0.339, 0.218, -0.218],
    // Выемка — и выход на верхний край боковой лопасти
    [0.227, -0.193, 0.246, -0.177, 0.273, -0.174],
    // Верхний край боковой лопасти
    [0.333, -0.17, 0.388, -0.142, 0.435, -0.105],
    // К кончику боковой лопасти — самой широкой точке листа
    [0.46, -0.085, 0.503, -0.045, 0.5, -0.026],
    // Нижний край боковой лопасти — прямой, внутрь
    [0.46, 0.035, 0.414, 0.093, 0.356, 0.138],
    // К талии — плавной выемке между боковой и нижней лопастями
    [0.311, 0.173, 0.287, 0.226, 0.288, 0.282],
    // Нижний наружный угол лопасти
    [0.288, 0.32, 0.275, 0.382, 0.241, 0.382],
    // Нижний край лопасти — к черешку
    [0.15, 0.383, 0.085, 0.345, STEM_HALF_WIDTH, 0.26]
  ];
  var OAK_HALF = [
    // Верхняя лопасть — круглая, с вертикальной правой стороной
    [0.051, -0.498, 0.092, -0.43, 0.092, -0.39],
    // Небольшой уступ наружу и выемка
    [0.092, -0.368, 0.108, -0.358, 0.129, -0.362],
    // Верхний край верхней боковой лопасти — выпуклый
    [0.165, -0.382, 0.25, -0.425, 0.293, -0.388],
    // Скруглённый угол и правая сторона лопасти
    [0.315, -0.36, 0.315, -0.325, 0.292, -0.297],
    // Нижний край лопасти — прямой, к глубокой выемке
    [0.256, -0.256, 0.19, -0.182, 0.184, -0.168],
    // Верхний край нижней боковой лопасти — самой широкой
    [0.215, -0.17, 0.305, -0.215, 0.365, -0.166],
    // Скруглённый угол и правая сторона лопасти
    [0.388, -0.129, 0.383, -0.086, 0.35, -0.057],
    // Нижний край лопасти — длинный прямой, к выемке
    [0.28, 0, 0.19, 0.075, 0.14, 0.143],
    // Верхний край нижней лопасти
    [0.17, 0.138, 0.225, 0.126, 0.26, 0.161],
    // Скруглённый угол и правая сторона лопасти
    [0.272, 0.186, 0.268, 0.211, 0.248, 0.232],
    // Нижний край лопасти — прямой
    [0.21, 0.268, 0.171, 0.304, 0.131, 0.341],
    // К черешку
    [0.099, 0.37, 0.06, 0.387, STEM_HALF_WIDTH, 0.392]
  ];
  var BIRCH_HALF = [
    // Кончик
    [0.014, -0.488, 0.023, -0.466, 0.029, -0.448],
    // Зуб 1
    [0.036, -0.448, 0.049, -0.437, 0.049, -0.429],
    [0.046, -0.41, 0.045, -0.388, 0.051, -0.367],
    // Зуб 2
    [0.058, -0.367, 0.071, -0.358, 0.072, -0.351],
    [0.071, -0.33, 0.079, -0.308, 0.095, -0.295],
    // Зуб 3
    [0.103, -0.296, 0.119, -0.288, 0.12, -0.281],
    [0.12, -0.259, 0.123, -0.235, 0.139, -0.22],
    // Зуб 4
    [0.152, -0.213, 0.18, -0.203, 0.181, -0.197],
    [0.181, -0.173, 0.188, -0.148, 0.206, -0.132],
    // Зуб 5
    [0.222, -0.124, 0.252, -0.118, 0.256, -0.11],
    [0.259, -0.082, 0.267, -0.039, 0.292, -0.021],
    // Зуб 6
    [0.3, -0.023, 0.313, -0.019, 0.315, -0.015],
    [0.327, 9e-3, 0.326, 0.038, 0.324, 0.064],
    // Зуб 7 — самый широкий
    [0.325, 0.075, 0.334, 0.09, 0.335, 0.098],
    // Свод основания — к черешку
    [0.327, 0.148, 0.295, 0.213, 0.262, 0.243],
    [0.2, 0.27, 0.07, 0.318, STEM_HALF_WIDTH, 0.4]
  ];
  var traceOvalLeaf = (sink) => {
    sink.beginPath();
    sink.moveTo(-STEM_HALF_WIDTH, STEM_BOTTOM);
    sink.lineTo(-STEM_HALF_WIDTH, STEM_TOP);
    sink.bezierCurveTo(-0.3, 0.22, -0.2, -0.18, 0, TIP_Y);
    sink.bezierCurveTo(0.24, -0.18, 0.38, 0.24, STEM_HALF_WIDTH, STEM_TOP);
    sink.lineTo(STEM_HALF_WIDTH, STEM_BOTTOM);
    sink.closePath();
  };
  var mirrorHalfOutline = (half) => {
    const points = [[0, TIP_Y], ...half.map((segment) => [segment[4], segment[5]])];
    const mirrorSegment = (segment, index) => {
      const end = points[half.length - index - 1];
      return [-segment[2], segment[3], -segment[0], segment[1], -end[0], end[1]];
    };
    return half.slice().reverse().map(mirrorSegment);
  };
  var traceHalfOutlineLeaf = (sink, half) => {
    sink.beginPath();
    sink.moveTo(0, TIP_Y);
    for (const segment of half) {
      sink.bezierCurveTo(...segment);
    }
    sink.lineTo(STEM_HALF_WIDTH, STEM_BOTTOM);
    sink.lineTo(-STEM_HALF_WIDTH, STEM_BOTTOM);
    sink.lineTo(-STEM_HALF_WIDTH, half[half.length - 1][5]);
    for (const segment of mirrorHalfOutline(half)) {
      sink.bezierCurveTo(...segment);
    }
    sink.closePath();
  };
  var MAPLE_SCALE = 0.8;
  var OAK_SCALE = 0.9;
  var OVAL_LEAF = { trace: traceOvalLeaf, scale: 1 };
  var LEAF_SHAPE_TRACERS = /* @__PURE__ */ new Map([
    ["oval", OVAL_LEAF],
    ["maple", { trace: (context) => traceHalfOutlineLeaf(context, MAPLE_HALF), scale: MAPLE_SCALE }],
    ["oak", { trace: (context) => traceHalfOutlineLeaf(context, OAK_HALF), scale: OAK_SCALE }],
    ["birch", { trace: (context) => traceHalfOutlineLeaf(context, BIRCH_HALF), scale: 1 }]
  ]);
  var resolveLeafShapes = (shapes) => {
    if (false === Array.isArray(shapes)) {
      return LEAF_SHAPES;
    }
    const known = shapes.filter((shape) => LEAF_SHAPES.includes(shape));
    return 0 === known.length ? LEAF_SHAPES : known;
  };
  var createLeaf = (width, height, params, isStatic) => {
    var _a, _b, _c, _d;
    const [minSize, maxSize] = resolveRange((_a = params.minSize) != null ? _a : DEFAULT_MIN_SIZE2, (_b = params.maxSize) != null ? _b : DEFAULT_MAX_SIZE2);
    const [minSpeed, maxSpeed] = resolveRange((_c = params.minSpeed) != null ? _c : DEFAULT_MIN_SPEED2, (_d = params.maxSpeed) != null ? _d : DEFAULT_MAX_SPEED2);
    const size = getRandom(minSize, maxSize);
    const sizeRatio = 0 === maxSize - minSize ? 1 : (size - minSize) / (maxSize - minSize);
    const palette = resolveColorPalette(params.color, LEAF_COLORS);
    const shapes = resolveLeafShapes(params.shapes);
    return {
      x: getRandom(0, width),
      // Над краем листья распределены так же равномерно, как по экрану, — плотность листопада сразу выходит на рабочую
      y: isStatic ? getRandom(0, height) : getRandom(-height, -(size / 2)),
      radius: size / 2,
      size,
      speed: getRandom(minSpeed, maxSpeed),
      // Мелкий лист «дальше» — прозрачнее, крупный непрозрачен
      opacity: MIN_OPACITY2 + (1 - MIN_OPACITY2) * sizeRatio,
      swayAmplitude: getRandom(MIN_SWAY_AMPLITUDE2, MAX_SWAY_AMPLITUDE2),
      swayFrequency: getRandom(MIN_SWAY_FREQUENCY2, MAX_SWAY_FREQUENCY2),
      swayPhase: getRandom(0, 2 * Math.PI),
      // Крутится в обе стороны с равной вероятностью
      rotation: getRandom(0, 2 * Math.PI),
      rotationSpeed: (MIN_ROTATION_SPEED + getRandom(0, MAX_ROTATION_SPEED - MIN_ROTATION_SPEED)) * (0.5 > Math.random() ? 1 : -1),
      flipPhase: getRandom(0, 2 * Math.PI),
      flipFrequency: getRandom(MIN_FLIP_FREQUENCY, MAX_FLIP_FREQUENCY),
      flip: 1,
      colorIndex: pickColorIndex(palette),
      shape: shapes[Math.floor(Math.random() * shapes.length)]
    };
  };
  var moveLeaf = (leaf, deltaSeconds, wind, width, height, isSpawning = true, surface = null) => {
    leaf.rotation = leaf.rotation + leaf.rotationSpeed * deltaSeconds;
    leaf.flipPhase = leaf.flipPhase + leaf.flipFrequency * deltaSeconds;
    leaf.flip = Math.cos(leaf.flipPhase);
    return moveFallingParticle(leaf, deltaSeconds, wind, width, height, isSpawning, surface);
  };
  var drawLeaf = (context, leaf, color, opacity = 1) => {
    var _a;
    const flipWidth = MIN_FLIP_WIDTH + (1 - MIN_FLIP_WIDTH) * Math.abs(leaf.flip);
    const shape = (_a = LEAF_SHAPE_TRACERS.get(leaf.shape)) != null ? _a : OVAL_LEAF;
    const drawSize = leaf.size * shape.scale;
    context.globalAlpha = leaf.opacity * opacity;
    context.fillStyle = color;
    context.save();
    context.translate(leaf.x, leaf.y);
    context.rotate(leaf.rotation);
    context.scale(flipWidth * drawSize * (0 <= leaf.flip ? 1 : -1), drawSize);
    shape.trace(context);
    context.fill();
    context.restore();
  };
  var formatPathCoordinate = (value) => String(Math.round(value * 1e3) / 1e3);
  var getLeafShapePath = (shape) => {
    var _a;
    const commands = (
      /** @type {string[]} */
      []
    );
    ((_a = LEAF_SHAPE_TRACERS.get(shape)) != null ? _a : OVAL_LEAF).trace({
      beginPath: () => {
      },
      moveTo: (x, y) => commands.push(`M${formatPathCoordinate(x)} ${formatPathCoordinate(y)}`),
      lineTo: (x, y) => commands.push(`L${formatPathCoordinate(x)} ${formatPathCoordinate(y)}`),
      bezierCurveTo: (cx1, cy1, cx2, cy2, x, y) => commands.push(`C${formatPathCoordinate(cx1)} ${formatPathCoordinate(cy1)} ${formatPathCoordinate(cx2)} ${formatPathCoordinate(cy2)} ${formatPathCoordinate(x)} ${formatPathCoordinate(y)}`),
      closePath: () => commands.push("Z")
    });
    return commands.join(" ");
  };

  // src/leafCarpet.js
  var DEFAULT_MAX_HEIGHT2 = 24;
  var DEFAULT_MELT_RATE = 0.04;
  var LEAF_DEPOSIT_SIZE = 1.4;
  var FADE_HEIGHT = 2;
  var GROUND_SINK = 0.15;
  var MAX_GROUND_TILT = 0.5;
  var MAX_SETTLED_LEAVES = 600;
  var resolveCarpetParams = (params) => {
    var _a, _b;
    return {
      maxHeight: (_a = params.maxHeight) != null ? _a : DEFAULT_MAX_HEIGHT2,
      meltRate: (_b = params.meltRate) != null ? _b : DEFAULT_MELT_RATE
    };
  };
  var createLeafCarpet = (width, params = {}) => {
    const cover = createSnowSurface(width, resolveCarpetParams(params));
    let color = void 0 === params.color ? null : params.color;
    let opacity = resolveOpacity(params.opacity);
    let leaves = [];
    const deposit = (x, leaf) => {
      cover.deposit(x, LEAF_DEPOSIT_SIZE);
      leaves.push({
        x,
        y: 0,
        top: cover.getHeight(x),
        size: leaf.size,
        shape: leaf.shape,
        rotation: Math.PI / 2 + getRandom(-MAX_GROUND_TILT, MAX_GROUND_TILT),
        flip: (0.5 > Math.random() ? 1 : -1) * getRandom(0.6, 1),
        colorIndex: leaf.colorIndex,
        baseOpacity: leaf.opacity,
        opacity: leaf.opacity
      });
      if (MAX_SETTLED_LEAVES < leaves.length) {
        leaves = leaves.slice(leaves.length - MAX_SETTLED_LEAVES);
      }
    };
    const update = (newParams) => {
      cover.update(resolveCarpetParams(newParams));
      color = void 0 === newParams.color ? null : newParams.color;
      opacity = resolveOpacity(newParams.opacity);
    };
    const melt = (deltaSeconds, isFinishing) => {
      cover.melt(deltaSeconds, isFinishing);
      if (cover.isEmpty()) {
        leaves = [];
        return;
      }
      if (leaves.some((leaf) => cover.getHeight(leaf.x) <= leaf.top - FADE_HEIGHT)) {
        leaves = leaves.filter((leaf) => cover.getHeight(leaf.x) > leaf.top - FADE_HEIGHT);
      }
    };
    const render = (context, layerWidth, height, palette) => {
      for (const leaf of leaves) {
        if (leaf.x >= layerWidth) {
          continue;
        }
        const coverHeight = cover.getHeight(leaf.x);
        const fade = Math.min(1, Math.max(0, (coverHeight - (leaf.top - FADE_HEIGHT)) / FADE_HEIGHT));
        leaf.y = height - leaf.top - leaf.size * GROUND_SINK;
        leaf.opacity = leaf.baseOpacity * fade;
        drawLeaf(context, leaf, null === color ? palette[leaf.colorIndex % palette.length] : color, opacity);
      }
    };
    const resize = (newWidth) => {
      cover.resize(newWidth);
      leaves = leaves.filter((leaf) => leaf.x < newWidth);
    };
    return {
      getHeight: cover.getHeight,
      deposit,
      update,
      melt,
      render,
      isEmpty: cover.isEmpty,
      resize
    };
  };

  // src/leavesFall.js
  var LEAF_AREA = 3e4;
  var MIN_LEAVES_COUNT = 10;
  var MAX_LEAVES_COUNT = 80;
  var LEAF_DENSITY = {
    particleArea: LEAF_AREA,
    minCount: MIN_LEAVES_COUNT,
    maxCount: MAX_LEAVES_COUNT
  };
  var leavesFallKind = {
    id: "leaves",
    defaults: LEAF_DEFAULTS,
    density: LEAF_DENSITY,
    /**
     * Нарисовать все листья: каждый — сплошным силуэтом своего очертания, в повороте и с переворотом;
     * прозрачность умножается на прозрачность слоя.
     *
     * @param {CanvasRenderingContext2D} context
     * @param {import('./leaf.js').Leaf[]} leaves
     * @param {string[]} palette
     * @param {number} [_pixelRatio] Не используется: листья рисуются путями в CSS-пикселях.
     * @param {number} [opacity] Прозрачность слоя (параметр opacity), множитель прозрачности листа.
     */
    renderParticles: (context, leaves, palette, _pixelRatio = 1, opacity = 1) => {
      for (const leaf of leaves) {
        drawLeaf(context, leaf, palette[leaf.colorIndex % palette.length], opacity);
      }
    },
    createParticle: createLeaf,
    moveParticle: moveLeaf,
    /** Листья оседают ковром вдоль нижнего края экрана. */
    createSurface: createLeafCarpet
  };
  var createLeavesFall = (params = {}, options = {}) => {
    return createFall(leavesFallKind, params, options);
  };

  // src/fluff.js
  var TAU = Math.PI * 2;
  var FLUFF_SHAPES = ["tuft", "curl"];
  var DEFAULT_MIN_SIZE3 = 8;
  var DEFAULT_MAX_SIZE3 = 18;
  var DEFAULT_MIN_SPEED3 = 15;
  var DEFAULT_MAX_SPEED3 = 45;
  var DEFAULT_WIND3 = 20;
  var DEFAULT_COLOR2 = "#ffffff";
  var SEED_COLOR = "rgba(110, 85, 60, 0.95)";
  var FLUFF_SPRITE_COUNT = 6;
  var HAIR_COUNT = 60;
  var HAIR_WIDTH_RATIO = 0.014;
  var MIN_HAIR_WIDTH = 0.5;
  var TUFT_SPREAD = 1.4;
  var FLUFF_DEFAULTS = {
    minSize: DEFAULT_MIN_SIZE3,
    maxSize: DEFAULT_MAX_SIZE3,
    minSpeed: DEFAULT_MIN_SPEED3,
    maxSpeed: DEFAULT_MAX_SPEED3,
    wind: DEFAULT_WIND3,
    color: DEFAULT_COLOR2,
    zIndex: DEFAULT_Z_INDEX
  };
  var createRandom = (seed) => {
    let state = Math.abs(Math.floor(seed)) % 2147483647;
    if (0 === state) {
      state = 1;
    }
    return () => {
      state = state * 16807 % 2147483647;
      return (state - 1) / 2147483646;
    };
  };
  var getHairWidth = (brush) => {
    return Math.max(brush.minHairWidth, brush.size * HAIR_WIDTH_RATIO);
  };
  var drawHair = (sink, angle, inner, outer, baseWidth, bendNear, bendFar, originX, originY) => {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const perpX = -sin;
    const perpY = cos;
    const baseX = originX + cos * inner;
    const baseY = originY + sin * inner;
    const tipX = originX + cos * outer;
    const tipY = originY + sin * outer;
    const nearX = baseX + (tipX - baseX) / 4 + perpX * bendNear;
    const nearY = baseY + (tipY - baseY) / 4 + perpY * bendNear;
    const farX = baseX + (tipX - baseX) * 3 / 4 + perpX * bendFar;
    const farY = baseY + (tipY - baseY) * 3 / 4 + perpY * bendFar;
    const jointX = (baseX + tipX) / 2 + perpX * ((bendNear + bendFar) / 2);
    const jointY = (baseY + tipY) / 2 + perpY * ((bendNear + bendFar) / 2);
    const halfWidth = baseWidth / 2;
    const offset = baseWidth;
    sink.beginPath();
    sink.moveTo(baseX + perpX * halfWidth, baseY + perpY * halfWidth);
    sink.quadraticCurveTo(nearX + perpX * offset, nearY + perpY * offset, jointX + perpX * halfWidth, jointY + perpY * halfWidth);
    sink.quadraticCurveTo(farX + perpX * offset, farY + perpY * offset, tipX, tipY);
    sink.quadraticCurveTo(farX - perpX * offset, farY - perpY * offset, jointX - perpX * halfWidth, jointY - perpY * halfWidth);
    sink.quadraticCurveTo(nearX - perpX * offset, nearY - perpY * offset, baseX - perpX * halfWidth, baseY - perpY * halfWidth);
    sink.closePath();
    sink.fill();
  };
  var traceTuftHairs = (sink, brush) => {
    const radius = brush.size / 2;
    const baseY = radius * 0.75;
    for (let index = 0; index < HAIR_COUNT; index++) {
      const offset = brush.random() + brush.random() - 1;
      const length = radius * (0.85 + 0.3 * brush.random()) * (1 - 0.15 * Math.abs(offset));
      const curve = (0 > offset ? -1 : 1) * length * (0.03 + 0.05 * Math.abs(offset)) * (0.5 + brush.random());
      const wave = (brush.random() - 0.5) * length * 0.08;
      drawHair(sink, -Math.PI / 2 + offset * TUFT_SPREAD, radius * 0.06, length, getHairWidth(brush), curve + wave, curve - wave, 0, baseY);
    }
  };
  var traceCurlHairs = (sink, brush) => {
    const radius = brush.size / 2;
    for (let index = 0; index < HAIR_COUNT; index++) {
      const angle = (index + brush.random()) / HAIR_COUNT * TAU;
      const length = radius * (0.65 + 0.35 * brush.random());
      const bend = (0 > brush.random() - 0.5 ? -1 : 1) * length * (0.06 + 0.12 * brush.random());
      drawHair(sink, angle, radius * 0.1, length, getHairWidth(brush), bend, -bend * 0.5, 0, 0);
    }
  };
  var TUFT_TRACER = { traceHairs: traceTuftHairs, hairAlpha: 0.5, core: { x: 0, y: 0.5, radius: 0.4, alpha: 0.6, edgeAlpha: 0.25 }, seed: { x: 0, y: 0.75, radiusX: 0.05, radiusY: 0.11 } };
  var CURL_TRACER = { traceHairs: traceCurlHairs, hairAlpha: 0.4, core: { x: 0, y: 0, radius: 0.32, alpha: 0.85, edgeAlpha: 0.35 }, seed: null };
  var FLUFF_SHAPE_TRACERS = /* @__PURE__ */ new Map([
    ["tuft", TUFT_TRACER],
    ["curl", CURL_TRACER]
  ]);
  var getFluffTracer = (shape) => {
    var _a;
    return (_a = FLUFF_SHAPE_TRACERS.get(shape)) != null ? _a : TUFT_TRACER;
  };
  var fillSoftDisc = (context, core, radius) => {
    const x = core.x * radius;
    const y = core.y * radius;
    const gradient = context.createRadialGradient(x, y, 0, x, y, core.radius * radius);
    gradient.addColorStop(0, `rgba(255, 255, 255, ${core.alpha})`);
    gradient.addColorStop(0.5, `rgba(255, 255, 255, ${core.edgeAlpha})`);
    gradient.addColorStop(1, "rgba(255, 255, 255, 0)");
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(x, y, core.radius * radius, 0, TAU);
    context.fill();
  };
  var drawFluffSprite = (context, color, size, shape, brush) => {
    const radius = size / 2;
    context.translate(radius, radius);
    context.fillStyle = `rgba(255, 255, 255, ${shape.hairAlpha})`;
    shape.traceHairs(context, brush);
    fillSoftDisc(context, shape.core, radius);
    context.globalCompositeOperation = "source-in";
    context.fillStyle = color;
    context.fillRect(-radius, -radius, size, size);
    context.globalCompositeOperation = "source-over";
    if (null !== shape.seed) {
      context.fillStyle = SEED_COLOR;
      context.beginPath();
      context.ellipse(shape.seed.x * radius, shape.seed.y * radius, Math.max(0.4, shape.seed.radiusX * radius), Math.max(0.5, shape.seed.radiusY * radius), 0, 0, TAU);
      context.fill();
    }
  };
  var createSpriteTarget = (size) => {
    if ("undefined" === typeof document) {
      return null;
    }
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d");
    return null === context ? null : { canvas, context };
  };
  var createFluffSprites = (color, size, pixelRatio = 1) => {
    const sprites = [];
    const minHairWidth = MIN_HAIR_WIDTH * pixelRatio;
    for (let index = 0; index < FLUFF_SPRITE_COUNT; index++) {
      const shape = getFluffTracer(FLUFF_SHAPES[index % FLUFF_SHAPES.length]);
      const target = createSpriteTarget(size);
      if (null === target) {
        break;
      }
      drawFluffSprite(target.context, color, size, shape, { size, random: createRandom(1 + Math.floor(index / FLUFF_SHAPES.length)), minHairWidth });
      sprites.push(target.canvas);
    }
    return sprites;
  };
  var formatPathCoordinate2 = (value) => String(Math.round(value * 1e3) / 1e3);
  var toUnitCore = (core) => {
    return { x: core.x / 2, y: core.y / 2, radius: core.radius / 2, alpha: core.alpha, edgeAlpha: core.edgeAlpha };
  };
  var toUnitSeed = (seed) => {
    return { x: seed.x / 2, y: seed.y / 2, radiusX: seed.radiusX / 2, radiusY: seed.radiusY / 2 };
  };
  var getFluffShape = (shape, seed = 1) => {
    const tracer = getFluffTracer(shape);
    const commands = (
      /** @type {string[]} */
      []
    );
    tracer.traceHairs({
      beginPath: () => {
      },
      moveTo: (x, y) => commands.push(`M${formatPathCoordinate2(x)} ${formatPathCoordinate2(y)}`),
      quadraticCurveTo: (cpx, cpy, x, y) => commands.push(`Q${formatPathCoordinate2(cpx)} ${formatPathCoordinate2(cpy)} ${formatPathCoordinate2(x)} ${formatPathCoordinate2(y)}`),
      closePath: () => commands.push("Z"),
      fill: () => {
      }
    }, { size: 1, random: createRandom(seed), minHairWidth: 0 });
    return {
      id: FLUFF_SHAPE_TRACERS.has(shape) ? shape : "tuft",
      path: commands.join(""),
      hairAlpha: tracer.hairAlpha,
      core: toUnitCore(tracer.core),
      seed: null === tracer.seed ? null : toUnitSeed(tracer.seed)
    };
  };

  // src/sprite.js
  var DEFAULT_SWAY_AMPLITUDE = [10, 40];
  var DEFAULT_SWAY_FREQUENCY = [0.5, 1.5];
  var DEFAULT_MIN_OPACITY = 0.4;
  var DEFAULT_ROTATION_SPEED = [0, 0];
  var SPRITE_SIZES = [4, 5, 6, 7, 9, 11, 14, 17, 21, 26, 33, 41, 51, 64, 80, 100, 125, 156, 195, 244, 256];
  var resolveSpriteSize = (target) => {
    const size = SPRITE_SIZES.find((candidate) => candidate >= target);
    return void 0 === size ? SPRITE_SIZES[SPRITE_SIZES.length - 1] : size;
  };
  var createSpriteAtlas = (factory) => {
    const cache = /* @__PURE__ */ new Map();
    let cachedPixelRatio = null;
    const resolve = (color, target, pixelRatio = 1) => {
      var _a;
      if (cachedPixelRatio !== pixelRatio) {
        cache.clear();
        cachedPixelRatio = pixelRatio;
      }
      const size = resolveSpriteSize(target);
      const bySize = (_a = cache.get(color)) != null ? _a : /* @__PURE__ */ new Map();
      const cached = bySize.get(size);
      if (void 0 !== cached) {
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
    return { resolve };
  };
  var createSpriteParticleFactory = ({ defaults, motion }) => {
    var _a, _b, _c, _d;
    const [minSwayAmplitude, maxSwayAmplitude] = (_a = motion.swayAmplitude) != null ? _a : DEFAULT_SWAY_AMPLITUDE;
    const [minSwayFrequency, maxSwayFrequency] = (_b = motion.swayFrequency) != null ? _b : DEFAULT_SWAY_FREQUENCY;
    const [minRotationSpeed, maxRotationSpeed] = (_c = motion.rotationSpeed) != null ? _c : DEFAULT_ROTATION_SPEED;
    const minOpacity = (_d = motion.minOpacity) != null ? _d : DEFAULT_MIN_OPACITY;
    const swayAmplitudeRange = resolveRange(minSwayAmplitude, maxSwayAmplitude);
    const swayFrequencyRange = resolveRange(minSwayFrequency, maxSwayFrequency);
    const rotationSpeedRange = resolveRange(minRotationSpeed, maxRotationSpeed);
    return (width, height, params, isStatic) => {
      var _a2, _b2, _c2, _d2;
      const [minSize, maxSize] = resolveRange((_a2 = params.minSize) != null ? _a2 : defaults.minSize, (_b2 = params.maxSize) != null ? _b2 : defaults.maxSize);
      const [minSpeed, maxSpeed] = resolveRange((_c2 = params.minSpeed) != null ? _c2 : defaults.minSpeed, (_d2 = params.maxSpeed) != null ? _d2 : defaults.maxSpeed);
      const size = getRandom(minSize, maxSize);
      const sizeRatio = 0 === maxSize - minSize ? 1 : (size - minSize) / (maxSize - minSize);
      const palette = resolveColorPalette(params.color, defaults.color);
      const rotationSpeed = rotationSpeedRange[0] + getRandom(0, rotationSpeedRange[1] - rotationSpeedRange[0]);
      return {
        x: getRandom(0, width),
        // Над краем частицы распределены так же равномерно, как по экрану, — плотность сразу выходит на рабочую
        y: isStatic ? getRandom(0, height) : getRandom(-height, -(size / 2)),
        radius: size / 2,
        speed: getRandom(minSpeed, maxSpeed),
        // Мелкая частица «дальше» — прозрачнее, крупная непрозрачна
        opacity: minOpacity + (1 - minOpacity) * sizeRatio,
        swayAmplitude: getRandom(...swayAmplitudeRange),
        swayFrequency: getRandom(...swayFrequencyRange),
        swayPhase: getRandom(0, 2 * Math.PI),
        // Картинка рождается в случайном повороте и крутится в обе стороны с равной вероятностью
        rotation: getRandom(0, 2 * Math.PI),
        rotationSpeed: 0 === rotationSpeed || 0.5 > Math.random() ? rotationSpeed : -rotationSpeed,
        colorIndex: pickColorIndex(palette),
        spritePick: Math.random()
      };
    };
  };
  var moveSpriteParticle = (particle, deltaSeconds, wind, width, height, isSpawning = true, surface = null) => {
    particle.rotation = particle.rotation + particle.rotationSpeed * deltaSeconds;
    return moveFallingParticle(particle, deltaSeconds, wind, width, height, isSpawning, surface);
  };
  var renderSprites = (context, particles, palette, atlas, pixelRatio = 1, opacity = 1) => {
    for (const particle of particles) {
      const size = particle.radius * 2;
      const sprites = atlas.resolve(palette[particle.colorIndex % palette.length], size * pixelRatio, pixelRatio);
      if (0 === sprites.length) {
        continue;
      }
      const index = Math.max(0, Math.min(sprites.length - 1, Math.floor(particle.spritePick * sprites.length)));
      context.globalAlpha = particle.opacity * opacity;
      context.save();
      context.translate(particle.x, particle.y);
      context.rotate(particle.rotation);
      context.drawImage(sprites[index], -size / 2, -size / 2, size, size);
      context.restore();
    }
  };
  var createSpriteSurface = (width, settleParams) => {
    const surface = createSnowSurface(width, settleParams);
    return {
      ...surface,
      deposit: (x, particle) => surface.deposit(x, particle.radius),
      render: (context, layerWidth, layerHeight, palette) => surface.render(context, layerWidth, layerHeight, palette[0])
    };
  };
  var DEFAULT_CARPET_MAX_HEIGHT = 24;
  var DEFAULT_CARPET_MELT_RATE = 0.04;
  var CARPET_DEPOSIT_SIZE = 1.4;
  var CARPET_FADE_HEIGHT = 2;
  var CARPET_GROUND_SINK = 0.25;
  var CARPET_MAX_TILT = 0.5;
  var MAX_SETTLED_SPRITES = 600;
  var resolveCarpetParams2 = (params) => {
    var _a, _b;
    return {
      maxHeight: (_a = params.maxHeight) != null ? _a : DEFAULT_CARPET_MAX_HEIGHT,
      meltRate: (_b = params.meltRate) != null ? _b : DEFAULT_CARPET_MELT_RATE
    };
  };
  var createSpriteCarpet = (width, params, atlas) => {
    const cover = createSnowSurface(width, resolveCarpetParams2(params));
    let opacity = resolveOpacity(params.opacity);
    let settled = [];
    const deposit = (x, particle) => {
      cover.deposit(x, CARPET_DEPOSIT_SIZE);
      settled.push({
        x,
        y: 0,
        top: cover.getHeight(x),
        size: particle.radius * 2,
        // Лежит набок, ворсом в любую из сторон, с небольшим наклоном — как лежащий лист
        rotation: (0.5 > Math.random() ? 1 : -1) * (Math.PI / 2 + getRandom(-CARPET_MAX_TILT, CARPET_MAX_TILT)),
        colorIndex: particle.colorIndex,
        spritePick: particle.spritePick,
        baseOpacity: particle.opacity,
        opacity: particle.opacity
      });
      if (MAX_SETTLED_SPRITES < settled.length) {
        settled = settled.slice(settled.length - MAX_SETTLED_SPRITES);
      }
    };
    const update = (newParams) => {
      cover.update(resolveCarpetParams2(newParams));
      opacity = resolveOpacity(newParams.opacity);
    };
    const melt = (deltaSeconds, isFinishing) => {
      cover.melt(deltaSeconds, isFinishing);
      if (cover.isEmpty()) {
        settled = [];
        return;
      }
      if (settled.some((sprite) => cover.getHeight(sprite.x) <= sprite.top - CARPET_FADE_HEIGHT)) {
        settled = settled.filter((sprite) => cover.getHeight(sprite.x) > sprite.top - CARPET_FADE_HEIGHT);
      }
    };
    const render = (context, layerWidth, layerHeight, palette, pixelRatio = 1) => {
      for (const sprite of settled) {
        if (sprite.x >= layerWidth) {
          continue;
        }
        const coverHeight = cover.getHeight(sprite.x);
        const fade = Math.min(1, Math.max(0, (coverHeight - (sprite.top - CARPET_FADE_HEIGHT)) / CARPET_FADE_HEIGHT));
        const sprites = atlas.resolve(palette[sprite.colorIndex % palette.length], sprite.size * pixelRatio, pixelRatio);
        if (0 === sprites.length) {
          continue;
        }
        const index = Math.max(0, Math.min(sprites.length - 1, Math.floor(sprite.spritePick * sprites.length)));
        sprite.y = layerHeight - sprite.top - sprite.size * CARPET_GROUND_SINK;
        sprite.opacity = sprite.baseOpacity * fade;
        context.globalAlpha = sprite.opacity * opacity;
        context.save();
        context.translate(sprite.x, sprite.y);
        context.rotate(sprite.rotation);
        context.drawImage(sprites[index], -sprite.size / 2, -sprite.size / 2, sprite.size, sprite.size);
        context.restore();
      }
      context.globalAlpha = 1;
    };
    const resize = (newWidth) => {
      cover.resize(newWidth);
      settled = settled.filter((sprite) => sprite.x < newWidth);
    };
    return {
      getHeight: cover.getHeight,
      deposit,
      update,
      melt,
      render,
      isEmpty: cover.isEmpty,
      resize
    };
  };
  var createSpriteFallKind = ({ id, defaults, density, sprites, motion = {}, surface = "carpet" }) => {
    const atlas = createSpriteAtlas(sprites);
    return {
      id,
      defaults,
      density,
      createParticle: createSpriteParticleFactory({ defaults, motion }),
      moveParticle: moveSpriteParticle,
      /** Нарисовать все частицы их спрайтами — в повороте и со своей прозрачностью, спрайты под плотность пикселей слоя. */
      renderParticles: (context, particles, palette, pixelRatio = 1, opacity = 1) => renderSprites(context, particles, palette, atlas, pixelRatio, opacity),
      /** На что частицы оседают при settle: ковёр из картинок (по умолчанию), снежные «барханы» либо ничего. */
      createSurface: "carpet" === surface ? (width, settleParams) => createSpriteCarpet(width, settleParams, atlas) : "drifts" === surface ? createSpriteSurface : void 0
    };
  };

  // src/fluffFall.js
  var FLUFF_AREA = 2e4;
  var MIN_FLUFF_COUNT = 20;
  var MAX_FLUFF_COUNT = 140;
  var FLUFF_DENSITY = {
    particleArea: FLUFF_AREA,
    minCount: MIN_FLUFF_COUNT,
    maxCount: MAX_FLUFF_COUNT
  };
  var FLUFF_MOTION = {
    swayAmplitude: [6, 22],
    swayFrequency: [0.6, 1.6],
    rotationSpeed: [0, 1.2],
    minOpacity: 0.6
  };
  var fluffFallKind = createSpriteFallKind({
    id: "fluff",
    defaults: FLUFF_DEFAULTS,
    density: FLUFF_DENSITY,
    sprites: createFluffSprites,
    motion: FLUFF_MOTION,
    // Оседает ковром из пушинок, как листья; снежные «барханы» первыми цветом палитры читались бы как снег
    surface: "carpet"
  });
  var createFluffFall = (params = {}, options = {}) => {
    return createFall(fluffFallKind, params, options);
  };

  // src/createTimedFall.js
  var DEFAULT_DURATION_SECONDS = 10;
  var createTimedFall = (source, options = {}) => {
    let finishTimerId = null;
    const cancel = () => {
      if (null === finishTimerId) {
        return;
      }
      clearTimeout(finishTimerId);
      finishTimerId = null;
    };
    const start = (durationSeconds = ((_a) => (_a = options.durationSeconds) != null ? _a : DEFAULT_DURATION_SECONDS)()) => {
      cancel();
      source.start();
      if (false === hasDocument()) {
        return;
      }
      finishTimerId = setTimeout(() => {
        var _a2;
        finishTimerId = null;
        source.finish();
        (_a2 = options.onFinish) == null ? void 0 : _a2.call(options);
      }, durationSeconds * 1e3);
    };
    const isRunning = () => {
      return null !== finishTimerId;
    };
    return {
      start,
      cancel,
      isRunning
    };
  };
  return __toCommonJS(index_exports);
})();
