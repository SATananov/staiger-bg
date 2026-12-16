import { sha256, assertTrustedEntityId } from "./object-path.ts";
import { STUDIO_AI_IDENTITIES, STUDIO_AI_ENGINE_VERSION, isStudioAiMode, type StudioAiMode } from "./studio-ai-modes.ts";
import { validateStudioRenderSettings, type StudioRenderSettings } from "./studio-preview-settings.ts";
import { MAX_EDITOR_PNG_BYTES, validEditorDimensions } from "./studio-mask-edit.ts";
export const STUDIO_VERSION_LIMIT = 10;
export const isDigest = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
export function studioVersionKey(input: {machineId:string;sourceId:string;sourceSha256:string;logoSha256:string;mode:StudioAiMode;settings:StudioRenderSettings;baseMask:Buffer;editedMask:Buffer|null;outputSha256:string}):string {
  assertTrustedEntityId(input.machineId);assertTrustedEntityId(input.sourceId);
  if(!isStudioAiMode(input.mode)||![input.sourceSha256,input.logoSha256,input.outputSha256].every(isDigest))throw new Error("invalid_identity");
  for(const mask of [input.baseMask,input.editedMask])if(mask!==null&&(mask.length<8||mask.length>MAX_EDITOR_PNG_BYTES))throw new Error("invalid_mask");
  return sha256(Buffer.from(JSON.stringify({version:1,engine:STUDIO_AI_ENGINE_VERSION,machine:input.machineId.toLowerCase(),source:input.sourceId.toLowerCase(),sourceSha256:input.sourceSha256,logoSha256:input.logoSha256,model:STUDIO_AI_IDENTITIES[input.mode],settings:validateStudioRenderSettings(input.settings),base:sha256(input.baseMask),edit:input.editedMask?sha256(input.editedMask):null,output:input.outputSha256})));
}
export function studioVersionObjectKey(sourceId:string,key:string):string {
  assertTrustedEntityId(sourceId);if(!isDigest(key))throw new Error("invalid_identity");return `studio/${sourceId.toLowerCase()}/${key}.webp`;
}
export function decodeStoredMask(value:unknown,digest:unknown):Buffer {
  if(typeof value!=="string"||value.length>Math.ceil(MAX_EDITOR_PNG_BYTES/3)*4||!isDigest(digest)||! /^[A-Za-z0-9+/]+={0,2}$/.test(value)||value.length%4!==0)throw new Error("invalid_mask");
  const bytes=Buffer.from(value,"base64");if(bytes.length<8||bytes.length>MAX_EDITOR_PNG_BYTES||bytes.toString("base64")!==value||!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||sha256(bytes)!==digest)throw new Error("invalid_mask");return bytes;
}
export function canSaveStudioOutput(previewSha:unknown,outputSha:string,width:number,height:number):boolean {
  return isDigest(previewSha)&&previewSha===outputSha&&validEditorDimensions(width,height);
}
