import { defineCommand } from 'citty';
import { exitAfter } from '../exit-after';
import { iconRequest } from '../icon/icon-request';
import { text } from './args';

const option = (valueHint: string, description: string) =>
  ({ type: 'string', valueHint, description }) as const;

const DRAWN = {
  icon: option('name', 'An icon: bell, bell-filled (Tabler) or any Iconify name, mdi:home'),
  letters: option('letters', 'One to three letters in place of an icon'),
  drawing: option('file', 'Your own SVG in place of an icon'),
  ground: option('colours', 'A named ground, such as iris, or colours: #3F5EFB,#FC466B'),
  angle: option('degrees', 'Which way the colours run, 0 to 360'),
  ink: option('colour', "The icon's colour (default: white or near black, whichever reads)"),
  size: option('percent', "The icon's size, 5 to 150"),
  stroke: option('width', 'How thick the lines are, 0.25 to 4'),
  turn: option('degrees', 'Tilts the icon, -180 to 180'),
  shadow: option('percent', 'The shadow under the icon'),
  gloss: option('percent', 'The light from the top left'),
  grain: option('percent', 'The film grain over everything'),
};

export const icon = defineCommand({
  meta: {
    name: 'icon',
    description:
      "Open the icon studio on the module's icon.svg, or change it with the options. With no module here, the studio opens on a new icon to download.",
  },
  args: {
    dir: {
      type: 'positional',
      required: false,
      description: 'The module directory (default: here)',
    },
    ...DRAWN,
    search: option('words', 'List the names of the icons these words find, and draw nothing'),
    open: {
      type: 'boolean',
      default: true,
      description: 'Open the studio in the browser',
      negativeDescription: 'Only print its address',
    },
  },
  run: ({ args }) =>
    exitAfter(
      import('../commands/icon').then((m) =>
        m.iconCommand({
          dir: text(args.dir),
          search: text(args.search),
          open: args.open,
          request: iconRequest({
            icon: text(args.icon),
            letters: text(args.letters),
            drawing: text(args.drawing),
            ground: text(args.ground),
            angle: text(args.angle),
            ink: text(args.ink),
            size: text(args.size),
            stroke: text(args.stroke),
            turn: text(args.turn),
            shadow: text(args.shadow),
            gloss: text(args.gloss),
            grain: text(args.grain),
          }),
        }),
      ),
    ),
});
