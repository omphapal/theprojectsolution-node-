# Project topic import test report

## Status: not implemented in this workspace

No topic-import frontend workflow, Spring import controller/service, database schema, or isolated API is available here. The project brief requires real PDF/CSV extraction and source-occurrence tracking; those behaviors cannot be verified or represented honestly as a successful import with the current API.

## Required non-production cases

After the existing Spring backend gains an import contract, test valid PDF, valid CSV, invalid/empty/oversized files, duplicate topic titles, repeated source occurrences, missing category, partial failure, retry idempotency, and source-page references. Confirm that imported titles remain drafts/topics, not fabricated full project descriptions. Report detected, imported, duplicate, invalid, review-required, and failed counts from persisted results.

No import test file was uploaded and no database record was created in this task.
