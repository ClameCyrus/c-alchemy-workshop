import { regexContent } from './core';
import type { Entry, WorkDocument } from './types';

type Field = 'name' | 'content' | 'findRegex' | 'replaceString' | number;
export interface FieldMatches {
  entry: Entry;
  field: Field;
  label: string;
  text: string;
  first: number;
  offsets: number[];
}

export function searchDocument(doc: WorkDocument, query: string) {
  const fields: FieldMatches[] = [];
  let total = 0;
  function search(entry: Entry, field: Field, label: string, text: unknown) {
    if (typeof text !== 'string') return;
    const offsets: number[] = [];
    for (let at = text.indexOf(query); at !== -1; at = text.indexOf(query, at + query.length)) offsets.push(at);
    if (offsets.length) {
      fields.push({ entry, field, label, text, first: total, offsets });
      total += offsets.length;
    }
  }
  if (query) for (const entry of [...doc.entries, ...doc.unused]) {
    search(entry, 'name', '名称', entry.name);
    if (doc.ref.kind === 'preset') {
      if (!entry.raw.marker) search(entry, 'content', '正文', entry.content);
    } else {
      search(entry, 'findRegex', '查找式', entry.raw.findRegex);
      search(entry, 'replaceString', '替换文本', entry.raw.replaceString);
      if (Array.isArray(entry.raw.trimStrings)) entry.raw.trimStrings.forEach((value: unknown, i: number) =>
        search(entry, i, `裁剪文本 ${i + 1}`, value));
    }
  }
  return { fields, total };
}

export function planReplacements(fields: FieldMatches[], query: string, replacement: string, selected: (index: number) => boolean) {
  const patches: { target: FieldMatches; value: string }[] = [];
  for (const target of fields) {
    const parts: string[] = [];
    let end = 0;
    target.offsets.forEach((offset, i) => {
      if (!selected(target.first + i)) return;
      parts.push(target.text.slice(end, offset), replacement);
      end = offset + query.length;
    });
    if (!end) continue;
    parts.push(target.text.slice(end));
    const value = parts.join('');
    if (target.field === 'name' && !value.trim()) throw new Error(`「${target.entry.name}」的名称不能为空`);
    patches.push({ target, value });
  }
  return patches;
}

export function applyReplacements(patches: ReturnType<typeof planReplacements>) {
  for (const { target: { entry, field }, value } of patches) {
    if (field === 'name' || field === 'content') entry[field] = value;
    else if (typeof field === 'number') entry.raw.trimStrings[field] = value;
    else {
      entry.raw[field] = value;
      entry.content = regexContent(entry.raw);
    }
  }
}
