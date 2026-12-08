// Nomes exibidos. Os códigos vêm da API e não mudam; os nomes dos planos ainda são provisórios.

export const ROLE_LABELS = {
    ADMIN: 'Administrador',
    GERENTE: 'Gerente',
    OPERADOR: 'Operador',
};

export const PLAN_LABELS = {
    BASICO: 'Básico',
    PROFISSIONAL: 'Profissional',
    REDE: 'Rede',
};

export const PAYMENT_LABELS = {
    DINHEIRO: 'Dinheiro',
    CARTAO_CREDITO: 'Crédito',
    CARTAO_DEBITO: 'Débito',
    PIX: 'Pix',
};

export function formatMoney(value) {
    return Number(value ?? 0).toLocaleString('pt-BR', {
        style: 'currency',
        currency: 'BRL',
    });
}

// Número digitado com vírgula ou ponto (ex.: "10,50", "10.5", "1.234,50"). Vazio ou inválido vira NaN.
export function parseDecimal(text) {
    const value = String(text ?? '').trim();

    if (!value) return NaN;

    const normalized = value.includes(',') ? value.replace(/\./g, '').replace(',', '.') : value;

    return /^\d*\.?\d*$/.test(normalized) ? Number(normalized) : NaN;
}

// Número para o campo, no formato brasileiro: 10.5 com 2 casas vira "10,50"
export function formatDecimal(number, decimals = 0) {
    return Number(number).toFixed(decimals).replace('.', ',');
}

// Data no formato da API (AAAA-MM-DD), no fuso do navegador
export function toIsoDate(date) {
    const pad = (n) => String(n).padStart(2, '0');

    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(isoDate, days) {
    const [year, month, day] = isoDate.split('-').map(Number);

    return toIsoDate(new Date(year, month - 1, day + days));
}

// Data e hora da API (AAAA-MM-DDTHH:MM, sem fuso: já é o horário da loja) como DD/MM/AAAA HH:MM
export function formatDateTime(isoDateTime) {
    const [datePart, timePart = ''] = isoDateTime.split('T');
    const [year, month, day] = datePart.split('-');

    return `${day}/${month}/${year} ${timePart.slice(0, 5)}`.trim();
}

export function formatShortDate(isoDate) {
    const [, month, day] = isoDate.split('-');

    return `${day}/${month}`;
}
