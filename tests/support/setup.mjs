import { registerHooks } from "node:module";

/*
 * Lets Node run the TypeScript source files directly. The source uses imports
 * without a file extension, as Vite allows, so this adds ".ts" for Node.
 */
registerHooks({
  resolve(specifier, context, nextResolve) {
    const isLocal = specifier.startsWith("./") || specifier.startsWith("../");
    const hasExtension = /\.[cm]?[jt]sx?$/.test(specifier);
    return nextResolve(
      isLocal && !hasExtension ? `${specifier}.ts` : specifier,
      context,
    );
  },
});

// Some stores keep small settings in local storage.
const values = new Map();
const localStorage = {
  getItem: (key) => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, String(value)),
  removeItem: (key) => values.delete(key),
};
globalThis.window = { localStorage };

// The file loader of Three.js reports its progress with this browser event.
globalThis.ProgressEvent ??= class extends Event {};
