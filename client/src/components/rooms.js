// Where each product stands in its room picture, in percent from the left and the top.
export const ROOMS = {
  living: {
    title: "Living room",
    picture: "room",
    spots: {
      "arched-mirror": [38.8, 35.4],
      "halfmoon-table-lamp": [65.3, 47.1],
      "taper-candle-holders-pair": [49.5, 48.2],
      "stacking-bowls-set-of-three": [55.3, 56],
      "shoulder-vase": [31.8, 49],
      "handled-basket": [15.2, 81.7],
      "three-legged-stool": [84.9, 84.3],
      "potted-rubber-plant": [85.1, 58.4],
      "fluted-sideboard": [50, 76.7],
    },
  },
  kitchen: {
    title: "Kitchen",
    picture: "kitchen",
    spots: {
      "serving-boards-pair": [16, 35.5],
      "salt-and-pepper-mills": [30.3, 53.4],
      "everyday-plates-set-of-eight": [49.4, 62.2],
      "ribbed-tumblers-pair": [66.2, 64.8],
      "cork-carafe": [70.3, 51.8],
      "sunday-teapot": [27, 62.8],
      "stacking-bowls-set-of-three": [87.9, 58.5],
      "dipped-mug": [8.2, 65.6],
    },
  },
  study: {
    title: "Study",
    picture: "study",
    spots: {
      "open-oak-bookcase": [15.5, 54.8],
      "oak-desk-shelf": [60.8, 53.8],
      "arch-bookends-pair": [66.7, 44.6],
      "bell-free-alarm-clock": [52.2, 46.1],
      "pivot-desk-lamp": [44, 45.4],
      "banded-pen-cup": [77.2, 52.5],
      "round-back-dining-chair": [57.3, 82.4],
      "fluted-planter-on-a-stand": [92.3, 70.8],
      "lidded-hamper": [33.5, 84.1],
    },
  },
};

/** The room a product stands in, if there is one. */
export const roomOf = (slug) => Object.keys(ROOMS).find((name) => slug in ROOMS[name].spots);
