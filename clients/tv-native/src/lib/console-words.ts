/** The catalog files of the administration console, which a television does not have. Metro leaves
 *  them out of the bundle, in every language. */
export const CONSOLE_WORDS =
  /[/\\]locales[/\\][^/\\]+[/\\](?:admin[/\\].+|(?:commands|email|indexers|jobs|logs|modulePermissions|monitoring|perf|setup|sso))\.json$/;
