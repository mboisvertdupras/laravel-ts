import { createInertiaApp } from "@inertiajs/react";
import type { ComponentType } from "react";
import { createRoot } from "react-dom/client";
import "../css/app.css";

const pages = import.meta.glob<{ default: ComponentType<any> }>("./pages/**/*.tsx", {
  eager: true,
});

void createInertiaApp({
  resolve(name) {
    const page = pages[`./pages/${name}.tsx`];
    if (!page) {
      throw new Error(`Inertia page not found: ${name}`);
    }
    return page;
  },
  setup({ el, App, props }) {
    createRoot(el).render(<App {...props} />);
  },
});
