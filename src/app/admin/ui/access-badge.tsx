import styles from "../admin.module.css";
export function AccessBadge({state,children}:{state:"yes"|"no"|"limited";children:React.ReactNode}){
  return <span className={`${styles.accessBadge} ${state==="yes"?styles.accessYes:state==="no"?styles.accessNo:styles.accessLimited}`}><span aria-hidden="true">{state==="yes"?"✓":state==="no"?"×":"•"}</span>{children}</span>;
}
