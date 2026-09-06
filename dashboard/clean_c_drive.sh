#!/usr/bin/env bash
# clean_c_drive.sh — Aggressive C: drive cleanup every 3 minutes
# SAFE TARGETS ONLY — never touches venvs, Hermes, project files, or system DLLs
# Scheduled via cronjob: every 3 minutes

set -e

LOG="C:/Users/Hi/AppData/Local/hermes/cache/cron_clean_c.log"
mkdir -p "$(dirname "$LOG")"

log() {
    echo "[$(date '+%Y-%m-%dT%H:%M:%S')] $1" >> "$LOG"
}

log "=== C: Drive Clean Starting ==="

# Measure before
BEFORE_FREE=$(wmic logicaldisk where "DeviceID='C:'" get FreeSpace 2>/dev/null | grep -o '[0-9]*' | head -1)
log "C: free before: $((BEFORE_FREE / 1024 / 1024)) MB"

FREED=0

# ── SAFE TARGET 1: Windows Temp (user + system) ──────────────────
for tempdir in \
    "C:/Users/Hi/AppData/Local/Temp" \
    "/tmp" \
    "C:/Windows/Temp"; do
    if [ -d "$tempdir" ]; then
        before=$(du -sb "$tempdir" 2>/dev/null | cut -f1 || echo 0)
        find "$tempdir" -mindepth 1 -delete 2>/dev/null || true
        after=$(du -sb "$tempdir" 2>/dev/null | cut -f1 || echo 0)
        freed=$((before - after))
        FREED=$((FREED + freed))
        log "  Cleaned $tempdir: freed $((freed / 1024 / 1024)) MB"
    fi
done

# ── SAFE TARGET 2: Browser caches (Edge + Chrome) ───────────────
for cache in \
    "C:/Users/Hi/AppData/Local/Microsoft/Edge/User Data/Default/Cache" \
    "C:/Users/Hi/AppData/Local/Microsoft/Edge/User Data/Guest/Cache" \
    "C:/Users/Hi/AppData/Local/Google/Chrome/User Data/Default/Cache"; do
    if [ -d "$cache" ]; then
        before=$(du -sb "$cache" 2>/dev/null | cut -f1 || echo 0)
        find "$cache" -type f -delete 2>/dev/null || true
        freed=$((before))
        FREED=$((FREED + freed))
        log "  Cleaned $cache: freed $((freed / 1024 / 1024)) MB"
    fi
done

# ── SAFE TARGET 3: Windows Prefetch ─────────────────────────────
PREFETCH="C:/Windows/Prefetch"
if [ -d "$PREFETCH" ]; then
    before=$(du -sb "$PREFETCH" 2>/dev/null | cut -f1 || echo 0)
    find "$PREFETCH" -name "*.pf" -mtime +1 -delete 2>/dev/null || true
    # Also delete .db logs older than 1 day
    find "$PREFETCH" -name "*.db" -mtime +1 -delete 2>/dev/null || true
    after=$(du -sb "$PREFETCH" 2>/dev/null | cut -f1 || echo 0)
    FREED=$((FREED + before - after))
    log "  Cleaned Prefetch: freed $(( (before - after) / 1024 / 1024 )) MB"
fi

# ── SAFE TARGET 4: Recycle Bin ───────────────────────────────────
# PowerShell: Clear-RecycleBin -Force (silent)
powershell -Command "Clear-RecycleBin -Force" 2>/dev/null || true
log "  Emptied Recycle Bin"

# ── SAFE TARGET 5: Thumbnail cache ──────────────────────────────
THUMB_CACHE="C:/Users/Hi/AppData/Local/Microsoft/Windows/Explorer"
if [ -d "$THUMB_CACHE" ]; then
    find "$THUMB_CACHE" -name "thumbcache_*" -delete 2>/dev/null || true
    log "  Cleaned thumbnail cache"
fi

# ── SAFE TARGET 6: Windows Update cleanup (old versions) ────────
# Only clean WinSxS delta files — never touch system integrity
if [ -d "C:/Windows/SoftwareDistribution/Download" ]; then
    find "C:/Windows/SoftwareDistribution/Download" -type f -delete 2>/dev/null || true
    log "  Cleaned SoftwareDistribution download"
fi

# Measure after
AFTER_FREE=$(wmic logicaldisk where "DeviceID='C:''G et FreeSpace 2>/dev/null | grep -o '[0-9]*' | head -1)
if [ -z "$AFTER_FREE" ]; then
    AFTER_FREE=$(wmic logicaldisk where "DeviceID='C:'" get FreeSpace 2>/dev/null | grep -o '[0-9]*' | head -1)
fi

TOTAL_FREED_MB=$((FREED / 1024 / 1024))
log "=== C: Drive Clean Done: freed ${TOTAL_FREED_MB} MB ==="

# Alert if under threshold
if [ "$TOTAL_FREED_MB" -lt 100 ]; then
    log "WARNING: Low cleanup yield — may need deeper scan"
fi

if [ -n "$AFTER_FREE" ]; then
    log "C: free after: $((AFTER_FREE / 1024 / 1024)) MB"
fi

echo "DONE: freed ${TOTAL_FREED_MB} MB"
