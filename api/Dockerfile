FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app
COPY api/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt
RUN mkdir -p /app/server /app/site
COPY api/main.py /app/server/main.py
COPY index.html login.html styles.css login.css script.js login.js ai-config.js manifest.json icon.svg sw.js /app/site/
ENV STATIC_DIR=/app/site

EXPOSE 8080
CMD ["python", "/app/server/main.py"]
