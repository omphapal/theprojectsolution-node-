# Live website backup and restore

This procedure is for the existing PHP site visible in the WinSCP FTP listing. No live backup has been taken yet. The FTP password must be rotated before the next connection, and the active database type must be identified before declaring the backup complete. The local project pane contained a `tps_local.db` file; it was not present in the observed remote listing and is not evidence of the live database.

## Before backup

1. Rotate the FTP password in the hosting account and update the saved WinSCP session. Do not put the new password in a script, repository file, or chat message.
2. Confirm with the host which remote directory is the public document root and whether the account has access to all hidden files.
3. Ask the host whether the site uses MySQL, SQLite, or another database. The FTP listing contains `config.php`; its presence alone does not identify the active database.
4. Create a dated local backup outside the public web root, for example `backups/theprojectsolution/2026-12-07/`.

## Website-file backup

In WinSCP, use the rotated Explicit TLS session and download the complete site tree while preserving its directory structure. Include hidden files, PHP source, assets, configuration, uploads and database files. Do not upload the backup to any public directory. Record each remote path, size and modification time in a manifest, and verify the transfer counts and representative file hashes before any live change.

FTP may not preserve Unix ownership, ACLs, symbolic links or all permission bits. Record the permissions WinSCP exposes and ask the host how to restore any metadata it does not expose.

## Database backup

- If the active database is MySQL, use the host's control panel or supported database export facility. Save the dump outside the web root and include the database name, export date and table list in the manifest. Never put database credentials in the manifest.
- If `tps_local.db` is the active SQLite database, download it as a separate database artifact. Ask the host whether a consistent snapshot or maintenance window is needed while it is copied. Verify the copy using a SQLite integrity check before relying on it.
- If the active database cannot be identified or exported, mark the backup **incomplete** and do not replace the live site.

## Manifest and verification

The manifest should contain the audit date, host name, remote root, backup destination, file count, total bytes, per-file path/size/time, database export method, and SHA-256 hashes. It must not contain passwords, session cookies, private keys or database secrets. Open a sample PHP file, image, upload and database backup from the local copy; compare counts and hashes where available.

## Restore

Restore only after identifying the exact document root and pausing writes if the database is being restored. Upload the verified website tree from the backup, restore file permissions through the hosting provider if needed, and restore the database through its supported interface. Keep the failed/new release separately for diagnosis. Verify the home page, old PHP routes, administrator access, uploads and database-backed forms before reopening traffic.

For the new Docker-based stack, use the encrypted backup and restore procedures in [BACKUP_AND_RECOVERY.md](BACKUP_AND_RECOVERY.md); an FTP copy of website files is not a database backup for that stack.
