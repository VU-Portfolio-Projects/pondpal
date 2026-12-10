// Renders the PNG icons from the SVG mark. Run: node scripts/make-icons.mjs
import sharp from "sharp";
import { readFileSync } from "node:fs";

const svg = readFileSync("public/icons/icon.svg");
// Maskable icons are cropped to a circle or squircle: keep the mark inside the
// safe zone on a full-bleed bund-brown square.
const maskable = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#a8682e"/><rect x="116" y="116" width="280" height="280" rx="56" fill="#ffffff"/><path d="M146 252c37-35 73-35 110 0s73 35 110 0v76a38 38 0 0 1-38 38H184a38 38 0 0 1-38-38z" fill="#0a6b74"/></svg>`,
);

await sharp(svg).resize(192, 192).png().toFile("public/icons/icon-192.png");
await sharp(svg).resize(512, 512).png().toFile("public/icons/icon-512.png");
await sharp(maskable).resize(512, 512).png().toFile("public/icons/maskable-512.png");
await sharp(maskable).resize(180, 180).png().toFile("public/icons/apple-touch-icon.png");
console.log("icons written");
