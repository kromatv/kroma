/** One line of light in the picture of the house, from the server to a screen. */
export interface Wire {
  id: string;
  color: string;
  /** Its way through the picture, in pixels of the full size. */
  path: string;
  /** How long a flash takes from one end to the other, in seconds. */
  takes: number;
}

export const HOUSE = { width: 2560, height: 1340 } as const;

export const WIRES: readonly Wire[] = [
  {
    id: 'television',
    color: '#ffe1a3',
    path: 'M1319 814L1257 816L1244 822L1239 836L1238 898L1232 911L1224 916L1213 918L1047 924L1031 921L1025 915L1022 906L1020 812L1017 807L1013 805L993 804',
    takes: 2.6,
  },
  {
    id: 'tablet',
    color: '#bfe2ff',
    path: 'M1341 807L1340 774L1337 765L1331 758L1316 755L1238 757L1229 754L1223 748L1219 733L1219 597L1216 587L1209 581L1194 578L775 585L765 581L757 571L755 559L754 509L751 496L725 508L695 511',
    takes: 3.6,
  },
  {
    id: 'laptop',
    color: '#e6c8ff',
    path: 'M1370 806L1371 773L1374 764L1380 757L1395 753L1451 752L1462 750L1469 745L1475 732L1476 487L1463 497L1430 502',
    takes: 2.4,
  },
  {
    id: 'phone',
    color: '#c9f5df',
    path: 'M1748 723L1803 688L1857 656L1895 637L1934 621L1973 609L2014 602L2056 601L2077 603L2120 614L2142 622L2186 647L2209 663L2254 704L2277 729L2324 789',
    takes: 2.2,
  },
];
