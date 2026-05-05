import {
  DecorationId,
  DecorationOption,
  FillingId,
  FillingOption,
  FlavorId,
  FlavorOption,
  FrostingId,
  FrostingOption,
  IngredientId,
  IngredientOption,
  TopperId,
  TopperOption,
} from '../types/cake';

export const MIN_LAYERS = 1;
export const MAX_LAYERS = 5;
export const DEFAULT_LAYER_COUNT = 3;

export const COLOR_SWATCHES = [
  '#F6E6D8',
  '#F3C5AF',
  '#DFA26A',
  '#C0804B',
  '#6F3E2E',
  '#FCE4D6',
  '#F8C8DC',
  '#F15B8A',
  '#FFD166',
  '#90BE6D',
  '#4D908E',
  '#577590',
] as const;

export const FLAVOR_OPTIONS: FlavorOption[] = [
  {
    id: 'vanilla',
    label: 'Vanilla Sponge',
    defaultColor: '#F6E6D8',
    surcharge: 0,
    ingredients: ['flour', 'sugar', 'eggs', 'butter', 'milk', 'vanilla extract'],
  },
  {
    id: 'chocolate',
    label: 'Chocolate Fudge',
    defaultColor: '#6F3E2E',
    surcharge: 2,
    ingredients: ['flour', 'sugar', 'eggs', 'cocoa powder', 'butter', 'coffee'],
  },
  {
    id: 'red-velvet',
    label: 'Red Velvet',
    defaultColor: '#B85052',
    surcharge: 2,
    ingredients: ['flour', 'sugar', 'eggs', 'cocoa powder', 'buttermilk', 'vinegar'],
  },
  {
    id: 'lemon',
    label: 'Lemon Zest',
    defaultColor: '#F4E285',
    surcharge: 1,
    ingredients: ['flour', 'sugar', 'eggs', 'butter', 'lemon zest', 'yogurt'],
  },
  {
    id: 'carrot',
    label: 'Carrot Spice',
    defaultColor: '#CF8F57',
    surcharge: 2,
    ingredients: ['flour', 'brown sugar', 'eggs', 'carrot', 'cinnamon', 'walnut'],
  },
  {
    id: 'strawberry',
    label: 'Strawberry Cream',
    defaultColor: '#F5A6B3',
    surcharge: 2,
    ingredients: ['flour', 'sugar', 'eggs', 'strawberry puree', 'butter', 'cream'],
  },
];

export const FROSTING_OPTIONS: FrostingOption[] = [
  { id: 'buttercream', label: 'Buttercream', price: 8, finish: 'classic smooth finish' },
  { id: 'cream-cheese', label: 'Cream Cheese', price: 9, finish: 'tangy creamy finish' },
  { id: 'ganache', label: 'Chocolate Ganache', price: 11, finish: 'silky glossy finish' },
  { id: 'whipped', label: 'Whipped Cream', price: 7, finish: 'airy light finish' },
];

export const FILLING_OPTIONS: FillingOption[] = [
  { id: 'none', label: 'No Filling', price: 0, ingredients: [] },
  { id: 'vanilla-cream', label: 'Vanilla Cream', price: 6, ingredients: ['cream', 'vanilla bean'] },
  {
    id: 'strawberry-jam',
    label: 'Strawberry Jam',
    price: 6,
    ingredients: ['strawberry', 'sugar', 'lemon juice'],
  },
  { id: 'lemon-curd', label: 'Lemon Curd', price: 7, ingredients: ['egg yolk', 'lemon', 'butter'] },
  {
    id: 'chocolate-mousse',
    label: 'Chocolate Mousse',
    price: 8,
    ingredients: ['dark chocolate', 'cream', 'egg'],
  },
];

export const DECORATION_OPTIONS: DecorationOption[] = [
  { id: 'rainbow-sprinkles', label: 'Rainbow Sprinkles', price: 3 },
  { id: 'fresh-berries', label: 'Fresh Berries', price: 5 },
  { id: 'sugar-pearls', label: 'Sugar Pearls', price: 4 },
  { id: 'chocolate-shards', label: 'Chocolate Shards', price: 4 },
  { id: 'fondant-flowers', label: 'Fondant Flowers', price: 5 },
  { id: 'candles', label: 'Celebration Candles', price: 3 },
];

export const TOPPER_OPTIONS: TopperOption[] = [
  { id: 'none', label: 'No Topper', price: 0 },
  { id: 'cherry-stack', label: 'Cherry Stack', price: 3 },
  { id: 'heart-topper', label: 'Heart Topper', price: 4 },
  { id: 'single-candle', label: 'Single Candle', price: 2 },
];

export const INGREDIENT_OPTIONS: IngredientOption[] = [
  {
    id: 'vanilla-bean',
    label: 'Vanilla Bean Specks',
    category: 'mix-in',
    price: 2,
    contributes: ['vanilla bean'],
  },
  {
    id: 'citrus-zest',
    label: 'Citrus Zest Lift',
    category: 'mix-in',
    price: 2,
    contributes: ['orange zest', 'lemon zest'],
  },
  {
    id: 'almond-crunch',
    label: 'Almond Crunch',
    category: 'mix-in',
    price: 3,
    contributes: ['toasted almonds'],
  },
  {
    id: 'dark-cocoa-nibs',
    label: 'Dark Cocoa Nibs',
    category: 'mix-in',
    price: 3,
    contributes: ['cocoa nibs'],
  },
  {
    id: 'reduced-sugar',
    label: 'Reduced Sugar Blend',
    category: 'dietary',
    price: 1,
    contributes: ['reduced sugar sweetener'],
  },
  {
    id: 'gluten-free-blend',
    label: 'Gluten-Free Flour Blend',
    category: 'dietary',
    price: 4,
    contributes: ['gluten-free flour blend', 'xanthan gum'],
  },
  {
    id: 'eggless-binder',
    label: 'Eggless Binder',
    category: 'dietary',
    price: 3,
    contributes: ['aquafaba', 'plant yogurt'],
  },
];

export const FLAVOR_LOOKUP: Record<FlavorId, FlavorOption> = FLAVOR_OPTIONS.reduce(
  (acc, flavor) => ({ ...acc, [flavor.id]: flavor }),
  {} as Record<FlavorId, FlavorOption>,
);

export const FROSTING_LOOKUP: Record<FrostingId, FrostingOption> = FROSTING_OPTIONS.reduce(
  (acc, frosting) => ({ ...acc, [frosting.id]: frosting }),
  {} as Record<FrostingId, FrostingOption>,
);

export const FILLING_LOOKUP: Record<FillingId, FillingOption> = FILLING_OPTIONS.reduce(
  (acc, filling) => ({ ...acc, [filling.id]: filling }),
  {} as Record<FillingId, FillingOption>,
);

export const DECORATION_LOOKUP: Record<DecorationId, DecorationOption> = DECORATION_OPTIONS.reduce(
  (acc, decoration) => ({ ...acc, [decoration.id]: decoration }),
  {} as Record<DecorationId, DecorationOption>,
);

export const INGREDIENT_LOOKUP: Record<IngredientId, IngredientOption> = INGREDIENT_OPTIONS.reduce(
  (acc, ingredient) => ({ ...acc, [ingredient.id]: ingredient }),
  {} as Record<IngredientId, IngredientOption>,
);

export const TOPPER_LOOKUP: Record<TopperId, TopperOption> = TOPPER_OPTIONS.reduce(
  (acc, topper) => ({ ...acc, [topper.id]: topper }),
  {} as Record<TopperId, TopperOption>,
);

export const FLAVOR_ROTATION: FlavorId[] = [
  'vanilla',
  'chocolate',
  'red-velvet',
  'lemon',
  'carrot',
  'strawberry',
];
