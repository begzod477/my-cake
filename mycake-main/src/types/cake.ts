export type FlavorId =
  | 'vanilla'
  | 'chocolate'
  | 'red-velvet'
  | 'lemon'
  | 'carrot'
  | 'strawberry';

export type FrostingId = 'buttercream' | 'cream-cheese' | 'ganache' | 'whipped';

export type FillingId =
  | 'none'
  | 'vanilla-cream'
  | 'strawberry-jam'
  | 'lemon-curd'
  | 'chocolate-mousse';

export type DecorationId =
  | 'rainbow-sprinkles'
  | 'fresh-berries'
  | 'sugar-pearls'
  | 'chocolate-shards'
  | 'fondant-flowers'
  | 'candles';

export type TopperId = 'none' | 'cherry-stack' | 'heart-topper' | 'single-candle';

export type IngredientId =
  | 'vanilla-bean'
  | 'citrus-zest'
  | 'almond-crunch'
  | 'dark-cocoa-nibs'
  | 'reduced-sugar'
  | 'gluten-free-blend'
  | 'eggless-binder';

export type IngredientCategory = 'mix-in' | 'dietary';

export interface FlavorOption {
  id: FlavorId;
  label: string;
  defaultColor: string;
  surcharge: number;
  ingredients: string[];
}

export interface FrostingOption {
  id: FrostingId;
  label: string;
  price: number;
  finish: string;
}

export interface FillingOption {
  id: FillingId;
  label: string;
  price: number;
  ingredients: string[];
}

export interface DecorationOption {
  id: DecorationId;
  label: string;
  price: number;
}

export interface TopperOption {
  id: TopperId;
  label: string;
  price: number;
}

export interface IngredientOption {
  id: IngredientId;
  label: string;
  category: IngredientCategory;
  price: number;
  contributes: string[];
}

export interface CakeLayer {
  id: string;
  flavorId: FlavorId;
  color: string;
}

export interface CakeSelectionState {
  layerCount: number;
  layers: CakeLayer[];
  frostingId: FrostingId;
  frostingColor: string;
  fillingId: FillingId;
  decorationIds: DecorationId[];
  ingredientIds: IngredientId[];
  topperId: TopperId;
}
