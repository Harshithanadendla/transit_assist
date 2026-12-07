"""Accessibility image scanner.

mode=demo  -> findings are SIMULATED (derived from a hash of the file, not from image content).
mode=yolo  -> real object detection with ultralytics YOLO. A stock COCO model detects generic objects
              (people, bicycles, cars...) which we report only as *possible obstacles*. To detect ramps,
              potholes or stairs you must train/provide your own weights via YOLO_MODEL_PATH.
Image-quality metrics (size, brightness) are always computed for real with Pillow.
Nothing here can certify that a place is safe or accessible.
"""
import hashlib, os
from PIL import Image, ImageStat

DISCLAIMER = ("This analysis cannot certify that a location is safe or accessible. "
              "Treat it as a prompt for a human check, and report concerns so they can be reviewed.")
CATALOG = [
    ("Possible broken or uneven footpath", "medium", "Look for raised edges or gaps; report it so it can be reviewed."),
    ("Possible blocked ramp", "high", "Avoid relying on this ramp; report the obstruction."),
    ("Stairs without a visible ramp", "medium", "Look for a step-free alternative nearby."),
    ("Possible pothole or surface damage", "medium", "Take care around the damaged area and report it."),
    ("Narrow pathway", "low", "Check whether a wheelchair or mobility aid can pass."),
    ("Accessibility signage visible", "info", "Signage seen; confirm it matches facilities on site."),
]
OBSTACLE_CLASSES = {"bicycle", "motorcycle", "car", "truck", "bus", "bench", "potted plant", "fire hydrant",
                    "stop sign", "suitcase", "backpack", "umbrella", "dog", "person"}


def quality(path):
    with Image.open(path) as im:
        w, h = im.size
        b = ImageStat.Stat(im.convert("L")).mean[0]
    notes = []
    if b < 50:
        notes.append("Image looks very dark; results are unreliable.")
    if b > 220:
        notes.append("Image looks overexposed; results are unreliable.")
    if min(w, h) < 320:
        notes.append("Image resolution is low.")
    return {"width": w, "height": h, "brightness": round(b), "notes": notes}


def analyze(path):
    q = quality(path)
    mode = os.getenv("SCANNER_MODE", "demo").lower()
    weights = os.getenv("YOLO_MODEL_PATH", "")
    if mode == "yolo":
        try:
            from ultralytics import YOLO
            model = YOLO(weights or "yolov8n.pt")
            res = model(path, verbose=False)[0]
            finds = []
            for b in res.boxes:
                name = res.names[int(b.cls)]
                custom = bool(weights)
                if custom or name in OBSTACLE_CLASSES:
                    finds.append({"label": name if custom else f"Possible obstacle: {name}", "severity": "medium",
                                  "confidence": round(float(b.conf), 2),
                                  "observation": f"Model detected '{name}'.",
                                  "action": "Verify on site and report if it blocks the path.",
                                  "bbox": [round(float(v)) for v in b.xyxy[0]]})
            return {"mode": "yolo", "simulated": False, "quality": q, "findings": finds, "disclaimer": DISCLAIMER,
                    "note": "" if finds else "No barrier-type objects detected. This does NOT mean the path is accessible."}
        except Exception as e:  # missing package / weights
            return {"mode": "unavailable", "simulated": False, "quality": q, "findings": [], "disclaimer": DISCLAIMER,
                    "note": f"YOLO mode is set but could not run ({type(e).__name__}). Install ultralytics and set YOLO_MODEL_PATH."}
    h = int(hashlib.sha256(open(path, "rb").read()).hexdigest(), 16)
    picks = {h % 6, (h // 7) % 6, (h // 53) % 6}
    finds = [{"label": CATALOG[i][0], "severity": CATALOG[i][1], "confidence": None,
              "observation": "SIMULATED finding for demonstration; not derived from the image content.",
              "action": CATALOG[i][2]} for i in sorted(picks)]
    return {"mode": "demo", "simulated": True, "quality": q, "findings": finds, "disclaimer": DISCLAIMER,
            "note": "DEMO MODE: no vision model is connected, so these findings are simulated. Set SCANNER_MODE=yolo to use a real model."}
