import { app, dialog, safeStorage } from 'electron';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type {
  DatasetFile,
  FixtureFile,
  FlowComponent,
  ProjectConfig,
  TestFlow,
  WorkspaceSnapshot,
} from '../../../src/shared/types';
import { parseDatasetContent, serializeDatasetContent } from '../../../src/shared/csv';
import { generatePlaywrightProject, slugify } from '../../../src/shared/playwrightExporter';

async function pathExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

export class WorkspaceManager {
  private rootPath: string;
  private initializedForPath: string | null = null;

  constructor() {
    this.rootPath = path.join(app.getPath('userData'), 'default-workspace');
  }

  getRootPath(): string {
    return this.rootPath;
  }

  async setRootPath(dir: string): Promise<void> {
    this.rootPath = dir;
    this.initializedForPath = null;
    await this.ensureInitialized();
  }

  async ensureInitialized(): Promise<void> {
    if (this.initializedForPath === this.rootPath) return;
    const dir = this.rootPath;

    const dirs = ['tests', 'components', 'data', 'fixtures', 'auth'];
    await Promise.all(dirs.map((sub) => fs.mkdir(path.join(dir, sub), { recursive: true })));

    const configPath = path.join(dir, 'project.config.json');
    if (!(await pathExists(configPath))) {
      const initialConfig: ProjectConfig = {
        name: 'My Web App Tests',
        baseUrl: 'https://demo.playwright.dev/todomvc',
        defaultTimeoutMs: 10000,
        viewport: { width: 1280, height: 800 },
        activeAuthProfileId: 'default',
        authProfiles: [
          {
            id: 'default',
            name: 'Default Profile',
            partition: 'persist:profile-default',
          },
          {
            id: 'admin',
            name: 'Admin Session',
            partition: 'persist:profile-admin',
          },
        ],
        variables: {
          baseUrl: 'https://demo.playwright.dev/todomvc',
          todoItem: 'Verify deterministic selector engine',
        },
        secretKeys: [],
      };
      await fs.writeFile(configPath, JSON.stringify(initialConfig, null, 2), 'utf-8');

      const sampleFlow: TestFlow = {
        id: 'todo-smoke-test',
        name: 'Todo Smoke Test',
        group: 'smoke',
        description: 'Sample flow demonstrating navigation, typing, Enter key, and assertion.',
        steps: [
          {
            id: 'step_1',
            type: 'goto',
            name: 'Open TodoMVC',
            targetPage: 'main',
            value: '{{baseUrl}}',
          },
          {
            id: 'step_2',
            type: 'fill',
            name: 'Type new todo',
            targetPage: 'main',
            target: {
              primary: { strategy: 'placeholder', value: 'What needs to be done?' },
              candidates: [
                {
                  strategy: 'placeholder',
                  value: 'What needs to be done?',
                  score: 128,
                  matches: 1,
                },
                {
                  strategy: 'css',
                  value: 'input.new-todo',
                  score: 110,
                  matches: 1,
                },
              ],
              framePath: [],
              shadowPath: [],
            },
            value: '{{todoItem}}',
            options: { clearFirst: true },
          },
          {
            id: 'step_3',
            type: 'press',
            name: 'Submit with Enter',
            targetPage: 'main',
            target: {
              primary: { strategy: 'placeholder', value: 'What needs to be done?' },
              candidates: [],
              framePath: [],
              shadowPath: [],
            },
            value: 'Enter',
          },
          {
            id: 'step_4',
            type: 'assertText',
            name: 'Verify todo created',
            targetPage: 'main',
            target: {
              primary: { strategy: 'testId', value: 'todo-title' },
              candidates: [
                { strategy: 'testId', value: 'todo-title', score: 150, matches: 1 },
                { strategy: 'css', value: '.todo-list li label', score: 105, matches: 1 },
              ],
              framePath: [],
              shadowPath: [],
            },
            value: '{{todoItem}}',
          },
        ],
        updatedAt: new Date().toISOString(),
      };

      const sampleDataset: DatasetFile = {
        name: 'sample-users.csv',
        format: 'csv',
        columns: ['name', 'email'],
        rows: [
          { name: 'Alice Tester', email: 'alice@example.com' },
          { name: 'Bob Reviewer', email: 'bob@example.com' },
        ],
      };

      this.initializedForPath = dir;
      await Promise.all([
        this.writeFlowFile(sampleFlow),
        fs.writeFile(
          path.join(dir, 'data', sampleDataset.name),
          serializeDatasetContent(sampleDataset),
          'utf-8',
        ),
      ]);
      return;
    }

    this.initializedForPath = dir;
  }

  async readConfig(): Promise<ProjectConfig> {
    await this.ensureInitialized();
    const configPath = path.join(this.rootPath, 'project.config.json');
    const raw = await fs.readFile(configPath, 'utf-8');
    return JSON.parse(raw) as ProjectConfig;
  }

  async saveConfig(config: ProjectConfig): Promise<WorkspaceSnapshot> {
    await this.ensureInitialized();
    const configPath = path.join(this.rootPath, 'project.config.json');
    await fs.writeFile(configPath, JSON.stringify(config, null, 2), 'utf-8');
    return this.getSnapshot();
  }

  private getSecretsFilePath(): string {
    return path.join(this.rootPath, 'auth', 'secrets.enc.json');
  }

  async readSecrets(): Promise<Record<string, string>> {
    await this.ensureInitialized();
    const p = this.getSecretsFilePath();
    if (!(await pathExists(p))) return {};
    const encryptedMap = JSON.parse(await fs.readFile(p, 'utf-8')) as Record<string, string>;
    const result: Record<string, string> = {};
    for (const [key, b64] of Object.entries(encryptedMap)) {
      try {
        const buf = Buffer.from(b64, 'base64');
        result[key] = safeStorage.isEncryptionAvailable()
          ? safeStorage.decryptString(buf)
          : buf.toString('utf-8');
      } catch {
        result[key] = '';
      }
    }
    return result;
  }

  async setSecret(key: string, value: string): Promise<WorkspaceSnapshot> {
    await this.ensureInitialized();
    const p = this.getSecretsFilePath();
    const encryptedMap: Record<string, string> = (await pathExists(p))
      ? (JSON.parse(await fs.readFile(p, 'utf-8')) as Record<string, string>)
      : {};

    const buf = safeStorage.isEncryptionAvailable()
      ? safeStorage.encryptString(value)
      : Buffer.from(value, 'utf-8');
    encryptedMap[key] = buf.toString('base64');
    await fs.writeFile(p, JSON.stringify(encryptedMap, null, 2), 'utf-8');

    const config = await this.readConfig();
    if (!config.secretKeys.includes(key)) {
      config.secretKeys.push(key);
      await this.saveConfig(config);
    }
    return this.getSnapshot();
  }

  async deleteSecret(key: string): Promise<WorkspaceSnapshot> {
    await this.ensureInitialized();
    const p = this.getSecretsFilePath();
    if (await pathExists(p)) {
      const encryptedMap = JSON.parse(await fs.readFile(p, 'utf-8')) as Record<string, string>;
      delete encryptedMap[key];
      await fs.writeFile(p, JSON.stringify(encryptedMap, null, 2), 'utf-8');
    }
    const config = await this.readConfig();
    config.secretKeys = config.secretKeys.filter((k) => k !== key);
    await this.saveConfig(config);
    return this.getSnapshot();
  }

  private async listFilesRecursive(dir: string, suffix: string): Promise<string[]> {
    if (!(await pathExists(dir))) return [];
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const nested = await Promise.all(
      entries.map(async (entry) => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          return this.listFilesRecursive(full, suffix);
        }
        return entry.name.endsWith(suffix) ? [full] : [];
      }),
    );
    return nested.flat();
  }

  async readFlows(): Promise<TestFlow[]> {
    await this.ensureInitialized();
    const testsDir = path.join(this.rootPath, 'tests');
    const files = await this.listFilesRecursive(testsDir, '.flow.json');
    const parsed = await Promise.all(
      files.map(async (file) => {
        try {
          return JSON.parse(await fs.readFile(file, 'utf-8')) as TestFlow;
        } catch {
          return null;
        }
      }),
    );
    return parsed
      .filter((f): f is TestFlow => f !== null)
      .sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name));
  }

  private async writeFlowFile(flow: TestFlow): Promise<void> {
    await this.removeFlowFileById(flow.id);

    const groupSegments = flow.group
      ? flow.group
          .split('/')
          .map((g) => slugify(g))
          .filter(Boolean)
      : [];
    const targetDir = path.join(this.rootPath, 'tests', ...groupSegments);
    await fs.mkdir(targetDir, { recursive: true });

    const updated: TestFlow = {
      ...flow,
      updatedAt: new Date().toISOString(),
    };
    const filePath = path.join(targetDir, `${slugify(flow.id || flow.name)}.flow.json`);
    await fs.writeFile(filePath, JSON.stringify(updated, null, 2), 'utf-8');
  }

  async saveFlow(flow: TestFlow): Promise<WorkspaceSnapshot> {
    await this.ensureInitialized();
    await this.writeFlowFile(flow);
    return this.getSnapshot();
  }

  async deleteFlow(flowId: string): Promise<WorkspaceSnapshot> {
    await this.ensureInitialized();
    await this.removeFlowFileById(flowId);
    return this.getSnapshot();
  }

  private async removeFlowFileById(flowId: string): Promise<void> {
    const testsDir = path.join(this.rootPath, 'tests');
    const files = await this.listFilesRecursive(testsDir, '.flow.json');
    await Promise.all(
      files.map(async (file) => {
        try {
          const parsed = JSON.parse(await fs.readFile(file, 'utf-8')) as TestFlow;
          if (parsed.id === flowId) {
            await fs.unlink(file);
          }
        } catch {
          // Ignore
        }
      }),
    );
  }

  async readComponents(): Promise<FlowComponent[]> {
    await this.ensureInitialized();
    const compDir = path.join(this.rootPath, 'components');
    const files = await this.listFilesRecursive(compDir, '.comp.json');
    const parsed = await Promise.all(
      files.map(async (file) => {
        try {
          return JSON.parse(await fs.readFile(file, 'utf-8')) as FlowComponent;
        } catch {
          return null;
        }
      }),
    );
    return parsed
      .filter((c): c is FlowComponent => c !== null)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async saveComponent(component: FlowComponent): Promise<WorkspaceSnapshot> {
    await this.ensureInitialized();
    const compDir = path.join(this.rootPath, 'components');
    await fs.mkdir(compDir, { recursive: true });
    const updated: FlowComponent = {
      ...component,
      updatedAt: new Date().toISOString(),
    };
    const filePath = path.join(compDir, `${slugify(component.id || component.name)}.comp.json`);
    await fs.writeFile(filePath, JSON.stringify(updated, null, 2), 'utf-8');
    return this.getSnapshot();
  }

  async deleteComponent(componentId: string): Promise<WorkspaceSnapshot> {
    await this.ensureInitialized();
    const compDir = path.join(this.rootPath, 'components');
    const files = await this.listFilesRecursive(compDir, '.comp.json');
    await Promise.all(
      files.map(async (file) => {
        try {
          const parsed = JSON.parse(await fs.readFile(file, 'utf-8')) as FlowComponent;
          if (parsed.id === componentId) {
            await fs.unlink(file);
          }
        } catch {
          // Ignore
        }
      }),
    );
    return this.getSnapshot();
  }

  async readDatasets(): Promise<DatasetFile[]> {
    await this.ensureInitialized();
    const dataDir = path.join(this.rootPath, 'data');
    if (!(await pathExists(dataDir))) return [];
    const entries = await fs.readdir(dataDir, { withFileTypes: true });
    const parsed = await Promise.all(
      entries
        .filter((e) => e.isFile() && (e.name.endsWith('.json') || e.name.endsWith('.csv')))
        .map(async (entry) => {
          try {
            const raw = await fs.readFile(path.join(dataDir, entry.name), 'utf-8');
            return parseDatasetContent(entry.name, raw);
          } catch {
            return null;
          }
        }),
    );
    return parsed
      .filter((d): d is DatasetFile => d !== null)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async saveDataset(dataset: DatasetFile): Promise<WorkspaceSnapshot> {
    await this.ensureInitialized();
    const safeName = path.basename(dataset.name);
    const filePath = path.join(this.rootPath, 'data', safeName);
    await fs.writeFile(filePath, serializeDatasetContent(dataset), 'utf-8');
    return this.getSnapshot();
  }

  async deleteDataset(name: string): Promise<WorkspaceSnapshot> {
    await this.ensureInitialized();
    const filePath = path.join(this.rootPath, 'data', path.basename(name));
    if (await pathExists(filePath)) await fs.unlink(filePath);
    return this.getSnapshot();
  }

  async importDatasetFromDialog(
    targetDatasetName?: string,
  ): Promise<{ snapshot: WorkspaceSnapshot; dataset: DatasetFile } | null> {
    await this.ensureInitialized();
    const result = await dialog.showOpenDialog({
      title: 'Import Multi-Input File (CSV or JSON)',
      filters: [{ name: 'Datasets (CSV, JSON)', extensions: ['csv', 'json'] }],
      properties: ['openFile'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;

    const chosenPath = result.filePaths[0];
    const raw = await fs.readFile(chosenPath, 'utf-8');
    const parsed = parseDatasetContent(path.basename(chosenPath), raw);

    let finalDataset: DatasetFile = parsed;
    if (targetDatasetName) {
      const targetFmt: 'json' | 'csv' = targetDatasetName.toLowerCase().endsWith('.csv')
        ? 'csv'
        : 'json';
      finalDataset = {
        name: path.basename(targetDatasetName),
        format: targetFmt,
        columns: parsed.columns,
        rows: parsed.rows,
      };
    }

    const snapshot = await this.saveDataset(finalDataset);
    return { snapshot, dataset: finalDataset };
  }

  async exportDatasetToDialog(
    dataset: DatasetFile,
    format?: 'json' | 'csv',
  ): Promise<{ filePath: string; rowCount: number } | null> {
    const ext = format ?? dataset.format;
    const baseName = dataset.name.replace(/\.(csv|json)$/i, '');
    const result = await dialog.showSaveDialog({
      title: 'Export Multi-Input Format File',
      defaultPath: `${baseName}.${ext}`,
      filters:
        ext === 'csv'
          ? [{ name: 'CSV File', extensions: ['csv'] }]
          : [{ name: 'JSON File', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePath) return null;

    const content = serializeDatasetContent({ ...dataset, format: ext });
    await fs.writeFile(result.filePath, content, 'utf-8');
    return { filePath: result.filePath, rowCount: dataset.rows.length };
  }

  async readFixtures(): Promise<FixtureFile[]> {
    await this.ensureInitialized();
    const fixDir = path.join(this.rootPath, 'fixtures');
    if (!(await pathExists(fixDir))) return [];
    const entries = await fs.readdir(fixDir, { withFileTypes: true });
    const list = await Promise.all(
      entries
        .filter((e) => e.isFile())
        .map(async (entry) => {
          const stat = await fs.stat(path.join(fixDir, entry.name));
          return {
            name: entry.name,
            relativePath: entry.name,
            sizeBytes: stat.size,
          };
        }),
    );
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }

  async importFixtureFile(sourcePath: string): Promise<string> {
    await this.ensureInitialized();
    const fixDir = path.join(this.rootPath, 'fixtures');
    await fs.mkdir(fixDir, { recursive: true });
    const baseName = path.basename(sourcePath);
    const destPath = path.join(fixDir, baseName);
    if (path.resolve(sourcePath) !== path.resolve(destPath)) {
      await fs.copyFile(sourcePath, destPath);
    }
    return baseName;
  }

  async uploadFixtureFromDialog(): Promise<WorkspaceSnapshot> {
    const result = await dialog.showOpenDialog({
      title: 'Add Upload Fixture File',
      properties: ['openFile', 'multiSelections'],
    });
    if (!result.canceled) {
      await Promise.all(result.filePaths.map((p) => this.importFixtureFile(p)));
    }
    return this.getSnapshot();
  }

  async pickFixtureFromDialog(): Promise<{ snapshot: WorkspaceSnapshot; fileRef: string } | null> {
    const result = await dialog.showOpenDialog({
      title: 'Choose File for Upload Scenario',
      properties: ['openFile'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const fileRef = await this.importFixtureFile(result.filePaths[0]);
    const snapshot = await this.getSnapshot();
    return { snapshot, fileRef };
  }

  async deleteFixture(relativePath: string): Promise<WorkspaceSnapshot> {
    await this.ensureInitialized();
    const target = path.join(this.rootPath, 'fixtures', path.basename(relativePath));
    if (await pathExists(target)) await fs.unlink(target);
    return this.getSnapshot();
  }

  resolveFixtureAbsolutePath(relativePath: string): string {
    const trimmed = relativePath.trim();
    const expanded =
      trimmed.startsWith('~/') || trimmed.startsWith('~\\')
        ? path.join(os.homedir(), trimmed.slice(2))
        : trimmed;
    if (path.isAbsolute(expanded)) return expanded;
    return path.join(this.rootPath, 'fixtures', path.basename(expanded));
  }

  async openWorkspaceDialog(): Promise<WorkspaceSnapshot | null> {
    const result = await dialog.showOpenDialog({
      title: 'Open or Create Workspace Folder',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    await this.setRootPath(result.filePaths[0]);
    return this.getSnapshot();
  }

  async getSnapshot(): Promise<WorkspaceSnapshot> {
    await this.ensureInitialized();
    const [config, flows, components, datasets, fixtures] = await Promise.all([
      this.readConfig(),
      this.readFlows(),
      this.readComponents(),
      this.readDatasets(),
      this.readFixtures(),
    ]);
    return {
      rootPath: this.rootPath,
      config,
      flows,
      components,
      datasets,
      fixtures,
    };
  }

  async exportPlaywrightProject(
    storageState?: { cookies: unknown[]; origins: unknown[] } | null,
  ): Promise<{ outputDir: string; filesCreated: string[] } | null> {
    const result = await dialog.showOpenDialog({
      title: 'Choose Destination Folder for Playwright Project',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;

    const [config, flows, components, datasets, fixtures] = await Promise.all([
      this.readConfig(),
      this.readFlows(),
      this.readComponents(),
      this.readDatasets(),
      this.readFixtures(),
    ]);

    const outputDir = path.join(result.filePaths[0], `${slugify(config.name)}-playwright`);
    await fs.mkdir(outputDir, { recursive: true });

    const generated = generatePlaywrightProject({
      config,
      flows,
      components,
      datasets,
      hasAuthState: Boolean(storageState),
    });

    const filesCreated: string[] = [];

    await Promise.all(
      generated.map(async (file) => {
        const full = path.join(outputDir, file.relativePath);
        await fs.mkdir(path.dirname(full), { recursive: true });
        await fs.writeFile(full, file.content, 'utf-8');
        filesCreated.push(file.relativePath);
      }),
    );

    const fixturesDest = path.join(outputDir, 'fixtures');
    await fs.mkdir(fixturesDest, { recursive: true });
    await Promise.all(
      fixtures.map(async (fix) => {
        const src = this.resolveFixtureAbsolutePath(fix.relativePath);
        const dst = path.join(fixturesDest, fix.name);
        await fs.copyFile(src, dst);
        filesCreated.push(`fixtures/${fix.name}`);
      }),
    );

    const dataDest = path.join(outputDir, 'data');
    await fs.mkdir(dataDest, { recursive: true });
    await Promise.all(
      datasets.map(async (ds) => {
        const dst = path.join(dataDest, ds.name);
        await fs.writeFile(dst, serializeDatasetContent(ds), 'utf-8');
        filesCreated.push(`data/${ds.name}`);
      }),
    );

    if (storageState) {
      const authDir = path.join(outputDir, '.auth');
      await fs.mkdir(authDir, { recursive: true });
      await fs.writeFile(
        path.join(authDir, 'storageState.json'),
        JSON.stringify(storageState, null, 2),
        'utf-8',
      );
      filesCreated.push('.auth/storageState.json');
    }

    return { outputDir, filesCreated };
  }
}
