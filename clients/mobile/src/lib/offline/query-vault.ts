import { accountFolder, type OfflineOwner } from './account-folder';
import { type JsonFile, jsonFile } from './json-file';
import { KeptQueries } from './kept-queries';

/** One account's kept reads on the phone. */
export type QueryVault = JsonFile<KeptQueries>;

/** The file one account's reads are kept in. */
export function queryVault(owner: OfflineOwner): QueryVault {
  return jsonFile(accountFolder(owner), 'queries', KeptQueries);
}
