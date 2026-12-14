import type { ShowcaseProduct } from "@/components/landing/Showcase";

/**
 * Example products used on the landing page and in the photo guide. Sizes are real
 * (cm, width x depth x height as the 3D model stands); prices are illustrative.
 *
 * Model sources: coffee table and potted plant from Poly Haven (CC0); glass vase with
 * flowers from the Khronos glTF samples (CC0); sneaker by Shopify (CC BY 4.0); handbag,
 * bed, TV and blender made with SeeAm's own pipeline (an AI product photo turned into
 * 3D by Hyper3D Rodin), the same photo-to-3D step vendor listings use.
 */

export type GuideProduct = ShowcaseProduct & {
  /** Labels for the four photos, in the order front, left, back, right. */
  angles: [string, string, string, string];
  /** Where each measurement goes, in plain words. */
  measure: { w: string; d: string; h: string };
  /** Photo tips specific to this kind of product. */
  tips: string[];
};

export const SHOWCASE: GuideProduct[] = [
  {
    id: "handbag",
    category: "Bags",
    name: "Leather handbag",
    src: "/showcase/handbag.glb",
    thumb: "/home/handbag.webp",
    w: 34,
    d: 19.2,
    h: 37.6,
    price: "₦45,000",
    angles: ["Front", "Left side", "Back", "Right side"],
    measure: {
      w: "Across the bottom of the bag, side to side",
      d: "Front to back at the bottom",
      h: "From the bottom to the top of the handles, standing up",
    },
    tips: [
      "Stuff the bag with paper so it holds its shape",
      "Stand it upright with the handles up, straps tucked behind",
      "Close the zip and clasps",
    ],
  },
  {
    id: "sneaker",
    category: "Shoes",
    name: "Knit sneaker",
    src: "/showcase/sneaker.glb",
    thumb: "/home/sneaker.webp",
    w: 29.8,
    d: 11.6,
    h: 15.3,
    price: "₦38,000",
    angles: ["Outer side", "Heel", "Inner side", "Toe"],
    measure: {
      w: "Heel to toe, the full length of the sole",
      d: "Across the widest part of the sole",
      h: "From the ground to the top of the heel collar",
    },
    tips: [
      "Photograph one shoe, laced up and filled with paper",
      "Shoot from the side first: that is the photo buyers look at most",
      "Wipe the sole edge clean",
    ],
  },
  {
    id: "bed",
    category: "Bedroom",
    name: "Upholstered queen bed",
    src: "/showcase/bed.glb",
    thumb: "/home/bed.webp",
    w: 170,
    d: 215,
    h: 135,
    price: "₦450,000",
    angles: ["Foot of the bed", "Left side", "Back of headboard", "Right side"],
    measure: {
      w: "Side to side across the frame, not the mattress",
      d: "From the foot of the frame to the back of the headboard",
      h: "From the floor to the top of the headboard",
    },
    tips: [
      "Make the bed neatly, or photograph the bare frame",
      "Step back until the whole bed fits, corners included",
      "Pull it away from the wall for the side and back photos if you can",
    ],
  },
  {
    id: "tv",
    category: "Electronics",
    name: "43-inch LED TV",
    src: "/showcase/tv.glb",
    thumb: "/home/tv.webp",
    w: 96,
    d: 15,
    h: 64.5,
    price: "₦285,000",
    angles: ["Front", "Left side", "Back", "Right side"],
    measure: {
      w: "Edge to edge across the frame",
      d: "Front to back including the stand",
      h: "From the table to the top of the frame, standing on its stand",
    },
    tips: [
      "Switch the screen off and wipe it to avoid reflections",
      "Fit the stand, so buyers see how it stands",
      "Put the screen size in inches in the description too",
    ],
  },
  {
    id: "blender",
    category: "Kitchen",
    name: "Glass jug blender",
    src: "/showcase/blender.glb",
    thumb: "/home/blender.webp",
    w: 20.1,
    d: 18.8,
    h: 42,
    price: "₦48,000",
    angles: ["Front", "Left side", "Back", "Right side"],
    measure: {
      w: "Across the motor base, side to side",
      d: "Front to back of the base, handle included",
      h: "From the counter to the top of the lid, jug fitted",
    },
    tips: [
      "Fit the jug and lid as it would stand on a counter",
      "Turn the handle to the side for the front photo",
      "Empty and dry: no water drops on the jug",
    ],
  },
  {
    id: "flower-vase",
    category: "Décor",
    name: "Glass vase with flowers",
    src: "/showcase/flower-vase.glb",
    thumb: "/home/flower-vase.webp",
    w: 23.3,
    d: 34.1,
    h: 48.7,
    price: "₦22,000",
    angles: ["Front", "Left side", "Back", "Right side"],
    measure: {
      w: "Across the arrangement at its widest, side to side",
      d: "Front to back at its widest",
      h: "From the table to the tallest flower",
    },
    tips: [
      "Arrange the flowers exactly as you sell them",
      "Use a plain wall behind clear glass so the edges show",
      "Turn the vase, not yourself, if the table is against a wall",
    ],
  },
  {
    id: "coffee-table",
    category: "Furniture",
    name: "Modern coffee table",
    src: "/showcase/coffee-table.glb",
    thumb: "/home/table.webp",
    w: 120.2,
    d: 60,
    h: 39,
    price: "₦120,000",
    angles: ["Front", "Left side", "Back", "Right side"],
    measure: {
      w: "The long side of the top",
      d: "The short side of the top",
      h: "From the floor to the tabletop",
    },
    tips: ["Clear everything off the top", "Crouch so the phone is at table height", "Shoot the long side as the front"],
  },
  {
    id: "plant",
    category: "Plants",
    name: "Potted plant",
    src: "/showcase/plant.glb",
    thumb: "/home/plant.webp",
    w: 70.1,
    d: 65.7,
    h: 84.1,
    price: "₦30,000",
    angles: ["Front", "Left side", "Back", "Right side"],
    measure: {
      w: "Across the leaves at their widest",
      d: "Front to back across the leaves",
      h: "From the floor to the tallest leaf",
    },
    tips: ["Water and wipe the leaves the day before", "Turn the pot so its best side faces you", "Sweep loose soil off the floor"],
  },
];
