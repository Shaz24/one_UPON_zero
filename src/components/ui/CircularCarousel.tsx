import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import './CircularCarousel.css';

export interface CircularCarouselItem {
  id?: string;
  src: string;
  alt?: string;
  title?: string;
  subtitle?: string;
}

export type CarouselPreset = 'cylinder' | 'orbit' | 'wheel' | 'panorama';
export type CarouselIntro = 'assemble' | 'rise' | 'spin' | 'none';
export type CarouselAutoplay = 'drift' | 'step' | 'off';

export interface CircularCarouselProps {
  items: CircularCarouselItem[];
  preset?: CarouselPreset;
  intro?: CarouselIntro;
  cardWidth?: number;
  aspectRatio?: number;
  gap?: number;
  curve?: number;
  tilt?: number;
  perspective?: number;
  autoplay?: CarouselAutoplay;
  speed?: number;
  interval?: number;
  direction?: 'left' | 'right';
  draggable?: boolean;
  momentum?: number;
  snap?: boolean;
  pauseOnHover?: boolean;
  focusOnClick?: boolean;
  parallax?: number;
  stretch?: number;
  depthFade?: number;
  fadeColor?: string;
  innerShade?: number;
  cornerRadius?: number;
  captions?: boolean;
  zoom?: number;
  onChange?: (index: number) => void;
  onItemClick?: (item: CircularCarouselItem, index: number) => void;
  className?: string;
  style?: React.CSSProperties;
}

interface PresetConfig {
  axis: 'x' | 'y';
  tilt: number;
  perspective: number;
  curve: number;
  spread: number;
  inward: boolean;
  billboard: boolean;
  backfaces: boolean;
  window: number;
}

const PRESET_MAP: Record<CarouselPreset, PresetConfig> = {
  cylinder: { axis: 'y', tilt: -5, perspective: 2500, curve: 1, spread: 1, inward: false, billboard: false, backfaces: true, window: 0 },
  orbit: { axis: 'y', tilt: -16, perspective: 1500, curve: 0, spread: 1.45, inward: false, billboard: true, backfaces: false, window: 0 },
  wheel: { axis: 'x', tilt: 0, perspective: 1800, curve: 0, spread: 1, inward: false, billboard: false, backfaces: true, window: 1.7 },
  panorama: { axis: 'y', tilt: 0, perspective: 0, curve: 1, spread: 1, inward: true, billboard: false, backfaces: false, window: 0 },
};

const INTRO_DURATIONS: Record<CarouselIntro, number> = {
  assemble: 1500,
  rise: 1400,
  spin: 1800,
  none: 0,
};

const SLICE_COUNT_DESKTOP = 5;
const SLICE_COUNT_MOBILE = 1;
const SLICE_OVERLAP = 2.5;
const DRAG_MIN_PX = 5;
const SPRING_K = 118;
const SNAP_VELOCITY = 9;
const CAPTION_RESERVED_H = 76;
const CROSSFADE_MS = 700;
const CROSSFADE_SPREAD_MS = 420;
const DEG_TO_RAD = Math.PI / 180;

const clampNum = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const wrapDeg = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;
const easeQuart = (t: number) => 1 - Math.pow(1 - t, 4);
const easeQuint = (t: number) => 1 - Math.pow(1 - t, 5);

function rotPointX(p: [number, number, number], deg: number): [number, number, number] {
  const rad = deg * DEG_TO_RAD;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c];
}

function rotPointY(p: [number, number, number], deg: number): [number, number, number] {
  const rad = deg * DEG_TO_RAD;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
}

function DigitCounter({ value }: { value: number }) {
  return (
    <span className="circular-carousel__digits">
      {String(value)
        .padStart(2, '0')
        .split('')
        .map((digit, i) => (
          <span key={i} className="circular-carousel__digit">
            <span
              className="circular-carousel__reel"
              style={{ transform: `translateY(${-Number(digit) * 10}%)` }}
            >
              {'0123456789'.split('').map((n) => (
                <span key={n}>{n}</span>
              ))}
            </span>
          </span>
        ))}
    </span>
  );
}

function useReducedMotionPref(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return undefined;
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);
  return reduced;
}

function useCompactDevice(): boolean {
  const [compact, setCompact] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 767px), (pointer: coarse)').matches
      : false
  );
  useEffect(() => {
    const mq = window.matchMedia?.('(max-width: 767px), (pointer: coarse)');
    if (!mq) return undefined;
    const sync = () => setCompact(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);
  return compact;
}

export const CircularCarousel = React.memo(function CircularCarousel({
  items,
  preset = 'cylinder',
  intro = 'rise',
  cardWidth = 270,
  aspectRatio = 1,
  gap = 25,
  curve,
  tilt,
  perspective,
  autoplay = 'drift',
  speed = 14,
  interval = 3,
  direction = 'left',
  draggable = true,
  momentum = 0.66,
  snap = true,
  pauseOnHover = true,
  focusOnClick = true,
  parallax = 0.3,
  stretch = 0.5,
  depthFade = 0.55,
  fadeColor = '#060507',
  innerShade = 0.6,
  cornerRadius = 14,
  captions = true,
  zoom = 1,
  onChange,
  onItemClick,
  className = '',
  style,
}: CircularCarouselProps) {
  const safeIncoming = useMemo(() => (items.length > 0 ? items : []), [items]);
  const [renderList, setRenderList] = useState<CircularCarouselItem[]>(safeIncoming);
  const [leavingState, setLeavingState] = useState<{
    id: number;
    items: CircularCarouselItem[];
    delays: number[];
  } | null>(null);

  const count = Math.max(renderList.length, 1);
  const shape: CarouselPreset = preset in PRESET_MAP ? preset : 'cylinder';
  const cfg = PRESET_MAP[shape];
  const axis = cfg.axis;
  const tiltDeg = tilt ?? cfg.tilt;
  const reducedMotion = useReducedMotionPref();
  const isCompact = useCompactDevice();
  const curveAmt = cfg.billboard || isCompact ? 0 : clampNum(curve ?? cfg.curve, 0, 1);
  const showBackfaces = cfg.backfaces && !isCompact;

  const cardW = Math.max(40, cardWidth);
  const cardH = cardW / clampNum(aspectRatio, 0.2, 5);
  const spanAlong = axis === 'x' ? cardH : cardW;
  const stepDeg = 360 / count;

  const ringRadius = useMemo(() => {
    const n = Math.max(count, 3);
    const pitch = (spanAlong + gap) * cfg.spread;
    const chord = pitch / (2 * Math.sin(Math.PI / n));
    const arc = (n * pitch) / (2 * Math.PI);
    return Math.max(chord + (arc - chord) * curveAmt, spanAlong * 0.6);
  }, [count, spanAlong, gap, curveAmt, cfg.spread]);

  const tileSlices = useMemo(() => {
    const targetSlices = isCompact ? SLICE_COUNT_MOBILE : SLICE_COUNT_DESKTOP;
    const total = curveAmt > 0.001 ? targetSlices : 1;
    const sliceLen = spanAlong / total;
    const bendR = curveAmt > 0.001 ? ringRadius / curveAmt : 0;
    return Array.from({ length: total }, (_, idx) => {
      const start = idx * sliceLen - (idx > 0 ? SLICE_OVERLAP / 2 : 0);
      const end = (idx + 1) * sliceLen + (idx < total - 1 ? SLICE_OVERLAP / 2 : 0);
      const mid = (start + end) / 2 - spanAlong / 2;
      const alpha = bendR ? mid / bendR : 0;
      const shift = bendR ? bendR * Math.sin(alpha) : mid;
      const sink = bendR ? bendR * (1 - Math.cos(alpha)) : 0;
      const depth = cfg.inward ? sink : -sink;
      const turnDeg = ((cfg.inward ? -alpha : alpha) * 180) / Math.PI;
      const transform =
        axis === 'x'
          ? `translate3d(0px, ${shift}px, ${depth}px) rotateX(${-turnDeg}deg)`
          : `translate3d(${shift}px, 0px, ${depth}px) rotateY(${turnDeg}deg)`;
      return { idx, total, start, end, size: end - start, transform };
    });
  }, [spanAlong, axis, curveAmt, cfg.inward, ringRadius, isCompact]);

  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const shadeRefs = useRef<Array<Array<HTMLDivElement | null>>>([]);
  const lastFadeRef = useRef<number[]>([]);
  const wakeRef = useRef<() => void>(() => {});
  const measureRef = useRef<() => void>(() => {});
  const activeIdxRef = useRef(0);
  const [activeIdx, setActiveIdx] = useState(0);
  const [isReady, setIsReady] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const readyRef = useRef(false);
  readyRef.current = isReady;

  const animRef = useRef({
    angle: 0,
    velocity: 0,
    target: null as number | null,
    dir: -1,
    press: null as null | {
      id: number;
      x: number;
      y: number;
      angle: number;
      moved: boolean;
      origin: number;
      samples: Array<{ time: number; angle: number }>;
    },
    drag: false,
    hover: false,
    pointer: { inside: false, x: 0, y: 0 },
    yaw: 0,
    pitch: 0,
    introState: null as null | { type: CarouselIntro; start: number },
    introDone: false,
    holdUntil: 0,
    stepAt: 0,
    suppressClick: false,
    wheelTimer: 0 as ReturnType<typeof setTimeout> | number,
    fit: 1,
    shift: 0,
    drop: 0,
    lastTs: 0,
  });

  const liveSettings = {
    count,
    stepDeg,
    radius: ringRadius,
    cfg,
    showBackfaces,
    axis,
    tilt: tiltDeg,
    perspective: cfg.inward ? ringRadius : (perspective ?? cfg.perspective),
    cardW,
    cardH,
    intro: (reducedMotion ? 'none' : intro in INTRO_DURATIONS ? intro : 'rise') as CarouselIntro,
    autoplay: (reducedMotion ? 'off' : autoplay) as CarouselAutoplay,
    speed,
    interval: Math.max(0.5, interval),
    draggable,
    momentum: clampNum(momentum, 0, 1),
    snap,
    pauseOnHover,
    parallax: reducedMotion ? 0 : clampNum(parallax, 0, 1),
    stretch: reducedMotion ? 0 : clampNum(stretch, 0, 1),
    depthFade: clampNum(depthFade, 0, 1),
    captions,
    zoom: clampNum(zoom, 0.5, 3),
    reducedMotion,
  };
  const settingsRef = useRef(liveSettings);
  settingsRef.current = liveSettings;

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const dragSign = cfg.inward ? -1 : 1;
  const dirSign = (direction === 'right' ? 1 : -1) * dragSign;

  useEffect(() => {
    animRef.current.dir = dirSign;
    wakeRef.current();
  }, [dirSign]);

  const incomingRef = useRef(safeIncoming);
  incomingRef.current = safeIncoming;
  const listRef = useRef(renderList);
  listRef.current = renderList;
  const sourcesKey = safeIncoming.map((it) => `${it.id ?? ''}:${it.src}`).join('|');

  useEffect(() => {
    let cancelled = false;
    const next = incomingRef.current;
    const smoothSwap = readyRef.current && next.length === listRef.current.length && next.length > 0;
    if (!smoothSwap) {
      setIsReady(false);
      setLeavingState(null);
      setRenderList(next);
    }

    const preload = (src: string) =>
      new Promise<void>((resolve) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => (img.decode ? img.decode().then(() => resolve(), () => resolve()) : resolve());
        img.onerror = () => resolve();
        img.src = src;
      });

    const timeout = new Promise<void>((resolve) => window.setTimeout(resolve, 1800));
    Promise.race([Promise.all(next.slice(0, 16).map((i) => preload(i.src))), timeout]).then(() => {
      if (cancelled) return;
      const st = animRef.current;
      if (smoothSwap) {
        const prev = listRef.current;
        const s = settingsRef.current;
        if (!s.reducedMotion && prev !== next) {
          setLeavingState((cur) => ({
            id: (cur?.id ?? 0) + 1,
            items: prev,
            delays: prev.map((_, idx) => (Math.abs(wrapDeg(idx * s.stepDeg + st.angle)) / 180) * CROSSFADE_SPREAD_MS),
          }));
        }
        setRenderList(next);
        wakeRef.current();
        return;
      }
      st.introDone = false;
      st.introState = null;
      setIsReady(true);
      wakeRef.current();
    });

    return () => {
      cancelled = true;
    };
  }, [sourcesKey]);

  useEffect(() => {
    if (!leavingState) return undefined;
    const t = window.setTimeout(() => setLeavingState(null), CROSSFADE_MS + CROSSFADE_SPREAD_MS + 80);
    return () => window.clearTimeout(t);
  }, [leavingState]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const stage = stageRef.current;
    const camera = cameraRef.current;
    const ring = ringRef.current;
    if (!root || !stage || !camera || !ring) return undefined;

    const st = animRef.current;
    let raf = 0;
    let visible = true;

    const nearestSnap = (angle: number) => Math.round(angle / settingsRef.current.stepDeg) * settingsRef.current.stepDeg;

    const measure = () => {
      const s = settingsRef.current;
      const rect = root.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const captionSpace = s.captions ? CAPTION_RESERVED_H : 0;
      const availW = rect.width * 0.94;
      const availH = Math.max(120, (rect.height - captionSpace) * 0.92);
      const P = s.perspective;

      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;

      if (s.cfg.inward) {
        minX = -availW / 2;
        maxX = availW / 2;
        minY = -s.cardH / 2;
        maxY = s.cardH / 2;
      } else {
        const corners: Array<[number, number]> = [
          [-s.cardW / 2, -s.cardH / 2],
          [s.cardW / 2, -s.cardH / 2],
          [-s.cardW / 2, s.cardH / 2],
          [s.cardW / 2, s.cardH / 2],
        ];
        const limit = s.cfg.window ? s.cfg.window * s.stepDeg : 180;
        for (let a = -limit; a <= limit; a += Math.max(limit / 24, 5)) {
          for (const [cx, cy] of corners) {
            let p: [number, number, number];
            if (s.axis === 'x') {
              p = rotPointY(rotPointX([cx, cy, s.radius], -a), s.tilt);
            } else if (s.cfg.billboard) {
              const c = rotPointY([0, 0, s.radius], a);
              p = rotPointX([c[0] + cx, cy, c[2]], s.tilt);
            } else {
              p = rotPointX(rotPointY([cx, cy, s.radius], a), s.tilt);
            }
            p = [p[0], p[1], p[2] - s.radius];
            if (p[2] >= P * 0.95) continue;
            const k = P / (P - p[2]);
            minX = Math.min(minX, p[0] * k);
            maxX = Math.max(maxX, p[0] * k);
            minY = Math.min(minY, p[1] * k);
            maxY = Math.max(maxY, p[1] * k);
          }
        }
      }

      const spanX = Math.max(maxX - minX, 1);
      const spanY = Math.max(maxY - minY, 1);
      const horizFactor = s.axis === 'y' && !s.cfg.inward ? s.zoom : 1;
      const frontCardTargetFit =
        s.axis === 'y' && !s.cfg.inward && s.zoom > 1
          ? Math.min(1.25, (availW * 0.64) / s.cardW)
          : 0;
      const desiredHorizFit = Math.max((availW / spanX) * horizFactor, frontCardTargetFit);
      const fit = Math.min(1.35, desiredHorizFit, availH / spanY);
      st.fit = fit;
      st.shift = -((minY + maxY) / 2) * fit - captionSpace / 2;
      st.drop = s.axis === 'x' ? (rect.width / fit) * 0.55 + s.cardW : (rect.height / fit) * 0.55 + s.cardH;
      stage.style.perspective = `${P}px`;
      stage.style.transform = `translate3d(0, ${st.shift}px, 0) scale(${fit})`;
    };
    measureRef.current = measure;

    const introOffset = (elapsed: number, baseDeg: number) => {
      if (!st.introState) return { radiusScale: 1, lift: 0 };
      const kind = st.introState.type;
      const dist = Math.abs(wrapDeg(baseDeg + st.angle));
      if (kind === 'assemble') {
        const delay = (dist / 180) * 420;
        const p = easeQuart(clampNum((elapsed - delay) / 1080, 0, 1));
        return { radiusScale: 1 + 0.6 * (1 - p), lift: 0 };
      }
      if (kind === 'rise') {
        const delay = (dist / 180) * 480;
        const p = easeQuint(clampNum((elapsed - delay) / 900, 0, 1));
        return { radiusScale: 1, lift: (1 - p) * st.drop };
      }
      if (kind === 'spin') {
        const p = easeQuart(clampNum(elapsed / INTRO_DURATIONS.spin, 0, 1));
        return { radiusScale: 1 + 0.28 * (1 - p), lift: 0 };
      }
      return { radiusScale: 1, lift: 0 };
    };

    const advance = (s: typeof liveSettings, dt: number, now: number) => {
      if (!st.introDone && readyRef.current) {
        if (!st.introState) {
          if (s.intro === 'none') st.introDone = true;
          else st.introState = { type: s.intro, start: now };
        }
        if (st.introState && now - st.introState.start >= INTRO_DURATIONS[st.introState.type]) {
          st.introState = null;
          st.introDone = true;
        }
      }

      const isPaused = (s.pauseOnHover && st.hover) || st.drag || now < st.holdUntil;
      const cruiseVel = s.autoplay === 'drift' && !isPaused && !st.introState ? s.speed * st.dir : 0;
      let activeAnim = Boolean(st.introState) || st.drag;

      if (st.drag || st.introState) {
        st.velocity = st.drag ? st.velocity : 0;
      } else if (st.target !== null) {
        let rem = dt;
        const damping = 2 * Math.sqrt(SPRING_K);
        while (rem > 0) {
          const stepDt = Math.min(rem, 1 / 240);
          const accel = SPRING_K * (st.target - st.angle) - damping * st.velocity;
          st.velocity += accel * stepDt;
          st.angle += st.velocity * stepDt;
          rem -= stepDt;
        }
        if (Math.abs(st.target - st.angle) < 0.004 && Math.abs(st.velocity) < 0.03) {
          st.angle = st.target;
          st.velocity = 0;
          st.target = null;
        }
        activeAnim = true;
      } else {
        const tau = 0.18 + s.momentum * 1.5;
        st.velocity += (cruiseVel - st.velocity) * (1 - Math.exp(-dt / tau));
        st.angle += st.velocity * dt;
        if (cruiseVel === 0 && s.snap && Math.abs(st.velocity) < SNAP_VELOCITY) {
          st.target = nearestSnap(st.angle);
        }
        activeAnim = activeAnim || cruiseVel !== 0 || Math.abs(st.velocity) > 0.01 || st.target !== null;
      }

      if (s.autoplay === 'step' && !isPaused && !st.introState && st.introDone) {
        if (!st.stepAt) st.stepAt = now + s.interval * 1000;
        if (now >= st.stepAt) {
          st.target = (st.target ?? nearestSnap(st.angle)) + s.stepDeg * st.dir;
          st.stepAt = now + s.interval * 1000;
        }
        activeAnim = true;
      } else {
        st.stepAt = 0;
      }

      if (now < st.holdUntil) activeAnim = true;

      const aimEase = 1 - Math.exp(-dt / 0.35);
      const aimYaw = st.pointer.inside ? st.pointer.x * s.parallax * 9 : 0;
      const aimPitch = st.pointer.inside ? -st.pointer.y * s.parallax * 6 : 0;
      st.yaw += (aimYaw - st.yaw) * aimEase;
      st.pitch += (aimPitch - st.pitch) * aimEase;
      if (Math.abs(aimYaw - st.yaw) > 0.01 || Math.abs(aimPitch - st.pitch) > 0.01) activeAnim = true;

      return activeAnim;
    };

    const renderFrame = (s: typeof liveSettings, now: number) => {
      const elapsed = st.introState ? now - st.introState.start : 0;
      const swell = 1 + s.stretch * 0.12 * Math.min(1, Math.abs(st.velocity) / 420);
      let spinOffset = 0;
      if (st.introState?.type === 'spin') {
        spinOffset = -300 * st.dir * (1 - easeQuart(clampNum(elapsed / INTRO_DURATIONS.spin, 0, 1)));
      } else if (st.introState?.type === 'assemble') {
        spinOffset = -32 * st.dir * (1 - easeQuart(clampNum(elapsed / INTRO_DURATIONS.assemble, 0, 1)));
      }
      const angle = st.angle + spinOffset;
      const R = s.radius * swell;

      if (s.axis === 'x') {
        camera.style.transform = `translate3d(0, 0, ${-R}px) rotateY(${s.tilt + st.yaw}deg) rotateX(${st.pitch}deg)`;
        ring.style.transform = `rotateX(${-angle}deg)`;
      } else if (s.cfg.inward) {
        camera.style.transform = `translate3d(0, 0, ${s.perspective - 1}px) rotateX(${s.tilt + st.pitch}deg) rotateY(${st.yaw}deg)`;
        ring.style.transform = `rotateY(${angle}deg)`;
      } else {
        camera.style.transform = `translate3d(0, 0, ${-R}px) rotateX(${s.tilt + st.pitch}deg) rotateY(${st.yaw}deg)`;
        ring.style.transform = `rotateY(${angle}deg)`;
      }

      for (let i = 0; i < s.count; i++) {
        const card = cardRefs.current[i];
        if (!card) continue;
        const base = i * s.stepDeg;
        const mod = introOffset(elapsed, base);
        const r = R * mod.radiusScale;
        let cardTransform: string;
        if (s.axis === 'x') {
          cardTransform = `rotateX(${-base}deg) translateZ(${r}px)`;
        } else if (s.cfg.inward) {
          cardTransform = `rotateY(${base}deg) translateZ(${-r}px)`;
        } else {
          cardTransform = `rotateY(${base}deg) translateZ(${r}px)`;
          if (s.cfg.billboard) cardTransform += ` rotateY(${-(base + angle)}deg)`;
        }
        if (mod.lift) cardTransform += s.axis === 'x' ? ` translateX(${mod.lift}px)` : ` translateY(${mod.lift}px)`;
        card.style.transform = cardTransform;

        const worldDeg = wrapDeg(base + angle);
        const facing = Math.cos(worldDeg * DEG_TO_RAD);

        if (s.cfg.inward) {
          card.style.visibility = Math.abs(worldDeg) > 86 ? 'hidden' : '';
        } else if (!s.showBackfaces && s.count > 4) {
          // Cull cards facing away on mobile/backface-free presets to cut GPU overdraw
          card.style.visibility = facing < -0.22 ? 'hidden' : '';
        } else if (card.style.visibility) {
          card.style.visibility = '';
        }

        const fade = Number((s.depthFade * Math.pow((1 - facing) / 2, 1.25)).toFixed(2));
        if (Math.abs(fade - (lastFadeRef.current[i] ?? -1)) >= 0.02) {
          lastFadeRef.current[i] = fade;
          const shades = shadeRefs.current[i];
          if (shades) {
            const fadeStr = String(fade);
            for (let k = 0; k < shades.length; k++) {
              const sh = shades[k];
              if (sh) sh.style.opacity = fadeStr;
            }
          }
        }
      }

      const idx = ((Math.round(-st.angle / s.stepDeg) % s.count) + s.count) % s.count || 0;
      if (idx !== activeIdxRef.current) {
        activeIdxRef.current = idx;
        setActiveIdx(idx);
        onChangeRef.current?.(idx);
      }
    };

    const tick = (now: number) => {
      raf = 0;
      const s = settingsRef.current;
      const dt = st.lastTs ? Math.min((now - st.lastTs) / 1000, 0.05) : 1 / 60;
      st.lastTs = now;
      const busy = advance(s, dt, now);
      renderFrame(s, now);
      if (busy && visible && !document.hidden) raf = requestAnimationFrame(tick);
      else st.lastTs = 0;
    };

    const wake = () => {
      if (!raf && visible && !document.hidden) raf = requestAnimationFrame(tick);
    };
    wakeRef.current = wake;

    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
        st.lastTs = 0;
      } else {
        wake();
      }
    };

    const ro = new ResizeObserver(() => {
      measure();
      wake();
    });
    ro.observe(root);

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) wake();
      else {
        cancelAnimationFrame(raf);
        raf = 0;
        st.lastTs = 0;
      }
    });
    io.observe(root);

    const onWheel = (event: WheelEvent) => {
      const s = settingsRef.current;
      if (!s.draggable) return;
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : 0;
      if (!delta) return;
      event.preventDefault();
      const perPx = 180 / (Math.PI * s.radius * st.fit);
      st.target = null;
      st.angle -= delta * perPx * (s.cfg.inward ? -1 : 1);
      st.velocity = -delta * perPx * (s.cfg.inward ? -1 : 1) * 30;
      st.holdUntil = performance.now() + 1600;
      window.clearTimeout(st.wheelTimer);
      st.wheelTimer = window.setTimeout(() => {
        if (settingsRef.current.snap) st.target = nearestSnap(st.angle + st.velocity * 0.12);
        wake();
      }, 140);
      wake();
    };

    root.addEventListener('wheel', onWheel, { passive: false });
    document.addEventListener('visibilitychange', onVisibility);

    measure();
    renderFrame(settingsRef.current, performance.now());
    wake();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.clearTimeout(st.wheelTimer);
      root.removeEventListener('wheel', onWheel);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useLayoutEffect(() => {
    measureRef.current();
    wakeRef.current();
  }, [ringRadius, cardW, cardH, tiltDeg, perspective, preset, captions, count]);

  useEffect(() => {
    wakeRef.current();
  });

  const focusIndex = useCallback((idx: number) => {
    const st = animRef.current;
    const s = settingsRef.current;
    let target = -idx * s.stepDeg;
    target += 360 * Math.round((st.angle - target) / 360);
    st.target = target;
    st.holdUntil = performance.now() + 2800;
    wakeRef.current();
  }, []);

  const stepBy = useCallback((delta: number) => {
    const st = animRef.current;
    const s = settingsRef.current;
    const base = st.target ?? Math.round(st.angle / s.stepDeg) * s.stepDeg;
    st.target = base - delta * s.stepDeg * (s.cfg.inward ? -1 : 1);
    st.holdUntil = performance.now() + 2800;
    wakeRef.current();
  }, []);

  const updatePointer = (event: React.PointerEvent<HTMLDivElement>) => {
    const root = rootRef.current;
    if (!root) return;
    const rect = root.getBoundingClientRect();
    const pointer = animRef.current.pointer;
    pointer.x = clampNum(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
    pointer.y = clampNum(((event.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const st = animRef.current;
    st.suppressClick = false;
    if (!draggable || event.button !== 0) return;
    st.press = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      angle: st.angle,
      moved: false,
      origin: 0,
      samples: [{ time: performance.now(), angle: st.angle }],
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const st = animRef.current;
    if (event.pointerType === 'mouse') {
      st.pointer.inside = true;
      updatePointer(event);
    }
    const press = st.press;
    if (!press || press.id !== event.pointerId) {
      wakeRef.current();
      return;
    }
    const s = settingsRef.current;
    const delta = s.axis === 'x' ? event.clientY - press.y : event.clientX - press.x;
    const cross = s.axis === 'x' ? event.clientX - press.x : event.clientY - press.y;
    if (!press.moved) {
      if (Math.abs(delta) < DRAG_MIN_PX) return;
      if (Math.abs(cross) > Math.abs(delta) * 1.2 && event.pointerType !== 'mouse') {
        st.press = null;
        return;
      }
      press.moved = true;
      press.origin = delta;
      st.drag = true;
      st.target = null;
      st.velocity = 0;
      setIsDragging(true);
      try {
        rootRef.current?.setPointerCapture(event.pointerId);
      } catch {
        // Ignore capture errors on synthetic events
      }
    }
    const perPx = 180 / (Math.PI * s.radius * st.fit);
    st.angle = press.angle + (delta - press.origin) * perPx * (s.cfg.inward ? -1 : 1);
    const now = performance.now();
    press.samples.push({ time: now, angle: st.angle });
    while (press.samples.length > 2 && now - press.samples[0].time > 110) press.samples.shift();
    wakeRef.current();
  };

  const handlePointerRelease = (event: React.PointerEvent<HTMLDivElement>) => {
    const st = animRef.current;
    const press = st.press;
    if (!press || press.id !== event.pointerId) return;
    st.press = null;
    if (!press.moved) return;
    st.drag = false;
    setIsDragging(false);
    st.suppressClick = true;

    const s = settingsRef.current;
    const first = press.samples[0];
    const last = press.samples[press.samples.length - 1];
    const span = (last.time - first.time) / 1000;
    const velocity = span > 0.008 ? clampNum((last.angle - first.angle) / span, -1400, 1400) : 0;
    st.velocity = velocity;
    if (Math.abs(velocity) > 60) st.dir = Math.sign(velocity);

    const coasting = s.autoplay === 'drift' && !(s.pauseOnHover && st.hover && event.pointerType === 'mouse');
    if (s.snap && !coasting) {
      const tau = 0.18 + s.momentum * 1.5;
      st.target = Math.round((st.angle + velocity * tau * 0.55) / s.stepDeg) * s.stepDeg;
    }
    wakeRef.current();
  };

  const handleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const st = animRef.current;
    if (st.suppressClick) {
      st.suppressClick = false;
      return;
    }
    const el = (event.target as HTMLElement)?.closest?.('[data-cc-index]');
    if (!el) return;
    const idx = Number(el.getAttribute('data-cc-index'));
    if (focusOnClick) focusIndex(idx);
    if (renderList[idx]) onItemClick?.(renderList[idx], idx);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const fwd = axis === 'x' ? 'ArrowDown' : 'ArrowRight';
    const bwd = axis === 'x' ? 'ArrowUp' : 'ArrowLeft';
    if (event.key === fwd) stepBy(1);
    else if (event.key === bwd) stepBy(-1);
    else if (event.key === 'Home') focusIndex(0);
    else if (event.key === 'End') focusIndex(count - 1);
    else if (event.key === 'Enter' || event.key === ' ') {
      if (renderList[activeIdxRef.current]) onItemClick?.(renderList[activeIdxRef.current], activeIdxRef.current);
    } else return;
    event.preventDefault();
  };

  if (renderList.length === 0) return null;

  const current = renderList[activeIdx] ?? renderList[0];
  const liveLabel = current?.title || current?.alt || `Slide ${activeIdx + 1}`;

  const renderTile = (
    item: CircularCarouselItem,
    tile: (typeof tileSlices)[number],
    isBack: boolean,
    cardIndex: number
  ) => {
    const strip = isBack ? tile.total - 1 - tile.idx : tile.idx;
    const isFirst = strip === 0;
    const isLast = strip === tile.total - 1;
    const rad = 'var(--cc-radius)';
    const frameRadius =
      axis === 'x'
        ? `${isFirst ? rad : 0} ${isFirst ? rad : 0} ${isLast ? rad : 0} ${isLast ? rad : 0}`
        : `${isFirst ? rad : 0} ${isLast ? rad : 0} ${isLast ? rad : 0} ${isFirst ? rad : 0}`;
    const offset = isBack ? spanAlong - tile.end : tile.start;
    const tileStyle: React.CSSProperties =
      axis === 'x'
        ? { left: -cardW / 2, top: -tile.size / 2, width: cardW, height: tile.size }
        : { left: -tile.size / 2, top: -cardH / 2, width: tile.size, height: cardH };
    const imgStyle: React.CSSProperties =
      axis === 'x'
        ? { left: 0, top: -offset, width: cardW, height: cardH }
        : { left: -offset, top: 0, width: cardW, height: cardH };
    const flip = axis === 'x' ? ' rotateX(180deg)' : ' rotateY(180deg)';
    const prevItem = leavingState?.items[cardIndex];

    return (
      <div
        key={`${isBack ? 'b' : 'f'}${tile.idx}`}
        className="circular-carousel__tile"
        style={{ ...tileStyle, transform: tile.transform + (isBack ? flip : '') }}
        aria-hidden="true"
      >
        <div
          className="circular-carousel__frame"
          style={{ height: axis === 'x' ? tile.size : cardH, borderRadius: frameRadius }}
        >
          <img
            className="circular-carousel__photo"
            src={item.src}
            alt=""
            draggable={false}
            decoding="async"
            style={imgStyle}
          />
          {prevItem && (
            <img
              key={`leaving-${leavingState?.id}`}
              className="circular-carousel__photo circular-carousel__photo--leaving"
              src={prevItem.src}
              alt=""
              draggable={false}
              decoding="async"
              style={{
                ...imgStyle,
                animationDelay: `${Math.round(leavingState?.delays[cardIndex] ?? 0)}ms`,
              }}
            />
          )}
          {isBack && <div className="circular-carousel__inner" />}
          <div
            ref={(el) => {
              if (!shadeRefs.current[cardIndex]) shadeRefs.current[cardIndex] = [];
              const slot = isBack ? tile.total + tile.idx : tile.idx;
              shadeRefs.current[cardIndex][slot] = el;
            }}
            className="circular-carousel__shade"
          />
        </div>
      </div>
    );
  };

  return (
    <div
      ref={rootRef}
      className={`circular-carousel ${className}`.trim()}
      style={
        {
          ...style,
          '--cc-fade': fadeColor,
          '--cc-radius': `${Math.max(0, cornerRadius)}px`,
          '--cc-inner': (1 - clampNum(innerShade, 0, 1)).toFixed(3),
        } as React.CSSProperties
      }
      role="region"
      aria-roledescription="carousel"
      aria-label="Communities carousel"
      tabIndex={0}
      data-axis={axis}
      data-shape={shape}
      data-ready={isReady ? '' : undefined}
      data-draggable={draggable ? '' : undefined}
      data-dragging={isDragging ? '' : undefined}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerRelease}
      onPointerCancel={handlePointerRelease}
      onPointerEnter={(e) => {
        if (e.pointerType !== 'mouse') return;
        animRef.current.hover = true;
        wakeRef.current();
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') {
          animRef.current.hover = false;
          animRef.current.pointer.inside = false;
        }
        wakeRef.current();
      }}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    >
      <div className="circular-carousel__view">
        <div ref={stageRef} className="circular-carousel__stage">
          <div ref={cameraRef} className="circular-carousel__camera">
            <div ref={ringRef} className="circular-carousel__ring">
              {renderList.map((item, idx) => (
                <div
                  key={item.id ?? idx}
                  ref={(el) => {
                    cardRefs.current[idx] = el;
                  }}
                  className="circular-carousel__card"
                  data-cc-index={idx}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`${item.title || item.alt || `Community ${idx + 1}`}, ${idx + 1} of ${count}`}
                >
                  {tileSlices.map((t) => renderTile(item, t, false, idx))}
                  {showBackfaces && tileSlices.map((t) => renderTile(item, t, true, idx))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {captions && current && (
        <div className="circular-carousel__caption" aria-hidden="true">
          <span key={activeIdx} className="circular-carousel__title">
            {current.title || current.alt}
            {current.subtitle && <span className="circular-carousel__subtitle">{current.subtitle}</span>}
          </span>
          <span className="circular-carousel__count">
            <DigitCounter value={activeIdx + 1} />
            <span className="circular-carousel__slash">/</span>
            <span>{String(count).padStart(2, '0')}</span>
          </span>
        </div>
      )}

      <div className="circular-carousel__live" aria-live="polite" aria-atomic="true">
        {`${liveLabel}, ${activeIdx + 1} of ${count}`}
      </div>
    </div>
  );
});

export default CircularCarousel;
