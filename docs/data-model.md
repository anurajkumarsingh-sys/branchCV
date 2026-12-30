# MongoDB data model

[BranchCV](../README.md) · [Architecture](architecture.md) · [Versioning](versioning.md)

The [seven Mongoose models](../server/models/) use ObjectId references. The diagram shows logical relationships. MongoDB does not enforce foreign keys. Mongoose also manages the `__v` version key, omitted below.

```mermaid
erDiagram
    User ||--o{ ResumeRepo : owns
    User ||--o{ Commit : authors
    User |o--o{ Comment : writes
    User ||--o{ ShareLink : creates
    ResumeRepo ||--o{ Branch : contains
    ResumeRepo ||--o{ Commit : records
    ResumeRepo ||--o{ Comment : scopes
    ResumeRepo ||--o{ ShareLink : scopes
    Branch ||--o{ Commit : originates
    Branch ||--o{ Comment : receives
    Branch ||--o{ ShareLink : exposes
    Commit ||--o{ Comment : anchors
    Commit |o--o{ Branch : headCommitId
    Commit |o--o{ Branch : baseCommitId
    Commit |o--o{ Commit : parentId
    Commit |o--o{ Commit : secondParentId

    User {
        ObjectId _id PK
        String name
        String email UK
        String passwordHash "nullable, excluded by default"
        String googleId "optional, partial unique"
        String avatar
        Date createdAt
        Date updatedAt
    }
    PendingSignup {
        ObjectId _id PK
        String name
        String email UK
        String passwordHash
        String otpHash
        Number attempts
        Date resendAvailableAt
        Date expiresAt "TTL"
    }
    ResumeRepo {
        ObjectId _id PK
        ObjectId ownerId FK "User"
        String title
        String description
        String defaultBranchName "default main"
        Date createdAt
        Date updatedAt
    }
    Branch {
        ObjectId _id PK
        ObjectId repoId FK "ResumeRepo"
        String name
        ObjectId headCommitId FK "Commit, nullable"
        String parentBranchName "nullable string"
        ObjectId baseCommitId FK "Commit, nullable"
        Date createdAt
        Date updatedAt
    }
    Commit {
        ObjectId _id PK
        ObjectId repoId FK "ResumeRepo"
        ObjectId branchId FK "Branch"
        ObjectId parentId FK "Commit, nullable"
        ObjectId secondParentId FK "Commit, nullable"
        Number depth
        Boolean isSnapshot
        String snapshotContent "nullable"
        DeltaOp[] delta "nullable, embedded"
        String message
        ObjectId authorId FK "User"
        String shortHash "seven lowercase hex digits"
        Date createdAt
    }
    Comment {
        ObjectId _id PK
        ObjectId repoId FK "ResumeRepo"
        ObjectId branchId FK "Branch"
        ObjectId commitId FK "Commit"
        String authorName
        ObjectId authorId FK "User, null for guests"
        Number lineNumber "one-based"
        String anchorText
        String body
        String suggestedText "nullable"
        String status "open or resolved"
        Date createdAt
    }
    ShareLink {
        ObjectId _id PK
        String token UK
        ObjectId repoId FK "ResumeRepo"
        ObjectId branchId FK "Branch"
        String role "view or reviewer"
        Date expiresAt
        Boolean isRevoked
        ObjectId createdBy FK "User"
        Date createdAt
        Date updatedAt
    }
```

## Indexes beyond `_id`

Fields are ascending unless marked `↓`. Parentheses group one compound index.

| Model | Indexes |
| --- | --- |
| User | Unique `email`. Unique `googleId` only when its BSON type is string. |
| PendingSignup | Unique `email`. TTL on `expiresAt` with `expireAfterSeconds: 0`. |
| ResumeRepo | `(ownerId, updatedAt ↓)` |
| Branch | Unique `(repoId, name)` |
| Commit | `(branchId, depth ↓)`, `(repoId, shortHash)`, `(repoId, createdAt ↓)`. The short hash can repeat. |
| Comment | `(branchId, status, lineNumber)`, `(repoId, createdAt ↓)` |
| ShareLink | Unique `token`. `(repoId, isRevoked, expiresAt)`. Expiry is checked on access without a TTL index. |

## Reading a record

- `PendingSignup` has no user reference. Verification consumes the pending record before creating a separate `User`. Email uniqueness applies within each collection.
- `parentBranchName` and `defaultBranchName` are names scoped to a repository. A fork can point at a commit created on another branch.
- Each [embedded delta operation](../server/models/Commit.js) has no `_id`. The writer emits a string `op` with a numeric `count` for `equal` or `delete`, or a `lines` array of strings for `insert`.
- [Comment remapping](../server/services/commentRemapper.js) computes `originalLineNumber`, `isOutdated` and `matchType` (`exact`, `anchor` or `deleted`) for the response. The returned `lineNumber` can move. The stored line and commit remain the original anchor.
- [Share listings](../server/controllers/shareController.js) derive `branchName` and `isExpired` at read time.
