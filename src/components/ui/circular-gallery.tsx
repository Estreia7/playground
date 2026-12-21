"use client";

import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode, type Ref } from "react";

/* Circular Gallery: cards on a 3D ring that turns by itself.

   Adapted from the 21st.dev "circular-gallery" component. Changes from the
   original:
   - any card content, through `renderItem` (the original only drew photos);
   - card size and radius are props, so a parent can fit the ring to its box;
   - `dwell` mode: hold each card at the front, then turn to the next one,
     which suits a TV that people read from across a court;
   - turning by page scroll is optional (`scrollRotate`), and the turn speed
     no longer depends on the screen's frame rate;
   - with reduced motion the ring steps from card to card without spinning;
   - cards facing away are hidden, so their text never shows mirrored. */

const cn = (...classes: (string | undefined | null | false)[]) => classes.filter(Boolean).join(" ");

export interface CircularGalleryProps<T> extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  items: T[];
  /** A stable key per item. */
  getKey: (item: T, index: number) => string;
  /** Draws one card. `facing` is 1 for the card at the front, falling to 0 at the back. */
  renderItem: (item: T, index: number, facing: number) => ReactNode;
  /** How far the cards sit from the centre, in px. */
  radius?: number;
  itemWidth?: number;
  itemHeight?: number;
  /** Continuous turn, degrees per frame at 60 fps. Ignored when `dwell` is set. */
  autoRotateSpeed?: number;
  /** Seconds each card is held at the front before the ring turns to the next. */
  dwell?: number;
  /** Seconds a turn takes in dwell mode. */
  turn?: number;
  /** Turn the ring as the page scrolls (the original behaviour). */
  scrollRotate?: boolean;
  /** CSS perspective, in px. */
  perspective?: number;
  ref?: Ref<HTMLDivElement>;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

export function CircularGallery<T>({
  items,
  getKey,
  renderItem,
  className,
  radius = 600,
  itemWidth = 300,
  itemHeight = 400,
  autoRotateSpeed = 0.02,
  dwell,
  turn = 1.1,
  scrollRotate = true,
  perspective = 2000,
  style,
  ref,
  ...props
}: CircularGalleryProps<T>) {
  const [rotation, setRotation] = useState(0);
  const scrolling = useRef(false);
  const reduced = useReducedMotion();
  const count = items.length;
  const anglePerItem = count ? 360 / count : 360;

  // Turning with the page scroll.
  useEffect(() => {
    if (!scrollRotate) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      scrolling.current = true;
      clearTimeout(timer);
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      setRotation(scrollable > 0 ? (window.scrollY / scrollable) * 360 : 0);
      timer = setTimeout(() => (scrolling.current = false), 150);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      clearTimeout(timer);
    };
  }, [scrollRotate]);

  // Turning by itself.
  useEffect(() => {
    if (count < 2) {
      setRotation(0);
      return;
    }
    if (reduced) {
      // No spin: the next card simply takes the front.
      let k = 0;
      setRotation(0);
      const id = window.setInterval(() => setRotation(-anglePerItem * ++k), (dwell ?? 6) * 1000);
      return () => window.clearInterval(id);
    }
    let raf = 0;
    const start = performance.now();
    if (dwell !== undefined) {
      const period = dwell + turn;
      const frame = (now: number) => {
        const t = (now - start) / 1000;
        const k = Math.floor(t / period);
        const into = t - k * period;
        const step = into < dwell ? 0 : ease(Math.min(1, (into - dwell) / turn));
        // Decreasing angle brings the next card in from the right.
        if (!scrolling.current) setRotation(-anglePerItem * (k + step));
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    } else {
      let last = start;
      const frame = (now: number) => {
        const dt = Math.min(100, now - last);
        last = now;
        if (!scrolling.current) setRotation((r) => r + autoRotateSpeed * (dt / (1000 / 60)));
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    }
    return () => cancelAnimationFrame(raf);
  }, [count, anglePerItem, dwell, turn, autoRotateSpeed, reduced]);

  return (
    <div
      ref={ref}
      role="region"
      aria-roledescription="carousel"
      className={cn("relative flex h-full w-full items-center justify-center", className)}
      style={{ perspective: `${perspective}px`, ...style }}
      {...props}
    >
      <div className="relative h-full w-full" style={{ transform: `rotateY(${rotation}deg)`, transformStyle: "preserve-3d" }}>
        {items.map((item, i) => {
          const relative = (((i * anglePerItem + rotation) % 360) + 360) % 360;
          const away = relative > 180 ? 360 - relative : relative;
          const facing = 1 - away / 180;
          return (
            <div
              key={getKey(item, i)}
              role="group"
              aria-roledescription="slide"
              aria-hidden={away > anglePerItem / 2 || undefined}
              className="absolute"
              style={{
                width: itemWidth,
                height: itemHeight,
                left: "50%",
                top: "50%",
                marginLeft: -itemWidth / 2,
                marginTop: -itemHeight / 2,
                transform: `rotateY(${i * anglePerItem}deg) translateZ(${radius}px)`,
                // Full strength until a card turns side-on, then it fades towards the back.
                opacity: Math.max(0.3, Math.min(1, facing * 1.8 - 0.1)),
                backfaceVisibility: "hidden",
                WebkitBackfaceVisibility: "hidden",
                transition: "opacity 0.3s linear",
              }}
            >
              {renderItem(item, i, facing)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default CircularGallery;
