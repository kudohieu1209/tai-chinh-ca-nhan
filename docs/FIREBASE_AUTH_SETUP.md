# Firebase Auth setup

FinTrack uses Firebase Authentication. Each user's ledger is stored at `fintrackUsers/{uid}`.

## Sign-in methods

In Firebase Console → Authentication → Sign-in method, enable **Email/Password** and, for the Google button, **Google**.

## Firestore rules

Use the repository's [firestore.rules](../firestore.rules), not an older rule snippet. See [Firestore Rules](FIRESTORE_RULES.md) for local verification and separate deployment. Every signed-in user can read and write only their own private ledger. Only the verified legacy owner can read the old `fintrack/hiewu` document.

## Ledger initialization

- On first sign-in, accounts without legacy data start with a blank ledger.
- The legacy owner must verify their email before initializing a missing ledger. The app then imports the old Firestore document if it exists. It leaves that document untouched and never replaces an existing ledger automatically.
- Some older app versions created a blank ledger before verification. If the app recognizes that exact legacy bootstrap state, a verified owner can choose **Import previous ledger** in Settings. The app rechecks that the ledger is still blank before copying and never overwrites existing data.
- Browser caches are only for viewing an account's last confirmed data offline. Initialization never copies from browser cache or built-in sample transactions.
