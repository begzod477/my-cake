import {
  DECORATION_LOOKUP,
  FILLING_LOOKUP,
  FLAVOR_LOOKUP,
  FLAVOR_ROTATION,
  FROSTING_LOOKUP,
  INGREDIENT_LOOKUP,
  MAX_LAYERS,
  MIN_LAYERS,
  TOPPER_LOOKUP,
} from '../data/cakeOptions';
import { CakeLayer, CakeSelectionState, FlavorId } from '../types/cake';

const BASE_LAYER_PRICE = 14;

const formatId = (value: number): string => String(value + 1).padStart(2, '0');

export const clampLayerCount = (value: number): number =>
  Math.max(MIN_LAYERS, Math.min(MAX_LAYERS, value));

export const createLayer = (index: number, flavorId?: FlavorId): CakeLayer => {
  const fallbackFlavorId = FLAVOR_ROTATION[index % FLAVOR_ROTATION.length];
  const selectedFlavorId = flavorId ?? fallbackFlavorId;
  const selectedFlavor = FLAVOR_LOOKUP[selectedFlavorId];

  return {
    id: `layer-${formatId(index)}`,
    flavorId: selectedFlavorId,
    color: selectedFlavor.defaultColor,
  };
};

export const buildLayers = (layerCount: number): CakeLayer[] => {
  const safeCount = clampLayerCount(layerCount);
  return Array.from({ length: safeCount }, (_, index) => createLayer(index));
};

export const syncLayers = (layers: CakeLayer[], layerCount: number): CakeLayer[] => {
  const safeCount = clampLayerCount(layerCount);

  if (layers.length === safeCount) {
    return layers;
  }

  if (layers.length > safeCount) {
    return layers.slice(0, safeCount);
  }

  const next = [...layers];
  for (let index = layers.length; index < safeCount; index += 1) {
    next.push(createLayer(index));
  }
  return next;
};

export const calculatePrice = (selection: CakeSelectionState): number => {
  const baseFromLayers = selection.layerCount * BASE_LAYER_PRICE;

  const layerFlavorCosts = selection.layers.reduce((sum, layer) => {
    return sum + FLAVOR_LOOKUP[layer.flavorId].surcharge;
  }, 0);

  const frostingCost = FROSTING_LOOKUP[selection.frostingId].price;
  const fillingCost = FILLING_LOOKUP[selection.fillingId].price;

  const decorationCost = selection.decorationIds.reduce((sum, decorationId) => {
    return sum + DECORATION_LOOKUP[decorationId].price;
  }, 0);

  const ingredientCost = selection.ingredientIds.reduce((sum, ingredientId) => {
    return sum + INGREDIENT_LOOKUP[ingredientId].price;
  }, 0);

  const topperCost = TOPPER_LOOKUP[selection.topperId].price;
  const complexityMultiplier = 1 + (selection.layerCount - 1) * 0.08 + selection.decorationIds.length * 0.03;

  const subtotal = baseFromLayers + layerFlavorCosts + frostingCost + fillingCost + decorationCost + ingredientCost + topperCost;

  return Math.round(subtotal * complexityMultiplier * 100) / 100;
};

export const estimatePrepMinutes = (selection: CakeSelectionState): number => {
  const layerTime = selection.layerCount * 20;
  const decorationTime = selection.decorationIds.length * 10;
  const topperTime = selection.topperId === 'none' ? 0 : 8;
  const dietaryTime = selection.ingredientIds.filter((id) => INGREDIENT_LOOKUP[id].category === 'dietary').length * 6;
  return layerTime + decorationTime + topperTime + dietaryTime + 30;
};

export const estimateServings = (layerCount: number): number => layerCount * 8;

export const collectIngredientSummary = (selection: CakeSelectionState): string[] => {
  const flavorIngredients = selection.layers.flatMap((layer) => FLAVOR_LOOKUP[layer.flavorId].ingredients);
  const fillingIngredients = FILLING_LOOKUP[selection.fillingId].ingredients;
  const addOns = selection.ingredientIds.flatMap((ingredientId) => INGREDIENT_LOOKUP[ingredientId].contributes);

  const all = [...flavorIngredients, ...fillingIngredients, ...addOns];

  return Array.from(new Set(all.map((item) => item.toLowerCase()))).sort((left, right) =>
    left.localeCompare(right),
  );
};
