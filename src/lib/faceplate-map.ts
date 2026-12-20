export const FACE_W = 1152
export const FACE_H = 864

export type Box = readonly [number, number, number, number]
export type KnobSpot = { id: string; cx: number; cy: number; r: number; def: number }
export type FaderSpot = {
  id: string
  axis: "x" | "y"
  track: Box
  cap: Box
  def: number
}
export type ButtonSpot = {
  id: string
  box: Box
  def: boolean
  group?: string
}
export type ReadoutSpot = {
  id: string
  box: Box
  minus: Box
  plus: Box
  def: number
  digits: number
  min: number
  max: number
}

const PATTERN_Y = [0, 187, 374, 560] as const

function shift(box: Box, dy: number): Box {
  return [box[0], box[1] + dy, box[2], box[3] + dy]
}

const PATTERN_BUTTONS: Box[] = [
  [33, 123, 67, 153],
  [69, 123, 100, 153],
  [104, 123, 136, 153],
  [140, 123, 172, 153],
  [33, 156, 65, 186],
  [69, 156, 100, 186],
  [105, 156, 136, 186],
  [140, 156, 172, 186],
  [33, 190, 65, 219],
  [69, 190, 100, 219],
  [105, 190, 136, 219],
  [140, 190, 172, 219],
]

export const KNOBS: KnobSpot[] = [
  ...[333, 392, 451, 512, 572, 632].map((cx, i) => ({
    id: `bass1-k${i}`,
    cx,
    cy: 124,
    r: 16,
    def: 0.5,
  })),
  ...[333, 392, 452, 512, 572, 633].map((cx, i) => ({
    id: `bass2-k${i}`,
    cx,
    cy: 312,
    r: 16,
    def: 0.5,
  })),
  ...[220, 276, 334, 387, 441, 490, 532, 573, 611, 650].map((cx, i) => ({
    id: `k808-top-${i}`,
    cx,
    cy: 497,
    r: 13,
    def: 0.5,
  })),
  ...[219, 256, 296, 611, 650].map((cx, i) => ({
    id: `k808-mid-${i}`,
    cx,
    cy: 558,
    r: 10,
    def: 0.5,
  })),
  { id: "k808-dial", cx: 724, cy: 530, r: 26, def: 0.18 },
  ...[214, 271, 336, 405, 469, 533, 611, 693, 748].map((cx, i) => ({
    id: `k909-top-${i}`,
    cx,
    cy: 688,
    r: 14,
    def: 0.5,
  })),
  ...[267, 334, 400, 452, 526, 660, 705, 748].map((cx, i) => ({
    id: `k909-bot-${i}`,
    cx,
    cy: 737,
    r: 12,
    def: 0.5,
  })),
  ...[0, 187, 374, 560].flatMap((dy, row) => [
    { id: `mix${row}-pan`, cx: 819, cy: 138 + dy, r: 15, def: 0.5 },
    { id: `mix${row}-delay`, cx: 879, cy: 138 + dy, r: 15, def: 0.28 },
  ]),
  { id: "delay-pan", cx: 952, cy: 562, r: 16, def: 0.5 },
  { id: "delay-fb", cx: 1031, cy: 562, r: 16, def: 0.42 },
  { id: "dist-amt", cx: 952, cy: 662, r: 16, def: 0.3 },
  { id: "dist-shape", cx: 1031, cy: 662, r: 16, def: 0.5 },
  { id: "comp-ratio", cx: 952, cy: 763, r: 16, def: 0.45 },
  { id: "comp-thres", cx: 1031, cy: 763, r: 16, def: 0.55 },
]

export const FADERS: FaderSpot[] = [
  { id: "swing", axis: "x", track: [58, 48, 100, 72], cap: [70, 46, 83, 74], def: 0.42 },
  ...[0, 187, 374, 560].map((dy, row) => ({
    id: `mix${row}-level`,
    axis: "y" as const,
    track: [812, 176 + dy, 838, 252 + dy] as Box,
    cap: [806, 185 + dy, 832, 198 + dy] as Box,
    def: 0.72,
  })),
  { id: "master", axis: "y", track: [978, 118, 1004, 188], cap: [977, 137, 1005, 150], def: 0.78 },
  {
    id: "pcf-0",
    axis: "y",
    track: [928, 348, 952, 444],
    cap: [928, 416, 950, 444],
    def: 0.22,
  },
  {
    id: "pcf-1",
    axis: "y",
    track: [960, 348, 986, 444],
    cap: [960, 416, 986, 444],
    def: 0.22,
  },
  {
    id: "pcf-2",
    axis: "y",
    track: [996, 348, 1022, 444],
    cap: [996, 415, 1021, 444],
    def: 0.22,
  },
  {
    id: "pcf-3",
    axis: "y",
    track: [1028, 348, 1054, 444],
    cap: [1028, 415, 1052, 444],
    def: 0.22,
  },
]

const BASS1_WHITES: Box[] = [
  [270, 220, 283, 258],
  [308, 220, 321, 258],
  [347, 220, 359, 258],
  [385, 220, 397, 258],
  [423, 220, 435, 258],
  [461, 220, 473, 258],
  [500, 220, 513, 258],
  [538, 220, 549, 258],
  [575, 220, 587, 258],
  [613, 220, 625, 258],
  [651, 220, 663, 258],
  [688, 220, 701, 258],
]
const BASS1_BLACKS: Box[] = [
  [289, 186, 301, 212],
  [327, 186, 341, 212],
  [403, 186, 415, 212],
  [443, 186, 455, 212],
  [481, 186, 493, 212],
]
const BASS1_LIT = new Set([0, 3, 8])

function bassKeys(prefix: string, dy: number, lit: Set<number>): ButtonSpot[] {
  const whites = BASS1_WHITES.map((box, i) => ({
    id: `${prefix}-w${i}`,
    box: shift(box, dy),
    def: lit.has(i),
  }))
  const blacks = BASS1_BLACKS.map((box, i) => ({
    id: `${prefix}-b${i}`,
    box: shift(box, dy),
    def: false,
  }))
  return [...whites, ...blacks]
}

const PADS_808: Box[] = [
  [205, 612, 228, 637],
  [241, 612, 264, 637],
  [277, 612, 300, 637],
  [314, 612, 337, 637],
  [351, 612, 374, 637],
  [387, 612, 410, 637],
  [423, 612, 446, 637],
  [460, 612, 483, 637],
  [497, 612, 520, 637],
  [533, 612, 556, 637],
  [569, 612, 592, 637],
  [606, 612, 629, 637],
  [642, 612, 665, 637],
  [678, 612, 701, 637],
  [715, 612, 737, 637],
  [751, 612, 773, 637],
]
const PADS_909: Box[] = [
  [246, 797, 267, 819],
  [280, 797, 300, 819],
  [313, 797, 333, 819],
  [346, 797, 367, 819],
  [380, 797, 400, 819],
  [413, 797, 434, 819],
  [447, 797, 467, 819],
  [480, 797, 500, 819],
  [513, 797, 534, 819],
  [546, 797, 566, 819],
  [579, 797, 600, 819],
  [612, 797, 632, 819],
  [645, 797, 665, 819],
  [678, 797, 698, 819],
  [712, 797, 732, 819],
  [745, 798, 765, 819],
]

export const BUTTONS: ButtonSpot[] = [
  { id: "pattern-mode", box: [248, 48, 292, 72], def: true, group: "songmode" },
  { id: "song-mode", box: [330, 48, 400, 72], def: false, group: "songmode" },
  { id: "play", box: [296, 44, 335, 76], def: false, group: "transport" },
  { id: "rew", box: [339, 44, 378, 76], def: false },
  { id: "stop", box: [382, 44, 419, 76], def: true, group: "transport" },
  { id: "ff", box: [423, 44, 463, 76], def: false },
  { id: "rec", box: [466, 44, 504, 76], def: false, group: "transport" },
  { id: "loop", box: [636, 46, 678, 74], def: true },
  { id: "dark", box: [918, 22, 972, 48], def: true, group: "theme" },
  { id: "silver", box: [918, 52, 972, 78], def: false, group: "theme" },
  ...PATTERN_Y.flatMap((dy, row) => [
    ...PATTERN_BUTTONS.map((box, i) => ({
      id: `pat${row}-${i}`,
      box: shift(box, dy),
      def: i === 0 || i === 8,
      group: i < 8 ? `pat${row}-num` : `pat${row}-bank`,
    })),
    { id: `pat${row}-swing`, box: shift([29, 233, 67, 265], dy), def: true },
  ]),
  { id: "bass1-wave", box: [214, 116, 302, 136], def: false },
  { id: "bass2-wave", box: [214, 303, 302, 323], def: false },
  { id: "bass1-pitch", box: [205, 168, 255, 192], def: false },
  { id: "bass1-clear", box: [205, 228, 255, 254], def: false },
  { id: "bass2-pitch", box: [205, 355, 255, 379], def: false },
  { id: "bass2-clear", box: [205, 415, 255, 441], def: false },
  ...bassKeys("bass1", 0, BASS1_LIT),
  ...bassKeys("bass2", 187, new Set([2, 6])),
  { id: "bass1-down", box: [548, 214, 580, 236], def: false },
  { id: "bass1-up", box: [584, 214, 612, 236], def: false },
  { id: "bass1-accent", box: [616, 214, 656, 236], def: false },
  { id: "bass1-slide", box: [660, 214, 696, 236], def: false },
  { id: "bass1-back", box: [708, 176, 752, 200], def: false },
  { id: "bass1-step", box: [708, 228, 752, 254], def: false },
  { id: "bass2-down", box: [548, 401, 580, 423], def: false },
  { id: "bass2-up", box: [584, 401, 612, 423], def: false },
  { id: "bass2-accent", box: [616, 401, 656, 423], def: false },
  { id: "bass2-slide", box: [660, 401, 696, 423], def: false },
  { id: "bass2-back", box: [708, 363, 752, 387], def: false },
  { id: "bass2-step", box: [708, 415, 752, 441], def: false },
  ...["lc", "mc", "hc", "cl", "ma"].map((name, i) => ({
    id: `k808-${name}`,
    box: [328 + i * 38, 548, 360 + i * 38, 580] as Box,
    def: false,
  })),
  ...PADS_808.map((box, i) => ({ id: `pad808-${i}`, box, def: true })),
  { id: "k909-ac", box: [198, 668, 230, 694], def: false },
  { id: "k909-flam", box: [198, 742, 230, 768], def: false },
  { id: "k909-write", box: [204, 792, 232, 822], def: false },
  ...PADS_909.map((box, i) => ({ id: `pad909-${i}`, box, def: true })),
  ...[0, 187, 374, 560].flatMap((dy, row) => [
    { id: `mix${row}-dist`, box: shift([848, 176, 900, 198], dy), def: false },
    { id: `mix${row}-pcf`, box: shift([848, 204, 900, 226], dy), def: false },
    { id: `mix${row}-comp`, box: shift([848, 232, 900, 254], dy), def: false },
  ]),
  { id: "master-comp", box: [948, 168, 1036, 196], def: false },
  { id: "pcf-bp", box: [1004, 292, 1036, 312], def: false, group: "pcf-mode" },
  { id: "pcf-lp", box: [1004, 314, 1036, 334], def: true, group: "pcf-mode" },
  { id: "delay-mode", box: [1008, 500, 1052, 528], def: false },
  ...[
    [1078, 98, 1126, 136],
    [1078, 146, 1126, 184],
    [1078, 194, 1126, 232],
    [1078, 242, 1126, 280],
    [1078, 290, 1126, 328],
    [1078, 338, 1126, 376],
    [1078, 386, 1126, 424],
    [1078, 434, 1126, 472],
    [1078, 786, 1126, 832],
  ].map((box, i) => ({
    id: `side-${i}`,
    box: box as unknown as Box,
    def: false,
  })),
]

export const READOUTS: ReadoutSpot[] = [
  { id: "tempo", box: [200, 48, 247, 74], minus: [173, 47, 197, 73], plus: [251, 47, 276, 73], def: 140, digits: 3, min: 40, max: 240 },
  { id: "bar", box: [554, 48, 590, 74], minus: [520, 44, 546, 76], plus: [602, 44, 628, 76], def: 0, digits: 1, min: 0, max: 8 },
  { id: "start", box: [742, 48, 782, 74], minus: [704, 46, 728, 76], plus: [796, 44, 821, 76], def: 1, digits: 1, min: 1, max: 16 },
  { id: "length", box: [848, 48, 888, 74], minus: [830, 46, 846, 76], plus: [890, 46, 912, 76], def: 16, digits: 2, min: 1, max: 16 },
  ...PATTERN_Y.map((dy, row) => ({
    id: `pat${row}-len`,
    box: shift([112, 238, 140, 262], dy),
    minus: shift([78, 238, 104, 262], dy),
    plus: shift([148, 238, 174, 262], dy),
    def: 16,
    digits: 2,
    min: 1,
    max: 16,
  })),
  { id: "edit1", box: [726, 111, 761, 140], minus: [708, 176, 752, 200], plus: [708, 228, 752, 254], def: 1, digits: 1, min: 1, max: 16 },
  { id: "edit2", box: [725, 302, 761, 332], minus: [708, 363, 752, 387], plus: [708, 415, 752, 441], def: 3, digits: 1, min: 1, max: 16 },
  { id: "pcf-pat", box: [958, 292, 986, 322], minus: [926, 292, 950, 322], plus: [990, 292, 1014, 322], def: 0, digits: 1, min: 0, max: 8 },
  { id: "delay-steps", box: [958, 500, 986, 530], minus: [926, 500, 950, 530], plus: [990, 500, 1014, 530], def: 3, digits: 1, min: 1, max: 16 },
]

export const SIDE_LABELS = [
  "SONG EDIT",
  "PATTN BANKS",
  "MODS",
  "SAVE",
  "AUDIO EXPORT",
  "SYNC",
  "MIDI EXPORT",
  "RESET",
  "MY SONGS",
] as const
