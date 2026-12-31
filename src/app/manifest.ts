import type { MetadataRoute } from "next";

/** Namn och ikon när appen läggs på hemskärmen. iPhone tar ikonen från apple-icon.png. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Economy",
    short_name: "Economy",
    description: "Planera din privatekonomi månad för månad och se vad du har kvar att leva på.",
    lang: "sv",
    id: "/",
    start_url: "/oversikt",
    scope: "/",
    display: "standalone",
    background_color: "#0d4a53",
    theme_color: "#0d4a53",
    icons: [
      { src: "/ikoner/192.png", sizes: "192x192", type: "image/png" },
      { src: "/ikoner/512.png", sizes: "512x512", type: "image/png" },
      // Android beskär den här till sin egen form.
      { src: "/ikoner/fylld-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
