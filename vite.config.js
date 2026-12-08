import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from 'path';

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  return {
    plugins: [react(), tailwindcss()],

    resolve: {
      alias: {
        // Alias @ para o diretório src, facilitando importações
        "@": path.resolve(__dirname, "./src"),
      },
    },

    // Porta do ambiente local vem do .env (DEV_PORT)
    server: env.DEV_PORT
      ? { port: Number(env.DEV_PORT), strictPort: true }
      : undefined,

    // tipos de aqruivos que o Vite deve tratar como assets estáticos
    assetsInclude: ["**/*.svg", "**/*.csv"],
  };
});
