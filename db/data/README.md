# data/

Where the exported rows go. **Nothing here is committed** except this note: the
site repository is public, and this folder holds customer emails, password
hashes and their images.

`scripts/export-from-supabase.sh` writes:

| file | what |
| --- | --- |
| `20_auth_data.sql` | `auth.users`, `auth.identities`, `auth.schema_migrations` |
| `21_public_data.sql` | `companies`, `tours`, `admins`, `operator_users` |
| `22_storage_objects.sql` | object rows: bucket, path, size, mime type |
| `files/tours/...` | the image bytes, at their original paths |
| `manifest.json` | row counts, file count and bytes, sha256 of every file |
| `files/.export-report.txt` | objects the public key was not allowed to download |

If a dump is missing, `scripts/import.sh` builds the schema only and says so.
