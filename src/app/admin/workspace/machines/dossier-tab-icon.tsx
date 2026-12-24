type Tab = "overview" | "specifications" | "gallery" | "documents" | "sale" | "rental" | "translations" | "history";
const paths: Record<Tab,string> = {
 overview:"M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
 specifications:"M4 6h16 M4 12h16 M4 18h16 M8 3v6 M15 9v6 M10 15v6",
 gallery:"M3 4h18v16H3z M3 16l5-5 4 4 3-3 6 6 M15 8h.01",
 documents:"M6 3h8l5 5v13H6z M14 3v6h5 M9 13h7 M9 17h7",
 sale:"M3 4h9l9 9-8 8-10-10z M8 8h.01",
 rental:"M4 6h16v15H4z M4 10h16 M8 3v5 M16 3v5 M8 14h3",
 translations:"M3 6h12 M9 3v3 M5 10c2 4 5 6 9 8 M13 6c-1 6-5 11-10 14 M14 21l4-11 4 11 M15 18h6",
 history:"M3 12a9 9 0 1 1 3 7 M3 5v7h7 M12 7v5l4 3"
};
export function DossierTabIcon({name}:{name:Tab}) {
 return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}
