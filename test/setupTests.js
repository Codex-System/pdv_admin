import "@testing-library/jest-dom";
import { randomUUID } from "node:crypto";

// Garante crypto.randomUUID (chave de idempotência da venda) no jsdom
if (!globalThis.crypto?.randomUUID) {
  Object.defineProperty(globalThis, "crypto", {
    value: { ...globalThis.crypto, randomUUID },
    configurable: true,
  });
}

// O ResponsiveContainer do Recharts mede o elemento com ResizeObserver, que o jsdom não tem
if (!globalThis.ResizeObserver) {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
