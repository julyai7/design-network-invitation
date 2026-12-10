.PHONY: dev
# Serve on :5173 — already in the whales backend's CORS allowlist, so no backend change is needed.
dev:
	python3 -m http.server 5173 --bind 127.0.0.1
