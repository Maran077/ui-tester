import type { DatasetFile } from './types';

/**
 * Lightweight RFC-4180 style CSV parser/serializer so users can use CSV or JSON
 * datasets without heavy Excel dependencies.
 */
export function parseCsv(content: string): { columns: string[]; rows: Record<string, string>[] } {
  // Strip UTF-8 BOM prepended by Excel ("CSV UTF-8") so column #1 matches {{data.*}} cleanly
  const normalized = content.replace(/^\uFEFF/, '').trim();
  const lines = splitCsvLines(normalized);
  if (lines.length === 0) {
    return { columns: [], rows: [] };
  }

  const columns = parseCsvRow(lines[0]).map((c) => c.trim()).filter(Boolean);
  const rows: Record<string, string>[] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    const values = parseCsvRow(line);
    const row: Record<string, string> = {};
    columns.forEach((col, idx) => {
      row[col] = values[idx] ?? '';
    });
    rows.push(row);
  }

  return { columns, rows };
}

export function serializeCsv(columns: string[], rows: Record<string, string>[]): string {
  const escapeCell = (val: string): string => {
    const s = val ?? '';
    if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const header = columns.map(escapeCell).join(',');
  const body = rows.map((row) => columns.map((col) => escapeCell(row[col] ?? '')).join(','));
  return [header, ...body].join('\n');
}

export function parseDatasetContent(name: string, raw: string): DatasetFile {
  if (name.toLowerCase().endsWith('.csv')) {
    const parsed = parseCsv(raw);
    return { name, format: 'csv', ...parsed };
  }

  const parsedJson = JSON.parse(raw) as unknown;
  if (!Array.isArray(parsedJson)) {
    throw new Error(`JSON dataset "${name}" must be an array of objects.`);
  }

  const columnSet = new Set<string>();
  const rows: Record<string, string>[] = parsedJson.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return {};
    }
    const row: Record<string, string> = {};
    for (const [key, val] of Object.entries(item)) {
      columnSet.add(key);
      row[key] = val === null || val === undefined ? '' : String(val);
    }
    return row;
  });

  return {
    name,
    format: 'json',
    columns: Array.from(columnSet),
    rows,
  };
}

export function serializeDatasetContent(dataset: DatasetFile): string {
  if (dataset.format === 'csv') {
    return serializeCsv(dataset.columns, dataset.rows);
  }
  return JSON.stringify(dataset.rows, null, 2);
}

function splitCsvLines(input: string): string[] {
  const lines: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '"') {
      if (inQuotes && input[i + 1] === '"') {
        current += '""';
        i++;
      } else {
        inQuotes = !inQuotes;
        current += ch;
      }
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && input[i + 1] === '\n') i++;
      lines.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.length > 0) {
    lines.push(current);
  }
  return lines;
}

function parseCsvRow(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells;
}
