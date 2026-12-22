/** Opens the page where something is bought in a new tab, or in this one when
 *  the browser refuses the tab: the address comes from the server, after the
 *  press that asked for it. */
export function openShop(url: string): void {
  const tab = window.open(url, '_blank');
  if (tab) {
    tab.opener = null;
    return;
  }
  window.location.assign(url);
}
