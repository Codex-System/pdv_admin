import {
    addDays, formatDateTime, formatDecimal, formatMoney, formatShortDate, parseDecimal, toIsoDate,
} from './labels';

test('formata dinheiro em reais', () => {
    expect(formatMoney(1234.5).replace(/\s/g, ' ')).toBe('R$ 1.234,50');
    expect(formatMoney(null).replace(/\s/g, ' ')).toBe('R$ 0,00');
});

test('lê números digitados com vírgula ou ponto', () => {
    expect(parseDecimal('10,50')).toBe(10.5);
    expect(parseDecimal('10.5')).toBe(10.5);
    expect(parseDecimal('1.234,56')).toBe(1234.56);
    expect(parseDecimal('12')).toBe(12);
    expect(parseDecimal('')).toBeNaN();
    expect(parseDecimal('abc')).toBeNaN();
    expect(parseDecimal('1,2,3')).toBeNaN();
});

test('formata números para os campos no padrão brasileiro', () => {
    expect(formatDecimal(10.5, 2)).toBe('10,50');
    expect(formatDecimal(0, 2)).toBe('0,00');
    expect(formatDecimal(7)).toBe('7');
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
