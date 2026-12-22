#!/bin/bash
# รันในคอนเทนเนอร์ e2e: $1 = ชื่อชุด (main|fo) · ผล JSON ที่ /out
set -u
cd /e2e/src
mode="${1:-main}"
if [ "$mode" = "main" ]; then
  E2E_JSON=results-main.json npx playwright test --grep-invert "TC-FO-2" 2>&1 | tee /out/run-main.log
else
  FAILOVER=1 E2E_JSON=results-fo.json npx playwright test --grep "TC-FO-2" 2>&1 | tee /out/run-fo.log
fi
exit ${PIPESTATUS[0]}
