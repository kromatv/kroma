const SCROLLER_PADDING = 40;

/** What the results grid divides between its posters, in a pane `width` wide:
 * the padding of its scroller is not its to use. */
export const resultsWidth = (width: number) => width - SCROLLER_PADDING;
