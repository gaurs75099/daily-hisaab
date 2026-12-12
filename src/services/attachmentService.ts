import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { requestSinglePermission } from './permissionsService';

export const MAX_TRANSACTION_IMAGES = 5;

function getReceiptsDirectory(): Directory {
  const dir = new Directory(Paths.document, 'receipts');
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

export async function persistAttachmentUri(sourceUri: string): Promise<string> {
  if (Platform.OS === 'web' || !sourceUri) return sourceUri;

  try {
    const receiptsDir = getReceiptsDirectory();
    const cleaned = sourceUri.split('?')[0] || '';
    const extMatch = cleaned.match(/\.([a-zA-Z0-9]{2,5})$/);
    const ext = extMatch ? extMatch[1].toLowerCase() : 'jpg';
    const randomSuffix = Math.random().toString(36).slice(2, 8);
    const filename = `receipt-${Date.now()}-${randomSuffix}.${ext}`;

    const sourceFile = new File(sourceUri);
    const destFile = new File(receiptsDir, filename);
    await sourceFile.copy(destFile);
    return destFile.uri;
  } catch {
    return sourceUri;
  }
}

export async function deletePersistedAttachments(uris: string[]): Promise<void> {
  if (Platform.OS === 'web' || uris.length === 0) return;

  for (const uri of uris) {
    if (!uri || !uri.includes('/receipts/')) continue;
    try {
      const file = new File(uri);
      if (file.exists) {
        file.delete();
      }
    } catch {
      // Ignore cleanup errors for missing or external URIs.
    }
  }
}

export async function captureTransactionPhoto(): Promise<{
  uri: string | null;
  blocked?: boolean;
}> {
  if (Platform.OS !== 'web') {
    const perm = await requestSinglePermission('camera');
    if (!perm.granted) {
      return { uri: null, blocked: perm.blocked };
    }
  }

  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    quality: 0.75,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return { uri: null };
  }

  const uri = await persistAttachmentUri(result.assets[0].uri);
  return { uri };
}

export async function pickTransactionPhotos(maxCount: number): Promise<{
  uris: string[];
  blocked?: boolean;
}> {
  if (maxCount <= 0) return { uris: [] };

  if (Platform.OS !== 'web') {
    const perm = await requestSinglePermission('photos');
    if (!perm.granted) {
      return { uris: [], blocked: perm.blocked };
    }
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: maxCount > 1,
    selectionLimit: maxCount,
    quality: 0.75,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return { uris: [] };
  }

  const selectedAssets = result.assets.slice(0, maxCount);
  const uris = await Promise.all(
    selectedAssets.map(asset => persistAttachmentUri(asset.uri)),
  );
  return { uris };
}
