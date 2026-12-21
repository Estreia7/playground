"use client";

import {
  AnimatePresence,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionValue,
  type SpringOptions,
} from "framer-motion";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { usePadel } from "./PadelProvider";
import { destinations } from "./nav";
import { IconPlus, IconSignOut } from "./art";

/* The desktop dock shared with REST-Finance and Assuria: the navigation as a row
   of round buttons floating at the bottom of the screen, which swell under the
   pointer like a magnifier.

   A spring on each button"s width, driven by how far the pointer is from its
   centre, and a panel that grows to make room. Destinations are real links and
   the rest real buttons, so keyboard and screen readers work; with reduced
   motion nothing swells and the labels still show. clientX, not pageX: the
   dock is fixed, so its rects are in viewport space. Colours are the .pd-dock
   rules in padel.css. */

const SIZE = { base: 54, magnify: 88, distance: 170, panel: 76, gap: 10 } as const;

const SPRING: SpringOptions = { mass: 0.1, stiffness: 150, damping: 12 };

interface DockCtx {
  mouseX: MotionValue<number>;
  still: boolean;
}

const Ctx = createContext<DockCtx | null>(null);
const ItemCtx = createContext<{ width: MotionValue<number>; hovered: MotionValue<number> } | null>(null);

function DockBar({ label, children }: { label: string; children: ReactNode }) {
  const mouseX = useMotionValue(Infinity);
  const hovered = useMotionValue(0);
  const still = Boolean(useReducedMotion());
  const max = SIZE.magnify + SIZE.magnify / 2 + 4;
  const height = useSpring(useTransform(hovered, [0, 1], [SIZE.panel, still ? SIZE.panel : max]), SPRING);
  const value = useMemo(() => ({ mouseX, still }), [mouseX, still]);

  return (
    <motion.div
      className="pd-dock-wrap"
      initial={{ y: 40, opacity: 0, filter: "blur(6px)" }}
      animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
      transition={{ type: "spring", stiffness: 260, damping: 26 }}
      style={{ height }}
    >
      <nav
        className="pd-dock"
        aria-label={label}
        style={{ height: SIZE.panel, gap: SIZE.gap }}
        onMouseMove={(e) => {
          hovered.set(1);
          mouseX.set(e.clientX);
        }}
        onMouseLeave={() => {
          hovered.set(0);
          mouseX.set(Infinity);
        }}
      >
        <Ctx.Provider value={value}>{children}</Ctx.Provider>
      </nav>
    </motion.div>
  );
}

function DockItem({
  label,
  icon,
  current,
  href,
  onClick,
}: {
  label: string;
  icon: ReactNode;
  current?: boolean;
  /** Where it goes; without it, it is a button. */
  href?: string;
  onClick?: () => void;
}) {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("DockItem outside <Dock>");
  const { mouseX, still } = ctx;
  const ref = useRef<HTMLDivElement>(null);
  const hovered = useMotionValue(0);

  const distance = useTransform(mouseX, (x) => {
    const r = ref.current?.getBoundingClientRect() ?? { x: 0, width: 0 };
    return x - r.x - r.width / 2;
  });
  const target = useTransform<number, number>(distance, [-SIZE.distance, 0, SIZE.distance], [SIZE.base, still ? SIZE.base : SIZE.magnify, SIZE.base]);
  const width = useSpring(target, SPRING);

  const inside = (
    <ItemCtx.Provider value={{ width, hovered }}>
      <DockLabel>{label}</DockLabel>
      <DockIcon>{icon}</DockIcon>
    </ItemCtx.Provider>
  );
  const shared = {
    "aria-label": label,
    className: "pd-dock-button",
    onMouseEnter: () => hovered.set(1),
    onMouseLeave: () => hovered.set(0),
    onFocus: () => hovered.set(1),
    onBlur: () => hovered.set(0),
  };

  return (
    <motion.div ref={ref} className="pd-dock-item" data-current={current || undefined} style={{ width }}>
      {href ? (
        <Link href={href} aria-current={current ? "page" : undefined} {...shared}>
          {inside}
        </Link>
      ) : (
        <button type="button" onClick={onClick} {...shared}>
          {inside}
        </button>
      )}
      {current && <span className="pd-dock-dot" aria-hidden="true" />}
    </motion.div>
  );
}

function DockLabel({ children }: { children: ReactNode }) {
  const item = useContext(ItemCtx)!;
  const [visible, setVisible] = useState(false);
  useMotionValueEvent(item.hovered, "change", (v) => setVisible(v === 1));
  return (
    <AnimatePresence>
      {visible && (
        <motion.span
          className="pd-dock-label"
          initial={{ opacity: 0, y: 0 }}
          animate={{ opacity: 1, y: -10 }}
          exit={{ opacity: 0, y: 0 }}
          transition={{ duration: 0.18 }}
          style={{ x: "-50%" }}
          aria-hidden="true"
        >
          {children}
        </motion.span>
      )}
    </AnimatePresence>
  );
}

function DockIcon({ children }: { children: ReactNode }) {
  const item = useContext(ItemCtx)!;
  const width = useTransform(item.width, (w) => w * 0.46);
  return (
    <motion.span className="pd-dock-icon" style={{ width, height: width }}>
      {children}
    </motion.span>
  );
}

export default function Dock() {
  const { t, signOut } = usePadel();
  const path = usePathname() ?? "";
  return (
    <DockBar label={t("nav.label")}>
      {destinations.map(({ href, label, Icon, active }) => (
        <DockItem key={href} href={href} label={t(label)} icon={<Icon />} current={active(path)} />
      ))}
      <span className="pd-dock-divider" aria-hidden="true" />
      <DockItem href="/padel/new" label={t("new.title")} icon={<IconPlus />} current={path === "/padel/new"} />
      <DockItem label={t("login.signOut")} icon={<IconSignOut />} onClick={signOut} />
    </DockBar>
  );
}
