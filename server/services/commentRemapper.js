const { splitLines, diffSequence } = require('./diffEngine');

function buildLineMapping(oldLines, newLines) {
  const ops = diffSequence(oldLines, newLines);
  const oldToNew = new Map();
  const matchedNew = new Set();

  for (const op of ops) {
    if (op.type === 'equal') {
      oldToNew.set(op.oldIdx + 1, op.newIdx + 1);
      matchedNew.add(op.newIdx + 1);
    }
  }

  return { oldToNew, matchedNew };
}

function findAnchorLine(anchorText, expectedLine, newLines, matchedNew) {
  const target = (anchorText || '').trim();
  if (!target) return null;

  let bestLine = null;
  let bestDistance = Infinity;

  for (let i = 0; i < newLines.length; i++) {
    if (newLines[i].trim() !== target) continue;
    const lineNum = i + 1;
    // A line already matched by Myers belongs to another original occurrence.
    if (matchedNew.has(lineNum)) continue;
    const distance = Math.abs(lineNum - expectedLine);
    if (distance < bestDistance) {
      bestLine = lineNum;
      bestDistance = distance;
    }
  }

  return bestLine;
}

function estimateOffset(oldLineNumber, oldToNew) {
  let nearestDiff = Infinity;
  let offset = 0;

  for (const [oldLine, newLine] of oldToNew.entries()) {
    const dist = Math.abs(oldLine - oldLineNumber);
    if (dist < nearestDiff) {
      nearestDiff = dist;
      offset = newLine - oldLine;
    }
  }

  return offset;
}

function remapSingleComment(comment, oldLines, newLines, mapping) {
  const base = typeof comment.toJSON === 'function' ? comment.toJSON() : { ...comment };
  const originalLineNumber = base.lineNumber;
  const { oldToNew, matchedNew } = mapping;

  if (oldToNew.has(originalLineNumber)) {
    const mappedLine = oldToNew.get(originalLineNumber);
    return {
      ...base,
      originalLineNumber,
      lineNumber: mappedLine,
      isOutdated: false,
      matchType: 'exact',
    };
  }

  const expectedLine = Math.max(1, originalLineNumber + estimateOffset(originalLineNumber, oldToNew));
  const anchorLine = findAnchorLine(
    base.anchorText || oldLines[originalLineNumber - 1] || '',
    expectedLine,
    newLines,
    matchedNew
  );

  if (anchorLine !== null) {
    return {
      ...base,
      originalLineNumber,
      lineNumber: anchorLine,
      isOutdated: false,
      matchType: 'anchor',
    };
  }

  const fallbackLine = newLines.length === 0
    ? 1
    : Math.min(Math.max(1, expectedLine), newLines.length);

  return {
    ...base,
    originalLineNumber,
    lineNumber: fallbackLine,
    isOutdated: true,
    matchType: 'deleted',
  };
}

function remapComments(comments, oldText, newText) {
  if (!Array.isArray(comments) || comments.length === 0) return [];
  const oldLines = splitLines(oldText);
  const newLines = splitLines(newText);
  const mapping = buildLineMapping(oldLines, newLines);

  return comments.map((comment) => remapSingleComment(comment, oldLines, newLines, mapping));
}

module.exports = {
  remapComments,
};
