# How a resume revision works

[BranchCV](../README.md) · [Architecture](architecture.md) · [Data model](data-model.md)

A branch stores a head pointer. A commit stores either the full Markdown or instructions for rebuilding it from its first parent. The second parent records a merge in the directed acyclic graph (DAG).

## Storage and reconstruction

```mermaid
flowchart LR
    S0["0 · snapshot"] --> D14["1–4 · deltas"] --> S5["5 · snapshot"]
    S5 --> D69["6–9 · deltas"] --> S10["10 · snapshot"]
    D69 -.->|Read depth 9| Walk["9 → 8 → 7 → 6 → 5"]
    Walk --> Replay["Start at 5, apply deltas 6 to 9"]
```

- [versionService.js](../server/services/versionService.js) writes a snapshot when `depth % 5 === 0`. In a chain produced by this writer, reconstruction needs at most **four parent hops** (five commit loads including the target). It follows `parentId` only and detects cycles.
- That bound applies to the walk. [Applying a delta](../server/services/diffEngine.js) splits the current document, copies or skips counted runs, inserts new lines and joins the result. Work scales with the text and operations processed across replay. Listing history is separate and loads repository commit metadata before tracing first parents.
- Comparison trims a common prefix and suffix, runs Myers on the remaining lines and pairs adjacent deletions and insertions for word highlights. At edit depth 1,024 the search falls back to replacing the unmatched middle. This bounds trace memory to about 4 MiB per search. Replay stays lossless even when the edit script is longer than necessary.

## Fork and sync

Arrows below run from older to newer commits. At the fork, the new branch points both `headCommitId` and `baseCommitId` at B and stores `main` as `parentBranchName`. It shares earlier history.

```mermaid
flowchart LR
    B["B · fork point"] --> P["P · main head"]
    B --> C["C · child head"]
    C -->|parentId| M["M · child merge commit"]
    P -->|secondParentId| M
```

[Sync from parent](../server/controllers/commitController.js) compares the saved base B, incoming parent P and current child C. After a successful merge, the child head becomes M and the next base becomes P.

```mermaid
flowchart TD
    Start{"Parent unchanged?"}
    Start -->|Yes| Done["200 · up-to-date"]
    Start -->|No| Diff["Diff base to parent and base to child"]
    Diff --> Overlap{"Conflicting edits?"}
    Overlap -->|No| Save["Create two-parent commit"]
    Overlap -->|Yes| Conflict["200 · conflict · return marked draft, keep head"]
    Conflict --> Edit["Resolve markers in Workspace and save"]
    Edit --> Validate{"Same parent head?"}
    Validate -->|No| Retry["409 · refresh and retry"]
    Validate -->|Yes| Save
    Save --> CAS{"Same child head?"}
    CAS -->|Yes| Advance["Advance child head and base"]
    CAS -->|No| Cleanup["Delete losing commit"] --> Retry
```

Adjacent edits can merge independently. Identical edits can collapse into one. Different insertions at the same position or a deletion versus an edit can conflict. [Workspace](../client/src/pages/Workspace.jsx) blocks saving while `<<<<<<< current`, `=======` or `>>>>>>> incoming` marker lines remain. Restoring a historical version also creates a new commit, preserving later history.

## Keeping suggestions on the right line

```mermaid
flowchart TD
    A["Original comment and current head"] --> E{"Same commit or mapped line?"}
    E -->|Yes| T["Use that line"]
    E -->|No| F{"One unused trimmed match?"}
    F -->|Yes| T
    F -->|No| O["isOutdated = true · estimate display position"]
    O --> R["Accept request returns 409 · no write"]
    T --> Apply["Owner accepts · commit replacement and resolve comment"]
```

The [remapper](../server/services/commentRemapper.js) excludes lines already matched to another occurrence. If a re-indented anchor has two unmatched candidates, the estimated position is only for display. [Suggestion acceptance](../server/controllers/commentController.js) checks again against the head and refuses to guess.
