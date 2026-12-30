import assert from 'node:assert/strict';
import test from 'node:test';
import { hasConflictMarkers, hasUnsavedDraft } from '../src/utils/draftGuards.js';

test('any unresolved marker blocks saving, including indented CRLF lines', () => {
  for (const marker of ['<<<<<<< current', '=======', '>>>>>>> incoming']) {
    assert.equal(hasConflictMarkers(`Intro\r\n\t${marker}\r\nSkills`), true);
  }
});

test('inline text and regular Markdown do not look like conflict lines', () => {
  assert.equal(hasConflictMarkers('## Skills\nInline ======= example\n---\n> Quote'), false);
});

test('changes and deletions are dirty until saved', () => {
  assert.equal(hasUnsavedDraft('A', 'A'), false);
  assert.equal(hasUnsavedDraft('B', 'A'), true);
  assert.equal(hasUnsavedDraft('', 'A'), true);
});

test('a pending merge remains dirty even when keeping the original text', () => {
  assert.equal(hasUnsavedDraft('A', 'A', 'parent-commit'), true);
});
