// Each depth stores 2d + 1 Int32 values. Stop at ~4 MiB of trace per diff.
const MAX_TRACE_DEPTH = 1024;

function checkResumeSize(text) {
  if (Buffer.byteLength(text) > 100 * 1024 || splitLines(text).length > 3000) {
    const err = new Error('Resume must be at most 100 KiB and 3,000 lines');
    err.statusCode = 413;
    throw err;
  }
}

function splitLines(text) {
  if (typeof text !== 'string' || text === '') return [];
  return text.split('\n');
}

function joinLines(lines) {
  if (!lines || lines.length === 0) return '';
  return lines.join('\n');
}

function tokenizeWords(line) {
  if (!line) return [];
  return line.match(/\s+|[A-Za-z0-9_]+|[^A-Za-z0-9_\s]+/g) || [];
}

// Myers shortest edit script for edits within the trace budget.
function myersDiff(a, b) {
  const n = a.length;
  const m = b.length;

  if (n === 0 && m === 0) return [];
  if (n === 0) return b.map((_, newIdx) => ({ type: 'insert', newIdx }));
  if (m === 0) return a.map((_, oldIdx) => ({ type: 'delete', oldIdx }));

  const max = n + m;
  const v = new Int32Array(2 * max + 1);
  const trace = [];

  for (let d = 0; d <= max; d++) {
    if (d >= MAX_TRACE_DEPTH) {
      // Replace the remaining middle wholesale. The delta stays lossless.
      return a.map((_, oldIdx) => ({ type: 'delete', oldIdx }))
        .concat(b.map((_, newIdx) => ({ type: 'insert', newIdx })));
    }

    for (let k = -d; k <= d; k += 2) {
      const idx = max + k;
      let x;
      if (k === -d || (k !== d && v[idx - 1] < v[idx + 1])) {
        x = v[idx + 1];
      } else {
        x = v[idx - 1] + 1;
      }

      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) {
        x++;
        y++;
      }

      v[idx] = x;

      if (x >= n && y >= m) {
        trace.push(v.slice(max - d, max + d + 1));
        return backtrackMyers(trace, n, m);
      }
    }
    trace.push(v.slice(max - d, max + d + 1));
  }

  return [];
}

function backtrackMyers(trace, n, m) {
  const ops = [];
  let x = n;
  let y = m;

  for (let d = trace.length - 1; d > 0; d--) {
    const prevV = trace[d - 1];
    const prevOffset = d - 1; // trace[d - 1] stores k in [-(d-1), +(d-1)] at index k + (d - 1)
    const k = x - y;

    let prevK;
    if (k === -d || (k !== d && prevV[k - 1 + prevOffset] < prevV[k + 1 + prevOffset])) {
      prevK = k + 1;
    } else {
      prevK = k - 1;
    }

    const prevX = prevV[prevK + prevOffset];
    const prevY = prevX - prevK;

    while (x > prevX && y > prevY) {
      ops.push({ type: 'equal', oldIdx: x - 1, newIdx: y - 1 });
      x--;
      y--;
    }

    if (x === prevX) {
      ops.push({ type: 'insert', newIdx: y - 1 });
      y--;
    } else {
      ops.push({ type: 'delete', oldIdx: x - 1 });
      x--;
    }
  }

  while (x > 0 && y > 0) {
    ops.push({ type: 'equal', oldIdx: x - 1, newIdx: y - 1 });
    x--;
    y--;
  }

  ops.reverse();
  return ops;
}

function diffSequence(oldArr, newArr) {
  let prefix = 0;
  const minLen = Math.min(oldArr.length, newArr.length);
  while (prefix < minLen && oldArr[prefix] === newArr[prefix]) {
    prefix++;
  }

  let suffix = 0;
  const remaining = minLen - prefix;
  while (
    suffix < remaining &&
    oldArr[oldArr.length - 1 - suffix] === newArr[newArr.length - 1 - suffix]
  ) {
    suffix++;
  }

  const ops = [];
  for (let i = 0; i < prefix; i++) {
    ops.push({ type: 'equal', oldIdx: i, newIdx: i });
  }

  const oldMid = oldArr.slice(prefix, oldArr.length - suffix);
  const newMid = newArr.slice(prefix, newArr.length - suffix);
  const midOps = myersDiff(oldMid, newMid);

  for (const op of midOps) {
    if (op.type === 'equal') {
      ops.push({ type: 'equal', oldIdx: op.oldIdx + prefix, newIdx: op.newIdx + prefix });
    } else if (op.type === 'delete') {
      ops.push({ type: 'delete', oldIdx: op.oldIdx + prefix });
    } else {
      ops.push({ type: 'insert', newIdx: op.newIdx + prefix });
    }
  }

  const oldSuffixStart = oldArr.length - suffix;
  const newSuffixStart = newArr.length - suffix;
  for (let i = 0; i < suffix; i++) {
    ops.push({ type: 'equal', oldIdx: oldSuffixStart + i, newIdx: newSuffixStart + i });
  }

  return ops;
}

function computeLineDiff(oldText, newText) {
  const oldLines = splitLines(oldText);
  const newLines = splitLines(newText);
  const rawOps = diffSequence(oldLines, newLines);

  return rawOps.map((op) => {
    if (op.type === 'equal') {
      return {
        type: 'equal',
        oldLineNumber: op.oldIdx + 1,
        newLineNumber: op.newIdx + 1,
        value: oldLines[op.oldIdx],
      };
    }
    if (op.type === 'delete') {
      return {
        type: 'delete',
        oldLineNumber: op.oldIdx + 1,
        newLineNumber: null,
        value: oldLines[op.oldIdx],
      };
    }
    return {
      type: 'insert',
      oldLineNumber: null,
      newLineNumber: op.newIdx + 1,
      value: newLines[op.newIdx],
    };
  });
}

function computeWordDiff(oldLine, newLine) {
  const oldTokens = tokenizeWords(oldLine || '');
  const newTokens = tokenizeWords(newLine || '');
  const rawOps = diffSequence(oldTokens, newTokens);
  const merged = [];

  for (const op of rawOps) {
    const value = op.type === 'insert' ? newTokens[op.newIdx] : oldTokens[op.oldIdx];
    const last = merged[merged.length - 1];
    if (last && last.type === op.type) {
      last.value += value;
    } else {
      merged.push({ type: op.type, value });
    }
  }

  return merged;
}

function attachWordDiffs(lineDiff) {
  const result = lineDiff.map((entry) => ({ ...entry }));
  let i = 0;

  while (i < result.length) {
    if (result[i].type !== 'delete') {
      i++;
      continue;
    }

    const delStart = i;
    while (i < result.length && result[i].type === 'delete') i++;
    const delEnd = i;

    const insStart = i;
    while (i < result.length && result[i].type === 'insert') i++;
    const insEnd = i;

    const pairCount = Math.min(delEnd - delStart, insEnd - insStart);
    for (let k = 0; k < pairCount; k++) {
      const delEntry = result[delStart + k];
      const insEntry = result[insStart + k];
      const tokens = computeWordDiff(delEntry.value, insEntry.value);
      delEntry.wordDiff = tokens.filter((t) => t.type !== 'insert');
      insEntry.wordDiff = tokens.filter((t) => t.type !== 'delete');
    }
  }

  return result;
}

function computeDiffStats(lineDiff) {
  let additions = 0;
  let deletions = 0;
  for (const entry of lineDiff) {
    if (entry.type === 'insert') additions++;
    else if (entry.type === 'delete') deletions++;
  }
  return { additions, deletions };
}

function createDelta(oldText, newText) {
  const lineDiff = computeLineDiff(oldText, newText);
  const delta = [];

  for (const entry of lineDiff) {
    const last = delta[delta.length - 1];
    if (entry.type === 'equal') {
      if (last && last.op === 'equal') last.count++;
      else delta.push({ op: 'equal', count: 1 });
    } else if (entry.type === 'delete') {
      if (last && last.op === 'delete') last.count++;
      else delta.push({ op: 'delete', count: 1 });
    } else {
      if (last && last.op === 'insert') last.lines.push(entry.value);
      else delta.push({ op: 'insert', lines: [entry.value] });
    }
  }

  return delta;
}

function applyDelta(baseText, delta) {
  if (!Array.isArray(delta)) {
    throw new Error('Delta must be an array of operations');
  }

  const oldLines = splitLines(baseText);
  const output = [];
  let cursor = 0;

  for (const step of delta) {
    if (step.op === 'equal') {
      const count = step.count ?? 0;
      if (cursor + count > oldLines.length) {
        throw new Error(`Delta equal op out of bounds (${cursor + count} > ${oldLines.length})`);
      }
      for (let i = 0; i < count; i++) {
        output.push(oldLines[cursor + i]);
      }
      cursor += count;
    } else if (step.op === 'delete') {
      const count = step.count ?? 0;
      if (cursor + count > oldLines.length) {
        throw new Error(`Delta delete op out of bounds (${cursor + count} > ${oldLines.length})`);
      }
      cursor += count;
    } else if (step.op === 'insert') {
      const lines = step.lines || [];
      for (const line of lines) {
        output.push(line);
      }
    } else {
      throw new Error(`Unknown delta operation: ${step.op}`);
    }
  }

  if (cursor !== oldLines.length) {
    throw new Error(`Delta did not consume entire base text (${cursor} !== ${oldLines.length})`);
  }

  return joinLines(output);
}

module.exports = {
  checkResumeSize,
  splitLines,
  joinLines,
  diffSequence,
  computeLineDiff,
  computeWordDiff,
  attachWordDiffs,
  computeDiffStats,
  createDelta,
  applyDelta,
};
