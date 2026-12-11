import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const pkgJson = require.resolve("@tamarak/laravel-ts/package.json");
console.log(path.join(path.dirname(pkgJson), "docs"));
