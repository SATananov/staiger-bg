export type ContactIconName="phone"|"mail"|"office"|"service"|"mobile";
export function ContactIcon({name}:{name:ContactIconName}) {
 const paths:Record<ContactIconName,React.ReactNode>={
  phone:<path d="M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 2.8a2 2 0 0 1-.6 1.8L7.7 9.6a16 16 0 0 0 6.7 6.7l1.3-1.3a2 2 0 0 1 1.8-.6l2.8.5a2 2 0 0 1 1.7 2z"/>,
  mail:<><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m3 6 9 7 9-7"/></>,
  office:<><path d="M3 22h18M5 22V4l10-2v20M15 8h4v14M8 7h3M8 11h3M8 15h3"/></>,
  service:<><path d="M14.7 6.3a5 5 0 0 0-6.4 6.4L2.8 18.2a2.1 2.1 0 0 0 3 3l5.5-5.5a5 5 0 0 0 6.4-6.4l-3.1 3.1-3-3z"/></>,
  mobile:<><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M10 18h4"/></>
 };
 return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{paths[name]}</svg>;
}
