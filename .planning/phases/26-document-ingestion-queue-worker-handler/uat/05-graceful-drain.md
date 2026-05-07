# Test 5: Worker boot + SIGTERM graceful drain (manual)

This step cannot be safely automated by the driver — it requires sending SIGTERM
to the running worker and observing its drain behavior. Run these commands:

```bash
# 1. Find the worker PID (pnpm worker:dev)
ps aux | grep -E "tsx.*execution.worker" | grep -v grep

# 2. Tail the worker log in another terminal (if not already visible).

# 3. Send SIGTERM
kill -TERM <worker_pid>

# 4. Verify graceful close on BOTH queues. Look for these log lines:
#      [worker] SIGTERM received, closing worker...
#      [worker] Worker closed gracefully
#    Plus an analogous log for kbIngestWorker (shutdown extension at execution.worker.ts:1239).

# 5. Verify in-flight jobs were released cleanly:
psql "$DATABASE_URL" -c "SELECT id, status, source_ref FROM kb_documents WHERE status='processing';"
# Any 'processing' rows here mean the worker died mid-job. They are eligible for
# retry by BullMQ once the worker boots back up (lockDuration: 120000ms).

# 6. Restart worker; confirm any 'processing' rows from step 5 transition to
#    'indexed' or 'failed'.
```

If SIGTERM causes the worker to drop without logging "closed gracefully", the
shutdown handler in execution.worker.ts:1234-1241 is broken — flag as Phase 26 regression.
