import Image from "next/image";
import styles from "./project-truck-image.module.css";

export function ProjectTruckImage({src,contained=false,alt="",onError}:{src:string;contained?:boolean;alt?:string;onError:()=>void}){
 return <span className={styles.frame}>
  <Image src={src} alt={alt} fill sizes={contained?"90vw":"(max-width: 760px) 100vw, 50vw"} className={contained?styles.contain:styles.cover} onError={onError}/>
  <svg className={styles.logo} viewBox="0 0 1536 1024" preserveAspectRatio={contained?"xMidYMid meet":"xMidYMid slice"} aria-hidden="true">
   <image href="/images/brand/logo-master.svg" x="145" y="508" width="100" height="24" preserveAspectRatio="xMidYMid meet"/>
  </svg>
 </span>;
}
