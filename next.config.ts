import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

// Um ID novo por build (herdado pelos processos filhos do build). Usado para zerar os logs a cada atualização.
if (!process.env.WLC_BUILD_ID) process.env.WLC_BUILD_ID = String(Date.now());

const nextConfig: NextConfig = {
  reactStrictMode: true,
  env: { WLC_BUILD_ID: process.env.WLC_BUILD_ID },
  experimental: {
    serverActions: { bodySizeLimit: "2mb" },
    // Com middleware, o Next só repassa os primeiros 10MB do corpo da requisição:
    // uploads maiores (vídeos) chegavam cortados e falhavam.
    middlewareClientMaxBodySize: "25mb",
  } as NonNullable<NextConfig["experimental"]>,
};

// Só em dev local: no build do Cloudflare isso exigiria um Postgres local para o Hyperdrive
if (process.env.NODE_ENV === "development") {
  initOpenNextCloudflareForDev();
}

export default nextConfig;
