import { build as esbuild } from "esbuild";
import { build as viteBuild } from "vite";
import { cp, mkdir, rm, readFile } from "fs/promises";
import path from "path";

// Server deps bundled directly into dist/index.cjs so the production container
// requires zero application node_modules at runtime.
const allowlist = ["express", "ws", "zod"];

async function syncMediaPipeWasm() {
  const srcWasm = path.resolve("node_modules/@mediapipe/tasks-vision/wasm");
  const destWasm = path.resolve("client/public/mediapipe/wasm");
  await mkdir(destWasm, { recursive: true });
  await cp(srcWasm, destWasm, { recursive: true, force: true });
}

async function buildAll() {
  await rm("dist", { recursive: true, force: true });

  console.log("syncing MediaPipe WASM...");
  await syncMediaPipeWasm();

  console.log("building client...");
  await viteBuild();

  console.log("building server...");
  const pkg = JSON.parse(await readFile("package.json", "utf-8"));
  const allDeps = [
    ...Object.keys(pkg.dependencies || {}),
    ...Object.keys(pkg.devDependencies || {}),
  ];
  const externals = allDeps.filter((dep) => !allowlist.includes(dep));

  await esbuild({
    entryPoints: ["server/index.ts"],
    platform: "node",
    bundle: true,
    format: "cjs",
    outfile: "dist/index.cjs",
    define: {
      "process.env.NODE_ENV": '"production"',
    },
    minify: true,
    external: externals,
    logLevel: "info",
  });
}

buildAll().catch((err) => {
  console.error(err);
  process.exit(1);
});
