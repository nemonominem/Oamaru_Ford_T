export type HelpInline =
  | { type: 'text'; text: string }
  | { type: 'strong'; text: string }
  | { type: 'em'; text: string }
  | { type: 'code'; text: string }
  | { type: 'link'; text: string; href: string };

export type HelpBlock =
  | {
      type: 'heading';
      level: 1 | 2 | 3;
      id: string;
      text: string;
      inlines: HelpInline[];
      sectionId: string | null;
    }
  | { type: 'paragraph'; inlines: HelpInline[]; sectionId: string | null }
  | { type: 'list'; ordered: boolean; items: HelpInline[][]; sectionId: string | null }
  | {
      type: 'table';
      headers: HelpInline[][];
      rows: HelpInline[][][];
      sectionId: string | null;
    }
  | { type: 'token'; token: string; sectionId: string | null };

export interface HelpSectionMeta {
  id: string;
  title: string;
  level: 1 | 2 | 3;
  plainText: string;
}

export interface CompiledHelpDocument {
  title: string;
  blocks: HelpBlock[];
  sections: HelpSectionMeta[];
  plainText: string;
}

function slugifyHeading(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-') || 'section'
  );
}

export function inlinesToPlainText(inlines: HelpInline[]): string {
  return inlines.map((part) => part.text).join('');
}

export function parseInlineMarkdown(input: string): HelpInline[] {
  const result: HelpInline[] = [];
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(input)) !== null) {
    if (match.index > lastIdx) {
      result.push({ type: 'text', text: input.slice(lastIdx, match.index) });
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      result.push({ type: 'strong', text: token.slice(2, -2) });
    } else if (token.startsWith('*') && token.endsWith('*')) {
      result.push({ type: 'em', text: token.slice(1, -1) });
    } else if (token.startsWith('`') && token.endsWith('`')) {
      result.push({ type: 'code', text: token.slice(1, -1) });
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch) {
        result.push({ type: 'link', text: linkMatch[1], href: linkMatch[2].trim() });
      } else {
        result.push({ type: 'text', text: token });
      }
    }
    lastIdx = match.index + token.length;
  }

  if (lastIdx < input.length) {
    result.push({ type: 'text', text: input.slice(lastIdx) });
  }
  return result;
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  return /^\|?(\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?$/.test(trimmed);
}

export function compileHelpMarkdown(raw: string): CompiledHelpDocument {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: HelpBlock[] = [];
  const sections: HelpSectionMeta[] = [];
  const sectionTextBuilders: string[][] = [];
  const textParts: string[] = [];
  let title = '';
  let activeTopSectionId: string | null = null;
  let activeH2Idx: number | null = null;
  let activeSectionIdx: number | null = null;

  const pushPlainText = (plain: string) => {
    const normalized = plain.trim().toLowerCase();
    if (!normalized) return;
    textParts.push(normalized);
    if (activeSectionIdx !== null) {
      sectionTextBuilders[activeSectionIdx].push(normalized);
    }
    if (activeH2Idx !== null && activeH2Idx !== activeSectionIdx) {
      sectionTextBuilders[activeH2Idx].push(normalized);
    }
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    const tokenMatch = /^\{\{([A-Z0-9_]+)\}\}$/.exec(trimmed);
    if (tokenMatch) {
      blocks.push({ type: 'token', token: tokenMatch[1], sectionId: activeTopSectionId });
      i += 1;
      continue;
    }

    const headingMatch = /^(#{1,3})\s+(.+?)\s*$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3;
      let rawHeading = headingMatch[2];
      let id = '';
      const anchorMatch = /^(.*?)\s*\{#([a-zA-Z0-9_-]+)\}\s*$/.exec(rawHeading);
      if (anchorMatch) {
        rawHeading = anchorMatch[1].trim();
        id = anchorMatch[2];
      } else {
        id = slugifyHeading(rawHeading);
      }
      if (level === 1 && !title) {
        title = rawHeading;
      }
      const inlines = parseInlineMarkdown(rawHeading);
      const plainHeading = inlinesToPlainText(inlines);
      const newSecIdx = sections.length;
      sections.push({ id, title: plainHeading, level, plainText: '' });
      sectionTextBuilders.push([]);

      if (level === 1) {
        activeTopSectionId = null;
        activeH2Idx = null;
        activeSectionIdx = newSecIdx;
      } else if (level === 2) {
        activeTopSectionId = id;
        activeH2Idx = newSecIdx;
        activeSectionIdx = newSecIdx;
      } else {
        if (!activeTopSectionId) activeTopSectionId = id;
        activeSectionIdx = newSecIdx;
      }

      blocks.push({
        type: 'heading',
        level,
        id,
        text: plainHeading,
        inlines,
        sectionId: level === 1 ? null : activeTopSectionId,
      });
      pushPlainText(plainHeading);
      i += 1;
      continue;
    }

    if (trimmed.startsWith('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = parseTableRow(trimmed).map(parseInlineMarkdown);
      i += 2;
      const rows: HelpInline[][][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseTableRow(lines[i]).map(parseInlineMarkdown));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows, sectionId: activeTopSectionId });
      for (const hCell of headers) pushPlainText(inlinesToPlainText(hCell));
      for (const row of rows) {
        for (const cell of row) pushPlainText(inlinesToPlainText(cell));
      }
      continue;
    }

    const unorderedMatch = /^[-*]\s+(.+)$/.exec(trimmed);
    const orderedMatch = /^\d+\.\s+(.+)$/.exec(trimmed);
    if (unorderedMatch || orderedMatch) {
      const ordered = Boolean(orderedMatch);
      const items: HelpInline[][] = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        const itemMatch = ordered ? /^\d+\.\s+(.+)$/.exec(cur) : /^[-*]\s+(.+)$/.exec(cur);
        if (!itemMatch) break;
        const itemInlines = parseInlineMarkdown(itemMatch[1]);
        items.push(itemInlines);
        pushPlainText(inlinesToPlainText(itemInlines));
        i += 1;
      }
      blocks.push({ type: 'list', ordered, items, sectionId: activeTopSectionId });
      continue;
    }

    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (
        !cur ||
        /^(#{1,3})\s+/.test(cur) ||
        /^[-*]\s+/.test(cur) ||
        /^\d+\.\s+/.test(cur) ||
        /^\{\{[A-Z0-9_]+\}\}$/.test(cur)
      ) {
        break;
      }
      paraLines.push(cur);
      i += 1;
    }
    const paragraph = paraLines.join(' ');
    const paraInlines = parseInlineMarkdown(paragraph);
    blocks.push({ type: 'paragraph', inlines: paraInlines, sectionId: activeTopSectionId });
    pushPlainText(inlinesToPlainText(paraInlines));
  }

  for (let idx = 0; idx < sections.length; idx++) {
    sections[idx].plainText = sectionTextBuilders[idx].join('\n');
  }

  return {
    title: title || 'Help',
    blocks,
    sections,
    plainText: textParts.join('\n'),
  };
}
