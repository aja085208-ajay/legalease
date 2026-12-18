# LegalEase Firestore Security Specification

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`documents`, `assessments`, `chatSessions`) belongs strictly to `userId` (`request.auth.uid == userId` and `request.auth.token.email_verified == true`).
2. Every subcollection document must have `ownerId == userId == request.auth.uid`.
3. `sha256Hash` must match `^[a-f0-9]{64}$`, `ivHex` must match `^[a-f0-9]{24}$`, and `piiRedacted` must be a boolean.
4. `createdAt` is immutable and strictly equal to `request.time` on creation.
5. No shadow/ghost fields are permitted (`keys().hasOnly(...)` enforced on create and `affectedKeys().hasOnly(...)` on update).
6. Verified documents whose status reaches `'verified'` cannot have their `sha256Hash` or `verificationStatus` silently overwritten (`status` terminal lock or strict allowed status transitions).

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated read of `/users/userA/documents/doc1` -> `PERMISSION_DENIED`
2. Authenticated non-owner (`userB`) read of `/users/userA/documents/doc1` -> `PERMISSION_DENIED`
3. Authenticated non-owner (`userB`) list of `/users/userA/documents` -> `PERMISSION_DENIED`
4. Unverified email (`email_verified: false`) create on `/users/userA/documents/doc1` -> `PERMISSION_DENIED`
5. Identity spoofing: `userA` creates `/users/userA/documents/doc1` with `ownerId: "userB"` -> `PERMISSION_DENIED`
6. Path ID poisoning: `userA` creates `/users/userA/documents/../../etc` or 200-char ID -> `PERMISSION_DENIED`
7. Shadow field injection: `userA` creates `/users/userA/documents/doc1` with extra field `isAdminApproved: true` -> `PERMISSION_DENIED`
8. Timestamp spoofing: `userA` creates document with backdated `createdAt` != `request.time` -> `PERMISSION_DENIED`
9. Malformed SHA-256 hash (`"abc"`) in `SecuredDocument` -> `PERMISSION_DENIED`
10. Oversized `findings` array (> 8 elements) or oversized string (> 240 chars) -> `PERMISSION_DENIED`
11. Immutable field tampering: updating `sha256Hash` or `ownerId` or `createdAt` -> `PERMISSION_DENIED`
12. Terminal state tampering: modifying a `SecuredDocument` after `verificationStatus == "verified"` -> `PERMISSION_DENIED`
