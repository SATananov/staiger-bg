-- Legacy-only metadata fixtures inserted immediately before the Phase 08.4 migration.
INSERT INTO public.media_assets(id,storage_key,sha256,mime_type,byte_size,media_kind,review_status,is_public_approved,
  storage_bucket,original_filename,processing_status,variant_name,source_provenance)
VALUES
 ('00000000-0000-4000-8000-000000000848','phase084/legacy/public.pdf',repeat('8',64),'application/pdf',2048,'document','draft',false,'machine-documents','legacy-public.pdf','review','original',jsonb_build_object('uploaded_by','00000000-0000-4000-8000-000000000101')),
 ('00000000-0000-4000-8000-000000000849','phase084/legacy/private.pdf',repeat('9',64),'application/pdf',4096,'private_document','draft',false,'private-documents','legacy-private.pdf','review','original',jsonb_build_object('uploaded_by','00000000-0000-4000-8000-000000000101'));
SELECT 'PASS PH084-FIX-01 synthetic pre-migration legacy PDF rows inserted' AS result;
