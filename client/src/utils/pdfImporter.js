const BULLET_LEVEL_0 = /^[•●■‣⁃]\s*/;
const BULLET_LEVEL_1 = /^[◦○▪▫]\s*/;
const ICON_FONT_HINT = /fontawesome|fa-|marvosym|dingbat|glyph|icon|wingdings|webdings/i;
const MATH_SYM_FONT_HINT = /cmsy|lmmathsymbols|sfrm/i;
const MONO_FONT_HINT = /cmtt|lmtt|lmmono|mono|courier|consolas|firacode|sourcecode|jetbrains|inconsolata|menlo/i;
const BOLD_ITALIC_FONT_HINT = /cmbxti|cmbi|bold.?italic|bold.?oblique|bdit|lmroman\d*-bolditalic/i;
const BOLD_FONT_HINT = /cmbx|cmb\d|bold|demi|semi|heavy|lmroman\d*-bold/i;
const ITALIC_FONT_HINT = /cmti|cmsl|cmmi|italic|oblique|slant|lmroman\d*-italic|lmri|lmti/i;
const SMALL_CAPS_FONT_HINT = /cmcsc|lmcsc|smallcaps|csc\d/i;
const PRIVATE_USE_RE = /[\uE000-\uF8FF]/;
const KNOWN_SECTION_RE = /^(summary|professional summary|profile|objective|career objective|education|experience|work experience|internships|projects|academic projects|personal projects|key projects|technical skills|skills|core skills|achievements|honors|awards|honors & awards|certifications|certificates|licenses & certifications|publications|extracurricular|extracurricular activities|positions of responsibility|leadership|coding profiles|profiles|coursework|relevant coursework)$/i;
const SAFE_URL_RE = /^(https?:|mailto:|tel:)/i;
const SKILL_LABEL_RE = /^[A-Z][A-Za-z0-9 &/+]{1,28}:\s*/;

function stripMarkdownFormatting(text) {
  return (text || '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*\*(.*?)\*\*\*/g, '$1')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1');
}

function isLikelyIconChar(ch) {
  if (!ch || /\s/.test(ch)) return true;
  const code = ch.charCodeAt(0);
  if (PRIVATE_USE_RE.test(ch)) return true;
  if (code >= 0x80 && code <= 0x9f) return true;
  if (code >= 0xa1 && code <= 0xff) return true;
  return false;
}

function classifyFonts(pages) {
  const stats = new Map();
  for (const page of pages) {
    const styles = page.styles || {};
    const fontNames = page.fontNames || {};
    for (const item of page.textItems || []) {
      const trimmed = (item.str || '').trim();
      if (!trimmed) continue;
      const key = item.fontName || '';
      if (!stats.has(key)) {
        const realName = fontNames[key] || '';
        const family = styles[key]?.fontFamily || '';
        stats.set(key, {
          realName,
          family,
          totalItems: 0,
          maxLen: 0,
          weirdCharItems: 0,
        });
      }
      const entry = stats.get(key);
      entry.totalItems += 1;
      entry.maxLen = Math.max(entry.maxLen, trimmed.length);
      if ([...trimmed].every(isLikelyIconChar)) entry.weirdCharItems += 1;
    }
  }

  const fontMeta = new Map();
  let hasSmallCaps = false;

  for (const [key, s] of stats.entries()) {
    const descriptor = `${s.realName} ${key}`;
    const isMathSym = MATH_SYM_FONT_HINT.test(descriptor);
    const isIcon =
      !isMathSym &&
      (ICON_FONT_HINT.test(descriptor) ||
        ICON_FONT_HINT.test(s.family) ||
        (s.totalItems >= 2 && s.maxLen === 1 && s.weirdCharItems >= 1));
    const isSmallCaps = !isIcon && SMALL_CAPS_FONT_HINT.test(descriptor);
    if (isSmallCaps) hasSmallCaps = true;

    const isMono = !isIcon && !isMathSym && MONO_FONT_HINT.test(descriptor);
    const isBoldItalic = !isIcon && !isMono && BOLD_ITALIC_FONT_HINT.test(descriptor);
    const isBold = !isIcon && !isMono && !isBoldItalic && BOLD_FONT_HINT.test(descriptor);
    const isItalic = !isIcon && !isMono && !isBoldItalic && ITALIC_FONT_HINT.test(descriptor);

    fontMeta.set(key, {
      isIcon,
      isSmallCaps,
      isMono,
      isBold: isBold || isBoldItalic,
      isItalic: isItalic || isBoldItalic,
    });
  }

  return { fontMeta, hasSmallCaps };
}

function normalizeTextItems(page, fontMeta) {
  const result = [];
  for (const raw of page.textItems || []) {
    const str = raw.str || '';
    const trimmed = str.trim();
    if (!trimmed) continue;
    const meta = fontMeta.get(raw.fontName) || {
      isIcon: false,
      isBold: false,
      isItalic: false,
      isMono: false,
    };
    if (meta.isIcon) continue;
    if (
      [...trimmed].every(
        (ch) => PRIVATE_USE_RE.test(ch) || (ch.charCodeAt(0) >= 0x80 && ch.charCodeAt(0) <= 0x9f)
      )
    ) {
      continue;
    }
    const transform = raw.transform || [1, 0, 0, 1, 0, 0];
    const x = transform[4];
    const y = transform[5];
    const height = Math.abs(raw.height || transform[3] || transform[0] || 10);
    const width = Math.abs(raw.width || 0);
    const isPunctOnly = /^[|—–•●■‣⁃◦○▪▫,.;:()[\]{}\s-]+$/.test(trimmed);
    result.push({
      str,
      trimmed,
      x,
      y,
      width,
      height,
      isBold: isPunctOnly ? false : meta.isBold,
      isItalic: isPunctOnly ? false : meta.isItalic,
      isMono: isPunctOnly ? false : meta.isMono,
    });
  }
  return result;
}

function computeMedianHeight(items) {
  if (!items.length) return 10;
  const counts = new Map();
  for (const it of items) {
    const rounded = Math.round(it.height * 2) / 2;
    counts.set(rounded, (counts.get(rounded) || 0) + Math.max(1, it.trimmed.length));
  }
  let bestHeight = 10;
  let bestWeight = -1;
  for (const [h, w] of counts.entries()) {
    if (w > bestWeight) {
      bestWeight = w;
      bestHeight = h;
    }
  }
  return bestHeight;
}

function findLinkUrl(item, linkAnnos) {
  if (!linkAnnos.length) return null;
  const cx = item.x + item.width / 2;
  const cy = item.y + item.height * 0.35;
  for (const anno of linkAnnos) {
    const [x1, y1, x2, y2] = anno.rect;
    const minX = Math.min(x1, x2) - 1.5;
    const maxX = Math.max(x1, x2) + 1.5;
    const minY = Math.min(y1, y2) - 1.5;
    const maxY = Math.max(y1, y2) + 1.5;
    if (cx >= minX && cx <= maxX && cy >= minY && cy <= maxY) {
      return anno.url;
    }
  }
  return null;
}

function groupItemsIntoLines(items, yTolerance) {
  const sorted = [...items].sort((a, b) => {
    if (Math.abs(b.y - a.y) > yTolerance) return b.y - a.y;
    return a.x - b.x;
  });

  const lines = [];
  for (const item of sorted) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - item.y) <= yTolerance) {
      last.items.push(item);
      last.y = (last.y * (last.items.length - 1) + item.y) / last.items.length;
    } else {
      lines.push({ y: item.y, items: [item] });
    }
  }

  for (const line of lines) {
    line.items.sort((a, b) => a.x - b.x);
  }
  return lines;
}

function styleKey(url, isBold, isItalic, isMono) {
  return `${url || ''}|${isBold ? 1 : 0}${isItalic ? 1 : 0}${isMono ? 1 : 0}`;
}

function wrapStyledText(text, isBold, isItalic, isMono, isLink, allowStyles) {
  if (!allowStyles || !text) return text;
  if (/^[|—–•●■‣⁃◦○▪▫,.;:()[\]{}\s-]+$/.test(text)) return text;

  const trimmed = text.trim();
  if (!trimmed) return text;
  const lead = text.match(/^\s*/)[0];
  const trail = text.match(/\s*$/)[0];

  if (isMono && !isLink) return `${lead}\`${trimmed}\`${trail}`;
  if (isBold && isItalic) return `${lead}***${trimmed}***${trail}`;
  if (isBold) return `${lead}**${trimmed}**${trail}`;
  if (isItalic) return `${lead}*${trimmed}*${trail}`;
  return text;
}

function joinSegmentWithLinks(segItems, linkAnnos, allowStyles = true) {
  if (!segItems.length) return '';
  const runs = [];

  for (let i = 0; i < segItems.length; i++) {
    const item = segItems[i];
    const url = findLinkUrl(item, linkAnnos);
    const isBulletGlyph = /^[•●■‣⁃◦○▪▫]$/.test(item.trimmed);
    const b = allowStyles && !isBulletGlyph && item.isBold;
    const it = allowStyles && !isBulletGlyph && item.isItalic;
    const m = allowStyles && !isBulletGlyph && !url && item.isMono;

    const prev = i > 0 ? segItems[i - 1] : null;
    const gap = prev ? item.x - (prev.x + prev.width) : 0;
    const needsSpace = prev && gap > Math.max(1.2, item.height * 0.14);

    // Attach adjacent trailing/leading punctuation cleanly inside math italics like O(N).
    const key = styleKey(url, b, it, m);
    const last = runs[runs.length - 1];

    if (last && !last.isSpacer && last.key === key) {
      if (needsSpace) last.parts.push(' ');
      last.parts.push(item.trimmed);
    } else {
      if (needsSpace && runs.length > 0) {
        runs.push({ isSpacer: true, parts: [' '] });
      }
      runs.push({ key, url, isBold: b, isItalic: it, isMono: m, parts: [item.trimmed] });
    }
  }

  const out = runs
    .map((r) => {
      if (r.isSpacer) return ' ';
      const text = r.parts.join('').replace(/\s+/g, ' ').trim();
      if (!text) return '';
      if (r.url && !/^[|—–-]+$/.test(text)) {
        const linked = `[${text}](${r.url})`;
        return wrapStyledText(linked, r.isBold, r.isItalic, false, true, allowStyles);
      }
      return wrapStyledText(text, r.isBold, r.isItalic, r.isMono, false, allowStyles);
    })
    .join('')
    .replace(/\*\* \*\*/g, ' ')
    .replace(/\*\*\*\s+\*\*\*/g, ' ')
    .replace(/(?<!\*)\*\s+\*(?!\*)/g, ' ')
    .replace(/` `/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:)])/g, '$1')
    .replace(/([(])\s+/g, '$1')
    .replace(/\]\(([^)]+)\)\s+\[/g, ']($1) [')
    .trim();

  // Keep markdown bullet prefixes clean even if the PDF put a style marker around the text.
  return out;
}

function splitLineColumns(items, pageWidth, allowSplit) {
  if (!allowSplit || items.length < 2) {
    return { leftItems: items, rightItems: [] };
  }

  let splitIdx = -1;
  let widestGap = 0;
  for (let i = 1; i < items.length; i++) {
    const prev = items[i - 1];
    const curr = items[i];
    const gap = curr.x - (prev.x + prev.width);
    const rightMinX = pageWidth * 0.52;
    if (gap > Math.max(18, curr.height * 1.9) && curr.x >= rightMinX && gap > widestGap) {
      widestGap = gap;
      splitIdx = i;
    }
  }

  if (splitIdx === -1) return { leftItems: items, rightItems: [] };
  return {
    leftItems: items.slice(0, splitIdx),
    rightItems: items.slice(splitIdx),
  };
}

function isSectionHeading(text, maxHeight, bodyHeight) {
  const clean = stripMarkdownFormatting(text).trim();
  if (!clean || clean.length > 48) return false;
  if (BULLET_LEVEL_0.test(clean) || BULLET_LEVEL_1.test(clean)) return false;
  if (/[.!?]$/.test(clean) || clean.includes('@') || clean.includes('||')) return false;
  if (KNOWN_SECTION_RE.test(clean)) return true;
  if (maxHeight >= bodyHeight * 1.1 && clean.split(/\s+/).length <= 4) return true;
  return false;
}

function cleanLineSeparators(text) {
  return text
    .replace(/^[\s|—–]+/, '')
    .replace(/[\s|—–]+$/, '')
    .replace(/\s*\|\s*\|\s*/g, ' || ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectSuggestedTemplate(pages) {
  const { hasSmallCaps } = classifyFonts(pages);
  return hasSmallCaps ? 'latex' : 'classic';
}

export function convertPdfPagesToMarkdown(pages) {
  const { fontMeta } = classifyFonts(pages);
  const allItems = pages.flatMap((p) => normalizeTextItems(p, fontMeta));
  if (!allItems.length) {
    throw new Error('No selectable text found in this PDF. BranchCV only imports text-based PDFs.');
  }

  const bodyHeight = computeMedianHeight(allItems);
  const blocks = [];
  let foundName = false;
  let inHeader = true;

  for (let pIdx = 0; pIdx < pages.length; pIdx++) {
    const page = pages[pIdx];
    const pageWidth = page.pageWidth || 595;
    const linkAnnos = (page.annotations || []).filter(
      (a) => a.subtype === 'Link' && a.url && SAFE_URL_RE.test(a.url) && Array.isArray(a.rect) && a.rect.length === 4
    );
    const items = normalizeTextItems(page, fontMeta);
    const lines = groupItemsIntoLines(items, Math.max(2.5, bodyHeight * 0.35));

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const maxHeight = Math.max(...line.items.map((it) => it.height));
      const rawPlain = line.items.map((it) => it.trimmed).join(' ').trim();
      if (!rawPlain) continue;

      if (pIdx === 0 && !foundName && maxHeight >= bodyHeight * 1.32 && rawPlain.length <= 60) {
        foundName = true;
        blocks.push({ type: 'name', text: `# ${joinSegmentWithLinks(line.items, linkAnnos, false)}` });
        continue;
      }

      const plainCheck = joinSegmentWithLinks(line.items, linkAnnos, false);
      if (isSectionHeading(plainCheck, maxHeight, bodyHeight)) {
        inHeader = false;
        const cleanHeading = cleanLineSeparators(stripMarkdownFormatting(plainCheck));
        blocks.push({ type: 'section', text: `## ${cleanHeading}` });
        continue;
      }

      const { leftItems, rightItems } = splitLineColumns(line.items, pageWidth, !inHeader);
      const leftText = joinSegmentWithLinks(leftItems, linkAnnos, true);
      const rightText = joinSegmentWithLinks(rightItems, linkAnnos, true);
      const startX = leftItems[0]?.x ?? 0;

      if (inHeader) {
        const cleanedContact = leftText
          .replace(/^[\s|—–]+/, '')
          .replace(/[\s|—–]+$/, '')
          .replace(/\s+/g, ' ')
          .trim();
        if (cleanedContact) {
          blocks.push({ type: 'contact', text: cleanedContact });
        }
        continue;
      }

      if (BULLET_LEVEL_1.test(leftText)) {
        const body = leftText.replace(BULLET_LEVEL_1, '').trim();
        const combined = rightText ? `${body} || ${rightText}` : body;
        blocks.push({ type: 'bullet', level: 1, text: combined, y: line.y, x: startX, height: maxHeight });
        continue;
      }

      if (BULLET_LEVEL_0.test(leftText)) {
        const body = leftText.replace(BULLET_LEVEL_0, '').trim();
        const combined = rightText ? `${body} || ${rightText}` : body;
        blocks.push({ type: 'bullet', level: 0, text: combined, y: line.y, x: startX, height: maxHeight });
        continue;
      }

      const plainLeft = stripMarkdownFormatting(leftText).trim();
      const prev = blocks[blocks.length - 1];
      const tightLineGap = prev && prev.y !== undefined ? prev.y - line.y <= bodyHeight * 1.7 : false;
      const isNewLabelLine = SKILL_LABEL_RE.test(plainLeft);

      const isBulletContinuation =
        prev &&
        prev.type === 'bullet' &&
        !rightText &&
        tightLineGap &&
        !/^(GitHub Repository|Live Demo|Demo Video|Tech Stack:|Languages:|Frontend:|Backend|Core CS:|Cloud|Tools:|Soft Skills:)/i.test(
          plainLeft
        ) &&
        startX >= prev.x + 2;

      if (isBulletContinuation) {
        prev.text = `${prev.text} ${leftText}`
          .replace(/\*\* \*\*/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        prev.y = line.y;
        continue;
      }

      const isTechContinuation =
        prev &&
        prev.type === 'text' &&
        prev.isTechLine &&
        !rightText &&
        !isNewLabelLine &&
        tightLineGap &&
        startX <= prev.x + 12;

      if (isTechContinuation) {
        prev.text = `${prev.text} ${leftText}`.replace(/\s+/g, ' ').trim();
        prev.y = line.y;
        continue;
      }

      const prevTextEndsDash =
        prev && prev.type === 'text' && !rightText && /[–-]$/.test(stripMarkdownFormatting(prev.text)) && /^\d{4}\b/.test(plainLeft);
      if (prevTextEndsDash && tightLineGap) {
        prev.text = `${prev.text} ${leftText}`.replace(/\s+/g, ' ').trim();
        prev.y = line.y;
        continue;
      }

      const combined = rightText ? `${leftText} || ${rightText}` : leftText;
      blocks.push({
        type: 'text',
        text: combined,
        y: line.y,
        x: startX,
        isTechLine: isNewLabelLine,
      });
    }
  }

  const output = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.type === 'section' && output.length > 0) {
      output.push('');
    }
    if (b.type === 'bullet') {
      const prefix = b.level === 1 ? '  - ' : '- ';
      output.push(`${prefix}${b.text}`);
    } else {
      output.push(b.text);
    }
  }

  return output.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export async function extractMarkdownFromPdfFile(file) {
  if (!file) throw new Error('Select a PDF file first.');
  if (file.type && file.type !== 'application/pdf' && !file.name?.toLowerCase().endsWith('.pdf')) {
    throw new Error('Only PDF files are supported.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('PDF file must be 10 MB or smaller.');
  }

  const [{ getDocument, GlobalWorkerOptions }, workerModule] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  GlobalWorkerOptions.workerSrc = workerModule.default;

  const buffer = await file.arrayBuffer();
  const loadingTask = getDocument({
    data: new Uint8Array(buffer),
    fontExtraProperties: true,
  });

  try {
    const pdf = await loadingTask.promise;
    const pages = [];
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1 });
      await page.getOperatorList();
      const [textContent, annotations] = await Promise.all([
        page.getTextContent({ includeMarkedContent: false }),
        page.getAnnotations(),
      ]);

      const fontNames = {};
      for (const fontKey of Object.keys(textContent.styles || {})) {
        try {
          if (page.commonObjs.has(fontKey)) {
            fontNames[fontKey] = page.commonObjs.get(fontKey)?.name || '';
          }
        } catch {
          fontNames[fontKey] = '';
        }
      }

      pages.push({
        pageWidth: viewport.width,
        textItems: textContent.items || [],
        styles: textContent.styles || {},
        fontNames,
        annotations: annotations || [],
      });
    }
    return {
      markdown: convertPdfPagesToMarkdown(pages),
      pageCount: pdf.numPages,
      suggestedTemplate: detectSuggestedTemplate(pages),
    };
  } finally {
    await loadingTask.destroy();
  }
}
