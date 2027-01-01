# Ashore

Browser backup desk for LIFEBOAT. Nothing is uploaded. The kit stays on the device that sealed it, and the `.ashore` file is what you move to the other device.

## What it does

1. **Protect.** Choose contacts, photos, documents, or other files. Seal them with a passphrase. The app also writes a recovery code. Download the `.ashore` kit.
2. **Accounts.** After a phone is stolen, use the mail account you still control. Export the official Google, Apple, or Microsoft copy (vCard, photos, Takeout). Drop that export here. Ashore does not ask for the mail password and cannot reach a locked phone.
3. **Restore.** On the other device, open the `.ashore` file with the passphrase or the recovery code, then **Download all files**. You get one zip. Every file is checked against the hash stored at backup.

A kit holds up to 120 files or 100 MB. Files that never left the lost phone are not in the kit.

## Run

```sh
cd ashore
npm install
npm run dev
```

Open the printed local URL. Crypto is Web Crypto only: PBKDF2-SHA-256 (600,000 rounds) for the passphrase, HKDF for the recovery code, AES-GCM per file.
