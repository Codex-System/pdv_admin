// Configuração do Babel só para os testes: não interfere no build do Vite
export default {
  testEnvironment: "jsdom",
  testMatch: ["<rootDir>/src/**/*.test.{js,jsx}"],
  setupFiles: ["<rootDir>/test/env.js"],
  setupFilesAfterEnv: ["<rootDir>/test/setupTests.js"],
  transform: {
    "^.+\\.[jt]sx?$": [
      "babel-jest",
      {
        configFile: false,
        babelrc: false,
        presets: [
          ["@babel/preset-env", { targets: { node: "current" } }],
          ["@babel/preset-react", { runtime: "automatic" }],
        ],
        // Converte import.meta.env (Vite) em process.env para rodar no Jest
        plugins: ["babel-plugin-transform-vite-meta-env"],
      },
    ],
  },
  moduleNameMapper: {
    "\\.(css)$": "<rootDir>/test/styleMock.js",
    "\\.(jpe?g|png|gif|svg|webp)$": "<rootDir>/test/fileMock.js",
  },
};
