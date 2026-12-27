# Settings: user accounts and passwords (plan, not built yet)

## What exists today
- `/crm/staff` page (owner only): create admin/staff (name, username, password, role, phone), reset anyone's password, disable/enable, sign a user out everywhere.
- API: `GET/POST /users`, `PATCH /users/:id`, `POST /users/:id/reset-password`, `DELETE /users/:id/sessions`. All owner-only.
- Username is locked after creation (owner decision, T8).

## What is missing
1. Nothing in **Settings** points to it, so the owner does not find it.
2. **Nobody can change their own password.** Staff must ask the owner for a reset; the owner cannot change theirs without another admin.

## Plan
- P1. Settings page: new section "Users & Passwords" (owner only). Lists each user (name, username, role, active) with Reset password, Disable/Enable, Sign out. "Add user" form: name, username, password, role (Admin/Staff), phone. Re-uses the same API; the old Staff Accounts page stays as is (or becomes a link here).
- P2. "Change my password" card in Settings, for every user (staff too): current password + new password + repeat. New endpoint `POST /auth/change-password`. Checks the current password, applies the same 8-character rule, signs out all other sessions, keeps this one. Audited (`user.change_password`).
- P3. Tests: change own password (right/wrong current, too short, other sessions ended, old password stops working), staff can use it, staff still cannot reach the owner user routes.
- No new tables, no migration.

## Non-goals
- Changing a username (locked on purpose).
- Email/OTP "forgot password" (owner resets instead).
- Deleting users (disable only, so audit history stays).

## Open questions for the owner
1. Should staff be allowed to change their own password? (recommended: yes)
2. After the owner resets a password, should the user be forced to pick a new one at next login? (recommended: no, keep simple)
3. Move the whole Staff page into Settings, or keep both? (recommended: build the section in Settings and keep the Staff page link)
