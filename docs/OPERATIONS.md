# Operations: registration release

## Secrets
Only `SUPABASE_URL`, the publishable key and `SITE_URL` reach the browser. OAuth client secrets stay in
the Supabase dashboard. Never put a service-role key or database password in the build or repository.

## Opening and closing registration
`update public.event_settings set registration_open = true;` (or `false`). It also needs the current time to be
inside the registration window.

## Viewing and moderating registrations
There is no organiser area in this release. Use the Supabase SQL editor.

```sql
select p.display_name, u.email, p.country, t.name as track, p.team_preference, p.status, p.created_at
from public.profiles p
join auth.users u on u.id = p.user_id
left join public.tracks t on t.id = p.track_id
order by p.created_at;

update public.profiles set status = 'disqualified', updated_at = now()
where user_id = (select id from auth.users where email = '<address>');
```

Record who disqualified whom and why; this release has no audit log. Treat exports as personal data.

## Deletion requests
Deleting the user under Authentication → Users removes the registration with it.

## Incidents
1. Preserve logs without copying credentials or unnecessary personal data.
2. Revoke and replace any exposed credential at its provider.
3. If participant data may be exposed, block the affected path and tell the organiser immediately.
4. Restore from a verified backup only after the cause is understood.
5. Record the timeline, fix and follow-up tests in an issue.
