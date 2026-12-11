export type LocatorStrategy =
  | 'testId'
  | 'id'
  | 'role'
  | 'label'
  | 'placeholder'
  | 'text'
  | 'css'
  | 'xpath';

export interface LocatorRef {
  strategy: LocatorStrategy;
  value: string;
  roleName?: string;
}

export interface LocatorCandidate extends LocatorRef {
  score: number;
  matches: number;
  isPattern?: boolean;
}

export interface ElementTarget {
  primary: LocatorRef;
  candidates: LocatorCandidate[];
  framePath: string[];
  shadowPath: string[];
}

export interface InspectedElement {
  tagName: string;
  text: string;
  attributes: Record<string, string>;
  boundingBox: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  accessibleRole: string | null;
  accessibleName: string | null;
  isInput: boolean;
  inputType?: string;
  isFileInput: boolean;
  target: ElementTarget;
  tabId: string;
  pageUrl: string;
}

export type StepType =
  | 'goto'
  | 'reload'
  | 'goBack'
  | 'click'
  | 'dblclick'
  | 'hover'
  | 'fill'
  | 'clear'
  | 'select'
  | 'check'
  | 'press'
  | 'upload'
  | 'screenshot'
  | 'assertVisible'
  | 'assertText'
  | 'assertValue'
  | 'assertNotValue'
  | 'assertAttribute'
  | 'assertEnabled'
  | 'assertDisabled'
  | 'assertUrl'
  | 'wait'
  | 'scrollTop'
  | 'scrollBottom'
  | 'scrollUp'
  | 'scrollDown'
  | 'scrollIntoView'
  | 'forEach'
  | 'component';

export interface StepOptions {
  timeoutMs?: number;
  clearFirst?: boolean;
  checked?: boolean;
  exact?: boolean;
  disabled?: boolean;
}

export interface TestStep {
  id: string;
  type: StepType;
  name?: string;
  targetPage?: string;
  target?: ElementTarget;
  value?: string;
  fileRef?: string;
  componentId?: string;
  inputs?: Record<string, string>;
  children?: TestStep[];
  useLoopItem?: boolean;
  options?: StepOptions;
}

export interface TestFlow {
  id: string;
  name: string;
  group: string;
  description?: string;
  datasetRef?: string;
  authProfileId?: string;
  steps: TestStep[];
  updatedAt: string;
}

export interface FlowComponent {
  id: string;
  name: string;
  description?: string;
  parameters: string[];
  steps: TestStep[];
  updatedAt: string;
}

export interface DatasetFile {
  name: string;
  format: 'json' | 'csv';
  columns: string[];
  rows: Record<string, string>[];
}

export interface FixtureFile {
  name: string;
  relativePath: string;
  sizeBytes: number;
}

export interface AuthProfile {
  id: string;
  name: string;
  partition: string;
  baseUrl?: string;
}

export interface ProjectConfig {
  name: string;
  baseUrl: string;
  defaultTimeoutMs: number;
  viewport: {
    width: number;
    height: number;
  };
  activeAuthProfileId: string;
  authProfiles: AuthProfile[];
  variables: Record<string, string>;
  secretKeys: string[];
}

export interface WorkspaceSnapshot {
  rootPath: string;
  config: ProjectConfig;
  flows: TestFlow[];
  components: FlowComponent[];
  datasets: DatasetFile[];
  fixtures: FixtureFile[];
}

export interface BrowserTabInfo {
  id: string;
  alias: string;
  url: string;
  title: string;
  isPopup: boolean;
  openerTabId?: string;
  isLoading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
}

export type InteractionMode = 'browse' | 'pick' | 'record';

export interface ViewportBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface StepRunLog {
  stepId: string;
  stepType: StepType;
  label: string;
  status: 'pending' | 'running' | 'passed' | 'failed' | 'skipped';
  durationMs?: number;
  error?: string;
  rowIndex?: number;
  resolvedValue?: string;
  screenshotDataUrl?: string;
}

export interface RunSummary {
  runId: string;
  flowId: string;
  status: 'running' | 'passed' | 'failed' | 'aborted';
  startedAt: string;
  finishedAt?: string;
  totalSteps: number;
  passedSteps: number;
  failedSteps: number;
  logs: StepRunLog[];
}

export interface ExportResult {
  outputDir: string;
  filesCreated: string[];
}
