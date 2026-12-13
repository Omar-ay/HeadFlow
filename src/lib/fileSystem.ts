import { invoke, isTauri } from '@tauri-apps/api/core';
import { open, save } from '@tauri-apps/plugin-dialog';

export type SavedFileTarget =
  | { kind: 'tauri'; path: string; name: string }
  | { kind: 'web-handle'; handle: FileSystemFileHandle; name: string };

export interface BinarySaveResult {
  saved: boolean;
  cancelled?: boolean;
  filename?: string;
}

export interface ProjectOpenResult {
  status: 'opened' | 'cancelled' | 'fallback';
  text?: string;
  target?: SavedFileTarget | null;
  filename?: string;
}

export interface ProjectSaveResult {
  saved: boolean;
  cancelled?: boolean;
  target?: SavedFileTarget | null;
  filename?: string;
}

interface PickerAcceptType {
  description?: string;
  accept: Record<string, string[]>;
}

interface OpenFilePickerOptionsLike {
  multiple?: boolean;
  excludeAcceptAllOption?: boolean;
  types?: PickerAcceptType[];
}

interface SaveFilePickerOptionsLike {
  suggestedName?: string;
  excludeAcceptAllOption?: boolean;
  types?: PickerAcceptType[];
}

interface PermissionDescriptorLike {
  mode?: 'read' | 'readwrite';
}

interface WebFileHandleWithPermissions extends FileSystemFileHandle {
  queryPermission?: (desc?: PermissionDescriptorLike) => Promise<PermissionState>;
  requestPermission?: (desc?: PermissionDescriptorLike) => Promise<PermissionState>;
}

interface PickerWindow extends Window {
  showOpenFilePicker?: (options?: OpenFilePickerOptionsLike) => Promise<FileSystemFileHandle[]>;
  showSaveFilePicker?: (options?: SaveFilePickerOptionsLike) => Promise<FileSystemFileHandle>;
}

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && isTauri();
}

function getPickerWindow(): PickerWindow | null {
  return typeof window !== 'undefined' ? (window as PickerWindow) : null;
}

function isAbortError(err: unknown): boolean {
  if (err instanceof DOMException && err.name === 'AbortError') {
    return true;
  }
  return typeof err === 'object' && err !== null && (err as { name?: unknown }).name === 'AbortError';
}

function basenameFromPath(filePath: string): string {
  const parts = filePath.split(/[\\/]/);
  return parts[parts.length - 1] || filePath;
}

async function ensureWebHandleWritePermission(handle: FileSystemFileHandle): Promise<void> {
  const extended = handle as WebFileHandleWithPermissions;
  if (typeof extended.queryPermission === 'function') {
    const status = await extended.queryPermission({ mode: 'readwrite' });
    if (status === 'granted') return;
    if (typeof extended.requestPermission === 'function') {
      const requested = await extended.requestPermission({ mode: 'readwrite' });
      if (requested === 'granted') return;
    }
    throw new Error('Write permission was denied for the selected file.');
  }
}

async function writeToWebHandle(
  handle: FileSystemFileHandle,
  payload: string | Blob | Uint8Array,
): Promise<void> {
  await ensureWebHandleWritePermission(handle);
  const writable = await handle.createWritable();
  try {
    const normalizedPayload =
      payload instanceof Uint8Array
        ? new Uint8Array(payload)
        : payload;
    await writable.write(normalizedPayload);
    await writable.close();
  } catch (err) {
    await writable.abort(err).catch(() => undefined);
    throw err;
  }
}

function triggerBrowserBlobDownload(blob: Blob, filename: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    throw new Error('Browser download is unavailable in this environment.');
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    document.body.removeChild(anchor);
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }
}

export async function openProjectFileWithPicker(): Promise<ProjectOpenResult> {
  if (isTauriRuntime()) {
    const selected = await open({
      multiple: false,
      filters: [{ name: 'HeadFlow Project', extensions: ['headflow', 'json'] }],
    });
    const path = Array.isArray(selected) ? selected[0] : selected;
    if (!path) {
      return { status: 'cancelled' };
    }
    const text = await invoke<string>('read_text_file', { path });
    const name = basenameFromPath(path);
    return {
      status: 'opened',
      text,
      target: { kind: 'tauri', path, name },
      filename: name,
    };
  }

  const win = getPickerWindow();
  if (win && typeof win.showOpenFilePicker === 'function') {
    try {
      const handles = await win.showOpenFilePicker({
        multiple: false,
        types: [
          {
            description: 'HeadFlow Project',
            accept: { 'application/json': ['.headflow', '.json'] },
          },
        ],
      });
      const handle = handles[0];
      if (!handle) {
        return { status: 'cancelled' };
      }
      const file = await handle.getFile();
      const text = await file.text();
      return {
        status: 'opened',
        text,
        target: { kind: 'web-handle', handle, name: file.name },
        filename: file.name,
      };
    } catch (err) {
      if (isAbortError(err)) {
        return { status: 'cancelled' };
      }
      throw err;
    }
  }

  return { status: 'fallback' };
}

export async function saveProjectTextToTarget(
  target: SavedFileTarget,
  text: string,
): Promise<void> {
  if (target.kind === 'tauri') {
    await invoke('write_text_file_atomic', {
      path: target.path,
      contents: text,
    });
    return;
  }

  await writeToWebHandle(target.handle, text);
}

export async function saveProjectFileAs(
  text: string,
  suggestedName: string,
): Promise<ProjectSaveResult> {
  if (isTauriRuntime()) {
    const path = await save({
      defaultPath: suggestedName,
      filters: [
        { name: 'HeadFlow Project', extensions: ['headflow'] },
        { name: 'JSON File', extensions: ['json'] },
      ],
    });
    if (!path) {
      return { saved: false, cancelled: true };
    }
    await invoke('write_text_file_atomic', { path, contents: text });
    const name = basenameFromPath(path);
    return {
      saved: true,
      target: { kind: 'tauri', path, name },
      filename: name,
    };
  }

  const win = getPickerWindow();
  if (win && typeof win.showSaveFilePicker === 'function') {
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName,
        types: [
          {
            description: 'HeadFlow Project',
            accept: { 'application/json': ['.headflow'] },
          },
        ],
      });
      await writeToWebHandle(handle, text);
      return {
        saved: true,
        target: { kind: 'web-handle', handle, name: handle.name },
        filename: handle.name,
      };
    } catch (err) {
      if (isAbortError(err)) {
        return { saved: false, cancelled: true };
      }
      throw err;
    }
  }

  const blob = new Blob([text], { type: 'application/json' });
  triggerBrowserBlobDownload(blob, suggestedName);
  return {
    saved: true,
    target: null,
    filename: suggestedName,
  };
}

export async function saveBinaryFileWithPicker(
  buildData: () => Promise<Blob | Uint8Array>,
  suggestedName: string,
  kind: 'pdf' | 'xlsx',
): Promise<BinarySaveResult> {
  if (isTauriRuntime()) {
    const filters =
      kind === 'pdf'
        ? [{ name: 'PDF Document', extensions: ['pdf'] }]
        : [{ name: 'Excel Workbook', extensions: ['xlsx'] }];
    const path = await save({
      defaultPath: suggestedName,
      filters,
    });
    if (!path) {
      return { saved: false, cancelled: true };
    }
    const data = await buildData();
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(await data.arrayBuffer());
    await invoke('write_binary_file', {
      path,
      bytes: Array.from(bytes),
    });
    return {
      saved: true,
      filename: basenameFromPath(path),
    };
  }

  const win = getPickerWindow();
  if (win && typeof win.showSaveFilePicker === 'function') {
    const types: PickerAcceptType[] =
      kind === 'pdf'
        ? [{ description: 'PDF Document', accept: { 'application/pdf': ['.pdf'] } }]
        : [
            {
              description: 'Excel Workbook',
              accept: {
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
              },
            },
          ];

    let handle: FileSystemFileHandle;
    try {
      handle = await win.showSaveFilePicker({
        suggestedName,
        types,
      });
    } catch (err) {
      if (isAbortError(err)) {
        return { saved: false, cancelled: true };
      }
      throw err;
    }

    const data = await buildData();
    await writeToWebHandle(handle, data);
    return {
      saved: true,
      filename: handle.name,
    };
  }

  const data = await buildData();
  const mime =
    kind === 'pdf'
      ? 'application/pdf'
      : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const blob =
    data instanceof Blob
      ? data
      : new Blob([new Uint8Array(data)], { type: mime });
  triggerBrowserBlobDownload(blob, suggestedName);
  return {
    saved: true,
    filename: suggestedName,
  };
}
