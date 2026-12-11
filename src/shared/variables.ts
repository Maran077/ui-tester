/**
 * Variable template resolution for test steps.
 * Supports:
 * - `{{baseUrl}}` / `{{varName}}` -> project variables
 * - `{{env.KEY}}` -> project variables (exported to process.env in Playwright)
 * - `{{secret.KEY}}` -> encrypted safeStorage secrets
 * - `{{data.COL}}` -> current dataset row column
 * - `{{input.PARAM}}` -> component parameter input
 */
export interface VariableResolutionContext {
  variables: Record<string, string>;
  secrets?: Record<string, string>;
  dataRow?: Record<string, string>;
  inputs?: Record<string, string>;
}

const TEMPLATE_REGEX = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;

export function resolveTemplateString(
  raw: string | undefined,
  ctx: VariableResolutionContext,
): string {
  if (!raw) return '';
  return raw.replace(TEMPLATE_REGEX, (fullMatch, token: string) => {
    if (token.startsWith('secret.')) {
      const key = token.slice('secret.'.length);
      return ctx.secrets?.[key] ?? fullMatch;
    }
    if (token.startsWith('data.')) {
      const key = token.slice('data.'.length);
      return ctx.dataRow?.[key] ?? fullMatch;
    }
    if (token.startsWith('input.')) {
      const key = token.slice('input.'.length);
      return ctx.inputs?.[key] ?? fullMatch;
    }
    if (token.startsWith('env.')) {
      const key = token.slice('env.'.length);
      return ctx.variables[key] ?? fullMatch;
    }
    if (token in ctx.variables) {
      return ctx.variables[token];
    }
    if (ctx.inputs && token in ctx.inputs) {
      return ctx.inputs[token];
    }
    if (ctx.dataRow && token in ctx.dataRow) {
      return ctx.dataRow[token];
    }
    return fullMatch;
  });
}

export function maskSecretTemplates(raw: string | undefined, resolved: string): string {
  if (!raw) return resolved;
  if (/\{\{\s*secret\.[a-zA-Z0-9_.-]+\s*\}\}/.test(raw)) {
    return '••••••••';
  }
  return resolved;
}

export function extractTemplateTokens(raw: string | undefined): string[] {
  if (!raw) return [];
  const tokens = new Set<string>();
  let match: RegExpExecArray | null;
  const regex = new RegExp(TEMPLATE_REGEX.source, 'g');
  while ((match = regex.exec(raw)) !== null) {
    tokens.add(match[1]);
  }
  return Array.from(tokens);
}
