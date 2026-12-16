"""Synthetic mask composition; no inference, database, network or credentials."""
import hashlib
import importlib.util
import sys
import tempfile
import unittest
from pathlib import Path
from PIL import Image, ImageDraw

WORKER = Path(__file__).resolve().parents[2] / "scripts" / "studio-worker" / "worker.py"

spec = importlib.util.spec_from_file_location("studio_worker_preview", WORKER)
worker = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = worker
spec.loader.exec_module(worker)

class CompositionTests(unittest.TestCase):
    def test_composition_preserves_original_and_supports_all_controls(self):
        with tempfile.TemporaryDirectory() as folder:
            folder = Path(folder)
            source, mask, logo = [folder / n for n in ("source.png", "mask.png", "logo.png")]
            Image.new("RGB", (320, 240), (120, 130, 140)).save(source)
            m = Image.new("L", (320, 240), 0)
            ImageDraw.Draw(m).rectangle((95, 70, 220, 180), fill=255)
            m.save(mask)
            Image.new("RGBA", (80, 40), (230, 20, 20, 255)).save(logo)
            before = hashlib.sha256(source.read_bytes()).hexdigest()
            def render(preset, enabled, position="tr", width=18, opacity=80, margin=3):
                output = folder / "output.webp"
                result = worker.compose(source, mask, output, logo, preset, str(enabled).lower(), str(width), str(opacity), str(margin), position)
                self.assertEqual(result["position"], position)
                self.assertEqual(result["logo_enabled"], enabled)
                self.assertEqual(result["output_sha256"], hashlib.sha256(output.read_bytes()).hexdigest())
                self.assertEqual(result["output_bytes"], output.stat().st_size)
                with Image.open(output) as image:
                    self.assertEqual(image.size, (320, 240))
                    # Confirm interior of foreground is still the source (allow WebP loss).
                    if not enabled:
                        self.assertTrue(all(abs(a-b)<10 for a,b in zip(image.convert("RGB").getpixel((150, 100)), (120,130,140))))
                return result["output_sha256"]
            presets = {render(p, False) for p in ("A_pure_white", "B_premium_studio", "C_industrial_blue", "D_light_gray")}
            self.assertEqual(len(presets), 4)
            positions = {render("D_light_gray", True, a+b) for a in "tmb" for b in "lcr"}
            self.assertEqual(len(positions), 9)
            self.assertNotEqual(render("D_light_gray", True, width=8, opacity=30, margin=1), render("D_light_gray", True, width=24, opacity=90, margin=8))
            self.assertEqual(hashlib.sha256(source.read_bytes()).hexdigest(), before)
            with self.assertRaises(worker.WorkerFailure):
                worker.compose(source, mask, folder/"bad.webp", logo, "D_light_gray", "true", "18", "80", "3", "xx")
            self.assertFalse((folder/"bad.webp").exists())

if __name__ == "__main__": unittest.main()
