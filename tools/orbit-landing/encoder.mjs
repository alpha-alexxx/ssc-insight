import { spawn } from "node:child_process";
import { once } from "node:events";

export function encode(page, path) {
  const encoder = spawn(
    process.env.FFMPEG || "ffmpeg",
    [
      "-loglevel",
      "error",
      "-y",
      "-f",
      "image2pipe",
      "-r",
      "20",
      "-i",
      "-",
      "-an",
      "-pix_fmt",
      "yuv420p",
      "-c:v",
      "libx264",
      "-preset",
      "medium",
      "-crf",
      "18",
      "-movflags",
      "+faststart",
      path + ".mp4",
    ],
    { stdio: ["pipe", "ignore", "inherit"] },
  );
  const finish = once(encoder, "exit");
  const hold = async (frames) => {
    const buffer = await page.screenshot({ type: "png" });
    for (let index = 0; index < frames; index++)
      if (!encoder.stdin.write(buffer)) await once(encoder.stdin, "drain");
  };
  return {
    hold,
    async finish() {
      encoder.stdin.end();
      const [code] = await finish;
      await page.close();
      if (code) throw Error("Encoding failed for " + path);
    },
  };
}
