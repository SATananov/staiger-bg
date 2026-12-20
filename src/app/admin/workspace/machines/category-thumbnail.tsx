import Image from "next/image";
import {homeEditorialCover} from "@/services/industrial-home";
import {MachineThumbnail,type MachinePreview} from "./machine-thumbnail";
import styles from "./category-thumbnail.module.css";

const categoryPhotos: Readonly<Record<string,string>> = {
 "tracked-platforms":"tracked-lifts.webp",
 "trailer-mounted-platforms":"trailer-lifts.webp",
};
export function CategoryThumbnail({slug,label,preview}:{slug:string;label:string;preview?:MachinePreview}){
 const file=Object.hasOwn(categoryPhotos,slug)?categoryPhotos[slug]:undefined;
 const src=slug==="acceptance-sandbox"?"/images/brand/logo.png":file?"/images/demo/categories/"+file:homeEditorialCover(slug==="self-propelled-platforms"?"self-propelled-boom-lifts":slug);
 return src?<span className={styles.cover}><Image src={src} alt="" width={76} height={54} unoptimized/></span>:
  <MachineThumbnail label={label} preview={preview}/>;
}
