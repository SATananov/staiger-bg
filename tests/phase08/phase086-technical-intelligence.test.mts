import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { extractPdfNativeText, PdfExtractionError } from "../../src/services/technical-intelligence/pdf-native-extraction.ts";

function pdfWithText(text: string): Uint8Array {
  const escaped=text.replaceAll("\\","\\\\").replaceAll("(","\\(").replaceAll(")","\\)");
  const stream=Buffer.from(`BT /F1 12 Tf 72 720 Td (${escaped}) Tj ET`,'ascii');
  const objects=[
    Buffer.from('<< /Type /Catalog /Pages 2 0 R >>','ascii'),
    Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>','ascii'),
    Buffer.from('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>','ascii'),
    Buffer.concat([Buffer.from(`<< /Length ${stream.length} >>\nstream\n`,'ascii'),stream,Buffer.from('\nendstream','ascii')]),
    Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','ascii'),
  ];
  const chunks:Buffer[]=[Buffer.from('%PDF-1.4\n','ascii')];const offsets=[0];let length=chunks[0]!.length;
  objects.forEach((object,index)=>{offsets.push(length);const wrapped=Buffer.concat([Buffer.from(`${index+1} 0 obj\n`,'ascii'),object,Buffer.from('\nendobj\n','ascii')]);chunks.push(wrapped);length+=wrapped.length;});
  const xrefOffset=length;let xref=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`;
  for(const offset of offsets.slice(1))xref+=`${String(offset).padStart(10,'0')} 00000 n \n`;
  xref+=`trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;chunks.push(Buffer.from(xref,'ascii'));
  return Uint8Array.from(Buffer.concat(chunks));
}

test("extracts text and stable page-line coordinates from a synthetic native-text PDF",async()=>{
  const result=await extractPdfNativeText(pdfWithText("STAIGER SPEC 1750 kg"));
  assert.equal(result.resultClass,"native_text");assert.equal(result.pages.length,1);assert.equal(result.pages[0]?.text,"STAIGER SPEC 1750 kg");
  assert.equal(result.pages[0]?.lines[0]?.id,"p1-l1");assert.ok(result.pages[0]!.lines[0]!.bbox.width>0);assert.equal(result.textCharacters,"STAIGER SPEC 1750 kg".length);
});
test("classifies a PDF without an embedded text layer without invoking OCR",async()=>{
  const result=await extractPdfNativeText(pdfWithText(""));assert.equal(result.resultClass,"no_native_text");assert.equal(result.textCharacters,0);assert.equal(result.pages[0]?.lines.length,0);
});
test("rejects oversized input and already-cancelled work",async()=>{
  await assert.rejects(()=>extractPdfNativeText(new Uint8Array(25*1024*1024+1)),error=>error instanceof PdfExtractionError&&error.code==="unsupported_pdf");
  const controller=new AbortController();controller.abort();await assert.rejects(()=>extractPdfNativeText(pdfWithText("x"),controller.signal),error=>error instanceof PdfExtractionError&&error.code==="cancelled");
});
test("keeps extraction endpoints and migration boundaries explicit",()=>{
  const root=new URL("../../",import.meta.url);const migration=readFileSync(new URL("../../supabase/migrations/20261212000700_phase086_document_intelligence.sql",import.meta.url),"utf8");
  const route=readFileSync(new URL("../../src/app/api/admin/intelligence/[runId]/process/route.ts",import.meta.url),"utf8");
  assert.match(migration,/CREATE TABLE public\.document_extraction_runs/);assert.match(migration,/CREATE TABLE public\.technical_specification_candidates/);assert.match(migration,/phase082_save_machine_specifications/);assert.match(migration,/owner_only/);
  assert.match(route,/createHash\("sha256"\)/);assert.match(route,/phase086_extraction_cancel_requested/);assert.doesNotMatch(route,/tesseract|mammoth|exceljs/i);
  assert.ok(root.pathname.endsWith("/staiger-bg/") || root.pathname.endsWith("/workspace/"));
});
