"use client";
import { useEffect, useState } from "react";
import Image from "next/image";
import styles from "./holiday-scenes.module.css";

const shots = [
  "/images/holiday/santa-winter-2027.webp",
  "/images/holiday/santa-loader-2027.webp",
  "/images/holiday/santa-lift-2027.webp",
  "/images/holiday/santa-finale-2027.webp"
];
const positions = [styles.sleigh, styles.loader, styles.lift, styles.finale];

export function HolidayScenes() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const preload = shots.map(src => {
      const image = new window.Image();
      image.src = src;
      return image;
    });
    let timer: number | undefined;
    const syncTimer = () => {
      if (timer !== undefined) window.clearInterval(timer);
      timer = motion.matches ? undefined : window.setInterval(() => {
        if (preload.every(image => image.complete && image.naturalWidth > 0)) {
          setStep(value => value + 1);
        }
      }, 5000);
    };
    syncTimer();
    motion.addEventListener("change", syncTimer);
    return () => {
      if (timer !== undefined) window.clearInterval(timer);
      motion.removeEventListener("change", syncTimer);
    };
  }, []);
  const current = step % shots.length;
  const previous = (step + shots.length - 1) % shots.length;
  return <span className={styles.frame} data-holiday-scene={current} aria-hidden="true">
    <span className={styles.stage}>
      <Image src={shots[previous]} alt="" width={1440} height={960} unoptimized loading="eager"
        className={styles.picture + " " + positions[previous]} />
      <Image key={step} src={shots[current]} alt="" width={1440} height={960} unoptimized loading="eager"
        className={(step ? styles.entering : styles.picture) + " " + positions[current]} />
      {current === 3 && <span key="holiday-star-glow" className={styles.starGlow} />}
    </span>
    <Image src={shots[0]} alt="" width={1440} height={960} unoptimized loading="eager" className={styles.still} />
  </span>;
}
