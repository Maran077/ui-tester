import type {
  DatasetFile,
  ElementTarget,
  FlowComponent,
  LocatorRef,
  ProjectConfig,
  TestFlow,
  TestStep,
} from './types';
import { escapeCssIdent } from './selectorEngine';

export interface GeneratedFile {
  relativePath: string;
  content: string;
}

export interface ExportProjectInput {
  config: ProjectConfig;
  flows: TestFlow[];
  components: FlowComponent[];
  datasets: DatasetFile[];
  hasAuthState?: boolean;
}

export function slugify(input: string): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'untitled';
}

export function toCamelCase(input: string): string {
  const parts = input
    .trim()
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean);
  if (parts.length === 0) return 'helperAction';
  return parts
    .map((p, idx) =>
      idx === 0
        ? p.charAt(0).toLowerCase() + p.slice(1)
        : p.charAt(0).toUpperCase() + p.slice(1),
    )
    .join('');
}

function quoteStr(value: string): string {
  return JSON.stringify(value);
}

/**
 * Converts a template string like `"Hello {{data.name}}"` or `"{{secret.PASS}}"`
 * into a clean TypeScript expression using `process.env`, `row`, or `inputs`.
 */
export function compileValueExpression(
  raw: string | undefined,
  variables: Record<string, string>,
  inComponent = false,
): string {
  const val = raw ?? '';
  const exactMatch = val.match(/^\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}$/);
  if (exactMatch) {
    return resolveTokenToTsExpr(exactMatch[1], variables, inComponent);
  }

  if (!/\{\{\s*[a-zA-Z0-9_.-]+\s*\}\}/.test(val)) {
    return quoteStr(val);
  }

  const interpolated = val
    .replace(/\\/g, '\\\\')
    .replace(/`/g, '\\`')
    .replace(/\$\{/g, '\\${')
    .replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_m, token: string) => {
      return `\${${resolveTokenToTsExpr(token, variables, inComponent)}}`;
    });

  return `\`${interpolated}\``;
}

function resolveTokenToTsExpr(
  token: string,
  variables: Record<string, string>,
  inComponent: boolean,
): string {
  if (token.startsWith('secret.')) {
    const key = toEnvKey(token.slice('secret.'.length));
    return `(process.env.${key} ?? '')`;
  }
  if (token.startsWith('env.')) {
    const key = toEnvKey(token.slice('env.'.length));
    return `(process.env.${key} ?? '')`;
  }
  if (token.startsWith('data.')) {
    const col = token.slice('data.'.length);
    return `String(row[${quoteStr(col)}] ?? '')`;
  }
  if (token.startsWith('input.')) {
    const param = token.slice('input.'.length);
    return `inputs[${quoteStr(param)}]`;
  }
  if (inComponent) {
    return `inputs[${quoteStr(token)}]`;
  }
  if (token in variables) {
    return quoteStr(variables[token]);
  }
  return `(process.env.${toEnvKey(token)} ?? '')`;
}

function toEnvKey(key: string): string {
  return key
    .replace(/[^a-zA-Z0-9_]/g, '_')
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toUpperCase();
}

export function compileLocatorExpression(
  target: ElementTarget | undefined,
  pageVar = 'page',
  exact = false,
): string {
  if (!target) return `${pageVar}.locator('body')`;

  let scope = pageVar;
  for (const frameSelector of target.framePath ?? []) {
    scope = `${scope}.frameLocator(${quoteStr(frameSelector)})`;
  }

  const ref = target.primary;
  return `${scope}.${compileSingleLocator(ref, exact)}`;
}

function compileSingleLocator(ref: LocatorRef, exact: boolean): string {
  switch (ref.strategy) {
    case 'testId':
      return `getByTestId(${quoteStr(ref.value)})`;
    case 'id':
      return `locator(${quoteStr('#' + escapeCssIdent(ref.value))})`;
    case 'role':
      if (ref.roleName) {
        return `getByRole(${quoteStr(ref.value)}, { name: ${quoteStr(ref.roleName)}${exact ? ', exact: true' : ''} })`;
      }
      return `getByRole(${quoteStr(ref.value)})`;
    case 'label':
      return `getByLabel(${quoteStr(ref.value)}${exact ? ', { exact: true }' : ''})`;
    case 'placeholder':
      return `getByPlaceholder(${quoteStr(ref.value)}${exact ? ', { exact: true }' : ''})`;
    case 'text':
      return `getByText(${quoteStr(ref.value)}${exact ? ', { exact: true }' : ''})`;
    case 'css':
      return `locator(${quoteStr(ref.value)})`;
    case 'xpath':
      return `locator(${quoteStr('xpath=' + ref.value)})`;
  }
}

function compileStepLines(
  steps: TestStep[],
  config: ProjectConfig,
  componentsById: Map<string, FlowComponent>,
  indent: string,
  inComponent = false,
  loopItemVar?: string,
): string[] {
  const lines: string[] = [];
  const declaredPages = new Set<string>(['main']);

  const pageVarFor = (targetPage?: string): string => {
    if (!targetPage || targetPage === 'main') return 'page';
    return slugify(targetPage).replace(/-/g, '_');
  };

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    if (step.options?.disabled) continue;

    const nextStep = steps[i + 1];
    const currentPageVar = pageVarFor(step.targetPage);
    const locator =
      step.useLoopItem && loopItemVar
        ? loopItemVar
        : compileLocatorExpression(step.target, currentPageVar, step.options?.exact);
    const valExpr = compileValueExpression(step.value, config.variables, inComponent);

    // Check if next step switches to a popup page that hasn't been declared yet
    const nextPopupName =
      nextStep?.targetPage &&
      nextStep.targetPage !== 'main' &&
      !declaredPages.has(nextStep.targetPage)
        ? nextStep.targetPage
        : null;

    if (step.name) {
      lines.push(`${indent}// ${step.name}`);
    }

    if (nextPopupName) {
      const popupVar = pageVarFor(nextPopupName);
      declaredPages.add(nextPopupName);
      lines.push(`${indent}const ${popupVar}Promise = ${currentPageVar}.waitForEvent('popup');`);
      lines.push(...compileSingleAction(step, currentPageVar, locator, valExpr, indent, config, componentsById, inComponent));
      lines.push(`${indent}const ${popupVar} = await ${popupVar}Promise;`);
      lines.push(`${indent}await ${popupVar}.waitForLoadState('domcontentloaded');`);
      continue;
    }

    lines.push(...compileSingleAction(step, currentPageVar, locator, valExpr, indent, config, componentsById, inComponent));
  }

  return lines;
}

function compileSingleAction(
  step: TestStep,
  pageVar: string,
  locator: string,
  valExpr: string,
  indent: string,
  config: ProjectConfig,
  componentsById: Map<string, FlowComponent>,
  inComponent = false,
): string[] {
  const lines: string[] = [];

  switch (step.type) {
    case 'goto':
      lines.push(`${indent}await ${pageVar}.goto(${valExpr});`);
      break;
    case 'reload':
      lines.push(`${indent}await ${pageVar}.reload();`);
      break;
    case 'goBack':
      lines.push(`${indent}await ${pageVar}.goBack();`);
      break;
    case 'click':
      lines.push(`${indent}await ${locator}.click();`);
      break;
    case 'dblclick':
      lines.push(`${indent}await ${locator}.dblclick();`);
      break;
    case 'hover':
      lines.push(`${indent}await ${locator}.hover();`);
      break;
    case 'fill':
      lines.push(`${indent}await ${locator}.fill(${valExpr});`);
      break;
    case 'clear':
      lines.push(`${indent}await ${locator}.clear();`);
      break;
    case 'select':
      lines.push(`${indent}await ${locator}.selectOption(${valExpr});`);
      break;
    case 'check':
      if (step.options?.checked === false) {
        lines.push(`${indent}await ${locator}.uncheck();`);
      } else {
        lines.push(`${indent}await ${locator}.check();`);
      }
      break;
    case 'press':
      if (step.target) {
        lines.push(`${indent}await ${locator}.press(${valExpr});`);
      } else {
        lines.push(`${indent}await ${pageVar}.keyboard.press(${valExpr});`);
      }
      break;
    case 'upload': {
      const id = sanitizeId(step.id);
      const rawRef = step.fileRef ?? 'sample.txt';
      let pathExpr: string;
      if (/\{\{.+?\}\}/.test(rawRef)) {
        const fileExpr = compileValueExpression(rawRef, config.variables, inComponent);
        lines.push(`${indent}const rawUpload_${id} = (${fileExpr}).trim();`);
        lines.push(
          `${indent}const uploadPath_${id} = path.isAbsolute(rawUpload_${id}) ? rawUpload_${id} : path.resolve(__dirname, '../../fixtures/' + rawUpload_${id});`,
        );
        pathExpr = `uploadPath_${id}`;
      } else {
        const fileRel = step.fileRef ? `fixtures/${step.fileRef}` : 'fixtures/sample.txt';
        pathExpr = `path.resolve(__dirname, ${quoteStr(relativePrefixForStep(fileRel))})`;
      }
      lines.push(`${indent}const fileChooserPromise_${id} = ${pageVar}.waitForEvent('filechooser');`);
      lines.push(`${indent}await ${locator}.click();`);
      lines.push(`${indent}const fileChooser_${id} = await fileChooserPromise_${id};`);
      lines.push(`${indent}await fileChooser_${id}.setFiles(${pathExpr});`);
      break;
    }
    case 'screenshot': {
      const fileName = step.value?.trim() ? `${slugify(step.value)}.png` : `screenshot-${sanitizeId(step.id)}.png`;
      lines.push(`${indent}await ${pageVar}.screenshot({ path: ${quoteStr(`screenshots/${fileName}`)}, fullPage: false });`);
      break;
    }
    case 'assertVisible':
      lines.push(`${indent}await expect(${locator}).toBeVisible();`);
      break;
    case 'assertText':
      lines.push(`${indent}await expect(${locator}).toContainText(${valExpr});`);
      break;
    case 'assertValue':
      lines.push(`${indent}await expect(${locator}).toHaveValue(${valExpr});`);
      break;
    case 'assertNotValue':
      lines.push(`${indent}await expect(${locator}).not.toHaveValue(${valExpr});`);
      break;
    case 'assertAttribute': {
      const raw = step.value ?? '';
      const eqIdx = raw.indexOf('=');
      if (eqIdx > 0) {
        const attrName = raw.slice(0, eqIdx).trim();
        const attrVal = raw.slice(eqIdx + 1).trim();
        lines.push(`${indent}await expect(${locator}).toHaveAttribute(${quoteStr(attrName)}, ${quoteStr(attrVal)});`);
      } else {
        lines.push(`${indent}await expect(${locator}).toHaveAttribute(${quoteStr(raw.trim())}, /.*/);`);
      }
      break;
    }
    case 'assertEnabled':
      lines.push(`${indent}await expect(${locator}).toBeEnabled();`);
      break;
    case 'assertDisabled':
      lines.push(`${indent}await expect(${locator}).toBeDisabled();`);
      break;
    case 'assertUrl':
      lines.push(`${indent}await expect(${pageVar}).toHaveURL(new RegExp(${valExpr}));`);
      break;
    case 'wait':
      lines.push(`${indent}await ${pageVar}.waitForTimeout(Number(${valExpr}) || 500);`);
      break;
    case 'scrollTop':
      if (step.target) {
        lines.push(`${indent}await ${locator}.evaluate((el) => { el.scrollTop = 0; });`);
      } else {
        lines.push(`${indent}await ${pageVar}.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));`);
      }
      break;
    case 'scrollBottom':
      if (step.target) {
        lines.push(`${indent}await ${locator}.evaluate((el) => { el.scrollTop = el.scrollHeight; });`);
      } else {
        lines.push(`${indent}await ${pageVar}.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));`);
      }
      break;
    case 'scrollUp': {
      const pxExpr = `Math.abs(Number(${valExpr}) || 300)`;
      if (step.target) {
        lines.push(`${indent}await ${locator}.evaluate((el, px) => el.scrollBy({ top: -px, behavior: 'instant' }), ${pxExpr});`);
      } else {
        lines.push(`${indent}await ${pageVar}.evaluate((px) => window.scrollBy({ top: -px, behavior: 'instant' }), ${pxExpr});`);
      }
      break;
    }
    case 'scrollDown': {
      const pxExpr = `Math.abs(Number(${valExpr}) || 300)`;
      if (step.target) {
        lines.push(`${indent}await ${locator}.evaluate((el, px) => el.scrollBy({ top: px, behavior: 'instant' }), ${pxExpr});`);
      } else {
        lines.push(`${indent}await ${pageVar}.evaluate((px) => window.scrollBy({ top: px, behavior: 'instant' }), ${pxExpr});`);
      }
      break;
    }
    case 'scrollIntoView':
      lines.push(`${indent}await ${locator}.scrollIntoViewIfNeeded();`);
      break;
    case 'forEach': {
      const idSuffix = sanitizeId(step.id);
      const listVar = `items_${idSuffix}`;
      const countVar = `count_${idSuffix}`;
      const idxVar = `i_${idSuffix}`;
      const itemVar = `item_${idSuffix}`;
      lines.push(`${indent}const ${listVar} = ${locator};`);
      lines.push(`${indent}const ${countVar} = await ${listVar}.count();`);
      lines.push(`${indent}expect(${countVar}).toBeGreaterThan(0);`);
      lines.push(`${indent}for (let ${idxVar} = 0; ${idxVar} < ${countVar}; ${idxVar}++) {`);
      lines.push(`${indent}  const ${itemVar} = ${listVar}.nth(${idxVar});`);
      lines.push(
        ...compileStepLines(
          step.children ?? [],
          config,
          componentsById,
          `${indent}  `,
          inComponent,
          itemVar,
        ),
      );
      lines.push(`${indent}}`);
      break;
    }
    case 'component': {
      const comp = step.componentId ? componentsById.get(step.componentId) : undefined;
      if (comp) {
        const fnName = toCamelCase(comp.name);
        const inputEntries = comp.parameters.map((param) => {
          const boundVal = step.inputs?.[param] ?? '';
          return `${JSON.stringify(param)}: ${compileValueExpression(boundVal, config.variables, false)}`;
        });
        lines.push(`${indent}await ${fnName}(${pageVar}, { ${inputEntries.join(', ')} });`);
      } else {
        lines.push(`${indent}// Missing component: ${step.componentId ?? 'unknown'}`);
      }
      break;
    }
  }

  return lines;
}

function relativePrefixForStep(fileRel: string): string {
  return `../../${fileRel}`;
}

function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, '_');
}

export function generatePlaywrightProject(input: ExportProjectInput): GeneratedFile[] {
  const { config, flows, components, datasets, hasAuthState } = input;
  const files: GeneratedFile[] = [];
  const componentsById = new Map(components.map((c) => [c.id, c]));
  const datasetsByName = new Map(datasets.map((d) => [d.name, d]));

  // 1. package.json
  files.push({
    relativePath: 'package.json',
    content: JSON.stringify(
      {
        name: slugify(config.name) + '-playwright',
        version: '1.0.0',
        private: true,
        scripts: {
          test: 'playwright test',
          'test:headed': 'playwright test --headed',
          'test:ui': 'playwright test --ui',
          report: 'playwright show-report',
        },
        devDependencies: {
          '@playwright/test': '^1.49.0',
          '@types/node': '^20.17.0',
          dotenv: '^16.4.7',
          typescript: '^5.7.0',
        },
      },
      null,
      2,
    ),
  });

  // 2. tsconfig.json
  files.push({
    relativePath: 'tsconfig.json',
    content: JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2022',
          module: 'CommonJS',
          moduleResolution: 'Node',
          strict: true,
          esModuleInterop: true,
          resolveJsonModule: true,
          skipLibCheck: true,
        },
        include: ['playwright.config.ts', 'tests/**/*.ts', 'helpers/**/*.ts'],
      },
      null,
      2,
    ),
  });

  // 3. .gitignore
  files.push({
    relativePath: '.gitignore',
    content: ['node_modules/', 'test-results/', 'playwright-report/', '.env', '.auth/'].join('\n') + '\n',
  });

  // 4. .env.example
  const envLines: string[] = [`BASE_URL=${config.baseUrl || 'https://example.com'}`];
  for (const [k, v] of Object.entries(config.variables)) {
    envLines.push(`${toEnvKey(k)}=${v}`);
  }
  for (const secretKey of config.secretKeys) {
    envLines.push(`${toEnvKey(secretKey)}=replace-me`);
  }
  files.push({
    relativePath: '.env.example',
    content: envLines.join('\n') + '\n',
  });

  // 5. playwright.config.ts
  files.push({
    relativePath: 'playwright.config.ts',
    content: `import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';

dotenv.config();

export default defineConfig({
  testDir: './tests',
  timeout: ${config.defaultTimeoutMs || 30000},
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  reporter: [['html', { open: 'never' }], ['list']],
  use: {
    baseURL: process.env.BASE_URL || ${quoteStr(config.baseUrl || 'https://example.com')},
    viewport: { width: ${config.viewport.width}, height: ${config.viewport.height} },
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',${
      hasAuthState
        ? `\n    storageState: '.auth/storageState.json',`
        : ''
    }
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
`,
  });

  // 6. Helper functions from reusable Components
  for (const comp of components) {
    const fnName = toCamelCase(comp.name);
    const paramInterface =
      comp.parameters.length > 0
        ? `export interface ${capitalize(fnName)}Inputs {\n${comp.parameters
            .map((p) => `  ${JSON.stringify(p)}: string;`)
            .join('\n')}\n}\n\n`
        : '';
    const paramsArg =
      comp.parameters.length > 0 ? `, inputs: ${capitalize(fnName)}Inputs` : '';
    const bodyLines = compileStepLines(comp.steps, config, componentsById, '  ', true);
    const needsPath = hasUploadStep(comp.steps);

    const content = `import { expect, Page } from '@playwright/test';
${needsPath ? "import path from 'node:path';\n" : ''}
${paramInterface}export async function ${fnName}(page: Page${paramsArg}): Promise<void> {
${bodyLines.join('\n')}
}
`;
    files.push({
      relativePath: `helpers/${slugify(comp.name)}.ts`,
      content,
    });
  }

  // 7. Test specs mirroring exact Group -> Test structure
  for (const flow of flows) {
    const groupSlug = flow.group
      ? flow.group
          .split('/')
          .map((g) => slugify(g))
          .filter(Boolean)
          .join('/')
      : '';
    const fileName = `${slugify(flow.name)}.spec.ts`;
    const relativePath = groupSlug ? `tests/${groupSlug}/${fileName}` : `tests/${fileName}`;
    const depth = groupSlug ? groupSlug.split('/').length + 1 : 1;
    const rootRel = '../'.repeat(depth);

    const usedComponentIds = Array.from(
      new Set(flow.steps.filter((s) => s.type === 'component' && s.componentId).map((s) => s.componentId!)),
    );
    const componentImports = usedComponentIds
      .map((id) => componentsById.get(id))
      .filter((c): c is FlowComponent => Boolean(c))
      .map((c) => `import { ${toCamelCase(c.name)} } from '${rootRel}helpers/${slugify(c.name)}';`);

    const dataset = flow.datasetRef ? datasetsByName.get(flow.datasetRef) : undefined;
    const needsPath = hasUploadStep(flow.steps) || dataset?.format === 'json';

    const lines: string[] = [
      `import { test, expect } from '@playwright/test';`,
    ];
    if (needsPath) {
      lines.push(`import path from 'node:path';`);
    }
    if (dataset) {
      lines.push(`import fs from 'node:fs';`);
    }
    lines.push(...componentImports);
    lines.push('');

    // Adjust fixture path prefix for nested groups
    const adjustedSteps = flow.steps.map((s) => ({ ...s }));
    const stepIndent = dataset ? '    ' : '  ';
    const rawStepLines = compileStepLines(adjustedSteps, config, componentsById, stepIndent, false).map((line) =>
      line.replace(/\.\.\/\.\.\/fixtures\//g, `${rootRel}fixtures/`),
    );

    if (dataset) {
      if (dataset.format === 'json') {
        lines.push(
          `const rows: Array<Record<string, string>> = JSON.parse(fs.readFileSync(path.resolve(__dirname, '${rootRel}data/${dataset.name}'), 'utf-8'));`,
        );
      } else {
        lines.push(
          `// Loaded from CSV dataset: data/${dataset.name}`,
          `const rows: Array<Record<string, string>> = ${JSON.stringify(dataset.rows, null, 2)};`,
        );
      }
      lines.push('');
      lines.push(`test.describe(${quoteStr(flow.name)}, () => {`);
      lines.push(`  for (const [index, row] of rows.entries()) {`);
      lines.push(`    test(\`${flow.name} [row #\${index + 1}]\`, async ({ page }) => {`);
      lines.push(...rawStepLines.map((l) => '  ' + l));
      lines.push(`    });`);
      lines.push(`  }`);
      lines.push(`});`);
    } else {
      lines.push(`test(${quoteStr(flow.name)}, async ({ page }) => {`);
      lines.push(...rawStepLines);
      lines.push(`});`);
    }
    lines.push('');

    files.push({
      relativePath,
      content: lines.join('\n'),
    });
  }

  return files;
}

function hasUploadStep(steps: TestStep[]): boolean {
  return steps.some(
    (s) => s.type === 'upload' || (s.type === 'forEach' && s.children ? hasUploadStep(s.children) : false),
  );
}

function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}
