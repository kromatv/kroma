// Pass the API's origin (`apiBase()`) as `baseUrl` when it is not the page's own.

export function moduleIconUrl(id: string, baseUrl = ''): string {
  return `${baseUrl}/api/modules/${encodeURIComponent(id)}/icon`;
}
