from __future__ import annotations

import math
from dataclasses import dataclass
from pathlib import Path
from uuid import uuid4

import cv2
import numpy as np
from flask import Flask, jsonify, render_template, request, send_from_directory

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "outputs"
OUT_DIR.mkdir(exist_ok=True)

app = Flask(__name__, template_folder=str(ROOT / "templates"), static_folder=str(ROOT / "static"))


@dataclass
class Device:
    kind: str
    x: int
    y: int
    w: int
    h: int
    score: float


def _classify(contour: np.ndarray, area: float, w: int, h: int) -> tuple[str, float]:
    perimeter = cv2.arcLength(contour, True)
    if perimeter <= 0:
        return "배관", 0.2

    circularity = 4 * math.pi * area / (perimeter * perimeter)
    extent = area / max(1.0, (w * h))
    ratio = w / max(1, h)

    if ratio > 4.0 or ratio < 0.25:
        return "배관", 0.92
    if circularity > 0.75 and 0.75 <= ratio <= 1.25:
        return "탱크", 0.9
    if 1.4 <= ratio <= 3.8 and extent > 0.45:
        return "수조", 0.82
    if 0.8 <= ratio <= 1.4 and 0.4 < circularity <= 0.75:
        return "송풍기", 0.72
    if 0.7 <= ratio <= 1.5:
        return "펌프", 0.65
    return "배관", 0.5


def detect_devices(image_bgr: np.ndarray) -> list[Device]:
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    blur = cv2.GaussianBlur(gray, (5, 5), 0)
    bw = cv2.adaptiveThreshold(
        blur,
        255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY_INV,
        41,
        7,
    )

    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3))
    cleaned = cv2.morphologyEx(bw, cv2.MORPH_OPEN, kernel, iterations=1)

    contours, _ = cv2.findContours(cleaned, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    devices: list[Device] = []
    for contour in contours:
        area = cv2.contourArea(contour)
        if area < 220:
            continue
        x, y, w, h = cv2.boundingRect(contour)
        kind, score = _classify(contour, area, w, h)
        devices.append(Device(kind=kind, x=x, y=y, w=w, h=h, score=score))

    devices.sort(key=lambda d: (d.y, d.x))
    return devices[:120]


def render_scada(image_bgr: np.ndarray, devices: list[Device]) -> np.ndarray:
    h, w = image_bgr.shape[:2]
    canvas = np.full((h, w, 3), (10, 24, 40), dtype=np.uint8)

    for x in range(0, w, 40):
        cv2.line(canvas, (x, 0), (x, h), (24, 47, 72), 1)
    for y in range(0, h, 40):
        cv2.line(canvas, (0, y), (w, y), (24, 47, 72), 1)

    palette = {
        "탱크": (255, 210, 0),
        "수조": (120, 255, 90),
        "송풍기": (0, 165, 255),
        "펌프": (150, 110, 255),
        "배관": (255, 220, 100),
    }

    for d in devices:
        c = palette.get(d.kind, (200, 200, 200))
        cx, cy = d.x + d.w // 2, d.y + d.h // 2

        if d.kind == "탱크":
            r = min(d.w, d.h) // 2
            cv2.circle(canvas, (cx, cy), r, c, 2)
            cv2.line(canvas, (cx, cy - r), (cx, cy + r), c, 2)
        elif d.kind == "수조":
            cv2.rectangle(canvas, (d.x, d.y), (d.x + d.w, d.y + d.h), c, 2)
            cv2.line(canvas, (d.x + 6, cy), (d.x + d.w - 6, cy), c, 2)
        elif d.kind == "송풍기":
            r = min(d.w, d.h) // 2
            cv2.circle(canvas, (cx, cy), r, c, 2)
            for ang in [0, 120, 240]:
                rad = math.radians(ang)
                tx = cx + int((r - 4) * math.cos(rad))
                ty = cy + int((r - 4) * math.sin(rad))
                cv2.line(canvas, (cx, cy), (tx, ty), c, 2)
        elif d.kind == "펌프":
            cv2.rectangle(canvas, (d.x, d.y + d.h // 4), (d.x + d.w, d.y + d.h * 3 // 4), c, 2)
            cv2.circle(canvas, (cx, d.y + d.h // 4), max(6, min(d.w, d.h) // 5), c, 2)
        else:
            cv2.line(canvas, (d.x, cy), (d.x + d.w, cy), c, 3)
            cv2.line(canvas, (d.x + d.w - 10, cy - 8), (d.x + d.w, cy), c, 2)
            cv2.line(canvas, (d.x + d.w - 10, cy + 8), (d.x + d.w, cy), c, 2)

        label = f"{d.kind} {d.score:.2f}"
        cv2.rectangle(canvas, (d.x, max(0, d.y - 18)), (d.x + 88, d.y), (20, 38, 62), -1)
        cv2.putText(canvas, label, (d.x + 2, max(12, d.y - 4)), cv2.FONT_HERSHEY_SIMPLEX, 0.35, (220, 235, 250), 1, cv2.LINE_AA)

    cv2.rectangle(canvas, (0, 0), (w, 34), (14, 31, 54), -1)
    cv2.putText(canvas, "SCADA Auto Layout (Python/OpenCV)", (10, 22), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (150, 220, 255), 1, cv2.LINE_AA)
    return canvas


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/outputs/<path:name>")
def output_file(name: str):
    return send_from_directory(OUT_DIR, name)


@app.post("/api/analyze")
def analyze():
    file = request.files.get("file")
    if not file:
        return jsonify({"error": "업로드 파일이 없습니다."}), 400

    raw = file.read()
    if not raw:
        return jsonify({"error": "빈 파일입니다."}), 400

    arr = np.frombuffer(raw, dtype=np.uint8)
    image = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if image is None:
        return jsonify({"error": "이미지 디코딩 실패"}), 400

    devices = detect_devices(image)
    rendered = render_scada(image, devices)

    fid = uuid4().hex
    out_name = f"{fid}_scada.png"
    out_path = OUT_DIR / out_name
    cv2.imwrite(str(out_path), rendered)

    return jsonify({
        "resultImage": f"/outputs/{out_name}",
        "deviceCount": len(devices),
        "devices": [d.__dict__ for d in devices],
    })


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8000, debug=True)
