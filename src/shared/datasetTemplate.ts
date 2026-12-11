import { slugify } from './playwrightExporter';
import type { DatasetFile, TestFlow, TestStep } from './types';

export const INPUT_VARIATION_STEP_TYPES = new Set([
  'fill',
  'select',
  'assertText',
  'assertValue',
  'assertNotValue',
  'goto',
  'press',
]);

const DATA_BINDING_RE = /^\{\{\s*data\.([a-zA-Z0-9_.-]+)\s*\}\}$/;

/**
 * Counts how many steps in a flow (including nested `forEach` children)
 * have extractable input values or file uploads.
 */
export function countVariationInputs(steps: TestStep[]): number {
  let count = 0;
  for (const step of steps) {
    if (step.type === 'forEach' && step.children) {
      count += countVariationInputs(step.children);
      continue;
    }
    if (step.type === 'upload') {
      count += 1;
      continue;
    }
    if (INPUT_VARIATION_STEP_TYPES.has(step.type) && (step.value ?? '') !== '') {
      count += 1;
    }
  }
  return count;
}

/**
 * Returns dataset column names bound to `upload` steps via `{{data.<col>}}`.
 */
export function getUploadColumnNames(steps: TestStep[]): Set<string> {
  const cols = new Set<string>();
  for (const step of steps) {
    if (step.type === 'forEach' && step.children) {
      for (const childCol of getUploadColumnNames(step.children)) {
        cols.add(childCol);
      }
      continue;
    }
    if (step.type === 'upload' && step.fileRef) {
      const m = step.fileRef.match(DATA_BINDING_RE);
      if (m) cols.add(m[1]);
    }
  }
  return cols;
}

/**
 * Extracts editable input and upload steps from a TestFlow into a ready-to-export
 * DatasetFile (Row #1 pre-filled with the flow's current values/fileRefs) and
 * returns the updated steps bound to `{{data.<col>}}`.
 */
export function buildVariationsTemplateFromFlow(flow: TestFlow): {
  dataset: DatasetFile;
  boundSteps: TestStep[];
  uploadColumns: string[];
} {
  const datasetName = `${slugify(flow.name)}-inputs.json`;
  const usedCols = new Set<string>();
  const uploadColSet = new Set<string>();
  const firstRow: Record<string, string> = {};

  const allocateColName = (rawLabel: string, fallback: string): string => {
    let baseCol = slugify(rawLabel || fallback).replace(/-/g, '_');
    if (baseCol.length > 24) baseCol = baseCol.slice(0, 24);
    let col = baseCol || fallback;
    let suffix = 2;
    while (usedCols.has(col)) {
      col = `${baseCol}_${suffix++}`;
    }
    usedCols.add(col);
    return col;
  };

  const mapStepList = (steps: TestStep[], prefixIdx = ''): TestStep[] =>
    steps.map((step, idx) => {
      if (step.type === 'forEach' && step.children) {
        return {
          ...step,
          children: mapStepList(step.children, `${idx + 1}_`),
        };
      }

      if (step.type === 'upload') {
        const existingDataMatch = step.fileRef?.match(DATA_BINDING_RE);
        if (existingDataMatch) {
          const col = existingDataMatch[1];
          usedCols.add(col);
          uploadColSet.add(col);
          firstRow[col] = firstRow[col] ?? '';
          return step;
        }

        const col = allocateColName(step.name || '', `upload_${prefixIdx}${idx + 1}`);
        uploadColSet.add(col);
        firstRow[col] = step.fileRef ?? '';

        return {
          ...step,
          fileRef: `{{data.${col}}}`,
        };
      }

      if (!INPUT_VARIATION_STEP_TYPES.has(step.type) || (step.value ?? '') === '') {
        return step;
      }

      const existingDataMatch = step.value?.match(DATA_BINDING_RE);
      if (existingDataMatch) {
        const col = existingDataMatch[1];
        usedCols.add(col);
        firstRow[col] = firstRow[col] ?? '';
        return step;
      }

      const col = allocateColName(
        step.name || `${step.type}_${prefixIdx}${idx + 1}`,
        `input_${prefixIdx}${idx + 1}`,
      );
      firstRow[col] = step.value ?? '';

      return {
        ...step,
        value: `{{data.${col}}}`,
      };
    });

  const boundSteps = mapStepList(flow.steps);
  const columns = Array.from(usedCols);
  if (columns.length === 0) {
    columns.push('input_1');
    firstRow.input_1 = 'Sample value';
  }

  return {
    dataset: {
      name: datasetName,
      format: 'json',
      columns,
      rows: [firstRow],
    },
    boundSteps,
    uploadColumns: Array.from(uploadColSet),
  };
}
