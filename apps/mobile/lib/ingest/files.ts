import { getDocumentAsync } from 'expo-document-picker';
import type { PickedFile } from './types';

/** Let the user pick one file; undefined when they cancel. It is copied into the app's cache first. */
export async function pickFile(types: string[]): Promise<PickedFile | undefined> {
  const result = await getDocumentAsync({
    type: types,
    copyToCacheDirectory: true,
    multiple: false,
  });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return undefined;
  return {
    uri: asset.uri,
    name: asset.name,
    lastModified: asset.lastModified,
    mimeType: asset.mimeType,
  };
}
