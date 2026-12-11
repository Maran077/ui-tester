import type { StudioApi } from '../shared/ipc';

declare global {
  interface Window {
    studioApi: StudioApi;
  }
}

export {};
