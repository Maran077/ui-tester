import { describe, expect, it } from 'vitest';
import {
  parseCsv,
  parseDatasetContent,
  serializeCsv,
  serializeDatasetContent,
} from '../src/shared/csv';
import {
  buildVariationsTemplateFromFlow,
  countVariationInputs,
  getUploadColumnNames,
} from '../src/shared/datasetTemplate';
import {
  compileLocatorExpression,
  generatePlaywrightProject,
} from '../src/shared/playwrightExporter';
import {
  formatLocatorDisplay,
  isDynamicClass,
  isDynamicId,
} from '../src/shared/selectorEngine';
import type { ProjectConfig, TestFlow } from '../src/shared/types';
import { maskSecretTemplates, resolveTemplateString } from '../src/shared/variables';

describe('Deterministic Selector Heuristics (No AI)', () => {
  it('flags dynamic React/Radix/UUID IDs while preserving semantic IDs', () => {
    expect(isDynamicId(':r1a:')).toBe(true);
    expect(isDynamicId('radix-14')).toBe(true);
    expect(isDynamicId('550e8400-e29b-41d4-a716-446655440000')).toBe(true);
    expect(isDynamicId('submit-order-btn')).toBe(false);
    expect(isDynamicId('email')).toBe(false);
  });

  it('flags CSS-in-JS and hashed classes while preserving semantic classes', () => {
    expect(isDynamicClass('css-1x9k2p')).toBe(true);
    expect(isDynamicClass('sc-bdfBwQ')).toBe(true);
    expect(isDynamicClass('_button_4f2a1')).toBe(true);
    expect(isDynamicClass('bg-[#123456]')).toBe(true);
    expect(isDynamicClass('primary-btn')).toBe(false);
  });

  it('formats locator strategies readably', () => {
    expect(formatLocatorDisplay({ strategy: 'testId', value: 'login-btn' })).toBe(
      '[data-testid="login-btn"]',
    );
    expect(
      formatLocatorDisplay({ strategy: 'role', value: 'button', roleName: 'Submit' }),
    ).toBe('role=button[name="Submit"]');
  });
});

describe('Variable & Secret Resolution', () => {
  it('resolves env, secret, data, and component input templates', () => {
    const out = resolveTemplateString(
      '{{baseUrl}}/users?email={{data.email}}&role={{input.role}}&key={{secret.API_KEY}}',
      {
        variables: { baseUrl: 'https://app.test' },
        secrets: { API_KEY: 'top-secret' },
        dataRow: { email: 'alice@example.com' },
        inputs: { role: 'admin' },
      },
    );
    expect(out).toBe(
      'https://app.test/users?email=alice@example.com&role=admin&key=top-secret',
    );
  });

  it('masks secret templates in logs', () => {
    expect(maskSecretTemplates('{{secret.PASS}}', 'hunter2')).toBe('••••••••');
    expect(maskSecretTemplates('{{data.email}}', 'a@b.com')).toBe('a@b.com');
  });
});

describe('Lightweight CSV & JSON Dataset Parsing', () => {
  it('parses and serializes CSV with quoted commas cleanly', () => {
    const csv = 'name,note\n"Alice, A.","He said ""hello"""\nBob,Simple';
    const parsed = parseCsv(csv);
    expect(parsed.columns).toEqual(['name', 'note']);
    expect(parsed.rows).toEqual([
      { name: 'Alice, A.', note: 'He said "hello"' },
      { name: 'Bob', note: 'Simple' },
    ]);

    const reserialized = serializeCsv(parsed.columns, parsed.rows);
    expect(parseCsv(reserialized).rows).toEqual(parsed.rows);
  });

  it('parses JSON array datasets', () => {
    const ds = parseDatasetContent(
      'users.json',
      JSON.stringify([{ email: 'a@test.com', age: 30 }]),
    );
    expect(ds.format).toBe('json');
    expect(ds.columns).toEqual(['email', 'age']);
    expect(ds.rows).toEqual([{ email: 'a@test.com', age: '30' }]);
  });
});

describe('Playwright Project Exporter', () => {
  it('compiles nested iframe locators accurately', () => {
    const expr = compileLocatorExpression(
      {
        primary: { strategy: 'role', value: 'button', roleName: 'Pay' },
        candidates: [],
        framePath: ['iframe[name="card-frame"]'],
        shadowPath: [],
      },
      'page',
    );
    expect(expr).toBe(
      'page.frameLocator("iframe[name=\\"card-frame\\"]").getByRole("button", { name: "Pay" })',
    );
  });

  it('exports full Playwright project mirroring groups, components, popups, and uploads', () => {
    const config: ProjectConfig = {
      name: 'Shop App',
      baseUrl: 'https://shop.example.com',
      defaultTimeoutMs: 15000,
      viewport: { width: 1280, height: 800 },
      activeAuthProfileId: 'default',
      authProfiles: [{ id: 'default', name: 'Default', partition: 'persist:default' }],
      variables: { coupon: 'SAVE10' },
      secretKeys: ['ADMIN_PASS'],
    };

    const flows: TestFlow[] = [
      {
        id: 'checkout-flow',
        name: 'Guest Checkout',
        group: 'checkout/payments',
        updatedAt: '2026-01-01T00:00:00Z',
        steps: [
          { id: 's1', type: 'goto', targetPage: 'main', value: '{{baseUrl}}' },
          {
            id: 's2',
            type: 'component',
            componentId: 'login-comp',
            inputs: { pass: '{{secret.ADMIN_PASS}}' },
          },
          {
            id: 's3',
            type: 'upload',
            targetPage: 'main',
            fileRef: 'receipt.pdf',
            target: {
              primary: { strategy: 'testId', value: 'upload-btn' },
              candidates: [],
              framePath: [],
              shadowPath: [],
            },
          },
          {
            id: 's4',
            type: 'click',
            targetPage: 'main',
            target: {
              primary: { strategy: 'role', value: 'button', roleName: 'Open OAuth' },
              candidates: [],
              framePath: [],
              shadowPath: [],
            },
          },
          {
            id: 's5',
            type: 'click',
            targetPage: 'popup_1',
            target: {
              primary: { strategy: 'text', value: 'Authorize' },
              candidates: [],
              framePath: [],
              shadowPath: [],
            },
          },
        ],
      },
    ];

    const files = generatePlaywrightProject({
      config,
      flows,
      components: [
        {
          id: 'login-comp',
          name: 'Login User',
          parameters: ['pass'],
          updatedAt: '2026-01-01T00:00:00Z',
          steps: [
            {
              id: 'c1',
              type: 'fill',
              value: '{{input.pass}}',
              target: {
                primary: { strategy: 'label', value: 'Password' },
                candidates: [],
                framePath: [],
                shadowPath: [],
              },
            },
          ],
        },
      ],
      datasets: [],
      hasAuthState: true,
    });

    const paths = files.map((f) => f.relativePath);
    expect(paths).toContain('package.json');
    expect(paths).toContain('playwright.config.ts');
    expect(paths).toContain('helpers/login-user.ts');
    expect(paths).toContain('tests/checkout/payments/guest-checkout.spec.ts');

    const spec = files.find((f) => f.relativePath === 'tests/checkout/payments/guest-checkout.spec.ts')!;
    expect(spec.content).toContain(`import { loginUser } from '../../../helpers/login-user';`);
    expect(spec.content).toContain(`waitForEvent('filechooser')`);
    expect(spec.content).toContain(`waitForEvent('popup')`);
    expect(spec.content).toContain(`popup_1.getByText("Authorize").click()`);

    const pwConfig = files.find((f) => f.relativePath === 'playwright.config.ts')!;
    expect(pwConfig.content).toContain(`storageState: '.auth/storageState.json'`);
  });

  it('compiles all 5 distinct scroll actions and manual wait cleanly', () => {
    const config: ProjectConfig = {
      name: 'Scroll Test',
      baseUrl: 'https://example.com',
      defaultTimeoutMs: 10000,
      viewport: { width: 1280, height: 800 },
      activeAuthProfileId: 'default',
      authProfiles: [{ id: 'default', name: 'Default', partition: 'persist:default' }],
      variables: {},
      secretKeys: [],
    };
    const flows: TestFlow[] = [
      {
        id: 'scrolls',
        name: 'Scroll Flow',
        group: 'ui',
        updatedAt: '2026-01-01T00:00:00Z',
        steps: [
          { id: '1', type: 'scrollTop' },
          { id: '2', type: 'scrollBottom' },
          { id: '3', type: 'scrollUp', value: '250' },
          { id: '4', type: 'scrollDown', value: '450' },
          {
            id: '5',
            type: 'scrollIntoView',
            target: {
              primary: { strategy: 'testId', value: 'footer-cta' },
              candidates: [],
              framePath: [],
              shadowPath: [],
            },
          },
          { id: '6', type: 'wait', value: '1500' },
          {
            id: '7',
            type: 'hover',
            target: {
              primary: { strategy: 'testId', value: 'menu-btn' },
              candidates: [],
              framePath: [],
              shadowPath: [],
            },
          },
          {
            id: '8',
            type: 'clear',
            target: {
              primary: { strategy: 'testId', value: 'search-box' },
              candidates: [],
              framePath: [],
              shadowPath: [],
            },
          },
          {
            id: '9',
            type: 'assertValue',
            value: 'Hello',
            target: {
              primary: { strategy: 'testId', value: 'search-box' },
              candidates: [],
              framePath: [],
              shadowPath: [],
            },
          },
          { id: '10', type: 'screenshot', value: 'after-search' },
          { id: '11', type: 'reload' },
          { id: '12', type: 'goBack' },
        ],
      },
    ];
    const files = generatePlaywrightProject({ config, flows, components: [], datasets: [] });
    const spec = files.find((f) => f.relativePath === 'tests/ui/scroll-flow.spec.ts')!;
    expect(spec.content).toContain(`window.scrollTo({ top: 0, behavior: 'instant' })`);
    expect(spec.content).toContain(`document.documentElement.scrollHeight`);
    expect(spec.content).toContain(`window.scrollBy({ top: -px, behavior: 'instant' })`);
    expect(spec.content).toContain(`window.scrollBy({ top: px, behavior: 'instant' })`);
    expect(spec.content).toContain(`getByTestId("footer-cta").scrollIntoViewIfNeeded()`);
    expect(spec.content).toContain(`waitForTimeout(Number("1500") || 500)`);
    expect(spec.content).toContain(`getByTestId("menu-btn").hover()`);
    expect(spec.content).toContain(`getByTestId("search-box").clear()`);
    expect(spec.content).toContain(`expect(page.getByTestId("search-box")).toHaveValue("Hello")`);
    expect(spec.content).toContain(`page.screenshot({ path: "screenshots/after-search.png"`);
    expect(spec.content).toContain(`page.reload()`);
    expect(spec.content).toContain(`page.goBack()`);
  });

  it('compiles forEach pattern loops with assertNotValue and assertAttribute', () => {
    const config: ProjectConfig = {
      name: 'Validation Suite',
      baseUrl: 'https://example.com',
      defaultTimeoutMs: 10000,
      viewport: { width: 1280, height: 800 },
      activeAuthProfileId: 'default',
      authProfiles: [{ id: 'default', name: 'Default', partition: 'persist:default' }],
      variables: {},
      secretKeys: [],
    };
    const flows: TestFlow[] = [
      {
        id: 'number-inputs',
        name: 'Number Inputs Reject Strings',
        group: 'validation',
        updatedAt: '2026-01-01T00:00:00Z',
        steps: [
          {
            id: 'loop1',
            type: 'forEach',
            target: {
              primary: { strategy: 'css', value: 'input[type="number"]' },
              candidates: [],
              framePath: [],
              shadowPath: [],
            },
            children: [
              { id: 'c1', type: 'fill', useLoopItem: true, value: 'abc' },
              { id: 'c2', type: 'assertNotValue', useLoopItem: true, value: 'abc' },
              { id: 'c3', type: 'assertAttribute', useLoopItem: true, value: 'min=0' },
            ],
          },
        ],
      },
    ];
    const files = generatePlaywrightProject({ config, flows, components: [], datasets: [] });
    const spec = files.find(
      (f) => f.relativePath === 'tests/validation/number-inputs-reject-strings.spec.ts',
    )!;
    expect(spec.content).toContain(`const items_loop1 = page.locator("input[type=\\"number\\"]");`);
    expect(spec.content).toContain(`const count_loop1 = await items_loop1.count();`);
    expect(spec.content).toContain(`for (let i_loop1 = 0; i_loop1 < count_loop1; i_loop1++)`);
    expect(spec.content).toContain(`const item_loop1 = items_loop1.nth(i_loop1);`);
    expect(spec.content).toContain(`await item_loop1.fill("abc");`);
    expect(spec.content).toContain(`await expect(item_loop1).not.toHaveValue("abc");`);
    expect(spec.content).toContain(`await expect(item_loop1).toHaveAttribute("min", "0");`);
  });

  it('builds a multi-input template from flow steps (including forEach children) and round-trips CSV/JSON', () => {
    const flow: TestFlow = {
      id: 'signup-flow',
      name: 'User Signup',
      group: 'auth',
      updatedAt: '2026-01-01T00:00:00Z',
      steps: [
        { id: 's1', type: 'fill', name: 'Email Field', value: 'ada@example.com' },
        { id: 's2', type: 'fill', name: 'Existing Bound', value: '{{data.role}}' },
        {
          id: 's3',
          type: 'forEach',
          children: [{ id: 's3a', type: 'assertNotValue', name: 'Invalid Input', value: 'bad' }],
        },
        { id: 's4', type: 'click', name: 'Submit' },
      ],
    };

    const { dataset, boundSteps } = buildVariationsTemplateFromFlow(flow);
    expect(dataset.columns).toEqual(['email_field', 'role', 'invalid_input']);
    expect(dataset.rows).toEqual([
      { email_field: 'ada@example.com', role: '', invalid_input: 'bad' },
    ]);
    expect(boundSteps[0].value).toBe('{{data.email_field}}');
    expect(boundSteps[1].value).toBe('{{data.role}}');
    expect(boundSteps[2].children?.[0].value).toBe('{{data.invalid_input}}');
    expect(boundSteps[3].value).toBeUndefined();

    const csvSerialized = serializeDatasetContent({
      ...dataset,
      format: 'csv',
      rows: [
        ...dataset.rows,
        { email_field: 'grace,hopper@example.com', role: 'admin', invalid_input: 'x"y' },
      ],
    });
    const csvParsed = parseDatasetContent('signup-inputs.csv', csvSerialized);
    expect(csvParsed.format).toBe('csv');
    expect(csvParsed.columns).toEqual(['email_field', 'role', 'invalid_input']);
    expect(csvParsed.rows).toHaveLength(2);
    expect(csvParsed.rows[1].email_field).toBe('grace,hopper@example.com');
    expect(csvParsed.rows[1].invalid_input).toBe('x"y');

    const jsonSerialized = serializeDatasetContent({ ...dataset, format: 'json' });
    const jsonParsed = parseDatasetContent('signup-inputs.json', jsonSerialized);
    expect(jsonParsed.format).toBe('json');
    expect(jsonParsed.columns).toEqual(['email_field', 'role', 'invalid_input']);
    expect(jsonParsed.rows).toEqual(dataset.rows);
  });

  it('extracts upload steps for multi-input scenarios and compiles dynamic fileRef in Playwright export', () => {
    const flow: TestFlow = {
      id: 'doc-upload',
      name: 'Document Upload',
      group: 'docs',
      updatedAt: '2026-01-01T00:00:00Z',
      steps: [
        {
          id: 'u1',
          type: 'upload',
          name: 'Upload Receipt',
          fileRef: 'receipt-a.pdf',
          target: {
            primary: { strategy: 'testId', value: 'file-input' },
            candidates: [],
            framePath: [],
            shadowPath: [],
          },
        },
        {
          id: 'f1',
          type: 'fill',
          name: 'Notes',
          value: 'Standard receipt',
        },
      ],
    };

    expect(countVariationInputs(flow.steps)).toBe(2);
    const { dataset, boundSteps, uploadColumns } = buildVariationsTemplateFromFlow(flow);
    expect(uploadColumns).toEqual(['upload_receipt']);
    expect(dataset.columns).toEqual(['upload_receipt', 'notes']);
    expect(dataset.rows).toEqual([
      { upload_receipt: 'receipt-a.pdf', notes: 'Standard receipt' },
    ]);
    expect(boundSteps[0].fileRef).toBe('{{data.upload_receipt}}');
    expect(Array.from(getUploadColumnNames(boundSteps))).toEqual(['upload_receipt']);

    // Verify per-scenario fileRef template resolution for the runner
    expect(
      resolveTemplateString(boundSteps[0].fileRef, {
        variables: {},
        secrets: {},
        dataRow: { upload_receipt: 'receipt-b.png', notes: 'Image receipt' },
      }),
    ).toBe('receipt-b.png');

    const config: ProjectConfig = {
      name: 'Docs Suite',
      baseUrl: 'https://example.com',
      defaultTimeoutMs: 10000,
      viewport: { width: 1280, height: 800 },
      activeAuthProfileId: 'default',
      authProfiles: [{ id: 'default', name: 'Default', partition: 'persist:default' }],
      variables: {},
      secretKeys: [],
    };
    const multiDataset = {
      ...dataset,
      rows: [
        { upload_receipt: 'receipt-a.pdf', notes: 'PDF' },
        { upload_receipt: 'receipt-b.png', notes: 'PNG' },
      ],
    };
    const files = generatePlaywrightProject({
      config,
      flows: [{ ...flow, datasetRef: multiDataset.name, steps: boundSteps }],
      components: [],
      datasets: [multiDataset],
    });
    const spec = files.find((f) => f.relativePath === 'tests/docs/document-upload.spec.ts')!;
    expect(spec.content).toContain(`const rawUpload_u1 = (String(row["upload_receipt"] ?? '')).trim();`);
    expect(spec.content).toContain(`../../fixtures/`);
    expect(spec.content).toContain(`.setFiles(uploadPath_u1);`);
  });

  it('strips Excel UTF-8 BOM when parsing CSV datasets with file columns', () => {
    const excelCsv = '\uFEFFemail,upload_receipt\r\na@example.com,doc1.pdf\r\nb@example.com,/tmp/doc2.png';
    const parsed = parseCsv(excelCsv);
    expect(parsed.columns).toEqual(['email', 'upload_receipt']);
    expect(parsed.rows).toEqual([
      { email: 'a@example.com', upload_receipt: 'doc1.pdf' },
      { email: 'b@example.com', upload_receipt: '/tmp/doc2.png' },
    ]);
  });
});
