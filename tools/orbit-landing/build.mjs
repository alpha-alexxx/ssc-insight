import { writeFile } from "node:fs/promises";
import { bundle, destination, data } from "./bundle.mjs";
const render = await bundle("review");
const media = {};
for (const device of ["phone", "tablet", "computer"]) {
  const path = destination + "/media/" + device;
  media[device] = {
    poster: await data(path + ".png", "image/png"),
    clip: await data(path + ".mp4", "video/mp4"),
  };
}
const maps = {};
for (const name of ["day", "clouds", "ocean", "night", "moon"]) {
  maps[name] = await data("public/orbit-zone/landing/" + name + ".webp", "image/webp");
}
for (const variant of [null, "eclipse", "gravity", "trajectory"]) {
  const title = variant ? variant[0].toUpperCase() + variant.slice(1) : "Compare designs";
  const gravity = !variant || variant === "gravity";
  const page = render(title, { variant, media, maps: gravity ? maps : undefined });
  await writeFile(destination + "/" + (variant ?? "index") + ".html", page);
}
