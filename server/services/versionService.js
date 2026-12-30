const crypto = require('crypto');
const Commit = require('../models/Commit');
const {
  splitLines,
  checkResumeSize,
  joinLines,
  diffSequence,
  createDelta,
  applyDelta,
} = require('./diffEngine');

const SNAPSHOT_INTERVAL = 5;

function generateShortHash(content, parentId, message, createdAt = new Date()) {
  const payload = `${parentId || 'root'}|${createdAt instanceof Date ? createdAt.toISOString() : createdAt}|${message}|${content}`;
  return crypto.createHash('sha256').update(payload).digest('hex').slice(0, 7);
}

function shouldSnapshot(depth) {
  return depth % SNAPSHOT_INTERVAL === 0;
}

function buildCommitData({
  repoId,
  branchId,
  parentId = null,
  secondParentId = null,
  depth = 0,
  parentContent = '',
  nextContent,
  message,
  authorId,
  createdAt = new Date(),
}) {
  checkResumeSize(nextContent);
  const isSnapshot = shouldSnapshot(depth);
  const shortHash = generateShortHash(nextContent, parentId, message, createdAt);

  return {
    repoId,
    branchId,
    parentId,
    secondParentId,
    depth,
    isSnapshot,
    snapshotContent: isSnapshot ? nextContent : null,
    delta: isSnapshot ? null : createDelta(parentContent, nextContent),
    message,
    authorId,
    shortHash,
    createdAt,
  };
}

async function reconstructCommitContent(commitId, commitLoader) {
  const load = commitLoader || ((id) => Commit.findById(id).lean());
  const deltaChain = [];
  const visited = new Set();

  let currentId = commitId;
  let snapshotCommit = null;

  while (currentId) {
    const key = currentId.toString();
    if (visited.has(key)) {
      throw new Error(`Cycle detected in commit graph at ${key}`);
    }
    visited.add(key);

    const commit = await load(currentId);
    if (!commit) {
      throw new Error(`Commit not found: ${key}`);
    }

    if (commit.isSnapshot) {
      snapshotCommit = commit;
      break;
    }

    deltaChain.push(commit);
    currentId = commit.parentId;
  }

  if (!snapshotCommit) {
    throw new Error(`No ancestor snapshot found for commit ${commitId}`);
  }

  let content = snapshotCommit.snapshotContent;
  for (let i = deltaChain.length - 1; i >= 0; i--) {
    content = applyDelta(content, deltaChain[i].delta);
  }

  return content;
}

function buildHunks(baseLines, targetLines) {
  const ops = diffSequence(baseLines, targetLines);
  const hunks = [];
  let baseIdx = 0;
  let i = 0;

  while (i < ops.length) {
    if (ops[i].type === 'equal') {
      baseIdx++;
      i++;
      continue;
    }

    const baseStart = baseIdx;
    const replacement = [];
    while (i < ops.length && ops[i].type !== 'equal') {
      if (ops[i].type === 'delete') {
        baseIdx++;
      } else {
        replacement.push(targetLines[ops[i].newIdx]);
      }
      i++;
    }
    hunks.push({ baseStart, baseEnd: baseIdx, lines: replacement });
  }

  return hunks;
}

function hunksOverlap(a, b) {
  if (a.baseStart === a.baseEnd && b.baseStart === b.baseEnd) {
    return a.baseStart === b.baseStart;
  }
  return a.baseStart < b.baseEnd && b.baseStart < a.baseEnd;
}

function comesBefore(a, b) {
  // Adjacent edits are independent, except two insertions at the same position.
  return a.baseEnd <= b.baseStart && !hunksOverlap(a, b);
}

function materializeRange(baseLines, hunks, rangeStart, rangeEnd) {
  const out = [];
  let cursor = rangeStart;

  for (const hunk of hunks) {
    for (let i = cursor; i < hunk.baseStart; i++) {
      out.push(baseLines[i]);
    }
    out.push(...hunk.lines);
    cursor = hunk.baseEnd;
  }

  for (let i = cursor; i < rangeEnd; i++) {
    out.push(baseLines[i]);
  }

  return out;
}

function arraysEqual(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function computeBranchSync(baseText, parentText, childText) {
  checkResumeSize(baseText);
  checkResumeSize(parentText);
  checkResumeSize(childText);
  const baseLines = splitLines(baseText);
  const parentLines = splitLines(parentText);
  const childLines = splitLines(childText);

  const parentHunks = buildHunks(baseLines, parentLines);
  const childHunks = buildHunks(baseLines, childLines);

  const mergedLines = [];
  const conflicts = [];
  let baseCursor = 0;
  let pIdx = 0;
  let cIdx = 0;

  while (pIdx < parentHunks.length || cIdx < childHunks.length) {
    const pHunk = parentHunks[pIdx];
    const cHunk = childHunks[cIdx];

    if (pHunk && (!cHunk || comesBefore(pHunk, cHunk))) {
      for (let i = baseCursor; i < pHunk.baseStart; i++) mergedLines.push(baseLines[i]);
      mergedLines.push(...pHunk.lines);
      baseCursor = pHunk.baseEnd;
      pIdx++;
      continue;
    }

    if (cHunk && (!pHunk || !hunksOverlap(pHunk, cHunk))) {
      for (let i = baseCursor; i < cHunk.baseStart; i++) mergedLines.push(baseLines[i]);
      mergedLines.push(...cHunk.lines);
      baseCursor = cHunk.baseEnd;
      cIdx++;
      continue;
    }

    // Overlapping hunks: expand the conflict span to include any chained overlaps.
    let regionStart = Math.min(pHunk.baseStart, cHunk.baseStart);
    let regionEnd = Math.max(pHunk.baseEnd, cHunk.baseEnd);
    const pGroup = [pHunk];
    const cGroup = [cHunk];
    pIdx++;
    cIdx++;

    let expanded = true;
    while (expanded) {
      expanded = false;
      const span = { baseStart: regionStart, baseEnd: regionEnd };
      while (pIdx < parentHunks.length && hunksOverlap(parentHunks[pIdx], span)) {
        const next = parentHunks[pIdx++];
        pGroup.push(next);
        regionStart = Math.min(regionStart, next.baseStart);
        regionEnd = Math.max(regionEnd, next.baseEnd);
        span.baseStart = regionStart;
        span.baseEnd = regionEnd;
        expanded = true;
      }
      while (cIdx < childHunks.length && hunksOverlap(childHunks[cIdx], span)) {
        const next = childHunks[cIdx++];
        cGroup.push(next);
        regionStart = Math.min(regionStart, next.baseStart);
        regionEnd = Math.max(regionEnd, next.baseEnd);
        span.baseStart = regionStart;
        span.baseEnd = regionEnd;
        expanded = true;
      }
    }

    for (let i = baseCursor; i < regionStart; i++) mergedLines.push(baseLines[i]);

    const baseRegion = baseLines.slice(regionStart, regionEnd);
    const currentLines = materializeRange(baseLines, cGroup, regionStart, regionEnd);
    const incomingLines = materializeRange(baseLines, pGroup, regionStart, regionEnd);

    if (arraysEqual(currentLines, incomingLines)) {
      mergedLines.push(...currentLines);
    } else {
      // Trim identical leading/trailing lines agreed upon by both branches before declaring a conflict.
      let prefix = 0;
      const minBoth = Math.min(currentLines.length, incomingLines.length);
      while (prefix < minBoth && currentLines[prefix] === incomingLines[prefix]) {
        prefix++;
      }

      let suffix = 0;
      const maxSuffix = minBoth - prefix;
      while (
        suffix < maxSuffix &&
        currentLines[currentLines.length - 1 - suffix] === incomingLines[incomingLines.length - 1 - suffix]
      ) {
        suffix++;
      }

      const remBase = baseRegion.slice(
        Math.min(prefix, baseRegion.length),
        Math.max(Math.min(prefix, baseRegion.length), baseRegion.length - suffix)
      );
      const remCurrent = currentLines.slice(prefix, currentLines.length - suffix);
      const remIncoming = incomingLines.slice(prefix, incomingLines.length - suffix);

      for (let i = 0; i < prefix; i++) mergedLines.push(currentLines[i]);

      if (arraysEqual(remCurrent, remIncoming)) {
        mergedLines.push(...remCurrent);
      } else if (arraysEqual(remIncoming, remBase)) {
        mergedLines.push(...remCurrent);
      } else if (arraysEqual(remCurrent, remBase)) {
        mergedLines.push(...remIncoming);
      } else {
        conflicts.push({
          baseStartLine: regionStart + 1,
          baseEndLine: Math.max(regionStart + 1, regionEnd),
          baseLines: remBase,
          currentLines: remCurrent,
          incomingLines: remIncoming,
        });
        mergedLines.push('<<<<<<< current');
        mergedLines.push(...remCurrent);
        mergedLines.push('=======');
        mergedLines.push(...remIncoming);
        mergedLines.push('>>>>>>> incoming');
      }

      for (let i = currentLines.length - suffix; i < currentLines.length; i++) {
        mergedLines.push(currentLines[i]);
      }
    }

    baseCursor = regionEnd;
  }

  for (let i = baseCursor; i < baseLines.length; i++) {
    mergedLines.push(baseLines[i]);
  }

  return {
    hasConflicts: conflicts.length > 0,
    mergedContent: joinLines(mergedLines),
    conflicts,
    stats: {
      parentHunks: parentHunks.length,
      childHunks: childHunks.length,
      conflictCount: conflicts.length,
    },
  };
}

module.exports = {
  SNAPSHOT_INTERVAL,
  generateShortHash,
  shouldSnapshot,
  buildCommitData,
  reconstructCommitContent,
  computeBranchSync,
};
