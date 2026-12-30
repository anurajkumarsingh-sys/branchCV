require('./testEnv');
const assert = require('assert');
const {
  computeLineDiff,
  computeWordDiff,
  attachWordDiffs,
  computeDiffStats,
  createDelta,
  applyDelta,
} = require('../services/diffEngine');
const {
  buildCommitData,
  reconstructCommitContent,
  computeBranchSync,
} = require('../services/versionService');
const { remapComments } = require('../services/commentRemapper');

function run(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => console.log(`PASS ${name}`))
    .catch((err) => {
      console.error(`FAIL ${name}:`, err);
      process.exitCode = 1;
    });
}

async function main() {
  const cases = [
    [
      '1. Empty document diff & lossless delta round-trip',
      () => {
        assert.deepStrictEqual(computeLineDiff('', ''), []);
        assert.strictEqual(applyDelta('', createDelta('', '')), '');

        const toText = '# Rohan Sharma\nB.Tech CSE, NIT Surathkal';
        const d1 = createDelta('', toText);
        assert.strictEqual(applyDelta('', d1), toText);
        assert.strictEqual(applyDelta(toText, createDelta(toText, '')), '');
      },
    ],
    [
      '2. Identical documents produce zero additions/deletions and pure equal delta',
      () => {
        const doc = '# Resume\n- Java\n- Spring Boot\n- PostgreSQL\n';
        const diff = computeLineDiff(doc, doc);
        assert.deepStrictEqual(computeDiffStats(diff), { additions: 0, deletions: 0 });
        assert.ok(diff.every((d) => d.type === 'equal'));
        assert.strictEqual(applyDelta(doc, createDelta(doc, doc)), doc);
      },
    ],
    [
      '3. Trailing newlines and CRLF strings round-trip losslessly',
      () => {
        const samples = ['', '\n', '\n\n', 'single line', 'a\n', 'a\nb', 'a\nb\n', 'a\r\nb\r\n'];
        for (const a of samples) {
          for (const b of samples) {
            const delta = createDelta(a, b);
            const reconstructed = applyDelta(a, delta);
            assert.strictEqual(
              reconstructed,
              b,
              `Mismatch for ${JSON.stringify(a)} -> ${JSON.stringify(b)}`
            );
          }
        }
      },
    ],
    [
      '4. Multi-line insert, delete, and middle replacement with exact line numbers',
      () => {
        const oldDoc = [
          '# Aarav Mehta',
          'Email: aarav@iit.ac.in',
          'CGPA: 8.4/10',
          '## Projects',
          '- Built chat app',
          '- Added auth',
          '## Skills',
          'C++, Node.js',
        ].join('\n');

        const newDoc = [
          '# Aarav Mehta',
          'Email: aarav@iit.ac.in',
          'CGPA: 8.7/10',
          '## Experience',
          '- SDE Intern, Razorpay (May 2026)',
          '## Projects',
          '- Built real-time chat app serving 500+ concurrent users',
          '- Added JWT + refresh rotation auth',
          '## Skills',
          'C++, Node.js, Redis',
        ].join('\n');

        const diff = computeLineDiff(oldDoc, newDoc);
        const stats = computeDiffStats(diff);
        assert.strictEqual(stats.additions, 6);
        assert.strictEqual(stats.deletions, 4);
        assert.strictEqual(applyDelta(oldDoc, createDelta(oldDoc, newDoc)), newDoc);

        const unchanged = diff.find((d) => d.value === '## Projects');
        assert.strictEqual(unchanged.type, 'equal');
        assert.strictEqual(unchanged.oldLineNumber, 4);
        assert.strictEqual(unchanged.newLineNumber, 6);
      },
    ],
    [
      '5. Word-by-word diff highlights inline edits accurately',
      () => {
        const oldLine = '- Improved API performance using caching';
        const newLine = '- Reduced API p95 latency from 420ms to 140ms using Redis caching';
        const words = computeWordDiff(oldLine, newLine);

        const rebuiltOld = words.filter((w) => w.type !== 'insert').map((w) => w.value).join('');
        const rebuiltNew = words.filter((w) => w.type !== 'delete').map((w) => w.value).join('');
        assert.strictEqual(rebuiltOld, oldLine);
        assert.strictEqual(rebuiltNew, newLine);
        assert.ok(words.some((w) => w.type === 'delete' && w.value.includes('Improved')));
        assert.ok(words.some((w) => w.type === 'insert' && w.value.includes('Redis')));

        const annotated = attachWordDiffs(computeLineDiff(oldLine, newLine));
        assert.strictEqual(annotated.length, 2);
        assert.ok(Array.isArray(annotated[0].wordDiff));
        assert.ok(Array.isArray(annotated[1].wordDiff));
      },
    ],
    [
      '6. Corrupted/mismatched delta fails loudly instead of silent truncation',
      () => {
        assert.throws(() => applyDelta('a\nb', [{ op: 'equal', count: 5 }]), /out of bounds/);
        assert.throws(() => applyDelta('a\nb', [{ op: 'equal', count: 1 }]), /entire base text/);
        assert.throws(() => applyDelta('a', [{ op: 'bogus' }]), /Unknown delta/);
      },
    ],
    [
      '7. 12-commit chain crosses multiple snapshot boundaries (depths 0, 5, 10)',
      async () => {
        const store = new Map();
        const fakeId = (n) => `commit_${n}`;
        let prevContent = '';
        let prevId = null;
        const expected = [];

        for (let depth = 0; depth < 12; depth++) {
          const lines = [
            '# Kavya Nair',
            `CGPA: ${(8.1 + depth * 0.05).toFixed(2)}/10`,
            '## Projects',
            ...Array.from({ length: depth + 1 }, (_, i) => `- Bullet v${i + 1}: shipped module ${i + 1}`),
            '## Skills',
            depth % 2 === 0 ? 'Java, SQL, Docker' : 'Java, Spring Boot, Redis, Docker',
          ];
          const nextContent = lines.join('\n');
          const data = buildCommitData({
            repoId: 'repo_1',
            branchId: 'branch_main',
            parentId: prevId,
            depth,
            parentContent: prevContent,
            nextContent,
            message: `commit ${depth}`,
            authorId: 'user_1',
          });
          const doc = { _id: fakeId(depth), ...data };
          store.set(doc._id, doc);
          expected.push({ id: doc._id, depth, content: nextContent, isSnapshot: doc.isSnapshot });

          if (depth % 5 === 0) {
            assert.strictEqual(doc.isSnapshot, true);
            assert.strictEqual(typeof doc.snapshotContent, 'string');
            assert.strictEqual(doc.delta, null);
          } else {
            assert.strictEqual(doc.isSnapshot, false);
            assert.strictEqual(doc.snapshotContent, null);
            assert.ok(Array.isArray(doc.delta));
          }
          assert.match(doc.shortHash, /^[a-f0-9]{7}$/);

          prevContent = nextContent;
          prevId = doc._id;
        }

        const loader = async (id) => store.get(id) || null;
        for (const item of expected) {
          let hopCount = 0;
          const countingLoader = async (id) => {
            hopCount++;
            return loader(id);
          };
          const got = await reconstructCommitContent(item.id, countingLoader);
          assert.strictEqual(got, item.content, `Mismatch reconstructing depth ${item.depth}`);
          assert.ok(hopCount <= 5, `Expected at most 5 reads (1 snapshot + 4 deltas), got ${hopCount}`);
        }
      },
    ],
    [
      '8. Cycle guard prevents infinite loop in corrupt commit graph',
      async () => {
        const cyclic = new Map([
          ['a', { _id: 'a', isSnapshot: false, parentId: 'b', delta: [] }],
          ['b', { _id: 'b', isSnapshot: false, parentId: 'a', delta: [] }],
        ]);
        await assert.rejects(
          () => reconstructCommitContent('a', async (id) => cyclic.get(id)),
          /Cycle detected/
        );
      },
    ],
    [
      '9. 3-way branch sync cleanly auto-merges non-overlapping main + sde-backend edits',
      () => {
        const base = [
          '# Siddharth Rao',
          'CGPA: 8.2/10',
          '## Projects',
          '- E-commerce API in Node.js',
          '- Expense tracker in React',
          '## Skills',
          'Java, Node.js, MongoDB',
        ].join('\n');

        const main = [
          '# Siddharth Rao',
          'CGPA: 8.6/10',
          '## Projects',
          '- E-commerce API in Node.js',
          '- Expense tracker in React',
          '## Skills',
          'Java, Node.js, MongoDB',
        ].join('\n');

        const sdeBackend = [
          '# Siddharth Rao',
          'CGPA: 8.2/10',
          '## Projects',
          '- E-commerce API in Node.js (reduced p95 latency 420ms -> 140ms via Redis)',
          '- Expense tracker in React',
          '## Skills',
          'Java, Node.js, MongoDB, Redis, PostgreSQL',
        ].join('\n');

        const sync = computeBranchSync(base, main, sdeBackend);
        assert.strictEqual(sync.hasConflicts, false);
        assert.strictEqual(sync.conflicts.length, 0);
        assert.ok(sync.mergedContent.includes('CGPA: 8.6/10'));
        assert.ok(sync.mergedContent.includes('420ms -> 140ms'));
        assert.ok(sync.mergedContent.includes('Redis, PostgreSQL'));
      },
    ],
    [
      '10. 3-way branch sync flags overlapping edits with conflict markers',
      () => {
        const base = '# Neha Gupta\nSummary: Final-year CSE student\nCGPA: 8.5';
        const main = '# Neha Gupta\nSummary: B.Tech CSE student seeking SDE-1 roles\nCGPA: 8.5';
        const child = '# Neha Gupta\nSummary: Backend-focused CSE student (Go/Node)\nCGPA: 8.5';

        const sync = computeBranchSync(base, main, child);
        assert.strictEqual(sync.hasConflicts, true);
        assert.strictEqual(sync.conflicts.length, 1);
        assert.ok(sync.mergedContent.includes('<<<<<<< current'));
        assert.ok(sync.mergedContent.includes('Backend-focused CSE student'));
        assert.ok(sync.mergedContent.includes('======='));
        assert.ok(sync.mergedContent.includes('seeking SDE-1 roles'));
        assert.ok(sync.mergedContent.includes('>>>>>>> incoming'));
      },
    ],
    [
      '11. 3-way branch sync auto-resolves identical edits (no false conflict)',
      () => {
        const base = 'CGPA: 8.2\nLocation: Pune';
        const main = 'CGPA: 8.8\nLocation: Pune';
        const child = 'CGPA: 8.8\nLocation: Bengaluru';

        const sync = computeBranchSync(base, main, child);
        assert.strictEqual(sync.hasConflicts, false);
        assert.strictEqual(sync.mergedContent, 'CGPA: 8.8\nLocation: Bengaluru');
      },
    ],
    [
      '12. 3-way branch sync detects conflicting pure inserts at same line',
      () => {
        const base = '## Skills\nJava';
        const main = '## Skills\nPython\nJava';
        const child = '## Skills\nGo\nJava';

        const sync = computeBranchSync(base, main, child);
        assert.strictEqual(sync.hasConflicts, true);
        assert.strictEqual(sync.conflicts.length, 1);
      },
    ],
    [
      '13. Comment remapper shifts lines down accurately after insertions above',
      () => {
        const oldDoc = [
          '# Pranav Joshi',
          '## Projects',
          '- Built task queue in Node.js',
          '- Improved API performance',
          '## Skills',
          'Java, SQL',
        ].join('\n');

        const newDoc = [
          '# Pranav Joshi',
          'Email: pranav@nit.edu',
          'GitHub: github.com/pranav',
          '## Education',
          'B.Tech CSE, 8.9 CGPA',
          '## Projects',
          '- Built task queue in Node.js',
          '- Improved API performance',
          '## Skills',
          'Java, SQL',
        ].join('\n');

        const comments = [
          { _id: 'c1', lineNumber: 4, anchorText: '- Improved API performance', body: 'Add metrics' },
          { _id: 'c2', lineNumber: 6, anchorText: 'Java, SQL', body: 'Add Docker/Git' },
        ];

        const remapped = remapComments(comments, oldDoc, newDoc);
        assert.strictEqual(remapped[0].lineNumber, 8);
        assert.strictEqual(remapped[0].originalLineNumber, 4);
        assert.strictEqual(remapped[0].isOutdated, false);
        assert.strictEqual(remapped[0].matchType, 'exact');
        assert.strictEqual(remapped[1].lineNumber, 10);
        assert.strictEqual(remapped[1].isOutdated, false);
      },
    ],
    [
      '14. Comment remapper shifts lines up accurately after deletions above',
      () => {
        const oldDoc = 'Line 1\nLine 2\nLine 3\n- Key metric bullet\nLine 5';
        const newDoc = 'Line 1\n- Key metric bullet\nLine 5';

        const [mapped] = remapComments(
          [{ _id: 'c1', lineNumber: 4, anchorText: '- Key metric bullet' }],
          oldDoc,
          newDoc
        );
        assert.strictEqual(mapped.lineNumber, 2);
        assert.strictEqual(mapped.isOutdated, false);
      },
    ],
    [
      '15. Comment remapper uses anchorText when commented line moved or re-indented',
      () => {
        const oldDoc = 'A\nB\n- Built distributed cache\nC\nD';
        const newDoc = 'A\nB\nC\nD\n  - Built distributed cache';

        const [mapped] = remapComments(
          [{ _id: 'c1', lineNumber: 3, anchorText: '- Built distributed cache' }],
          oldDoc,
          newDoc
        );
        assert.strictEqual(mapped.lineNumber, 5);
        assert.strictEqual(mapped.isOutdated, false);
        assert.strictEqual(mapped.matchType, 'anchor');
      },
    ],
    [
      '16. Comment remapper flags isOutdated when anchored line is deleted',
      () => {
        const oldDoc = '# Resume\n- Old irrelevant hobby line\n## Skills\nC++';
        const newDoc = '# Resume\n## Skills\nC++';

        const [mapped] = remapComments(
          [{ _id: 'c1', lineNumber: 2, anchorText: '- Old irrelevant hobby line' }],
          oldDoc,
          newDoc
        );
        assert.strictEqual(mapped.isOutdated, true);
        assert.strictEqual(mapped.matchType, 'deleted');
        assert.ok(mapped.lineNumber >= 1 && mapped.lineNumber <= 3);
      },
    ],
    [
      '17. Randomized property test: 100 delta round-trips match byte-for-byte',
      () => {
        let seed = 42;
        const rand = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return seed / 0x100000000;
        };
        const vocab = ['alpha', 'beta', 'gamma', 'delta', '', 'CGPA: 8.9', '- Redis cache', '## Skills'];
        const makeDoc = () => {
          const len = Math.floor(rand() * 25);
          return Array.from({ length: len }, () => vocab[Math.floor(rand() * vocab.length)]).join('\n');
        };
        for (let i = 0; i < 100; i++) {
          const a = makeDoc();
          const b = makeDoc();
          const delta = createDelta(a, b);
          assert.strictEqual(applyDelta(a, delta), b, `Fuzz round-trip failed at iteration ${i}`);
        }
      },
    ],
    [
      '18. A deleted duplicate must not steal the surviving anchor',
      () => {
        const [comment] = remapComments([{ lineNumber: 3, anchorText: 'A' }], 'A\nB\nA', 'A\nB');
        assert.ok(comment.isOutdated);
        assert.strictEqual(comment.matchType, 'deleted');
      },
    ],
    [
      '19. Insertion conflicts have a valid range and adjacent edits merge in order',
      () => {
        const [conflict] = computeBranchSync('A\nB', 'A\nX\nB', 'A\nY\nB').conflicts;
        assert.strictEqual(conflict.baseStartLine, 2);
        assert.strictEqual(conflict.baseEndLine, 2);
        assert.strictEqual(computeBranchSync('A\nB', 'A\nX\nB', 'A\nZ').mergedContent, 'A\nX\nZ');
        assert.strictEqual(computeBranchSync('A\nB', 'A\nZ', 'A\nX\nB').mergedContent, 'A\nX\nZ');
      },
    ],
    [
      '20. Large unrelated middles fall back to a lossless replacement',
      () => {
        const before = 'start\n' + 'old\n'.repeat(1200) + 'end';
        const after = 'start\n' + 'new\n'.repeat(1200) + 'end';
        const delta = createDelta(before, after);
        assert.deepStrictEqual(delta.map((step) => step.op), ['equal', 'delete', 'insert', 'equal']);
        assert.strictEqual(applyDelta(before, delta), after);
      },
    ],
    [
      '21. Deleting a line conflicts with editing it in either direction',
      () => {
        for (const [parent, child] of [['', 'edited'], ['edited', '']]) {
          const doc = (line) => line ? `A\n${line}\nC` : 'A\nC';
          const sync = computeBranchSync('A\nB\nC', doc(parent), doc(child));
          assert.strictEqual(sync.hasConflicts, true);
          assert.deepStrictEqual(sync.conflicts, [{
            baseStartLine: 2, baseEndLine: 2, baseLines: ['B'],
            currentLines: child ? [child] : [],
            incomingLines: parent ? [parent] : [],
          }]);
        }
      },
    ],
    [
      '22. Adjacent replacements merge and insertion ranges stay valid at both boundaries',
      () => {
        const adjacent = computeBranchSync('A\nB', 'X\nB', 'A\nY');
        assert.strictEqual(adjacent.hasConflicts, false);
        assert.strictEqual(adjacent.mergedContent, 'X\nY');
        for (const [parent, child, line] of [['X\nA', 'Y\nA', 1], ['A\nX', 'A\nY', 2]]) {
          const [conflict] = computeBranchSync('A', parent, child).conflicts;
          assert.strictEqual(conflict.baseStartLine, line);
          assert.strictEqual(conflict.baseEndLine, line);
          assert.deepStrictEqual(conflict.baseLines, []);
        }
      },
    ],
    [
      '23. Re-indented copies cannot uniquely identify a moved suggestion',
      () => {
        const [mapped] = remapComments([{ lineNumber: 2, anchorText: 'SQL' }], 'A\nSQL\nB', 'A\n SQL\n  SQL\nB');
        assert.strictEqual(mapped.isOutdated, true);
      },
    ],
  ];

  for (const [name, fn] of cases) {
    await run(name, fn);
  }

  if (process.exitCode) {
    process.exit(process.exitCode);
  }
  console.log(`\nAll ${cases.length} algorithm verification suites passed.`);
}

main();
