import styles from "./holiday-celebration.module.css";

function Burst({className}:{className:string}) {
  return <svg className={className} viewBox="0 0 120 120" aria-hidden="true">
    {Array.from({length: 24}, (_, i) => {
      const angle = i * Math.PI / 12;
      const radius = i % 2 ? 40 : 50;
      const x = (r:number) => Math.round((60 + Math.cos(angle) * r) * 100) / 100;
      const y = (r:number) => Math.round((60 + Math.sin(angle) * r) * 100) / 100;
      return <g key={i}>
        <path d={`M${x(12)} ${y(12)} Q${x(radius * .7)} ${y(radius * .7)} ${x(radius)} ${y(radius) + 3}`}
          fill="none" stroke="currentColor" strokeWidth={i % 2 ? 1.3 : 1.8} strokeLinecap="round" />
        <circle cx={x(radius + 3)} cy={y(radius + 3) + 3} r="1.5" fill="currentColor" />
      </g>;
    })}
    <circle cx="60" cy="60" r="3" fill="currentColor" />
  </svg>;
}

export function HolidayCelebration() {
  return <span className={styles.atmosphere} aria-hidden="true">
    <span className={styles.landscape} />
    <Burst className={styles.goldBurst} />
    <Burst className={styles.redBurst} />
    <Burst className={styles.iceBurst} />
  </span>;
}
