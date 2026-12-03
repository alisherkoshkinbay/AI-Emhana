"""
AI Емхана — Python AI service.   Run:  python server.py   (port 8001)

  GET  /health   -> {"ok": true, "model": ..., "metrics": {...}}
  POST /predict  {"texts": ["тамағым ауырады"]} -> {"probs": [{"ent": 0.91, ...}]}

Only the Node.js backend calls it (127.0.0.1). It never sees names or contacts — only complaint text.
If this service is not running, the backend uses its own Naive Bayes model, so the app keeps working.
Standard-library HTTP server: the only dependency is scikit-learn.
"""
import json, os, sys, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from model import TriageModel

t0 = time.time()
MODEL = TriageModel()
print(f"[ai-service] {MODEL.name}: {MODEL.trained_on} examples, holdout accuracy {MODEL.metrics['accuracy']}, "
      f"macro-F1 {MODEL.metrics['macro_f1']} ({time.time() - t0:.1f}s)", flush=True)


class Handler(BaseHTTPRequestHandler):
    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            return self._json(200, {"ok": True, "model": MODEL.name, "classes": MODEL.classes, "trained_on": MODEL.trained_on, "metrics": MODEL.metrics})
        self._json(404, {"error": "not found"})

    def do_POST(self):
        if self.path != "/predict":
            return self._json(404, {"error": "not found"})
        try:
            n = int(self.headers.get("Content-Length", "0"))
            if n > 100_000:
                return self._json(413, {"error": "too large"})
            texts = json.loads(self.rfile.read(n) or b"{}").get("texts")
            if not isinstance(texts, list) or not texts or len(texts) > 20 or not all(isinstance(t, str) and 0 < len(t) <= 2000 for t in texts):
                return self._json(400, {"error": "texts: 1–20 strings, up to 2000 chars"})
            self._json(200, {"model": MODEL.name, "probs": MODEL.predict(texts)})
        except (ValueError, json.JSONDecodeError):
            self._json(400, {"error": "bad json"})

    def log_message(self, *args):   # quiet
        pass


if __name__ == "__main__":
    port = int(os.environ.get("AI_SERVICE_PORT", "8001"))
    srv = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"[ai-service] http://127.0.0.1:{port}", flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        sys.exit(0)
