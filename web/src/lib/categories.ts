/** Product categories with measurement guidance for each axis (DM-2). */

export type Category = {
  id: string;
  label: string;
  height: string;
  width: string;
  depth: string;
  /** Shiny, transparent or thin items that often model badly */
  riskNote?: string;
  /** The photo-guide example (lib/showcase id) whose photos show what to take. */
  example: string;
  /** Photo names in the order front, left, back, right, when they differ from the defaults. */
  angles?: [string, string, string, string];
  /** One line on how to set the product up for the photos. */
  photoTip?: string;
};

export const CATEGORIES: Category[] = [
  {
    id: "bag",
    label: "Bag",
    height: "Bottom to the top of the handles, standing up",
    width: "Across the bottom, side to side",
    depth: "Front to back at the bottom",
    example: "handbag",
    photoTip: "Stuff it with paper so it holds its shape, handles up.",
  },
  {
    id: "shoe",
    label: "Shoe",
    height: "Ground to the top of the heel collar",
    width: "Heel to toe, the full length of the sole",
    depth: "Across the widest part of the sole",
    example: "sneaker",
    angles: ["Outer side", "Heel", "Inner side", "Toe"],
    photoTip: "Photograph one shoe, laced and filled with paper.",
  },
  {
    id: "bed",
    label: "Bed",
    height: "Floor to the top of the headboard",
    width: "Side to side across the frame",
    depth: "Foot of the frame to the back of the headboard",
    example: "bed",
    angles: ["Foot of the bed", "Left side", "Back of headboard", "Right side"],
    photoTip: "Make it neatly and step back until the whole bed fits.",
  },
  {
    id: "sofa",
    label: "Sofa / couch",
    height: "Floor to the top of the back cushion",
    width: "Arm to arm, the full length",
    depth: "Front of the seat to the back",
    example: "coffee-table",
    photoTip: "Plump the cushions and clear the seat.",
  },
  {
    id: "chair",
    label: "Chair / stool",
    height: "Floor to the top of the backrest",
    width: "Widest point, side to side (often the armrests)",
    depth: "Front edge of the seat to the back of the legs",
    riskNote: "Mesh or very thin metal legs may not come out cleanly.",
    example: "coffee-table",
  },
  {
    id: "table",
    label: "Table / desk",
    height: "Floor to the tabletop",
    width: "Longest side of the top",
    depth: "Shorter side of the top",
    riskNote: "Glass tops do not model well. Mention glass in the description.",
    example: "coffee-table",
    photoTip: "Clear the top and shoot the long side as the front.",
  },
  {
    id: "cabinet",
    label: "Cabinet / shelf / wardrobe",
    height: "Floor to the highest point",
    width: "Side to side across the front",
    depth: "Front to back",
    example: "coffee-table",
    photoTip: "Close the doors and drawers.",
  },
  {
    id: "electronics",
    label: "TV / speaker / electronics",
    height: "From the table to the top, on its stand",
    width: "Edge to edge across the front",
    depth: "Front to back, stand included",
    riskNote: "Shiny screens reflect: switch the screen off and avoid lamps behind you.",
    example: "tv",
    photoTip: "Switch the screen off and wipe it.",
  },
  {
    id: "kitchen",
    label: "Kitchen appliance",
    height: "From the counter to the highest point, lid on",
    width: "Side to side across the base",
    depth: "Front to back, handle included",
    example: "blender",
    photoTip: "Fit every part as it stands on a counter.",
  },
  {
    id: "decor",
    label: "Décor / vase / lamp",
    height: "Base to the highest point",
    width: "Widest point side to side",
    depth: "Widest point front to back",
    riskNote: "Glass, mirror and chrome items reflect light and may model badly.",
    example: "flower-vase",
    photoTip: "Use a plain wall behind it so the edges show.",
  },
  {
    id: "plant",
    label: "Plant / planter",
    height: "Floor to the tallest leaf",
    width: "Across the leaves at their widest",
    depth: "Front to back across the leaves",
    example: "plant",
    photoTip: "Turn the pot so its best side faces you.",
  },
  {
    id: "other",
    label: "Other",
    height: "Base to the highest point",
    width: "Widest point side to side",
    depth: "Widest point front to back",
    example: "handbag",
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
