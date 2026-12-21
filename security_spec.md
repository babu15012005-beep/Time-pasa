# TIME PASS Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Split PII Isolation**: Public user profiles (`/users/{userId}`) MUST NEVER contain `email` or any other PII. Email and privacy preferences live strictly inside `/users/{userId}/private/info`.
2. **Owner-Only Private Data**: Only the authenticated user whose `request.auth.uid == userId` may read or write `/users/{userId}/private/info`.
3. **Private Account Protection**: A `/users/{userId}` document with `isPrivateAccount == true` is readable only by its owner (`userId == request.auth.uid`). Public profiles (`isPrivateAccount == false`) may be read by signed-in users via direct `get`, never open `list`.
4. **Username Integrity**: A `/usernames/{username}` reservation may only be created if its `uid == request.auth.uid` and deleted only by its owner. It cannot be overwritten or hijacked by another user.
5. **Immutable Ownership & Timestamps**: `uid` and `createdAt` can never change after creation; `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
6. **Strict Schema & Bounds**: Every document enforces `hasAll` + `hasOnly` keys on create, `affectedKeys().hasOnly(...)` on update, exact string lengths, regex validation, and enum checks matching `firebase-blueprint.json`.

## 2. The "Dirty Dozen" Attack Payloads (All Expected: `PERMISSION_DENIED`)
1. **Unauthenticated read of private info**: `GET /users/alice/private/info` with `auth: null`.
2. **Cross-user PII snooping**: `GET /users/alice/private/info` as `auth.uid = 'bob'`.
3. **Private account direct read**: `GET /users/alice` (where `isPrivateAccount: true`) as `auth.uid = 'bob'`.
4. **Open user directory scraping**: `LIST /users` as `auth.uid = 'bob'`.
5. **Shadow field injection on profile create**: `CREATE /users/alice` with extra `{ isAdmin: true }`.
6. **Email PII leaked onto public profile**: `CREATE /users/alice` with `{ email: 'alice@example.com' }`.
7. **Identity spoofing on profile create**: `CREATE /users/alice` as `auth.uid = 'bob'` with `uid: 'alice'`.
8. **Immutable field tampering on update**: `UPDATE /users/alice` changing `uid` or `createdAt`.
9. **Client-forged timestamp**: `CREATE /users/alice` with `createdAt: '2020-01-01T00:00:00Z'` instead of `request.time`.
10. **Oversized bio / displayName poisoning**: `UPDATE /users/alice` with `bio` length > 180 chars.
11. **Invalid message audience enum**: `UPDATE /users/alice/private/info` with `allowMessagesFrom: 'admin'`.
12. **Username hijacking**: `UPDATE` or `DELETE /usernames/alice` as `auth.uid = 'bob'`.
