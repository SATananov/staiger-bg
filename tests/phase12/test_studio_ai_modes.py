"""Synthetic model-contract tests, no ONNX weights or inference."""
import hashlib
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
import numpy as np
from PIL import Image

WORKER = Path(__file__).resolve().parents[2] / "scripts" / "studio-worker" / "worker.py"
spec = importlib.util.spec_from_file_location("studio_ai_worker", WORKER)
worker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(worker)

class AiTests(unittest.TestCase):
    def test_preprocessing_matches_benchmark_dimensions_and_dtype(self):
        image = Image.new("RGB", (44,23), (0,128,255))
        for mode, side in (("fast",320),("precise",512)):
            data = worker.ai_prepare(image,mode)
            self.assertEqual(data.shape,(1,3,side,side)); self.assertEqual(data.dtype,np.float32)
            self.assertTrue(data.flags.c_contiguous)
            np.testing.assert_allclose(data[0,:,0,0],(np.array([0,128,255])/255-np.array([.485,.456,.406]))/np.array([.229,.224,.225]),rtol=1e-5)
    def test_mask_shapes_and_validation(self):
        for mode,side in (("fast",320),("precise",512)):
            pred=np.linspace(-4,4,side*side,dtype=np.float32).reshape(1,1,side,side)
            mask=worker.ai_mask(pred,(44,23),mode)
            self.assertEqual(mask.mode,"L"); self.assertEqual(mask.size,(44,23))
            self.assertGreater(mask.getpixel((43,22)),mask.getpixel((0,0)))
            for invalid in (np.zeros_like(pred),pred[:,:,:1,:],np.full_like(pred,np.nan)):
                with self.assertRaises(worker.WorkerFailure): worker.ai_mask(invalid,(44,23),mode)
    def test_union_is_recall_first_not_generative(self):
        a=Image.fromarray(np.array([[255,0,20]],dtype=np.uint8)); b=Image.fromarray(np.array([[0,240,40]],dtype=np.uint8))
        self.assertEqual(list(worker.hybrid_union(a,b).getdata()),[255,240,40]); self.assertEqual(list(a.getdata()),[255,0,20])
        with self.assertRaises(worker.WorkerFailure): worker.hybrid_union(a,Image.new("L",(1,1)))
    def test_missing_and_invalid_weights(self):
        with tempfile.TemporaryDirectory() as d:
            home=Path(d); (home/"models").mkdir()
            for mode in ("fast","precise"):
                with self.assertRaisesRegex(worker.WorkerFailure,"model_unavailable"): worker.ai_model_file(home,mode)
                (home/"models"/worker.AI_MODELS[mode][2]).write_bytes(b"not a model")
                with self.assertRaisesRegex(worker.WorkerFailure,"model_unavailable"): worker.ai_model_file(home,mode)
    def test_compose_cli_all_modes_without_model_files(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d); source=root/"source.png"; mask=root/"mask.png"; logo=root/"logo.png"; out=root/"out.webp"
            Image.new("RGB",(80,60),(30,70,100)).save(source); Image.new("L",(80,60),255).save(mask)
            before=hashlib.sha256(source.read_bytes()).hexdigest()
            for mode in worker.AI_MODELS:
                result=subprocess.run([sys.executable,"-I",str(WORKER),"compose-ai",str(source),str(mask),str(out),str(logo),"D_light_gray","false","18","80","3","tr",mode],capture_output=True,check=True,text=True)
                metrics=json.loads(result.stdout); self.assertEqual(metrics["model"],worker.AI_MODELS[mode][0]); self.assertEqual(metrics["model_sha256"],worker.AI_MODELS[mode][1]); self.assertEqual(metrics["engine_version"],worker.AI_VERSION)
                self.assertEqual(metrics["output_sha256"],hashlib.sha256(out.read_bytes()).hexdigest())
                with Image.open(out) as rendered: self.assertEqual(rendered.size,(80,60))
                self.assertEqual(hashlib.sha256(source.read_bytes()).hexdigest(),before)
