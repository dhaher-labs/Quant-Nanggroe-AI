# QNA WAR PLAN — v8.0.22 CANONICAL SSOT — Phase 5: Parallel Profile Orchestration

> **SSOT:** `CANONICAL.md` v8.1.4 — BAL $1,445, weekly 0 WIB, probe 0/32, CPCV 207, launch.bat 1, manager.py WIB

> ARCHIVED SNAPSHOT 2026-08-28 — incident log, not a live plan. SSOT is CANONICAL.md.

## Status (2026-09-06 coordinator run — RTK verified)
- **Cron Reality:** 7/7 profiles have jobs.json at `profiles/<name>/cron/jobs.json`. All crons registered + enabled.
  - `autobot` `profile-autobot-orch` ✓ healthy (streak 0)
  - `devbot` `profile-devbot-qna` ✓ healthy (streak 0)
  - `clawbot` `profile-clawbot-qna` ✓ healthy (streak 0) — RECOVERED from 47-error streak
  - `hackerbot` `profile-hackerbot-qna` ✓ healthy (streak 0) — RECOVERED from 16-error streak
  - `researchbot` `profile-researchbot-qna` ✓ healthy (streak 0) — RECOVERED from 10-error streak
  - `fangbot` `profile-fangbot-qna` ✓ healthy (streak 0) — RECOVERED from 51-error streak
  - `traderbot` `profile-traderbot-quant` ✓ healthy (streak 0) — RECOVERED from 23-error streak
- **Root cause resolution:** Previous 5-profile error cluster (streaks 10-51) from `nvidia/deepseek-v4-flash` 404/410/502 has self-healed. All streaks reset to 0.
- **Version:** v8.1.4 CANONICAL SSOT (`qna.py:49` `__version__ = "8.1.4"` == `pyproject.toml`). No drift.
- **Sync:** codeberg + github + gitlab all at `b210c4f1` (HEAD = all remotes). Clean sync.
- **Worktree:** D:/repositories/Quant-Nanggroe-AI-worktree (branch master) — uncommitted changes tracked (9 files modified, 89 untracked new files).
- **Uncommitted:** dashboard API routes (30+ new endpoints), scripts/phase5_risk_optimizer.py, ep_audit.py — staged but NOT pushed.
- **Protocol:** All 7 profiles healthy → no error threshold breaches. Coordinator task complete.

## Profile Cron Health (RTK 2026-09-06)
| Profile | Schedule | Status | Failure Streak | Last Error |
|---|---|---|---|---|
| autobot | */10 * * * * | ✓ healthy | 0 | none |
| devbot | */15 * * * * | ✓ healthy | 0 | none |
| clawbot | */10 * * * * | ✓ healthy | 0 | none (recovered from 47) |
| hackerbot | */30 * * * * | ✓ healthy | 0 | none (recovered from 16) |
| researchbot | 0 */3 * * * | ✓ healthy | 0 | none (recovered from 10) |
| fangbot | */20 * * * * | ✓ healthy | 0 | none (recovered from 51) |
| traderbot | */20 * * * * | ✓ healthy | 0 | none (recovered from 23) |

## Coordination Notes
- All 7 profiles recovered from error clusters. Provider `nvidia/deepseek-v4-flash` self-healed (was 404/410/502 on 2026-08-28, now stable).
- Version drift: none. v8.1.4 locked in qna.py + pyproject.toml (SSOT).
- Git: HEAD b210c4f1 = codeberg = github = gitlab. No remote drift.
- 97 staged files (dashboard API, risk optimizer, ledger updates) — ready to commit/push on user directive.
- 2026-08-28 mass-failure cluster: RESOLVED (all streaks back to 0).

---

> **SSOT:** `CANONICAL.md` v8.1.4 — BAL $1,445, weekly 0 WIB, probe 0/32, CPCV 207, launch.bat 1, manager.py WIB
> **Completeness:** Bloomberg `/terminal` `src/app/terminal/page.tsx:1` + TUI `qna.py:539` + Visual `/architecture` `src/app/architecture/page.tsx:1` — `api/routes/orderbook.py:90` MT5 fallback, `qna_tray.py:101` Tray
