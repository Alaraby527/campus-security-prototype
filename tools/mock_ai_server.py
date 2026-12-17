"""
识别服务模拟器（零依赖，仅 Python 标准库）。

用途：没有真实识别服务时，本地联调平台的接入桥。
  python3 tools/mock_ai_server.py            # 监听 127.0.0.1:8000
  VITE_API_BASE=http://127.0.0.1:8000 npm run dev

接口与 docs/api-bridge.md 一致：
  GET  /api/security/events?since=ISO时间   返回 createdAt > since 的事件
  POST /api/security/events/{id}/actions    打印平台回传的处置动作
  POST /api/security/events                 手动注入一条事件（JSON 体）
  GET  /evidence/{name}.svg                 演示截图
"""
import json
import os
import random
import threading
import time
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

HOST = os.environ.get("MOCK_HOST", "127.0.0.1")
PORT = int(os.environ.get("MOCK_PORT", "8000"))
INTERVAL = float(os.environ.get("MOCK_INTERVAL", "20"))

EVENTS = []
LOCK = threading.Lock()
SEQ = [0]

TEMPLATES = [
    {"type": "guard_phone", "level": "L1", "areaName": "监控中心值班位", "buildingName": "安保中心",
     "triggerReason": "值班保安持续低头使用手机超过 60 秒", "confidence": 0.88},
    {"type": "guard_sleep", "level": "L2", "areaName": "东门岗亭", "buildingName": "东门",
     "triggerReason": "岗亭人员静止超过 5 分钟，头部下垂", "confidence": 0.81},
    {"type": "smoke", "level": "L2", "areaName": "3 楼走廊", "buildingName": "教学楼 A",
     "triggerReason": "检测到烟雾扩散，烟感未触发", "confidence": 0.76},
    {"type": "fall", "level": "L2", "areaName": "楼梯口", "buildingName": "教学楼 B",
     "triggerReason": "检测到人员倒地超过 10 秒未起身", "confidence": 0.84},
    {"type": "vehicle_speed", "level": "L1", "areaName": "校内主干道", "buildingName": "西门",
     "triggerReason": "车辆车速约 32km/h，超过校内限速 15km/h", "confidence": 0.9},
    {"type": "fire", "level": "L3", "areaName": "化学实验室", "buildingName": "实验楼",
     "triggerReason": "明火 + 烟感触发 + 温度 68℃", "confidence": 0.95,
     "sensors": {"smoke": "triggered", "temp": "high", "tempValue": 68}},
]

COLORS = {"L1": "#3fb8f5", "L2": "#f5b441", "L3": "#ff5a4e"}


def now_iso():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def make_event(base=None):
    SEQ[0] += 1
    tpl = dict(base or random.choice(TEMPLATES))
    event_id = tpl.pop("id", None) or "AI-%s-%03d" % (time.strftime("%H%M%S"), SEQ[0])
    event = {
        "id": event_id,
        "campusId": "c_east",
        "floor": "-",
        "source": "AI 识别服务",
        "cameraId": "CAM-%02d" % (SEQ[0] % 24 + 1),
        "createdAt": now_iso(),
        "status": "ignored-by-platform",
        "evidence": {
            "snapshotUrl": "/evidence/%s.svg" % event_id,
            "clipUrl": "/evidence/%s.svg" % event_id,
        },
    }
    event.update(tpl)
    return event


def snapshot_svg(event_id):
    with LOCK:
        event = next((e for e in EVENTS if e["id"] == event_id), None)
    label = event["triggerReason"] if event else event_id
    color = COLORS.get(event["level"] if event else "L2", "#f5b441")
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360">'
        '<rect width="640" height="360" fill="#101a1f"/>'
        '<rect x="200" y="90" width="220" height="180" fill="none" stroke="%s" stroke-width="3"/>'
        '<text x="20" y="34" fill="#9fb3bb" font-size="18" font-family="sans-serif">%s</text>'
        '<text x="20" y="340" fill="%s" font-size="16" font-family="sans-serif">%s</text>'
        "</svg>" % (color, event_id, color, label)
    ).encode("utf-8")


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, body=b"", ctype="application/json; charset=utf-8"):
        self.send_response(code)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Accept")
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _json(self, code, data):
        self._send(code, json.dumps(data, ensure_ascii=False).encode("utf-8"))

    def _body(self):
        length = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(length) if length else b"{}"
        try:
            return json.loads(raw.decode("utf-8") or "{}")
        except ValueError:
            return None

    def do_OPTIONS(self):
        self._send(204)

    def do_GET(self):
        url = urlparse(self.path)
        if url.path == "/api/security/events":
            since = parse_qs(url.query).get("since", [""])[0]
            with LOCK:
                data = [e for e in EVENTS if not since or e["createdAt"] > since]
            return self._json(200, data)
        if url.path.startswith("/evidence/") and url.path.endswith(".svg"):
            event_id = url.path[len("/evidence/"):-len(".svg")]
            return self._send(200, snapshot_svg(event_id), "image/svg+xml")
        self._json(404, {"error": "not found"})

    def do_POST(self):
        url = urlparse(self.path)
        body = self._body()
        if body is None:
            return self._json(400, {"error": "invalid json"})
        parts = url.path.strip("/").split("/")
        if url.path == "/api/security/events":
            event = make_event(body if body.get("type") else None)
            with LOCK:
                EVENTS.append(event)
            print("[inject] %s %s %s" % (event["id"], event["type"], event["level"]), flush=True)
            return self._json(201, event)
        if len(parts) == 5 and parts[:3] == ["api", "security", "events"] and parts[4] == "actions":
            print("[action] %s <- %s" % (parts[3], json.dumps(body, ensure_ascii=False)), flush=True)
            return self._json(200, {"ok": True})
        self._json(404, {"error": "not found"})

    def log_message(self, *_):
        pass


def generator():
    for tpl in TEMPLATES[:2]:
        with LOCK:
            EVENTS.append(make_event(tpl))
    while True:
        time.sleep(INTERVAL)
        event = make_event()
        with LOCK:
            EVENTS.append(event)
        print("[auto] %s %s %s" % (event["id"], event["type"], event["level"]), flush=True)


if __name__ == "__main__":
    threading.Thread(target=generator, daemon=True).start()
    print("mock AI server on http://%s:%d (new event every %ss)" % (HOST, PORT, INTERVAL), flush=True)
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
