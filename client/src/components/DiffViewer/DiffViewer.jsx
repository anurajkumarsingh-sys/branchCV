import { useMemo } from 'react';

function renderLineContent(entry) {
  if (!entry) return null;
  if (!Array.isArray(entry.wordDiff) || entry.wordDiff.length === 0) {
    return entry.value === '' ? ' ' : entry.value;
  }

  return entry.wordDiff.map((token, idx) => {
    if (token.type === 'delete') {
      return (
        <span key={idx} className="diff-del-word">
          {token.value}
        </span>
      );
    }
    if (token.type === 'insert') {
      return (
        <span key={idx} className="diff-add-word">
          {token.value}
        </span>
      );
    }
    return <span key={idx}>{token.value}</span>;
  });
}

function buildSplitRows(diff) {
  const rows = [];
  let i = 0;

  while (i < diff.length) {
    const entry = diff[i];
    if (entry.type === 'equal') {
      rows.push({ kind: 'equal', left: entry, right: entry });
      i++;
      continue;
    }

    const dels = [];
    while (i < diff.length && diff[i].type === 'delete') {
      dels.push(diff[i++]);
    }

    const inss = [];
    while (i < diff.length && diff[i].type === 'insert') {
      inss.push(diff[i++]);
    }

    const count = Math.max(dels.length, inss.length);
    for (let k = 0; k < count; k++) {
      rows.push({
        kind: 'change',
        left: dels[k] || null,
        right: inss[k] || null,
      });
    }
  }

  return rows;
}

export default function DiffViewer({ diff = [], viewMode = 'split', changesOnly = false }) {
  const filteredDiff = useMemo(() => {
    if (!changesOnly) return diff;
    return diff.filter((entry) => entry.type !== 'equal');
  }, [diff, changesOnly]);

  const splitRows = useMemo(() => buildSplitRows(filteredDiff), [filteredDiff]);
  const hasChanges = diff.some((d) => d.type !== 'equal');

  if (!diff.length) {
    return (
      <div className="p-10 text-center text-sm text-zinc-500">Both selections are empty.</div>
    );
  }

  if (changesOnly && !hasChanges) {
    return (
      <div className="p-10 text-center text-sm text-zinc-500">
        No differences found between these two versions.
      </div>
    );
  }

  if (viewMode === 'unified') {
    return (
      <div className="overflow-x-auto font-mono text-[11.5px] sm:text-[12px] leading-5 scrollbar-thin">
        <table className="w-full border-collapse table-fixed min-w-0">
          <tbody>
            {filteredDiff.map((entry, idx) => {
              const rowClass =
                entry.type === 'insert'
                  ? 'diff-add-row text-emerald-950 dark:text-emerald-100'
                  : entry.type === 'delete'
                  ? 'diff-del-row text-rose-950 dark:text-rose-100'
                  : 'bg-white dark:bg-[#060608] text-zinc-800 dark:text-zinc-300';
              const marker = entry.type === 'insert' ? '+' : entry.type === 'delete' ? '-' : ' ';

              return (
                <tr key={idx} className={`${rowClass} border-b border-zinc-100 dark:border-white/[0.04] last:border-b-0`}>
                  <td className="w-8 sm:w-11 px-1 sm:px-2 py-0.5 text-right select-none opacity-45 border-r border-zinc-200/70 dark:border-white/[0.06] align-top">
                    {entry.oldLineNumber ?? ''}
                  </td>
                  <td className="w-8 sm:w-11 px-1 sm:px-2 py-0.5 text-right select-none opacity-45 border-r border-zinc-200/70 dark:border-white/[0.06] align-top">
                    {entry.newLineNumber ?? ''}
                  </td>
                  <td className="w-5 sm:w-6 px-0.5 sm:px-1.5 py-0.5 text-center select-none opacity-70 align-top">
                    {marker}
                  </td>
                  <td className="px-1.5 sm:px-2 py-0.5 whitespace-pre-wrap break-words align-top">
                    {renderLineContent(entry)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto font-mono text-[12px] leading-5 scrollbar-thin">
      <table className="w-full border-collapse table-fixed min-w-[600px]">
        <tbody>
          {splitRows.map((row, idx) => {
            const leftBg = !row.left
              ? 'bg-zinc-50/80 dark:bg-[#0A0A0D]'
              : row.left.type === 'delete'
              ? 'diff-del-row text-rose-950 dark:text-rose-100'
              : 'bg-white dark:bg-[#060608] text-zinc-800 dark:text-zinc-300';
            const rightBg = !row.right
              ? 'bg-zinc-50/80 dark:bg-[#0A0A0D]'
              : row.right.type === 'insert'
              ? 'diff-add-row text-emerald-950 dark:text-emerald-100'
              : 'bg-white dark:bg-[#060608] text-zinc-800 dark:text-zinc-300';

            return (
              <tr key={idx} className="border-b border-zinc-100 dark:border-white/[0.04] last:border-b-0">
                <td
                  className={`w-9 px-1.5 py-0.5 text-right select-none opacity-45 border-r border-zinc-200/70 dark:border-white/[0.06] align-top ${leftBg}`}
                >
                  {row.left?.oldLineNumber ?? ''}
                </td>
                <td
                  className={`w-5 px-0.5 py-0.5 text-center select-none opacity-70 align-top ${leftBg}`}
                >
                  {row.left?.type === 'delete' ? '-' : ''}
                </td>
                <td
                  className={`w-[calc(50%-28px)] px-2 py-0.5 whitespace-pre-wrap break-words border-r border-zinc-200 dark:border-white/[0.08] align-top ${leftBg}`}
                >
                  {renderLineContent(row.left)}
                </td>

                <td
                  className={`w-9 px-1.5 py-0.5 text-right select-none opacity-45 border-r border-zinc-200/70 dark:border-white/[0.06] align-top ${rightBg}`}
                >
                  {row.right?.newLineNumber ?? ''}
                </td>
                <td
                  className={`w-5 px-0.5 py-0.5 text-center select-none opacity-70 align-top ${rightBg}`}
                >
                  {row.right?.type === 'insert' ? '+' : ''}
                </td>
                <td
                  className={`w-[calc(50%-28px)] px-2 py-0.5 whitespace-pre-wrap break-words align-top ${rightBg}`}
                >
                  {renderLineContent(row.right)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
