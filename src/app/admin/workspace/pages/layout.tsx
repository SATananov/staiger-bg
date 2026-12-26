import type {ReactNode} from "react";
import "./website-workspace.css";

export default function WebsitePagesLayout({children}:{children:ReactNode}){
 return <div className="staiger-website-workspace">{children}</div>;
}
