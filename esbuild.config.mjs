import esbuild from "esbuild";
import { createPluginBundlerPresets } from "@paperclipai/plugin-sdk/bundlers";

const presets = createPluginBundlerPresets({uiEntry: "src/ui/index.tsx"});
const watch = process.argv.includes("--watch");
const contexts = await Promise.all([
  esbuild.context(presets.esbuild.worker),
  esbuild.context(presets.esbuild.manifest),
  esbuild.context(presets.esbuild.ui)
]);
if (watch) {
  await Promise.all(contexts.map(x => x.watch()));
  console.log("ServDesk worker, manifest and UI watching source changes");
} else {
  await Promise.all(contexts.map(x => x.rebuild()));
  await Promise.all(contexts.map(x => x.dispose()));
}
