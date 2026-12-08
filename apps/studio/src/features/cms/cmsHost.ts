import { rmSync } from 'node:fs';
import type { IpcChannel, IpcPayloads } from '../../../vendor/stacki/shared/ipc/ipcPayloads';
import { parseIpcPayload } from '../../../vendor/stacki/shared/ipc/ipcPayloads';
import type { IpcResults } from '../../../vendor/stacki/shared/ipc/ipcResults';
import { registerCmsHandlers } from '../../../vendor/stacki/electron/handlers/cmsHandlers';
import { registerContentHandlers } from '../../../vendor/stacki/electron/handlers/contentHandlers';

export interface MainHost {
  readonly ipcMain: {
    readonly handle: <K extends IpcChannel>(channel: K, handler: (event: unknown, payload: IpcPayloads[K]) => Promise<IpcResults[K]>) => void;
  };
  readonly send: (channel: string, payload?: unknown) => void;
  readonly noteAppWrite: () => void;
  readonly shell: { readonly trashItem: (file: string) => Promise<void> };
}
export function cmsHandlers() {
  const handlers = new Map<string, (payload: unknown) => Promise<unknown>>();
  const host: MainHost = {
    ipcMain: {
      handle: (channel, handler) => {
        handlers.set(channel, (payload) => handler(undefined, parseIpcPayload(channel, payload)));
      },
    },
    send: () => {},
    noteAppWrite: () => {},
    shell: {
      trashItem: async (file) => {
        rmSync(file);
      },
    },
  };
  registerCmsHandlers(host);
  // Studio's dev server is not Desktop's DevServers; it has no restart here.
  registerContentHandlers(host, { restartForNewContentConfig: async () => false });
  return handlers;
}
