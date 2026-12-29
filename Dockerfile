FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg tzdata && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY backend/ backend/
COPY frontend/ frontend/
RUN mkdir -p /state && chown 1000:1000 /state
USER 1000:1000
HEALTHCHECK --interval=30s --timeout=5s CMD python -c "import urllib.request as u; u.urlopen('http://127.0.0.1:58193/home/',timeout=3)"
CMD ["python","-B","backend/app.py"]
