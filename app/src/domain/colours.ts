export const COLOUR_IDS = [
  'red',
  'orange',
  'yellow',
  'lime',
  'green',
  'teal',
  'sky',
  'blue',
  'purple',
  'pink',
  'brown',
  'grey',
] as const;

export type ColourId = (typeof COLOUR_IDS)[number];
