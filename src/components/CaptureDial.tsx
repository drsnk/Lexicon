import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlipHorizontal2,
  Image as ImageIcon,
  PenTool,
  Quote,
  ScanEye,
  TextCursorInput,
  X,
} from 'lucide-react';
import type { CaptureMode } from '../utils/flashcardUtils';

const DIAL_POS_STORAGE_KEY = 'lexicon-capture-dial-pos-v2';
const HUB_SIZE = 46;
const MOVE_SIZE = 22;
const MOVE_GAP = 2;
const WRAPPER_WIDTH = HUB_SIZE + MOVE_GAP + MOVE_SIZE;
const TOTAL_HEIGHT = HUB_SIZE;
const WHEEL_SIZE = 188;
const WHEEL_CENTER = WHEEL_SIZE / 2;
const OUTER_R = 86;
const INNER_R = 32;
const LABEL_R = 59;
const EDGE_MARGIN = 12;
const TOP_SAFE_MARGIN = 48;
const SNAP_THRESHOLD = 52;
const FLICK_ACTIVATE_PX = 24;

interface DialPosition {
  x: number;
  y: number;
}

interface CaptureDialProps {
  mode: CaptureMode;
  snipActive: boolean;
  openRequestNonce?: number;
  containerRef: React.RefObject<HTMLElement | null>;
  onSelectMode: (mode: CaptureMode) => void;
}

interface DialOption {
  id: CaptureMode;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}

const DIAL_OPTIONS: DialOption[] = [
  {
    id: 'excerpt',
    label: 'Excerpt',
    hint: 'Save to Marks',
    icon: Quote,
  },
  {
    id: 'qa',
    label: 'Q&A',
    hint: 'Front / Back',
    icon: FlipHorizontal2,
  },
  {
    id: 'cloze',
    label: 'Cloze',
    hint: 'Hide phrase',
    icon: TextCursorInput,
  },
  {
    id: 'image',
    label: 'Image',
    hint: 'Snip figure',
    icon: ImageIcon,
  },
  {
    id: 'image-occlusion',
    label: 'Occlusion',
    hint: 'Hide labels',
    icon: ScanEye,
  },
  {
    id: 'annotate',
    label: 'Annotate',
    hint: 'Pen & mark',
    icon: PenTool,
  },
];

const SECTOR_ANGLE = (Math.PI * 2) / DIAL_OPTIONS.length;
const START_OFFSET = -Math.PI / 2 - SECTOR_ANGLE / 2;

function polarToXY(cx: number, cy: number, r: number, angle: number): { x: number; y: number } {
  return {
    x: cx + r * Math.cos(angle),
    y: cy + r * Math.sin(angle),
  };
}

function buildWedgePath(index: number): string {
  const a0 = START_OFFSET + index * SECTOR_ANGLE;
  const a1 = a0 + SECTOR_ANGLE;
  const pOuter0 = polarToXY(WHEEL_CENTER, WHEEL_CENTER, OUTER_R, a0);
  const pOuter1 = polarToXY(WHEEL_CENTER, WHEEL_CENTER, OUTER_R, a1);
  const pInner1 = polarToXY(WHEEL_CENTER, WHEEL_CENTER, INNER_R, a1);
  const pInner0 = polarToXY(WHEEL_CENTER, WHEEL_CENTER, INNER_R, a0);

  return [
    `M ${pOuter0.x.toFixed(2)} ${pOuter0.y.toFixed(2)}`,
    `A ${OUTER_R} ${OUTER_R} 0 0 1 ${pOuter1.x.toFixed(2)} ${pOuter1.y.toFixed(2)}`,
    `L ${pInner1.x.toFixed(2)} ${pInner1.y.toFixed(2)}`,
    `A ${INNER_R} ${INNER_R} 0 0 0 ${pInner0.x.toFixed(2)} ${pInner0.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function angleToSectorIndex(angle: number): number {
  let normalized = (angle - START_OFFSET) % (Math.PI * 2);
  if (normalized < 0) normalized += Math.PI * 2;
  return Math.floor(normalized / SECTOR_ANGLE) % DIAL_OPTIONS.length;
}

function clampPos(pos: DialPosition, width: number, height: number): DialPosition {
  const maxX = Math.max(EDGE_MARGIN, width - WRAPPER_WIDTH - EDGE_MARGIN);
  const maxY = Math.max(TOP_SAFE_MARGIN, height - TOTAL_HEIGHT - EDGE_MARGIN);
  return {
    x: Math.round(Math.max(EDGE_MARGIN, Math.min(maxX, pos.x))),
    y: Math.round(Math.max(TOP_SAFE_MARGIN, Math.min(maxY, pos.y))),
  };
}

function getDefaultPos(width: number, height: number): DialPosition {
  return clampPos(
    {
      x: width - WRAPPER_WIDTH - EDGE_MARGIN,
      y: height - TOTAL_HEIGHT - 20,
    },
    width,
    height
  );
}

function readStoredPosition(): DialPosition | null {
  try {
    const raw = window.localStorage.getItem(DIAL_POS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DialPosition>;
    if (
      typeof parsed.x === 'number' &&
      typeof parsed.y === 'number' &&
      Number.isFinite(parsed.x) &&
      Number.isFinite(parsed.y)
    ) {
      return { x: parsed.x, y: parsed.y };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function persistPosition(pos: DialPosition): void {
  try {
    window.localStorage.setItem(DIAL_POS_STORAGE_KEY, JSON.stringify(pos));
  } catch {
    // ignore storage errors
  }
}

export const CaptureDial: React.FC<CaptureDialProps> = ({
  mode,
  snipActive,
  openRequestNonce,
  containerRef,
  onSelectMode,
}) => {
  const [open, setOpen] = useState(false);
  const lastOpenNonceRef = useRef<number | undefined>(openRequestNonce);
  useEffect(() => {
    if (openRequestNonce === undefined || openRequestNonce === lastOpenNonceRef.current) return;
    lastOpenNonceRef.current = openRequestNonce;
    setPreviewMode(null);
    setOpen((v) => !v);
  }, [openRequestNonce]);
  const [previewMode, setPreviewMode] = useState<CaptureMode | null>(null);
  const [bounds, setBounds] = useState<{ w: number; h: number }>({ w: 800, h: 600 });
  const [pos, setPos] = useState<DialPosition>({ x: 700, y: 480 });
  const [draggingGrip, setDraggingGrip] = useState(false);
  const [snapSidePreview, setSnapSidePreview] = useState<'left' | 'right' | null>(null);
  const [flicking, setFlicking] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const hubRef = useRef<HTMLButtonElement>(null);
  const initializedRef = useRef(false);
  const posRef = useRef(pos);
  posRef.current = pos;

  const modeRef = useRef(mode);
  modeRef.current = mode;

  const onSelectModeRef = useRef(onSelectMode);
  onSelectModeRef.current = onSelectMode;

  const gripDragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const hubGestureRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    wasOpenAtStart: boolean;
    didFlick: boolean;
    activePreview: CaptureMode | null;
  } | null>(null);

  const wheelOriginRef = useRef<{ cx: number; cy: number }>({ cx: 0, cy: 0 });
  const lastWheelStepRef = useRef<number>(0);

  const wrapperWidth = WRAPPER_WIDTH;
  const onRightHalf = pos.x + wrapperWidth / 2 > bounds.w / 2;
  const hubLocalCenterX = onRightHalf ? MOVE_SIZE + MOVE_GAP + HUB_SIZE / 2 : HUB_SIZE / 2;
  const hubCenterInBoundsX = pos.x + hubLocalCenterX;
  const hubCenterInBoundsY = pos.y + HUB_SIZE / 2;

  const wheelCxInBounds = Math.max(
    WHEEL_SIZE / 2 + EDGE_MARGIN,
    Math.min(bounds.w - WHEEL_SIZE / 2 - EDGE_MARGIN, hubCenterInBoundsX)
  );
  const wheelCyInBounds = Math.max(
    TOP_SAFE_MARGIN + WHEEL_SIZE / 2,
    Math.min(bounds.h - WHEEL_SIZE / 2 - EDGE_MARGIN, hubCenterInBoundsY)
  );
  const wheelOffsetX = wheelCxInBounds - hubCenterInBoundsX;
  const wheelOffsetY = wheelCyInBounds - hubCenterInBoundsY;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const syncBounds = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w < 120 || h < 120) return;
      setBounds({ w, h });
      setPos((prev) => {
        if (!initializedRef.current) {
          initializedRef.current = true;
          const saved = readStoredPosition();
          return saved ? clampPos(saved, w, h) : getDefaultPos(w, h);
        }
        return clampPos(prev, w, h);
      });
    };

    syncBounds();
    const ro = new ResizeObserver(syncBounds);
    ro.observe(el);
    return () => ro.disconnect();
  }, [containerRef]);

  useEffect(() => {
    const hub = hubRef.current;
    if (!hub) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const now = Date.now();
      if (now - lastWheelStepRef.current < 110) return;
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (Math.abs(delta) < 4) return;
      lastWheelStepRef.current = now;

      const currentIdx = Math.max(
        0,
        DIAL_OPTIONS.findIndex((o) => o.id === modeRef.current)
      );
      const step = delta > 0 ? 1 : -1;
      const nextIdx = (currentIdx + step + DIAL_OPTIONS.length) % DIAL_OPTIONS.length;
      onSelectModeRef.current(DIAL_OPTIONS[nextIdx].id);
    };

    hub.addEventListener('wheel', handleWheel, { passive: false });
    return () => hub.removeEventListener('wheel', handleWheel);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
        setPreviewMode(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setPreviewMode(null);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleGripPointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.stopPropagation();
      setOpen(false);
      setPreviewMode(null);
      setDraggingGrip(true);
      gripDragRef.current = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        originX: posRef.current.x,
        originY: posRef.current.y,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    []
  );

  const handleGripPointerMove = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const drag = gripDragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      const dx = e.clientX - drag.startClientX;
      const dy = e.clientY - drag.startClientY;
      const next = clampPos({ x: drag.originX + dx, y: drag.originY + dy }, bounds.w, bounds.h);
      setPos(next);

      const maxX = Math.max(EDGE_MARGIN, bounds.w - wrapperWidth - EDGE_MARGIN);
      if (next.x - EDGE_MARGIN <= SNAP_THRESHOLD) {
        setSnapSidePreview('left');
      } else if (maxX - next.x <= SNAP_THRESHOLD) {
        setSnapSidePreview('right');
      } else {
        setSnapSidePreview(null);
      }
    },
    [bounds.w, bounds.h, wrapperWidth]
  );

  const handleGripPointerUp = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const drag = gripDragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      gripDragRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      setDraggingGrip(false);

      const current = posRef.current;
      const maxX = Math.max(EDGE_MARGIN, bounds.w - wrapperWidth - EDGE_MARGIN);
      let finalPos = current;
      if (current.x - EDGE_MARGIN <= SNAP_THRESHOLD) {
        finalPos = { ...current, x: EDGE_MARGIN };
      } else if (maxX - current.x <= SNAP_THRESHOLD) {
        finalPos = { ...current, x: maxX };
      }
      setSnapSidePreview(null);
      setPos(finalPos);
      persistPosition(finalPos);
    },
    [bounds.w, wrapperWidth]
  );

  const handleGripDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      const reset = getDefaultPos(bounds.w, bounds.h);
      setPos(reset);
      persistPosition(reset);
    },
    [bounds.w, bounds.h]
  );

  const handleHubPointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.stopPropagation();
      const rect = e.currentTarget.getBoundingClientRect();
      wheelOriginRef.current = {
        cx: rect.left + rect.width / 2 + wheelOffsetX,
        cy: rect.top + rect.height / 2 + wheelOffsetY,
      };
      hubGestureRef.current = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        wasOpenAtStart: open,
        didFlick: false,
        activePreview: null,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    [open, wheelOffsetX, wheelOffsetY]
  );

  const handleHubPointerMove = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    const gesture = hubGestureRef.current;
    if (!gesture || gesture.pointerId !== e.pointerId) return;

    const dxStart = e.clientX - gesture.startClientX;
    const dyStart = e.clientY - gesture.startClientY;
    if (!gesture.didFlick && Math.hypot(dxStart, dyStart) >= FLICK_ACTIVATE_PX) {
      gesture.didFlick = true;
      setFlicking(true);
      setOpen(true);
    }

    if (gesture.didFlick) {
      const dx = e.clientX - wheelOriginRef.current.cx;
      const dy = e.clientY - wheelOriginRef.current.cy;
      if (Math.hypot(dx, dy) >= INNER_R) {
        const idx = angleToSectorIndex(Math.atan2(dy, dx));
        const nextMode = DIAL_OPTIONS[idx].id;
        gesture.activePreview = nextMode;
        setPreviewMode(nextMode);
      } else {
        gesture.activePreview = null;
        setPreviewMode(null);
      }
    }
  }, []);

  const handleHubPointerUp = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const gesture = hubGestureRef.current;
      if (!gesture || gesture.pointerId !== e.pointerId) return;
      hubGestureRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      setFlicking(false);

      if (gesture.didFlick) {
        const picked = gesture.activePreview;
        setPreviewMode(null);
        setOpen(false);
        if (picked) onSelectMode(picked);
      } else {
        setPreviewMode(null);
        setOpen((prev) => !prev);
      }
    },
    [onSelectMode]
  );

  const handleHubKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLButtonElement>) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        const idx = Math.max(0, DIAL_OPTIONS.findIndex((o) => o.id === mode));
        onSelectMode(DIAL_OPTIONS[(idx + 1) % DIAL_OPTIONS.length].id);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        const idx = Math.max(0, DIAL_OPTIONS.findIndex((o) => o.id === mode));
        onSelectMode(DIAL_OPTIONS[(idx - 1 + DIAL_OPTIONS.length) % DIAL_OPTIONS.length].id);
      }
    },
    [mode, onSelectMode]
  );

  const activeIndex = Math.max(0, DIAL_OPTIONS.findIndex((o) => o.id === mode));
  const activeOption = DIAL_OPTIONS[activeIndex];
  const displayOption = previewMode
    ? DIAL_OPTIONS.find((o) => o.id === previewMode) ?? activeOption
    : activeOption;
  const ActiveIcon = activeOption.icon;
  const DisplayIcon = displayOption.icon;

  const activeMidAngle = START_OFFSET + (activeIndex + 0.5) * SECTOR_ANGLE;
  const halfHub = HUB_SIZE / 2;
  const notchPos = polarToXY(halfHub, halfHub, halfHub - 4, activeMidAngle);

  return (
    <>
      {draggingGrip && snapSidePreview && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute top-12 bottom-4 z-30 w-[2px] bg-metro-accent/55 ${
            snapSidePreview === 'left' ? 'left-[10px]' : 'right-[10px]'
          }`}
        />
      )}

      <div
        ref={rootRef}
        data-ui-id="capture-mode-dial"
        style={{
          left: `${pos.x}px`,
          top: `${pos.y}px`,
          width: `${wrapperWidth}px`,
          height: `${HUB_SIZE}px`,
        }}
        className={`absolute z-40 flex items-center gap-[2px] select-none ${
          onRightHalf ? 'flex-row-reverse' : 'flex-row'
        }`}
      >
        {/* Icon-first Radial Mode Wheel */}
        {open && (
          <div
            role="menu"
            aria-label="Capture mode wheel"
            style={{
              width: `${WHEEL_SIZE}px`,
              height: `${WHEEL_SIZE}px`,
              left: `${hubLocalCenterX - WHEEL_SIZE / 2 + wheelOffsetX}px`,
              top: `${(HUB_SIZE - WHEEL_SIZE) / 2 + wheelOffsetY}px`,
            }}
            className="absolute pointer-events-auto drop-shadow-md"
          >
            <svg
              width={WHEEL_SIZE}
              height={WHEEL_SIZE}
              viewBox={`0 0 ${WHEEL_SIZE} ${WHEEL_SIZE}`}
              className="block overflow-visible"
            >
              {DIAL_OPTIONS.map((option, idx) => {
                const isSelected = mode === option.id;
                const isPreviewed = previewMode === option.id;
                const midAngle = START_OFFSET + (idx + 0.5) * SECTOR_ANGLE;
                const iconPos = polarToXY(WHEEL_CENTER, WHEEL_CENTER, LABEL_R, midAngle);
                const Icon = option.icon;

                return (
                  <g
                    key={option.id}
                    role="menuitemradio"
                    aria-checked={isSelected}
                    aria-label={`${option.label}: ${option.hint}`}
                    data-ui-id={`dial-mode-${option.id}`}
                    className="cursor-pointer"
                    onMouseEnter={() => {
                      if (!flicking) setPreviewMode(option.id);
                    }}
                    onMouseLeave={() => {
                      if (!flicking) setPreviewMode(null);
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectMode(option.id);
                      setPreviewMode(null);
                      setOpen(false);
                    }}
                  >
                    <title>{`${option.label} — ${option.hint}`}</title>
                    <path
                      d={buildWedgePath(idx)}
                      className={
                        isPreviewed
                          ? 'fill-metro-accent stroke-metro-ink'
                          : isSelected
                          ? 'fill-metro-accent-soft stroke-metro-accent'
                          : 'fill-metro-bg stroke-metro-border hover:fill-metro-surface-alt'
                      }
                      strokeWidth={isPreviewed || isSelected ? 1.5 : 1}
                    />
                    <foreignObject
                      x={iconPos.x - 14}
                      y={iconPos.y - 14}
                      width={28}
                      height={28}
                      className="pointer-events-none"
                    >
                      <div
                        className={`w-full h-full flex items-center justify-center ${
                          isPreviewed
                            ? 'text-metro-accent-ink'
                            : isSelected
                            ? 'text-metro-accent'
                            : 'text-metro-ink'
                        }`}
                      >
                        <Icon className="w-[18px] h-[18px]" />
                      </div>
                    </foreignObject>
                  </g>
                );
              })}

              <circle
                cx={WHEEL_CENTER}
                cy={WHEEL_CENTER}
                r={INNER_R - 1}
                className="fill-metro-bg stroke-metro-ink"
                strokeWidth={1.5}
              />
            </svg>

            <button
              type="button"
              aria-label={previewMode ? `${displayOption.label}` : 'Close mode dial'}
              title={previewMode ? `${displayOption.label} — ${displayOption.hint}` : 'Close'}
              onClick={(e) => {
                e.stopPropagation();
                setPreviewMode(null);
                setOpen(false);
              }}
              style={{
                width: `${(INNER_R - 3) * 2}px`,
                height: `${(INNER_R - 3) * 2}px`,
                left: `${WHEEL_CENTER - (INNER_R - 3)}px`,
                top: `${WHEEL_CENTER - (INNER_R - 3)}px`,
              }}
              className="absolute rounded-full flex items-center justify-center cursor-pointer hover:bg-metro-surface-alt focus:outline-none"
            >
              {previewMode ? (
                <DisplayIcon className="w-4 h-4 text-metro-accent" />
              ) : (
                <X className="w-4 h-4 text-metro-muted" />
              )}
            </button>
          </div>
        )}

        {/* Collapsed Rotary Dial Hub */}
        <button
          ref={hubRef}
          type="button"
          data-ui-id="capture-dial-hub"
          aria-expanded={open}
          aria-label={`Capture mode: ${activeOption.label}`}
          title={`${activeOption.label} — tap, flick, or scroll`}
          onPointerDown={handleHubPointerDown}
          onPointerMove={handleHubPointerMove}
          onPointerUp={handleHubPointerUp}
          onPointerCancel={handleHubPointerUp}
          onKeyDown={handleHubKeyDown}
          style={{ width: `${HUB_SIZE}px`, height: `${HUB_SIZE}px` }}
          className={`relative rounded-full border-2 flex items-center justify-center shadow-md touch-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-metro-accent ${
            open ? 'opacity-0 pointer-events-none' : 'opacity-100'
          } ${
            snipActive
              ? 'bg-metro-accent text-metro-accent-ink border-metro-ink'
              : 'bg-metro-bg text-metro-ink border-metro-ink'
          }`}
        >
          <svg
            aria-hidden="true"
            width={HUB_SIZE}
            height={HUB_SIZE}
            viewBox={`0 0 ${HUB_SIZE} ${HUB_SIZE}`}
            className="absolute inset-0 pointer-events-none"
          >
            {DIAL_OPTIONS.map((opt, idx) => {
              const tickAngle = START_OFFSET + (idx + 0.5) * SECTOR_ANGLE;
              const p1 = polarToXY(halfHub, halfHub, halfHub - 6, tickAngle);
              const p2 = polarToXY(halfHub, halfHub, halfHub - 3, tickAngle);
              return (
                <line
                  key={opt.id}
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  className={
                    idx === activeIndex
                      ? snipActive
                        ? 'stroke-metro-accent-ink'
                        : 'stroke-metro-accent'
                      : snipActive
                      ? 'stroke-metro-accent-ink/40'
                      : 'stroke-metro-border'
                  }
                  strokeWidth={idx === activeIndex ? 2 : 1.25}
                  strokeLinecap="round"
                />
              );
            })}
            <circle
              cx={notchPos.x}
              cy={notchPos.y}
              r={2.5}
              className={snipActive ? 'fill-metro-accent-ink' : 'fill-metro-accent'}
            />
          </svg>

          <ActiveIcon className="w-[17px] h-[17px] relative z-10" />
        </button>

        {/* Discrete move dot */}
        <button
          type="button"
          data-ui-id="capture-dial-grip"
          aria-label="Move dial"
          title="Drag to move · double-click to reset"
          onPointerDown={handleGripPointerDown}
          onPointerMove={handleGripPointerMove}
          onPointerUp={handleGripPointerUp}
          onPointerCancel={handleGripPointerUp}
          onDoubleClick={handleGripDoubleClick}
          style={{ width: `${MOVE_SIZE}px`, height: `${MOVE_SIZE}px` }}
          className={`group shrink-0 rounded-full flex items-center justify-center touch-none focus:outline-none focus-visible:ring-2 focus-visible:ring-metro-accent ${
            open ? 'opacity-0 pointer-events-none' : 'opacity-100'
          } ${draggingGrip ? 'cursor-grabbing' : 'cursor-grab'}`}
        >
          <span
            aria-hidden="true"
            className={`block w-2.5 h-2.5 rounded-full border border-metro-bg shadow-sm ${
              draggingGrip
                ? 'bg-metro-accent scale-125'
                : 'bg-metro-ink/50 group-hover:bg-metro-ink'
            }`}
          />
        </button>
      </div>
    </>
  );
};
