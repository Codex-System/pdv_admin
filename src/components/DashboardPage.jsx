import { useEffect, useState } from 'react';
import { AlertCircle, DollarSign, Receipt, ShoppingBag, TrendingUp } from 'lucide-react';
import {
    Bar,
    BarChart,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';

import { dash } from '../api';
import { useTheme } from '../theme';
import {
    PAYMENT_LABELS,
    addDays,
    formatMoney,
    formatShortDate,
    toIsoDate,
} from '../labels';

const PERIODS = [7, 30, 90];

// Busca um indicador do serviço de dashboards. Enquanto a resposta for de outros filtros, está carregando.
function useIndicator(path, params) {
    const key = JSON.stringify([path, params]);

    const [state, setState] = useState({ key: null, data: null, error: null });

    useEffect(() => {
        let active = true;

        const [requestPath, requestParams] = JSON.parse(key);

        dash(requestPath, requestParams)
            .then((data) => active && setState({ key, data, error: null }))
            .catch((error) => active && setState({ key, data: null, error }));

        return () => {
            active = false;
        };
    }, [key]);

    const loading = state.key !== key;

    return { loading, data: loading ? null : state.data, error: loading ? null : state.error };
}

function ErrorBox({ error }) {
    const upgrade = error.action === 'FAZER_UPGRADE';

    return (
        <div
            className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-sm ${upgrade
                ? 'border-blue-600/50 bg-blue-600/10 text-blue-400'
                : 'border-red-600/50 bg-red-600/10 text-red-400'
                }`}
        >
            <AlertCircle className="w-4 h-4 shrink-0" />

            <span>{error.message}</span>
        </div>
    );
}

export function DashboardPage({ user, stores }) {
    const { isDarkMode } = useTheme();

    const today = toIsoDate(new Date());

    const [day, setDay] = useState(today);

    const [storeId, setStoreId] = useState('');

    const [period, setPeriod] = useState(7);

    const themeColors = {
        surface: isDarkMode ? '#0F172A' : '#ffffff',
        card: isDarkMode ? '#1E293B' : '#f8fafc',
        border: isDarkMode ? '#1f2937' : '#e2e8f0',
        text: isDarkMode ? '#f3f4f6' : '#0f172a',
        textSecondary: isDarkMode ? '#9ca3af' : '#64748b',
        grid: isDarkMode ? '#1f2937' : '#e2e8f0',
    };

    const lojaId = storeId || null;

    const summary = useIndicator('/dashboards/resumo', { data: day, lojaId });

    const byHour = useIndicator('/dashboards/vendas-por-hora', { data: day, lojaId });

    const byDay = useIndicator('/dashboards/vendas-por-dia', {
        inicio: addDays(today, -(period - 1)),
        fim: today,
        lojaId,
    });

    const panelStyle = {
        backgroundColor: themeColors.surface,
        borderColor: themeColors.border,
    };

    const inputStyle = {
        backgroundColor: themeColors.card,
        borderColor: themeColors.border,
        color: themeColors.text,
    };

    const tooltipStyle = {
        backgroundColor: themeColors.card,
        border: `1px solid ${themeColors.border}`,
        borderRadius: 8,
        color: themeColors.text,
    };

    const cards = summary.data
        ? [
            { label: 'Faturamento', value: formatMoney(summary.data.faturamento), icon: DollarSign },
            { label: 'Vendas', value: summary.data.quantidadeVendas, icon: ShoppingBag },
            { label: 'Ticket médio', value: formatMoney(summary.data.ticketMedio), icon: Receipt },
        ]
        : [];

    const totalByPayment = summary.data?.porFormaPagamento ?? [];

    const maxPayment = Math.max(1, ...totalByPayment.map((item) => item.valor));

    return (
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* FILTROS */}
            <div className="flex flex-wrap items-end gap-4">
                <label className="flex flex-col gap-1 text-sm" style={{ color: themeColors.textSecondary }}>
                    Dia
                    <input
                        type="date"
                        value={day}
                        max={today}
                        onChange={(e) => e.target.value && setDay(e.target.value)}
                        className="border-2 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-600"
                        style={inputStyle}
                    />
                </label>

                {user.role === 'ADMIN' && (
                    <label className="flex flex-col gap-1 text-sm" style={{ color: themeColors.textSecondary }}>
                        Loja
                        <select
                            value={storeId}
                            onChange={(e) => setStoreId(e.target.value)}
                            className="border-2 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-600"
                            style={inputStyle}
                        >
                            <option value="">Todas as lojas</option>

                            {stores.map((store) => (
                                <option key={store.id} value={store.id}>
                                    {store.nome}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
            </div>

            {/* INDICADORES DO DIA */}
            {summary.error ? (
                <ErrorBox error={summary.error} />
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {(summary.loading ? [{}, {}, {}] : cards).map((card, index) => {
                        const Icon = card.icon ?? TrendingUp;

                        return (
                            <div key={card.label ?? index} className="rounded-xl border p-5" style={panelStyle}>
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-full bg-blue-600/20 flex items-center justify-center">
                                        <Icon className="w-5 h-5 text-blue-400" />
                                    </div>

                                    <p className="text-sm" style={{ color: themeColors.textSecondary }}>
                                        {card.label ?? 'Carregando...'}
                                    </p>
                                </div>

                                <p className="text-3xl font-bold mt-3" style={{ color: themeColors.text }}>
                                    {card.value ?? '—'}
                                </p>
                            </div>
                        );
                    })}
                </div>
            )}

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                {/* VENDAS POR HORA */}
                <section className="xl:col-span-2 rounded-xl border p-5" style={panelStyle}>
                    <h2 className="font-semibold mb-4" style={{ color: themeColors.text }}>
                        Vendas por hora
                    </h2>

                    {byHour.error ? (
                        <ErrorBox error={byHour.error} />
                    ) : (
                        <div className="h-64">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={byHour.data ?? []}>
                                    <CartesianGrid strokeDasharray="3 3" stroke={themeColors.grid} vertical={false} />
                                    <XAxis dataKey="hora" stroke={themeColors.textSecondary} tickFormatter={(h) => `${h}h`} />
                                    <YAxis stroke={themeColors.textSecondary} />
                                    <Tooltip
                                        contentStyle={tooltipStyle}
                                        labelFormatter={(h) => `${h}h`}
                                        formatter={(value, name) => name === 'valor'
                                            ? [formatMoney(value), 'Faturamento']
                                            : [value, 'Vendas']}
                                    />
                                    <Bar dataKey="valor" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    )}
                </section>

                {/* FORMAS DE PAGAMENTO */}
                <section className="rounded-xl border p-5" style={panelStyle}>
                    <h2 className="font-semibold mb-4" style={{ color: themeColors.text }}>
                        Por forma de pagamento
                    </h2>

                    {!summary.loading && !summary.error && totalByPayment.length === 0 && (
                        <p className="text-sm" style={{ color: themeColors.textSecondary }}>
                            Nenhuma venda paga neste dia.
                        </p>
                    )}

                    <ul className="space-y-4">
                        {totalByPayment.map((item) => (
                            <li key={item.formaPagamento}>
                                <div className="flex justify-between text-sm mb-1" style={{ color: themeColors.text }}>
                                    <span>{PAYMENT_LABELS[item.formaPagamento] ?? item.formaPagamento}</span>
                                    <span>
                                        {formatMoney(item.valor)}{' '}
                                        <span style={{ color: themeColors.textSecondary }}>({item.quantidade})</span>
                                    </span>
                                </div>

                                <div className="h-2 rounded-full" style={{ backgroundColor: themeColors.card }}>
                                    <div
                                        className="h-2 rounded-full bg-blue-500"
                                        style={{ width: `${(item.valor / maxPayment) * 100}%` }}
                                    />
                                </div>
                            </li>
                        ))}
                    </ul>
                </section>
            </div>

            {/* VENDAS POR DIA */}
            <section className="rounded-xl border p-5" style={panelStyle}>
                <div className="flex items-center justify-between mb-4">
                    <h2 className="font-semibold" style={{ color: themeColors.text }}>
                        Faturamento por dia
                    </h2>

                    <div className="flex gap-2">
                        {PERIODS.map((days) => (
                            <button
                                key={days}
                                onClick={() => setPeriod(days)}
                                className={`px-3 py-1.5 rounded-lg text-sm border-2 transition-all ${period === days
                                    ? 'bg-blue-600 border-blue-600 text-white'
                                    : 'hover:border-blue-600'
                                    }`}
                                style={period === days ? undefined : inputStyle}
                            >
                                {days} dias
                            </button>
                        ))}
                    </div>
                </div>

                {byDay.error ? (
                    <ErrorBox error={byDay.error} />
                ) : (
                    <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={byDay.data ?? []}>
                                <CartesianGrid strokeDasharray="3 3" stroke={themeColors.grid} vertical={false} />
                                <XAxis dataKey="data" stroke={themeColors.textSecondary} tickFormatter={formatShortDate} />
                                <YAxis stroke={themeColors.textSecondary} />
                                <Tooltip
                                    contentStyle={tooltipStyle}
                                    labelFormatter={formatShortDate}
                                    formatter={(value) => [formatMoney(value), 'Faturamento']}
                                />
                                <Bar dataKey="valor" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                )}
            </section>
        </div>
    );
}
