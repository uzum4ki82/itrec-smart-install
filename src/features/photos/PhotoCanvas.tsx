import Konva from "konva";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Circle,
  Group,
  Image as KonvaImage,
  Layer,
  Line,
  Rect,
  Stage,
  Text,
} from "react-konva";
import type { Point } from "@/domain/geometry/homography";

Konva.hitOnDragEnabled = true;

export interface Handle {
  readonly id: string;
  readonly point: Point;
  readonly label?: string | undefined;
  readonly color?: string;
  /** Solo texto, no se puede arrastrar ni seleccionar (rótulos de pared, cotas…). */
  readonly fixed?: boolean;
  /** Resaltado (elemento seleccionado). */
  readonly selected?: boolean;
}

export interface Polyline {
  readonly points: readonly Point[];
  readonly closed?: boolean;
  readonly color: string;
  readonly dash?: boolean;
  readonly width?: number;
  /** Si tiene id, se puede tocar para seleccionarla. */
  readonly id?: string;
}

interface Props {
  /** Foto de fondo; sin ella se dibuja un lienzo blanco (plano o alzados). */
  readonly url?: string | null;
  /** Tamaño del original orientado: todas las coordenadas son px del original. */
  readonly width: number;
  readonly height: number;
  readonly handles?: readonly Handle[];
  readonly lines?: readonly Polyline[];
  readonly onTap?: (p: Point) => void;
  readonly onMoveHandle?: (id: string, p: Point) => void;
  /** Al soltar un punto arrastrado (si no se da, se usa onMoveHandle). */
  readonly onDropHandle?: (id: string, p: Point) => void;
  readonly onTapHandle?: (id: string) => void;
  readonly onTapLine?: (id: string) => void;
  readonly ariaLabel: string;
  readonly children?: ReactNode;
}

const MIN_ZOOM_FACTOR = 0.5;
const MAX_ZOOM_FACTOR = 20;

/**
 * Visor de foto con zoom (rueda o pellizco), desplazamiento y puntos arrastrables.
 * Pensado para marcar con precisión en el móvil: los puntos mantienen tamaño en pantalla.
 */
export function PhotoCanvas({
  url,
  width,
  height,
  handles = [],
  lines = [],
  onTap,
  onMoveHandle,
  onDropHandle,
  onTapHandle,
  onTapLine,
  ariaLabel,
  children,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const stage = useRef<Konva.Stage>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const fitScale =
    size.w && size.h ? Math.min(size.w / width, size.h / height) : 1;
  const fitKey = `${size.w}x${size.h}:${width}x${height}`;
  const fitView = {
    key: fitKey,
    scale: fitScale,
    x: (size.w - width * fitScale) / 2,
    y: (size.h - height * fitScale) / 2,
  };
  // La vista se reajusta a la foto entera cuando cambia el tamaño del visor o de la foto.
  const [stored, setView] = useState(fitView);
  const view = stored.key === fitKey ? stored : fitView;
  const pinch = useRef<{ dist: number; center: Point } | null>(null);

  useEffect(() => {
    if (!url) return;
    const img = new window.Image();
    img.onload = () => setImage(img);
    img.src = url;
  }, [url]);

  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry)
        setSize({ w: entry.contentRect.width, h: entry.contentRect.height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  function zoomAt(center: Point, factor: number) {
    setView((prev) => {
      const v = prev.key === fitKey ? prev : fitView;
      const scale = Math.min(
        fitScale * MAX_ZOOM_FACTOR,
        Math.max(fitScale * MIN_ZOOM_FACTOR, v.scale * factor),
      );
      const world = {
        x: (center.x - v.x) / v.scale,
        y: (center.y - v.y) / v.scale,
      };
      return {
        key: fitKey,
        scale,
        x: center.x - world.x * scale,
        y: center.y - world.y * scale,
      };
    });
  }

  const r = 11 / view.scale;
  const stroke = 2 / view.scale;

  return (
    <div className="flex flex-col gap-2">
      {/* Controles fuera de la foto: no tapan esquinas que haya que marcar. */}
      <div className="flex justify-end gap-2">
        <ZoomButton
          label="Acercar"
          onClick={() => zoomAt({ x: size.w / 2, y: size.h / 2 }, 1.5)}
        >
          +
        </ZoomButton>
        <ZoomButton
          label="Alejar"
          onClick={() => zoomAt({ x: size.w / 2, y: size.h / 2 }, 1 / 1.5)}
        >
          −
        </ZoomButton>
        <ZoomButton label="Ver foto entera" onClick={() => setView(fitView)}>
          ⤢
        </ZoomButton>
      </div>
      <div
        ref={container}
        className={`relative w-full touch-none overflow-hidden rounded-xl ${url ? "h-[60vh] min-h-80 bg-itrec-ink lg:h-[70vh]" : "border border-itrec-border bg-itrec-muted"}`}
        // Plano y alzados: la altura sigue la proporción del dibujo (entre 16 rem y el 70 % de la pantalla).
        style={url ? undefined : { height: drawingHeight(size.w, width, height) }}
        role="application"
        aria-label={ariaLabel}
      >
        {size.w > 0 && (
          <Stage
            ref={stage}
            width={size.w}
            height={size.h}
            scaleX={view.scale}
            scaleY={view.scale}
            x={view.x}
            y={view.y}
            draggable
            onDragEnd={(e) => {
              if (e.target === stage.current)
                setView({ ...view, x: e.target.x(), y: e.target.y() });
            }}
            onWheel={(e) => {
              e.evt.preventDefault();
              const pointer = stage.current?.getPointerPosition();
              if (pointer) zoomAt(pointer, e.evt.deltaY < 0 ? 1.15 : 1 / 1.15);
            }}
            onTouchMove={(e) => {
              const [t1, t2] = [e.evt.touches[0], e.evt.touches[1]];
              if (!t1 || !t2) return;
              e.evt.preventDefault();
              stage.current?.stopDrag();
              const rect = container.current?.getBoundingClientRect();
              const center = {
                x: (t1.clientX + t2.clientX) / 2 - (rect?.left ?? 0),
                y: (t1.clientY + t2.clientY) / 2 - (rect?.top ?? 0),
              };
              const dist = Math.hypot(
                t1.clientX - t2.clientX,
                t1.clientY - t2.clientY,
              );
              if (pinch.current) zoomAt(center, dist / pinch.current.dist);
              pinch.current = { dist, center };
            }}
            onTouchEnd={() => {
              pinch.current = null;
            }}
            onClick={(e) => {
              if (!onTap || e.evt.button !== 0) return;
              if (e.target.getParent()?.name() === "handle" || e.target.name() === "line") return;
              const p = stage.current?.getRelativePointerPosition();
              if (p) onTap({ x: p.x, y: p.y });
            }}
            onTap={(e) => {
              if (!onTap || e.target.getParent()?.name() === "handle" || e.target.name() === "line") return;
              const p = stage.current?.getRelativePointerPosition();
              if (p) onTap({ x: p.x, y: p.y });
            }}
          >
            <Layer>
              {url ? (
                image && <KonvaImage image={image} width={width} height={height} />
              ) : (
                <Rect width={width} height={height} fill="#ffffff" listening={false} />
              )}
              {lines.map((l, i) => (
                <Line
                  key={i}
                  points={l.points.flatMap((p) => [p.x, p.y])}
                  closed={l.closed ?? false}
                  stroke={l.color}
                  strokeWidth={(l.width ?? 2) / view.scale}
                  dash={l.dash ? [8 / view.scale, 6 / view.scale] : []}
                  name={l.id ? "line" : ""}
                  listening={Boolean(l.id && onTapLine)}
                  hitStrokeWidth={l.id ? 24 / view.scale : 0}
                  onClick={(e) => {
                    if (e.evt.button !== 0 || !l.id) return;
                    e.cancelBubble = true;
                    onTapLine?.(l.id);
                  }}
                  onTap={(e) => {
                    if (!l.id) return;
                    e.cancelBubble = true;
                    onTapLine?.(l.id);
                  }}
                />
              ))}
              {handles.map((h) => h.fixed ? (
                <Text
                  key={h.id}
                  x={h.point.x}
                  y={h.point.y}
                  text={h.label ?? ""}
                  fontSize={14 / view.scale}
                  offsetY={18 / view.scale}
                  fontStyle="bold"
                  fill={h.color ?? "#183250"}
                  listening={false}
                />
              ) : (
                <Group
                  key={h.id}
                  name="handle"
                  x={h.point.x}
                  y={h.point.y}
                  draggable={Boolean(onMoveHandle ?? onDropHandle)}
                  onDragMove={(e) =>
                    onMoveHandle?.(h.id, { x: e.target.x(), y: e.target.y() })
                  }
                  onDragEnd={(e) => {
                    e.cancelBubble = true;
                    (onDropHandle ?? onMoveHandle)?.(h.id, { x: e.target.x(), y: e.target.y() });
                    // La posición la decide el modelo: si el cambio se rechaza, el punto vuelve a su sitio.
                    if (onDropHandle) e.target.position(h.point);
                  }}
                  onClick={(e) => {
                    if (e.evt.button !== 0) return;
                    e.cancelBubble = true;
                    onTapHandle?.(h.id);
                  }}
                  onTap={(e) => {
                    e.cancelBubble = true;
                    onTapHandle?.(h.id);
                  }}
                >
                  {h.selected && <Circle radius={r * 1.7} fill="rgba(20,138,206,0.25)" />}
                  <Circle radius={r * 1.4} fill="transparent" />
                  <Circle
                    radius={r}
                    stroke="#ffffff"
                    strokeWidth={stroke * 2}
                  />
                  <Circle
                    radius={r}
                    stroke={h.color ?? "#148ace"}
                    strokeWidth={stroke}
                  />
                  <Circle
                    radius={1.5 / view.scale}
                    fill={h.color ?? "#148ace"}
                  />
                  {h.label && (
                    <Text
                      text={h.label}
                      x={r * 1.2}
                      y={-r * 2.4}
                      fontSize={16 / view.scale}
                      fontStyle="bold"
                      fill="#ffffff"
                      stroke="#0f1b2b"
                      strokeWidth={0.6 / view.scale}
                    />
                  )}
                </Group>
              ))}
            </Layer>
          </Stage>
        )}
        {children}
      </div>
    </div>
  );
}

function drawingHeight(viewerWidth: number, width: number, height: number): number {
  const max = typeof window === "undefined" ? 600 : window.innerHeight * 0.7;
  return Math.round(Math.min(max, Math.max(256, (viewerWidth * height) / width)));
}

function ZoomButton({
  label,
  onClick,
  children,
}: {
  readonly label: string;
  readonly onClick: () => void;
  readonly children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex size-12 items-center justify-center rounded-lg border border-itrec-border bg-itrec-surface text-xl font-bold text-itrec-ink hover:border-itrec-electric"
    >
      {children}
    </button>
  );
}
