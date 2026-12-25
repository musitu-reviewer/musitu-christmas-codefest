# Hosted spare Supabase restore rehearsal

This rehearsal restores the encrypted staging backup into a dedicated, disposable hosted Supabase project. It never targets staging or the production candidate.

## Target

- Project: `musitu-codefest-restore-rehearsal`
- Project ref: `dhwauxxvkmuimtyevlyx`
- Region: `eu-west-2`
- Supabase organization: MUSITU (the connected Supabase account)
- Project was created empty specifically for this rehearsal; the public schema was verified to contain no tables before restore.
- Project creation quote: $0/month at the time of creation.

## Required GitHub Actions secret

Add repository secret `CODEFEST_RESTORE_DATABASE_URL` in Settings → Secrets and variables → Actions. Its value must be the PostgreSQL connection URI for the target project above, with TLS (`sslmode=require` or stronger). Use the direct database endpoint `db.dhwauxxvkmuimtyevlyx.supabase.co` and database user `postgres`. Set or reset the target project's database password in the Supabase dashboard; do not paste the URI or password into chat or commit it.

The workflow also requires the existing secrets `CODEFEST_BACKUP_AGE_IDENTITY` and `CODEFEST_STAGING_DATABASE_URL`. It validates the target project ref and TLS before connecting.

## Execution and scope

Run `.github/workflows/restore-hosted-spare-supabase.yml` manually and use backup run ID `51780197640`. The workflow verifies the encrypted artifact checksum, decrypts it, validates the PostgreSQL archive, refuses to restore if the target public schema is non-empty, then restores only the `public` application schema and data. It compares schema columns, constraints, RLS flags, policies, and each public table's row count/content fingerprint against staging, and asserts `registration_open=false`.

A pass proves hosted PostgreSQL database restoration for the application public schema. It does not clone Supabase Auth users/provider configuration, Storage objects, Edge Function deployments, project secrets, or other project-level settings. Those must be assessed separately before production release. The staging project and production candidate are not modified.
