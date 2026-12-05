.PHONY: serve build help

serve: build
	python3 -m http.server -d site 8000

build:
	uv run build.py

help:
	@echo "serve  Build and serve the site on http://localhost:8000 (default)"
	@echo "build  Render post/*.md into site/"
	@echo "help   Show available targets"
