import "server-only";
import { createHash } from "node:crypto";
import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { legacyPreviewRoot } from "./server";
import references from "./hero-references.json";
export type ReferenceSection = keyof typeof references;
export function isReferenceSection(value:string):value is ReferenceSection {
  return Object.prototype.hasOwnProperty.call(references,value);
}
export async function readHeroReference(section:ReferenceSection) {
  if(process.env.NODE_ENV!=="development")return null;
  try {
    const root=await legacyPreviewRoot();if(!root)return null;
    const reference=references[section],dir=path.join(root,"hero-references"),file=path.join(dir,reference.file);
    if(await realpath(dir)!==dir||await realpath(file)!==file)return null;
    const info=await stat(file);if(!info.isFile()||info.size!==reference.size||info.size>8*1024*1024)return null;
    const bytes=await readFile(file);if(bytes.length!==reference.size||createHash("sha1").update(bytes).digest("hex")!==reference.sha1)return null;
    return {bytes,reference};
  }catch{return null;}
}
export async function availableHeroReferences():Promise<ReferenceSection[]> {
  const available:ReferenceSection[]=[];
  for(const key of ["service","transport","projects"] as const)if(await readHeroReference(key))available.push(key);
  return available;
}
