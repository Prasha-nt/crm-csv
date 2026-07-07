import { parse } from 'csv-parse/sync';

export interface RawCSVData {
  headers: string[];
  rows: Record<string, string>[];
  totalRows: number;
}

export function parseCSV(buffer: Buffer): RawCSVData {
  const records = parse(buffer, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
    bom: true,
  }) as Record<string, string>[];

  const headers = records.length > 0 ? Object.keys(records[0]) : [];

  return {
    headers,
    rows: records,
    totalRows: records.length,
  };
}

export function chunkArray<T>(array: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}
