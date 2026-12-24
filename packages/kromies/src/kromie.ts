import { Confetti } from './air/confetti.component';
import * as around from './parts/around.component';
import { Cape } from './parts/cape.component';
import * as clothes from './parts/clothes.component';
import { Halo } from './parts/halo.component';
import * as held from './parts/held.component';
import { Juggled } from './parts/juggled.component';
import { Root } from './parts/root.component';
import { Lights } from './stage/lights.component';
import { KromieSet } from './stage/set.component';
import { Stage } from './stage/stage.component';

/** A mascot of KROMA, drawn live. */
export const Kromie = {
  Stage,
  Set: KromieSet,
  Lights,
  Root,
  ...clothes,
  Cape,
  ...held,
  Juggled,
  ...around,
  Confetti,
  Halo,
};
