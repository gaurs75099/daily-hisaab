import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { Directory, File, Paths } from 'expo-file-system';
import { categories } from '../constants/categories';
import { Transaction } from '../types/transaction';
import { getLocalDateKey } from '../utils/format';

export type BackupPayload = {
  app: 'Daily Hisaab';
  version: 1;
  exportedAt: string;
  transactions: Transaction[];
  monthlyLimit?: number;
  attachmentData?: Record<string, string>;
};

export type SavedBackupItem = {
  name: string;
  uri: string;
  modifiedAt: number;
  size: number;
  location: 'device' | 'app';
};

const BACKUP_FOLDER_URI_KEY = 'hisabbook.backupFolderUri';
const BACKUP_FOLDER_LABEL_KEY = 'hisabbook.backupFolderLabel';
const MAX_ATTACHMENT_BACKUP_BYTES = 2_000_000;

function sanitizeTransaction(raw: unknown): Transaction | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : null;
  const type = obj.type === 'income' || obj.type === 'expense' ? obj.type : null;
  const amount = Number(obj.amount);

  if (!id || !type || !Number.isFinite(amount) || amount <= 0) {
    return null;
  }

  const categoryName =
    typeof obj.category === 'string' && obj.category.trim()
      ? obj.category.trim()
      : type === 'income'
        ? 'Received'
        : 'Other';
  const catMeta = categories.find(item => item.name === categoryName);

  const date =
    typeof obj.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.date)
      ? obj.date
      : getLocalDateKey();

  const attachments = Array.isArray(obj.attachments)
    ? obj.attachments.filter(
        (item): item is string => typeof item === 'string' && item.length > 0,
      )
    : undefined;

  return {
    id,
    type,
    amount,
    title:
      typeof obj.title === 'string' && obj.title.trim()
        ? obj.title.trim()
        : undefined,
    category: categoryName,
    wallet:
      typeof obj.wallet === 'string' && obj.wallet.trim()
        ? obj.wallet.trim()
        : 'UPI',
    note:
      typeof obj.note === 'string' && obj.note.trim()
        ? obj.note.trim()
        : categoryName,
    date,
    timestamp:
      typeof obj.timestamp === 'number' && Number.isFinite(obj.timestamp)
        ? obj.timestamp
        : undefined,
    icon:
      (typeof obj.icon === 'string' && obj.icon.trim()
        ? (obj.icon as Transaction['icon'])
        : undefined) ??
      catMeta?.icon ??
      'ellipsis-horizontal-circle',
    color:
      (typeof obj.color === 'string' && obj.color.trim()
        ? obj.color
        : undefined) ??
      catMeta?.color ??
      '#64748B',
    source: obj.source === 'sms' ? 'sms' : 'manual',
    userEdited: typeof obj.userEdited === 'boolean' ? obj.userEdited : undefined,
    attachments: attachments && attachments.length > 0 ? attachments : undefined,
  };
}

export function validateAndNormalizeBackup(
  rawJson: string,
): {
  transactions: Transaction[];
  monthlyLimit?: number;
  attachmentData: Record<string, string>;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Selected file is not valid JSON.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid backup file format.');
  }

  const record = parsed as Record<string, unknown>;
  if (!Array.isArray(record.transactions)) {
    throw new Error('Backup file does not contain a transactions list.');
  }

  const transactions = record.transactions
    .map(sanitizeTransaction)
    .filter((item): item is Transaction => item !== null);

  const monthlyLimit =
    typeof record.monthlyLimit === 'number' &&
    Number.isFinite(record.monthlyLimit) &&
    record.monthlyLimit > 0
      ? record.monthlyLimit
      : undefined;

  const attachmentData: Record<string, string> = {};
  if (record.attachmentData && typeof record.attachmentData === 'object') {
    Object.entries(record.attachmentData as Record<string, unknown>).forEach(
      ([uri, b64]) => {
        if (typeof b64 === 'string' && b64.length > 0) {
          attachmentData[uri] = b64;
        }
      },
    );
  }

  return { transactions, monthlyLimit, attachmentData };
}

async function restoreEmbeddedAttachments(
  transactions: Transaction[],
  attachmentData: Record<string, string>,
): Promise<void> {
  if (Platform.OS === 'web' || Object.keys(attachmentData).length === 0) {
    return;
  }

  const receiptsDir = new Directory(Paths.document, 'receipts');
  if (!receiptsDir.exists) {
    receiptsDir.create({ intermediates: true, idempotent: true });
  }

  const remappedUris = new Map<string, string>();
  for (const [oldUri, b64] of Object.entries(attachmentData)) {
    try {
      const cleaned = oldUri.split('?')[0] || '';
      const extMatch = cleaned.match(/\.([a-zA-Z0-9]{2,5})$/);
      const ext = extMatch ? extMatch[1].toLowerCase() : 'jpg';
      const restoredName = `receipt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const destFile = new File(receiptsDir, restoredName);
      await destFile.write(b64, { encoding: 'base64' });
      remappedUris.set(oldUri, destFile.uri);
    } catch {
      // Ignore individual attachment write failures.
    }
  }

  for (const tx of transactions) {
    if (!tx.attachments?.length) continue;
    tx.attachments = tx.attachments
      .map(uri => remappedUris.get(uri) || null)
      .filter((uri): uri is string => uri !== null);
    if (tx.attachments.length === 0) {
      tx.attachments = undefined;
    }
  }
}

function getInternalBackupDirectory(): Directory {
  const dir = new Directory(Paths.document, 'Daily Hisaab');
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

function buildBackupFilename(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `daily-hisaab-backup-${getLocalDateKey(now)}-${hh}${mm}${ss}.json`;
}

export async function getBackupFolderInfo(): Promise<{
  uri: string | null;
  label: string;
}> {
  const [uri, label] = await Promise.all([
    AsyncStorage.getItem(BACKUP_FOLDER_URI_KEY),
    AsyncStorage.getItem(BACKUP_FOLDER_LABEL_KEY),
  ]);
  return {
    uri: uri || null,
    label: label || (uri ? 'Daily Hisaab folder' : 'App storage (Daily Hisaab)'),
  };
}

export async function selectBackupFolder(): Promise<{
  uri: string;
  label: string;
} | null> {
  if (Platform.OS === 'web') return null;

  try {
    const pickedDir = await Directory.pickDirectoryAsync();
    let targetDir: Directory = pickedDir;
    let label = pickedDir.name || 'Device folder';

    try {
      const entries = pickedDir.list();
      const existing = entries.find(
        entry =>
          entry instanceof Directory &&
          (entry.name.toLowerCase() === 'daily hisaab' ||
            entry.name.toLowerCase() === 'daily-hisaab'),
      );
      if (existing && existing instanceof Directory) {
        targetDir = existing;
        label = `${pickedDir.name || 'Selected'}/Daily Hisaab`;
      } else if (
        pickedDir.name.toLowerCase() !== 'daily hisaab' &&
        pickedDir.name.toLowerCase() !== 'daily-hisaab'
      ) {
        targetDir = pickedDir.createDirectory('Daily Hisaab');
        label = `${pickedDir.name || 'Selected'}/Daily Hisaab`;
      }
    } catch {
      // Some SAF providers don't permit subfolder creation; save directly in picked folder.
    }

    await Promise.all([
      AsyncStorage.setItem(BACKUP_FOLDER_URI_KEY, targetDir.uri),
      AsyncStorage.setItem(BACKUP_FOLDER_LABEL_KEY, label),
    ]);

    return { uri: targetDir.uri, label };
  } catch {
    return null;
  }
}

export async function exportBackupToAppFolder(
  transactions: Transaction[],
  options: { forcePickFolder?: boolean } = {},
): Promise<{
  count: number;
  filename: string;
  savedToDeviceFolder: boolean;
  folderLabel: string;
}> {
  const limitRaw = await AsyncStorage.getItem('hisabbook.monthlyLimit');
  const parsedLimit = limitRaw ? Number(limitRaw) : undefined;
  const monthlyLimit =
    parsedLimit && Number.isFinite(parsedLimit) && parsedLimit > 0
      ? parsedLimit
      : undefined;

  const attachmentData: Record<string, string> = {};
  if (Platform.OS !== 'web') {
    for (const tx of transactions) {
      if (!tx.attachments?.length) continue;
      for (const uri of tx.attachments) {
        if (!uri.includes('/receipts/') || attachmentData[uri]) continue;
        try {
          const file = new File(uri);
          if (file.exists && file.size <= MAX_ATTACHMENT_BACKUP_BYTES) {
            attachmentData[uri] = await file.base64();
          }
        } catch {
          // Skip missing or unreadable attachment files.
        }
      }
    }
  }

  const payload: BackupPayload = {
    app: 'Daily Hisaab',
    version: 1,
    exportedAt: new Date().toISOString(),
    transactions,
    monthlyLimit,
    attachmentData:
      Object.keys(attachmentData).length > 0 ? attachmentData : undefined,
  };

  const filename = buildBackupFilename();
  const jsonContent = JSON.stringify(payload, null, 2);

  if (Platform.OS === 'web') {
    const blob = new Blob([jsonContent], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
    return {
      count: transactions.length,
      filename,
      savedToDeviceFolder: true,
      folderLabel: 'Downloads',
    };
  }

  // Always keep an internal copy in App's Daily Hisaab folder for instant 1-tap restore
  const internalDir = getInternalBackupDirectory();
  const internalFile = internalDir.createFile(filename, 'application/json');
  await internalFile.write(jsonContent, { encoding: 'utf8' });

  if (Platform.OS === 'android') {
    let folderInfo = await getBackupFolderInfo();
    if (!folderInfo.uri || options.forcePickFolder) {
      const picked = await selectBackupFolder();
      if (picked) {
        folderInfo = picked;
      }
    }

    if (folderInfo.uri) {
      try {
        const safDir = new Directory(folderInfo.uri);
        const safFile = safDir.createFile(filename, 'application/json');
        await safFile.write(jsonContent, { encoding: 'utf8' });
        return {
          count: transactions.length,
          filename,
          savedToDeviceFolder: true,
          folderLabel: folderInfo.label,
        };
      } catch {
        // Persisted folder permission may have been revoked/deleted; re-pick once.
        await Promise.all([
          AsyncStorage.removeItem(BACKUP_FOLDER_URI_KEY),
          AsyncStorage.removeItem(BACKUP_FOLDER_LABEL_KEY),
        ]);
        const rePicked = await selectBackupFolder();
        if (rePicked) {
          try {
            const retryDir = new Directory(rePicked.uri);
            const retryFile = retryDir.createFile(filename, 'application/json');
            await retryFile.write(jsonContent, { encoding: 'utf8' });
            return {
              count: transactions.length,
              filename,
              savedToDeviceFolder: true,
              folderLabel: rePicked.label,
            };
          } catch {
            // Fall back to internal app storage below.
          }
        }
      }
    }

    return {
      count: transactions.length,
      filename,
      savedToDeviceFolder: false,
      folderLabel: 'App storage (Daily Hisaab)',
    };
  }

  // iOS: share/save via system Files sheet
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(internalFile.uri, {
      mimeType: 'application/json',
      dialogTitle: 'Save Daily Hisaab Backup',
    });
  }

  return {
    count: transactions.length,
    filename,
    savedToDeviceFolder: false,
    folderLabel: 'App storage (Daily Hisaab)',
  };
}

function parseTimestampFromFilename(name: string): number {
  const match = name.match(/(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})(\d{2})/);
  if (!match) return 0;
  const [, y, m, d, hh, mm, ss] = match;
  const dt = new Date(
    Number(y),
    Number(m) - 1,
    Number(d),
    Number(hh),
    Number(mm),
    Number(ss),
  );
  return Number.isNaN(dt.getTime()) ? 0 : dt.getTime();
}

export async function listSavedBackups(): Promise<SavedBackupItem[]> {
  if (Platform.OS === 'web') return [];

  const byName = new Map<string, SavedBackupItem>();

  const collectFromDir = (dir: Directory, location: 'device' | 'app') => {
    try {
      const entries = dir.list();
      for (const entry of entries) {
        if (!(entry instanceof File)) continue;
        if (!entry.name.toLowerCase().endsWith('.json')) continue;
        let modifiedAt = parseTimestampFromFilename(entry.name);
        let size = 0;
        try {
          const info = entry.info();
          size = info.size ?? 0;
          if (info.modificationTime) {
            modifiedAt = info.modificationTime;
          }
        } catch {
          // Use filename timestamp fallback.
        }
        if (!byName.has(entry.name) || location === 'device') {
          byName.set(entry.name, {
            name: entry.name,
            uri: entry.uri,
            modifiedAt,
            size,
            location,
          });
        }
      }
    } catch {
      // Directory may be unavailable or empty.
    }
  };

  const folderInfo = await getBackupFolderInfo();
  if (folderInfo.uri) {
    collectFromDir(new Directory(folderInfo.uri), 'device');
  }
  collectFromDir(getInternalBackupDirectory(), 'app');

  return Array.from(byName.values()).sort(
    (a, b) => b.modifiedAt - a.modifiedAt || b.name.localeCompare(a.name),
  );
}

export async function restoreBackupFromUri(uri: string): Promise<{
  transactions: Transaction[];
  monthlyLimit?: number;
}> {
  const file = new File(uri);
  const rawText = await file.text();
  const { transactions, monthlyLimit, attachmentData } =
    validateAndNormalizeBackup(rawText);
  await restoreEmbeddedAttachments(transactions, attachmentData);
  return { transactions, monthlyLimit };
}

export async function pickAndParseBackupFile(): Promise<{
  transactions: Transaction[];
  monthlyLimit?: number;
} | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const asset = result.assets[0];
  let rawText = '';

  if (Platform.OS === 'web' && asset.file) {
    rawText = await asset.file.text();
  } else {
    const pickedFile = new File(asset.uri);
    rawText = await pickedFile.text();
  }

  const { transactions, monthlyLimit, attachmentData } =
    validateAndNormalizeBackup(rawText);
  await restoreEmbeddedAttachments(transactions, attachmentData);

  return { transactions, monthlyLimit };
}
