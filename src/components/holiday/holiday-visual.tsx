import { HolidayScenes } from "./holiday-scenes";

import photoStyles from "./winter-photo.module.css";
import type {CSSProperties} from "react";
import styles from "./holiday.module.css";
function WinterIllustration({santa}:{santa:boolean}){
 return <svg className={styles.art} viewBox="0 0 520 180" aria-hidden="true">
 <defs>
 <linearGradient id="winterSky" x2="0" y2="1"><stop stopColor="#284c70"/><stop offset="1" stopColor="#102d48"/></linearGradient>
 <linearGradient id="winterMoon" x2="1" y2="1"><stop stopColor="#fff8d8"/><stop offset="1" stopColor="#e9b86a"/></linearGradient>
 </defs>
 <rect width="520" height="180" rx="14" fill="url(#winterSky)"/>
 <circle cx="395" cy="61" r="44" fill="url(#winterMoon)" opacity=".93"/>
 {Array.from({length:28},(_,i)=><circle key={i} cx={(i*73+19)%510} cy={(i*37+9)%130} r={i%4===0?1.8:1} fill="#e1efff" opacity=".8"/>)}
 <path d="M0 151 45 132 81 140 113 119 146 135 187 112 225 133 263 115 320 137 365 123 413 136 466 112 520 135V180H0Z" fill="#20435e"/>
 <g fill="#102c43">
 <path d="M0 159h25v-20h35v-16h5v16h27v20h14v-27h27v-19h4v19h20v27h26v-31h39v31h28v-22h31v22h32v21H0z"/>
 <path d="M320 163v-23h27v-12h5v12h29v23h18v-37h30v-9h4v9h23v37h20v-24h44v41H320z"/>
 </g>
 <g fill="#edc47d" opacity=".85">{Array.from({length:17},(_,i)=><rect key={i} x={12+i*30} y={151-(i%3)*6} width="4" height="3" rx="1"/>)}</g>
 <path d="M0 169 Q80 157 163 169T320 168T520 164V180H0Z" fill="#d6e5f1" opacity=".8"/>
 {santa&&<g className={styles.sleigh} transform="translate(145 37)">
 <g fill="none" stroke="#f1ca83" strokeWidth="1.6" strokeLinecap="round">
 <path d="M75 41Q124 50 166 32M75 44Q122 56 166 36"/>
 </g>
 <g transform="translate(148 9)" fill="#c59663" stroke="#805737" strokeWidth="1.2" strokeLinejoin="round">
 <path d="M9 29q-7-8-4-15l8 6q14-5 25 0l6-9 5-7 9 2 4 5-12 3-7 15-8 4-5 13h-4l2-14-13 1-7 12H5l5-16z"/>
 <path d="M46 8 41 2 41 -5 45 0 49 2 50 -5M53 6 55 0 61 -4 59 2 64 0" fill="none" stroke="#d6ad75" strokeWidth="2"/>
 <circle cx="55" cy="9" r="1.3" fill="#122d43"/>
 </g>
 <path d="M-5 45q17 8 48 6l27-7 9-11 5 2q-6 28-29 31H18Q2 60-5 45z" fill="#d51f32" stroke="#f3bf72" strokeWidth="2"/>
 <path d="M-9 68q5 9 19 9h54q15 0 22-10M15 64v12m40-12v12" fill="none" stroke="#efc77c" strokeWidth="2.5" strokeLinecap="round"/>
 <path d="M17 45q-4-16 7-23l18 1 11 22z" fill="#c91e30" stroke="#f6eee2" strokeWidth="3"/>
 <circle cx="32" cy="17" r="10" fill="#f1c39a"/>
 <path d="M22 18q3 14 12 13 9-4 9-14-6 8-12 4z" fill="#fff5e8"/>
 <path d="M20 12q2-15 17-17l10 8-15 5z" fill="#d51f32" stroke="#fff3e1" strokeWidth="2"/>
 <circle cx="46" cy="3" r="3" fill="#fff3e1"/>
 <path d="m43 28 15 7 11-2" stroke="#f6eee2" strokeWidth="5" strokeLinecap="round" fill="none"/>
 <path d="M0 42q-3-15 8-19 12 2 12 18z" fill="#ad8053" stroke="#e0b875" strokeWidth="2"/>
 </g>}
 </svg>;
}
export function Snowfall() {
  return <div className={photoStyles.motionSnow} aria-hidden="true">
    {Array.from({length: 64}, (_, i) => {
      const layer = i % 3;
      const vars = {
        "--x": ((i * 43 + 11) % 103) + "%",
        "--size": (layer === 0 ? 2 + i % 3 : layer === 1 ? 5 + i % 4 : 9 + i % 5) + "px",
        "--duration": (layer === 0 ? 19 + i % 7 : layer === 1 ? 12 + i % 6 : 8 + i % 5) + "s",
        "--delay": (-((i * 13) % 29)) + "s",
        "--drift": (35 + layer * 45 + i % 30) + "px",
        "--sway": (8 + i % 15) + "px"
      } as CSSProperties;
      return <i key={i} className={layer === 2 ? photoStyles.nearFlake : layer === 1 ? photoStyles.midFlake : photoStyles.farFlake} style={vars} />;
    })}
  </div>;
}
export function WinterArt({santa}:{santa:boolean}) {
  if (!santa) return <WinterIllustration santa={false}/>;
  return <HolidayScenes/>;
}