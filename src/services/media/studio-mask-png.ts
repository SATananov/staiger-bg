import sharp from "sharp";
import { MAX_EDITOR_PNG_BYTES, MAX_EDITOR_PIXELS, validEditorDimensions } from "./studio-mask-edit.ts";
/** Strict byte/dimension limits before decoding an operator-edited alpha mask. */
export async function normalizeEditedMask(value: unknown, originalMask: Buffer): Promise<Buffer> {
  if (typeof value !== "string" || !value.length || value.length > Math.ceil(MAX_EDITOR_PNG_BYTES / 3) * 4 || value.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) throw new Error("invalid_mask");
  const bytes = Buffer.from(value,"base64");
  if (bytes.length > MAX_EDITOR_PNG_BYTES || bytes.toString("base64") !== value || !bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) throw new Error("invalid_mask");
  const base = await sharp(originalMask,{limitInputPixels:MAX_EDITOR_PIXELS}).metadata();
  const input = sharp(bytes,{limitInputPixels:MAX_EDITOR_PIXELS,failOn:"warning"});
  const meta = await input.metadata();
  if (meta.format !== "png" || (meta.pages ?? 1) !== 1 || !validEditorDimensions(meta.width ?? 0,meta.height ?? 0) || meta.width !== base.width || meta.height !== base.height) throw new Error("invalid_mask");
  const {data,info} = await input.toColourspace("srgb").ensureAlpha().raw().toBuffer({resolveWithObject:true});
  if (info.channels !== 4 || info.width !== meta.width || info.height !== meta.height) throw new Error("invalid_mask");
  const gray = Buffer.alloc(info.width*info.height);
  for(let i=0,j=0;i<data.length;i+=4,j++) {
    if(data[i] !== data[i+1] || data[i] !== data[i+2] || data[i+3] !== 255) throw new Error("invalid_mask");
    gray[j]=data[i]!;
  }
  return sharp(gray,{raw:{width:info.width,height:info.height,channels:1}}).toColourspace("b-w").png().toBuffer();
}
