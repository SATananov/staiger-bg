from __future__ import annotations

import ctypes
import hashlib
import json
import os
import sys
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

import numpy as np

import psutil
from PIL import Image, ImageDraw, ImageFilter, ImageOps


EXPECTED_MODEL_SHA256 = "58f621f00f5d756097615970a88a791584600dcf7c45b18a0a6267535a1ebd3c"
EXPECTED_MODEL_MD5 = "7a35a0141cbbc80de11d9c9a28f52697"
MAX_SOURCE_BYTES = 20 * 1024 * 1024
MAX_IMAGE_PIXELS = 40_000_000
MAX_LOGO_BYTES = 512 * 1024
MAX_LOGO_PIXELS = 4_000_000
MIN_AVAILABLE_BYTES = 8 * 1024**3
MODEL_NAME = "birefnet-general"
ENGINE_VERSION = "staiger-studio-segmentation-v2"


class WorkerFailure(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


def digest(path: Path, algorithm: str = "sha256") -> str:
    hasher = hashlib.new(algorithm)
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            hasher.update(chunk)
    return hasher.hexdigest()


@contextmanager
def inference_mutex() -> Iterator[None]:
    if os.name != "nt":
        raise WorkerFailure("configuration")
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.CreateMutexW.restype = ctypes.c_void_p
    handle = kernel.CreateMutexW(None, False, "Local\\STAIGER_BG_BIREFNET_GENERAL_SINGLE_INFERENCE")
    if not handle:
        raise WorkerFailure("configuration")
    acquired = False
    try:
        result = kernel.WaitForSingleObject(ctypes.c_void_p(handle), 0)
        if result in (0x00000000, 0x00000080):  # WAIT_OBJECT_0 / WAIT_ABANDONED
            acquired = True
        else:
            raise WorkerFailure("busy")
        yield
    finally:
        if acquired:
            kernel.ReleaseMutex(ctypes.c_void_p(handle))
        kernel.CloseHandle(ctypes.c_void_p(handle))


def model_file() -> Path:
    home = os.environ.get("U2NET_HOME")
    if not home:
        raise WorkerFailure("configuration")
    path = Path(home) / "models" / MODEL_NAME / f"{MODEL_NAME}.onnx"
    try:
        if not path.is_file() or digest(path) != EXPECTED_MODEL_SHA256 or digest(path, "md5") != EXPECTED_MODEL_MD5:
            raise WorkerFailure("model_unavailable")
    except OSError as exc:
        raise WorkerFailure("model_unavailable") from exc
    return path


def load_source(path: Path) -> Image.Image:
    try:
        if not path.is_file() or path.stat().st_size < 1 or path.stat().st_size > MAX_SOURCE_BYTES:
            raise WorkerFailure("image_decode")
        with Image.open(path) as raw:
            if raw.format not in {"JPEG", "PNG", "WEBP"} or raw.width < 1 or raw.height < 1 or raw.width * raw.height > MAX_IMAGE_PIXELS:
                raise WorkerFailure("image_decode")
            return ImageOps.exif_transpose(raw).convert("RGB")
    except WorkerFailure:
        raise
    except Exception as exc:
        raise WorkerFailure("image_decode") from exc


def segment(source_path: Path, mask_path: Path) -> dict[str, object]:
    # This subprocess must never fetch models, even on a rembg cache miss.
    def deny_network(event: str, args: tuple[object, ...]) -> None:
        if event in {"socket.connect", "socket.getaddrinfo", "urllib.Request"}:
            raise WorkerFailure("model_unavailable")

    sys.addaudithook(deny_network)
    model_file()
    import onnxruntime as ort
    from rembg import new_session, remove
    with inference_mutex():
        memory = psutil.virtual_memory()
        if memory.available < MIN_AVAILABLE_BYTES:
            raise WorkerFailure("memory_pressure")
        model = model_file()
        original = load_source(source_path)
        started = time.perf_counter()
        options = ort.SessionOptions()
        options.intra_op_num_threads = 2
        options.inter_op_num_threads = 1
        options.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
        options.enable_mem_pattern = False
        try:
            session = new_session(MODEL_NAME, providers=["CPUExecutionProvider"], sess_opts=options)
        except ImportError as exc:
            raise WorkerFailure("dependency_missing") from exc
        except Exception as exc:
            raise WorkerFailure("model_unavailable") from exc
        loaded_path = getattr(session.inner_session, "_model_path", None)
        if not loaded_path or Path(loaded_path).resolve() != model.resolve():
            raise WorkerFailure("model_unavailable")
        if session.inner_session.get_providers() != ["CPUExecutionProvider"]:
            raise WorkerFailure("model_unavailable")
        initialized = time.perf_counter()
        try:
            result = remove(original, session=session, only_mask=True)
            if isinstance(result, Image.Image):
                mask = result.convert("L")
            elif isinstance(result, (bytes, bytearray)):
                import io
                with Image.open(io.BytesIO(result)) as opened:
                    mask = opened.convert("L")
            else:
                raise WorkerFailure("segmentation_failed")
        except WorkerFailure:
            raise
        except Exception as exc:
            raise WorkerFailure("segmentation_failed") from exc
        if mask.size != original.size:
            mask = mask.resize(original.size, Image.Resampling.LANCZOS)
        try:
            mask_path.parent.mkdir(parents=True, exist_ok=True)
            mask.save(mask_path, "PNG", optimize=False)
        except Exception as exc:
            raise WorkerFailure("temporary_storage") from exc
        process_memory = psutil.Process().memory_info()
        return {
            "engine_version": ENGINE_VERSION,
            "model": MODEL_NAME,
            "model_sha256": EXPECTED_MODEL_SHA256,
            "model_bytes": model.stat().st_size,
            "providers": session.inner_session.get_providers(),
            "threads": {"intra_op": 2, "inter_op": 1},
            "width": original.width,
            "height": original.height,
            "inference_seconds": round(time.perf_counter() - initialized, 4),
            "session_init_seconds": round(initialized - started, 4),
            "mask_sha256": digest(mask_path),
            "mask_bytes": mask_path.stat().st_size,
            "process_rss_bytes": process_memory.rss,
            "process_peak_working_set_bytes": getattr(process_memory, "peak_wset", None),
            "available_memory_bytes_before": memory.available,
        }


def make_background(size: tuple[int, int], preset: str) -> Image.Image:
    width, height = size
    if preset == "D_light_gray": return Image.new("RGB",size,(235,237,239))
    if preset == "A_pure_white":
        return Image.new("RGB", size, (255, 255, 255))
    if preset == "B_premium_studio":
        top, bottom = (249, 250, 252), (219, 225, 232)
    elif preset == "C_industrial_blue":
        top, bottom = (224, 235, 243), (139, 162, 181)
    else:
        raise WorkerFailure("configuration")
    gradient = np.linspace(0.0, 1.0, height, dtype=np.float32)[:, None, None]
    start = np.asarray(top, dtype=np.float32)[None, None, :]
    end = np.asarray(bottom, dtype=np.float32)[None, None, :]
    pixels = np.rint(start * (1.0 - gradient) + end * gradient)
    return Image.fromarray(np.broadcast_to(pixels, (height, width, 3)).astype(np.uint8), "RGB")


def contact_shadow(mask: Image.Image) -> Image.Image:
    width, height = mask.size
    box = mask.point(lambda pixel: 255 if pixel >= 48 else 0).getbbox()
    shadow = Image.new("RGBA", mask.size, (0, 0, 0, 0))
    if box:
        left, top, right, bottom = box
        object_width = right - left
        y = min(height - 1, bottom + max(2, round(height * 0.006)))
        shadow_height = max(3, round(height * 0.022))
        ImageDraw.Draw(shadow).ellipse(
            (left + round(object_width * 0.08), y - shadow_height // 2,
             right - round(object_width * 0.04), y + shadow_height), fill=(31, 42, 52, 48),
        )
    return shadow.filter(ImageFilter.GaussianBlur(radius=max(2, round(min(width, height) * 0.014))))


def compose(source_path: Path, mask_path: Path, output_path: Path, logo_path: Path,
            preset: str, include_logo_raw: str, width_percent_raw: str,
            opacity_percent_raw: str, margin_percent_raw: str, position: str = "tr") -> dict[str, object]:
    if position not in {a+b for a in "tmb" for b in "lcr"} or preset not in {"D_light_gray","A_pure_white", "B_premium_studio", "C_industrial_blue"} or include_logo_raw not in {"true", "false"}:
        raise WorkerFailure("configuration")
    try:
        width_percent, opacity_percent, margin_percent = map(int, (width_percent_raw, opacity_percent_raw, margin_percent_raw))
    except ValueError as exc:
        raise WorkerFailure("configuration") from exc
    if not 8 <= width_percent <= 24 or not 30 <= opacity_percent <= 90 or not 1 <= margin_percent <= 8:
        raise WorkerFailure("configuration")
    if psutil.virtual_memory().available < 1024**3:
        raise WorkerFailure("memory_pressure")
    original = load_source(source_path)
    try:
        with Image.open(mask_path) as opened_mask:
            mask = opened_mask.convert("L")
    except Exception as exc:
        raise WorkerFailure("artifact_invalid") from exc
    if mask.size != original.size:
        raise WorkerFailure("artifact_invalid")

    background = make_background(original.size, preset).convert("RGBA")
    if preset != "A_pure_white":
        background.alpha_composite(contact_shadow(mask))
    foreground = original.convert("RGBA")
    foreground.putalpha(mask)
    background.alpha_composite(foreground)

    if include_logo_raw == "true":
        try:
            if not logo_path.is_file() or logo_path.stat().st_size < 1 or logo_path.stat().st_size > MAX_LOGO_BYTES:
                raise WorkerFailure("invalid_logo")
            with Image.open(logo_path) as opened_logo:
                if opened_logo.width < 1 or opened_logo.height < 1 or opened_logo.width * opened_logo.height > MAX_LOGO_PIXELS:
                    raise WorkerFailure("invalid_logo")
                logo = opened_logo.convert("RGBA")
        except WorkerFailure:
            raise
        except Exception as exc:
            raise WorkerFailure("invalid_logo") from exc
        maximum_width = max(1, round(original.width * width_percent / 100))
        logo.thumbnail((maximum_width, original.height), Image.Resampling.LANCZOS)
        alpha = logo.getchannel("A").point(lambda value: round(value * opacity_percent / 100))
        logo.putalpha(alpha)
        margin_x = round(original.width * margin_percent / 100)
        margin_y = round(original.height * margin_percent / 100)
        if margin_x + logo.width > original.width or margin_y + logo.height > original.height:
            raise WorkerFailure("invalid_logo")
        x = {"l":margin_x,"c":(original.width-logo.width+1)//2,"r":original.width-margin_x-logo.width}
        y = {"t":margin_y,"m":(original.height-logo.height+1)//2,"b":original.height-margin_y-logo.height}
        background.alpha_composite(logo, (x[position[1]],y[position[0]]))

    try:
        output_path.parent.mkdir(parents=True, exist_ok=True)
        background.convert("RGB").save(output_path, "WEBP", quality=94, method=5)
    except Exception as exc:
        raise WorkerFailure("composition_failed") from exc
    return {
        "model": MODEL_NAME,
        "model_sha256": EXPECTED_MODEL_SHA256,
        "engine_version": ENGINE_VERSION,
        "preset": preset,
        "logo_enabled": include_logo_raw == "true",
        "position": position,
        "logo_width_percent": width_percent,
        "opacity_percent": opacity_percent,
        "margin_percent": margin_percent,
        "width": original.width,
        "height": original.height,
        "output_sha256": digest(output_path),
        "output_bytes": output_path.stat().st_size,
    }


def main() -> None:
    if len(sys.argv) >= 2 and sys.argv[1] == "segment" and len(sys.argv) == 4:
        result = segment(Path(sys.argv[2]), Path(sys.argv[3]))
    elif len(sys.argv) in (11,12) and sys.argv[1] == "compose":
        result = compose(*(Path(arg) for arg in sys.argv[2:6]), *sys.argv[6:])
    else:
        raise WorkerFailure("configuration")
    print(json.dumps(result, separators=(",", ":")))


if __name__ == "__main__":
    try:
        main()
    except WorkerFailure as error:
        print(json.dumps({"error": error.code}), file=sys.stderr)
        raise SystemExit(2)
    except MemoryError:
        print(json.dumps({"error": "memory_pressure"}), file=sys.stderr)
        raise SystemExit(2)
    except ImportError:
        print(json.dumps({"error": "dependency_missing"}), file=sys.stderr)
        raise SystemExit(2)
    except Exception:
        print(json.dumps({"error": "processing_failed"}), file=sys.stderr)
        raise SystemExit(2)
