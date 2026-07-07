import { Router, Request, Response } from 'express';
import multer from 'multer';
import { parseCSV, chunkArray } from '../services/csvParser';
import { extractWithRetry } from '../services/aiExtractor';
import { ParseResult, CRMRecord } from '../types';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (_req, file, cb) => {
    if (!file.originalname.match(/\.csv$/i)) {
      return cb(new Error('Only CSV files are allowed'));
    }
    cb(null, true);
  },
});

const BATCH_SIZE = 20;

// POST /api/preview — parse CSV and return headers + rows (no AI)
router.post('/preview', upload.single('file'), (req: Request, res: Response) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No file uploaded' });
      return;
    }

    const { headers, rows, totalRows } = parseCSV(req.file.buffer);

    res.json({ headers, rows, totalRows });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to parse CSV';
    res.status(400).json({ error: message });
  }
});

// POST /api/import — parse CSV + run AI extraction
router.post('/import', upload.single('file'), async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No file uploaded' });
      return;
    }

    const { headers, rows } = parseCSV(req.file.buffer);

    if (rows.length === 0) {
      res.status(400).json({ error: 'CSV file is empty or has no valid rows' });
      return;
    }

    const batches = chunkArray(rows, BATCH_SIZE);
    const allRecords: CRMRecord[] = [];
    const allSkipped: ParseResult['skipped_records'] = [];
    const batchErrors: string[] = [];

    for (let i = 0; i < batches.length; i++) {
      const batch = batches[i];
      const startIndex = i * BATCH_SIZE;

      try {
        const result = await extractWithRetry(batch, headers, startIndex);
        allRecords.push(...result.records);
        allSkipped.push(...result.skipped);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unknown error';
        batchErrors.push(`Batch ${i + 1}: ${msg}`);
        // Add all rows in failed batch to skipped
        batch.forEach((row, idx) => {
          allSkipped.push({
            row: startIndex + idx + 1,
            reason: `AI processing failed: ${msg}`,
            data: row,
          });
        });
      }
    }

    const result: ParseResult = {
      records: allRecords,
      skipped: allSkipped.length,
      total_imported: allRecords.length,
      total_skipped: allSkipped.length,
      skipped_records: allSkipped,
    };

    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Import failed';
    res.status(500).json({ error: message });
  }
});

export default router;
