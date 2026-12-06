/** Product categories with measurement guidance for each axis (DM-2). */

export type Category = {
  id: string;
  label: string;
  height: string;
  width: string;
  depth: string;
  /** Shiny, transparent or thin items that often model badly */
  riskNote?: string;
};

export const CATEGORIES: Category[] = [
  {
    id: "chair",
    label: "Chair / stool",
    height: "Floor to the top of the backrest",
    width: "Widest point, side to side (often the armrests)",
    depth: "Front edge of the seat to the back of the legs",
    riskNote: "Mesh or very thin metal legs may not come out cleanly.",
  },
  {
    id: "sofa",
    label: "Sofa / couch",
    height: "Floor to the top of the back cushion",
    width: "Arm to arm, the full length",
    depth: "Front of the seat to the back",
  },
  {
    id: "table",
    label: "Table / desk",
    height: "Floor to the tabletop",
    width: "Longest side of the top",
    depth: "Shorter side of the top",
    riskNote: "Glass tops do not model well. Mention glass in the description.",
  },
  {
    id: "cabinet",
    label: "Cabinet / shelf / bed",
    height: "Floor to the highest point",
    width: "Side to side across the front",
    depth: "Front to back",
  },
  {
    id: "bag",
    label: "Bag",
    height: "Base to the top edge of the bag (not the strap)",
    width: "Side to side across the front",
    depth: "Front to back at the base",
  },
  {
    id: "shoe",
    label: "Shoe",
    height: "Ground to the top of the heel collar",
    width: "Widest point across the sole",
    depth: "Heel to toe",
  },
  {
    id: "decor",
    label: "Décor / vase / lamp",
    height: "Base to the highest point",
    width: "Widest point side to side",
    depth: "Widest point front to back",
    riskNote: "Glass, mirror and chrome items reflect light and may model badly.",
  },
  {
    id: "other",
    label: "Other",
    height: "Base to the highest point",
    width: "Widest point side to side",
    depth: "Widest point front to back",
  },
];

export const categoryById = (id: string) =>
  CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[CATEGORIES.length - 1];

/** Tripo multiview accepts these four views. Front is required. */
export const ANGLES = [
  { id: "front", label: "Front", required: true, tip: "Straight on, phone at product height" },
  { id: "left", label: "Left side", required: false, tip: "Turn the product a quarter turn" },
  { id: "back", label: "Back", required: false, tip: "Straight on from behind" },
  { id: "right", label: "Right side", required: false, tip: "The other side" },
] as const;

export type AngleId = (typeof ANGLES)[number]["id"];
