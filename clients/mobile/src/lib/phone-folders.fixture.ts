/** The folders of a phone that lists none of its files, as Android does. */
export const plainFolders = {
  listedFolder: null,
  privateFolder: (name: string) => `file:///docs/${name}/`,
};
