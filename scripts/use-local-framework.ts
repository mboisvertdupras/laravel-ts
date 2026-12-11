import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const STARTER_ROOT = path.resolve(import.meta.dir, "..");
const MANIFEST_PATH = path.join(STARTER_ROOT, "package.json");

interface PackageJson {
  name: string;
  version: string;
  dependencies?: Record<string, string>;
  overrides?: Record<string, string>;
  [key: string]: unknown;
}

const args = process.argv.slice(2);
const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8")) as PackageJson;

if (args[0] === "--restore") {
  const version = args[1] ?? "0.3.1";
  const range = `^${version.replace(/^v/, "")}`;
  for (const key of Object.keys(manifest.dependencies ?? {})) {
    if (key === "@tamarak/laravel-ts" || key.startsWith("@tamarak/laravel-ts-")) {
      manifest.dependencies![key] = range;
    }
  }
  delete manifest.overrides;
  writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Restored laravel-ts dependencies in package.json to ${range}.`);
  process.exit(0);
}

const frameworkPath = path.resolve(STARTER_ROOT, args[0] ?? "../laravel-ts-framework");
const packagesDir = path.join(frameworkPath, "packages");
if (!existsSync(packagesDir)) {
  console.error(`Framework packages directory not found at: ${packagesDir}`);
  process.exit(1);
}

const localPackageMap = new Map<string, string>();
for (const dir of readdirSync(packagesDir)) {
  const pkgJsonPath = path.join(packagesDir, dir, "package.json");
  if (!existsSync(pkgJsonPath)) continue;
  const pkg = JSON.parse(readFileSync(pkgJsonPath, "utf8")) as { name: string };
  localPackageMap.set(pkg.name, `file:${path.join(packagesDir, dir)}`);
}

manifest.dependencies ??= {};
manifest.overrides ??= {};

for (const [pkgName, fileRef] of localPackageMap) {
  if (pkgName in manifest.dependencies) {
    manifest.dependencies[pkgName] = fileRef;
  }
  manifest.overrides[pkgName] = fileRef;
}

writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Linked ${localPackageMap.size} local framework packages from ${frameworkPath}.`);
