# ZeroQ — Powered by ElimuNova

**Smart Admissions. A Brighter Future.**

ZeroQ is an additive Grade 9-to-Grade 10 admissions and reporting workflow inside ElimuNova. It reuses the existing React 18 frontend, Flask API, SQLAlchemy/PostgreSQL database, JWT authentication, school records, users, student applications, student records, guardian relationships, and audit logs.

## Repository inspection

- Frontend: React 18 JavaScript, React Router, react-scripts, CSS, npm.
- Backend: Python Flask, Flask-SQLAlchemy, Flask-Migrate, Flask-JWT-Extended.
- Database: PostgreSQL.
- Auth: existing users table and JWT; no Supabase Auth or auth.users.
- Storage: no configured private object-storage client or private document bucket.
- Existing ZeroQ: zeroq_passes and zeroq_scans, secure student QR issuance, school-scoped scan validation, arrival queue, and camera scanner.

## Implemented routes

| Route | Access | Purpose |
|---|---|---|
| /zeroq | Public | KJSEA index + parent phone placement lookup and reporting-slot booking |
| /student/zeroq | Student JWT | Issue, view and revoke the student's QR admission pass |
| /parent/zeroq | Parent JWT | Read-only progress for linked children; no QR bearer token |
| /admin/zeroq | Existing school admin/principal roles | Admissions overview |
| /admin/zeroq/queue | Existing school admin/principal roles | Arrival queue |
| /admin/zeroq/scanner | Existing school admin/principal roles | Camera QR scanner and admission completion |
| /admin/zeroq/officer | Existing admin roles + ZeroQ officer membership | Applicant list, document review, reporting-slot management |
| /admin/zeroq/principal | Existing admin roles + ZeroQ principal membership | Placement/document/admission metrics and recent audit activity |
| /gate | gate_officer JWT + ZeroQ gate membership | Gate Mode camera/manual scanning and offline queue |

The public lookup requires both the KJSEA index and normalized Kenyan parent phone. It returns only safe placement/application status, document review states, school name, and reporting slot. It never returns a QR bearer token or private document URL. The student account remains the only place that can issue and display the QR token.

## Database additions

Existing schools, users, students, student_applications, application_documents, and audit_logs are reused. The Alembic revision 20261220zeroq1 adds only:

| Table | Purpose |
|---|---|
| zeroq_staff | Maps an existing user to a school-specific ZeroQ role: officer, gate, or principal. |
| zeroq_placements | Links an existing application to KJSEA index and parent phone; stores placement status and selected slot. |
| zeroq_reporting_slots | School reporting windows and capacity. |
| zeroq_document_reviews | Review status/note/checker for an existing application_documents row. |

The earlier revision 718717373009 created zeroq_passes and zeroq_scans. No existing table or column is altered by the new revision.

## Staff setup

Create staff accounts through the existing ElimuNova user/auth workflow, assign their existing school and role, then add the ZeroQ membership row. For example:

    -- Replace the IDs with existing users.id and schools.id.
    INSERT INTO zeroq_staff (user_id, school_id, role, created_at)
    VALUES
      (101, 12, 'officer', NOW()),
      (102, 12, 'principal', NOW()),
      (103, 12, 'gate', NOW());

The gate account must have the existing users.role value gate_officer and a matching zeroq_staff.role='gate' row. Officer/principal endpoints additionally check the ZeroQ membership role. All data queries remain school-scoped in Flask.

## Public placement setup

A school officer registers a KJSEA placement against an existing submitted/enrolled ElimuNova application through POST /api/v1/zeroq/staff/placements:

    {
      "application_id": 123,
      "kjsea_index": "12345678901",
      "parent_phone": "0712345678",
      "placement_status": "placed"
    }

Public lookup uses POST /api/v1/zeroq/lookup with kjsea_index and parent_phone. Available reporting slots are returned by POST /api/v1/zeroq/public/slots (the parent phone is sent in the request body); booking uses POST /api/v1/zeroq/public/slot.

## QR and gate security

- The server creates a 256-bit random bearer token and returns it once for QR rendering. Only the SHA-256 digest is stored.
- Tokens are school-bound, expire after 30 days, can be revoked, and can only be claimed once using an atomic conditional database update.
- Gate scans are checked by the server. Green/verified is returned only after a successful online check. Already-used, expired, revoked, wrong-school, invalid and ineligible passes are rejected.
- Gate Mode can queue scanned/manual tokens in localStorage when offline. The UI explicitly says NOT ADMITTED while offline. Queued scans are sent to the server after reconnection; the server remains authoritative and rejects duplicate scans.
- The raw token is not included in scan audit logs; only a fingerprint is recorded.
- Audit activity uses existing audit_logs plus zeroq_scans.

## Deliberate limitations / not yet complete

1. **Private document uploads are not enabled.** The repository has no private object-storage provider configured. The officer workspace can review existing application_documents records, but this branch does not accept new uploads or pretend that a public file URL is private. Configure a private storage provider, signed upload/download URLs, file size/type checks, malware scanning and retention before enabling uploads.
2. **English/Kiswahili toggle is currently on the public ZeroQ lookup page.** The existing student, parent, officer, principal and scanner screens still need full translation coverage.
3. KJSEA placement records are entered by an authorised school officer. There is no official KNEC/KJSEA placement API integration in this repository.
4. SMS and USSD endpoints are readiness stubs only; no provider calls are made.
5. No offline admission decision is made. Offline scans are only queued for later online verification.
6. This repository does not use Supabase. PostgreSQL RLS is not configured; tenant isolation follows existing Flask JWT role checks and school-scoped SQLAlchemy queries. No Supabase tables, auth client, or RLS policies are introduced.
7. The Homa Bay seed script creates clearly marked demo schools and accounts only when explicitly enabled. Do not run it against production.

## Environment variables

No new runtime secrets are required for the implemented online flows. Existing settings remain:

- Backend: DATABASE_URL, SECRET_KEY, JWT_SECRET_KEY, FRONTEND_URL.
- Frontend: REACT_APP_API_URL.

Demo seed only (not runtime): ZEROQ_ENABLE_DEMO_SEED=1 and ZEROQ_DEMO_PASSWORD. Use a unique long random password; do not commit it.

## Run and test

From backend/:

    flask --app run:app db upgrade
    python -m pytest -q

Optional disposable/staging demo seed:

    ZEROQ_ENABLE_DEMO_SEED=1 ZEROQ_DEMO_PASSWORD='use-a-long-random-password' python seed_zeroq_pilot.py

From frontend/:

    npm install
    npm run build

Suggested test sequence:

1. Apply the migration to a disposable/staging PostgreSQL database.
2. Create officer, principal and gate users in the existing auth system; add their zeroq_staff rows.
3. Create or use a submitted/enrolled ElimuNova application and register its KJSEA index + parent phone using the officer endpoint.
4. Create a reporting slot and check public lookup at /zeroq; book the slot.
5. Review existing application documents from /admin/zeroq/officer.
6. Sign in as the student and issue a QR pass at /student/zeroq.
7. Scan online at /gate: the first valid scan is admitted/verified; a repeat scan is rejected as already used.
8. Disconnect the device, scan/enter a token to queue it, reconnect, then confirm the server checks the queued scan. It must never show admitted while offline.

## Current status

This is a staged integration branch, not a production release. Apply the migration only to a test database first. Build/tests and a Vercel preview must pass before merging. Do not merge to production until the owner approves.
