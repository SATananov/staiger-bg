"""Synthetic end-to-end compositor check for edited alpha; no AI or cloud calls."""
import hashlib
import importlib.util
import tempfile
import unittest
from pathlib import Path
from PIL import Image, ImageDraw

WORKER = Path(__file__).resolve().parents[2] / "scripts" / "studio-worker" / "worker.py"
spec = importlib.util.spec_from_file_location("studio_manual_worker", WORKER)
worker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(worker)

class ManualMaskTests(unittest.TestCase):
    def test_restore_and_remove_recompose_original_pixels_without_mutating_sources(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            source, baseline, edited, output = (root / n for n in ("source.png", "base.png", "edited.png", "output.webp"))
            Image.new("RGB", (160, 100), (25, 115, 55)).save(source)
            ai = Image.new("L", (160, 100), 0)
            ImageDraw.Draw(ai).rectangle((15, 15, 65, 85), fill=255)
            ai.save(baseline)
            before_source = hashlib.sha256(source.read_bytes()).hexdigest()
            before_base = hashlib.sha256(baseline.read_bytes()).hexdigest()
            corrected = ai.copy()
            brush = ImageDraw.Draw(corrected)
            brush.rectangle((15, 15, 65, 85), fill=0)
            brush.rectangle((95, 15, 145, 85), fill=255)
            corrected.save(edited)
            worker.compose(source, edited, output, root / "unused-logo.png", "A_pure_white", "false", "18", "80", "3", "tr")
            with Image.open(output) as image:
                self.assertEqual(image.size, (160, 100))
                self.assertTrue(all(abs(a-b) < 10 for a,b in zip(image.getpixel((120, 50)), (25,115,55))))
                self.assertTrue(all(a > 245 for a in image.getpixel((40, 50))))
            self.assertEqual(hashlib.sha256(source.read_bytes()).hexdigest(), before_source)
            self.assertEqual(hashlib.sha256(baseline.read_bytes()).hexdigest(), before_base)
