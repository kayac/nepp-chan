export const KIMONO_PART_IDS = [
  "bow",
  "right_body_legs",
  "collar_raised_scarf_collar",
  "both_armB_left_upper",
  "both_armB_left_fore",
  "both_armB_left_hand",
  "both_armB_right_upper",
  "both_armB_right_fore",
  "both_armB_right_hand",
] as const;

type Outline = readonly (readonly [number, number])[];

const CHIN_LEFT_ON_COLLAR: Outline = [
  [322, 405],
  [464, 405],
  [464, 423],
  [457.3, 423],
  [456.3, 421.3],
  [454, 420.2],
  [420, 420],
  [381, 421.5],
  [381, 427],
  [357, 427.3],
  [343, 427],
  [336, 429.5],
  [328, 434.5],
  [322, 434],
];

export const KIMONO_LEFTOVERS = {
  hair_back_base: [
    [0, 410],
    [1024, 410],
    [1024, 1024],
    [0, 1024],
  ],
  scarf_collar: CHIN_LEFT_ON_COLLAR,
  collar_raised_scarf_collar: CHIN_LEFT_ON_COLLAR,
  arm_right_full: [
    [489, 747.5],
    [497, 749.5],
    [503, 749],
    [513.5, 747],
    [526, 742],
    [535.8, 735.8],
    [538.6, 731.5],
    [560, 728],
    [560, 760],
    [489, 760],
  ],
  arm_left_seamless: [
    [262, 745.3],
    [282, 745.3],
    [282, 760],
    [262, 760],
  ],
} as const satisfies Record<string, Outline>;
