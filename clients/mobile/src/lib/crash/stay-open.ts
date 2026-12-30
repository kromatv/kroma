/** From now on, an error that nobody caught, in a button, a timer or a frame, is written down and
 *  the app goes on, as a page of a browser does. Called once the app is on the screen: before
 *  that, there is nothing to go on with. */
export function stayOpen(): void {
  const report = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler((error) => report(error, false));
}
