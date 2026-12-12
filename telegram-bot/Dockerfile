# Follow the layered Python Docker build used in agneljohnd/docker_learn,
# adapted for an Aiogram polling worker (not a Flask/Gunicorn web server).
FROM python:3.12-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

# Install dependencies separately so Docker can cache this layer.
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# Copy the Telegram worker source.
COPY . .

# Run as an unprivileged user.
RUN useradd --create-home --uid 10001 botuser \
    && chown -R botuser:botuser /app
USER botuser

# Aiogram uses long polling; this container does not need an HTTP port.
CMD ["python", "-u", "bot.py"]
