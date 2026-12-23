/** The picture box's DOM id: what web CSS sizes an in-page `<video>` through,
 * and what a shell measures to place a native plane behind the page. */
export const STAGE_ID = 'kroma-player-stage';

/** The picture's own box inside the stage: the card when the settings shrink
 * it, the whole stage otherwise. What a shell that cuts a native plane into the
 * page measures, since the plane has to sit exactly where the picture is. */
export const PICTURE_ID = 'kroma-player-picture';
