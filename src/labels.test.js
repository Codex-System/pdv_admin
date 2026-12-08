import { addDays, formatDateTime, formatMoney, formatShortDate, toIsoDate } from './labels';

test('formata dinheiro em reais', () => {
    expect(formatMoney(1234.5).replace(/\s/g, ' ')).toBe('R$ 1.234,50');
    expect(formatMoney(null).replace(/\s/g, ' ')).toBe('R$ 0,00');
});

test('soma e subtrai dias atravessando mês e ano', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
});

test('converte datas para o formato da API e para exibição', () => {
    expect(toIsoDate(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(formatShortDate('2026-12-08')).toBe('08/12');
    expect(formatDateTime('2026-12-08T09:05:33.123')).toBe('08/12/2026 09:05');
});
