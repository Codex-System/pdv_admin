import { useState } from 'react';
import { ArrowDownCircle, DollarSign, PackageMinus, RotateCcw, ShoppingBag } from 'lucide-react';

import { useDash } from '../hooks';
import { useTheme } from '../theme';
import { addDays, formatDateTime, formatMoney, toIsoDate } from '../labels';
import { ErrorBox } from './ErrorBox';
import { StoreSelect } from './StoreSelect';

const PERIODS = [7, 30, 90];

export function ReportsPage({ user, stores }) {
    const { isDarkMode } = useTheme();

    const today = toIsoDate(new Date());

    const [storeId, setStoreId] = useState('');

    const [start, setStart] = useState(addDays(today, -6));

    const [end, setEnd] = useState(today);

    const themeColors = {
        surface: isDarkMode ? '#0F172A' : '#ffffff',
        card: isDarkMode ? '#1E293B' : '#f8fafc',
        border: isDarkMode ? '#1f2937' : '#e2e8f0',
        text: isDarkMode ? '#f3f4f6' : '#0f172a',
        textSecondary: isDarkMode ? '#9ca3af' : '#64748b',
    };

    const panelStyle = { backgroundColor: themeColors.surface, borderColor: themeColors.border };

    const inputStyle = {
        backgroundColor: themeColors.card,
        borderColor: themeColors.border,
        color: themeColors.text,
    };

    const report = useDash('/estoque/saidas', { inicio: start, fim: end, lojaId: storeId || null });

    const totals = report.data?.totais;

    const cards = totals
        ? [
            { label: 'Vendidas', value: totals.vendidas, icon: ShoppingBag },
            { label: 'Perdas e quebras', value: totals.perdas, icon: PackageMinus },
            { label: 'Estornadas (voltaram)', value: totals.estornadas, icon: RotateCcw },
            { label: 'Saída líquida', value: totals.saidaLiquida, icon: ArrowDownCircle },
            { label: 'Custo estimado', value: formatMoney(totals.custoEstimado), icon: DollarSign },
        ]
        : [];

    const showStore = user.role === 'ADMIN';

    const selectedDays = (new Date(end) - new Date(start)) / 86400000 + 1;

    const thClass = 'py-2 pr-4 font-medium';

    return (
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="flex flex-wrap items-end gap-4">
                <h2 className="text-xl font-semibold mr-auto" style={{ color: themeColors.text }}>
                    Saídas de estoque
                </h2>

                {user.role === 'ADMIN' && (
                    <StoreSelect stores={stores} value={storeId} onChange={setStoreId} allowAll />
                )}

                {[['De', start, setStart], ['Até', end, setEnd]].map(([label, value, setValue]) => (
                    <label key={label} className="flex flex-col gap-1 text-sm" style={{ color: themeColors.textSecondary }}>
                        {label}
                        <input
                            type="date"
                            value={value}
                            max={today}
                            onChange={(e) => e.target.value && setValue(e.target.value)}
                            className="border-2 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-600"
                            style={inputStyle}
                        />
                    </label>
                ))}

                <div className="flex gap-2">
                    {PERIODS.map((days) => {
                        const active = end === today && selectedDays === days;

                        return (
                            <button
                                key={days}
                                onClick={() => {
                                    setStart(addDays(today, -(days - 1)));
                                    setEnd(today);
                                }}
                                className={`px-3 py-2 rounded-lg text-sm border-2 transition-all ${active
                                    ? 'bg-blue-600 border-blue-600 text-white'
                                    : 'hover:border-blue-600'
                                    }`}
                                style={active ? undefined : inputStyle}
                            >
                                {days} dias
                            </button>
                        );
                    })}
                </div>
            </div>

            {report.error ? (
                <ErrorBox error={report.error} />
            ) : (
                <>
                    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
                        {(report.loading ? Array.from({ length: 5 }, () => ({})) : cards).map((card, index) => {
                            const Icon = card.icon ?? ShoppingBag;

                            return (
                                <div key={card.label ?? index} className="rounded-xl border p-4" style={panelStyle}>
                                    <div className="flex items-center gap-2">
                                        <Icon className="w-4 h-4 text-blue-400" />

                                        <p className="text-xs" style={{ color: themeColors.textSecondary }}>
                                            {card.label ?? 'Carregando...'}
                                        </p>
                                    </div>

                                    <p className="text-2xl font-bold mt-2" style={{ color: themeColors.text }}>
                                        {card.value ?? '—'}
                                    </p>
                                </div>
                            );
                        })}
                    </div>

                    <p className="text-xs" style={{ color: themeColors.textSecondary }}>
                        Saída líquida = vendidas + perdas − estornadas. O custo estimado usa o valor de compra atual de cada produto.
                    </p>

                    {/* POR PRODUTO */}
                    <section className="rounded-xl border p-5" style={panelStyle}>
                        <h3 className="font-semibold mb-4" style={{ color: themeColors.text }}>
                            Por produto
                        </h3>

                        {report.data && report.data.porProduto.length === 0 && (
                            <p className="text-sm" style={{ color: themeColors.textSecondary }}>
                                Nenhuma saída no período.
                            </p>
                        )}

                        {report.data && report.data.porProduto.length > 0 && (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm" style={{ color: themeColors.text }}>
                                    <thead>
                                        <tr className="text-left" style={{ color: themeColors.textSecondary }}>
                                            <th className={thClass}>Produto</th>
                                            {showStore && <th className={thClass}>Loja</th>}
                                            <th className={`${thClass} text-right`}>Vendidas</th>
                                            <th className={`${thClass} text-right`}>Perdas</th>
                                            <th className={`${thClass} text-right`}>Estornadas</th>
                                            <th className={`${thClass} text-right`}>Saída líquida</th>
                                            <th className="py-2 font-medium text-right">Custo estimado</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {report.data.porProduto.map((item) => (
                                            <tr
                                                key={`${item.lojaId}-${item.produtoId}`}
                                                className="border-t"
                                                style={{ borderColor: themeColors.border }}
                                            >
                                                <td className="py-2 pr-4">{item.nome}</td>
                                                {showStore && <td className="py-2 pr-4">{item.loja}</td>}
                                                <td className="py-2 pr-4 text-right">{item.vendidas}</td>
                                                <td className={`py-2 pr-4 text-right ${item.perdas ? 'text-red-400' : ''}`}>{item.perdas}</td>
                                                <td className="py-2 pr-4 text-right">{item.estornadas}</td>
                                                <td className="py-2 pr-4 text-right font-semibold">{item.saidaLiquida}</td>
                                                <td className="py-2 text-right">{formatMoney(item.custoEstimado)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>

                                {report.data.totalProdutos > report.data.porProduto.length && (
                                    <p className="text-xs mt-3" style={{ color: themeColors.textSecondary }}>
                                        Mostrando os {report.data.porProduto.length} produtos com mais saída, de {report.data.totalProdutos}.
                                    </p>
                                )}
                            </div>
                        )}
                    </section>

                    {/* PERDAS */}
                    <section className="rounded-xl border p-5" style={panelStyle}>
                        <h3 className="font-semibold mb-4" style={{ color: themeColors.text }}>
                            Perdas e quebras registradas
                        </h3>

                        {report.data && report.data.perdas.length === 0 && (
                            <p className="text-sm" style={{ color: themeColors.textSecondary }}>
                                Nenhuma perda registrada no período.
                            </p>
                        )}

                        {report.data && report.data.perdas.length > 0 && (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm" style={{ color: themeColors.text }}>
                                    <thead>
                                        <tr className="text-left" style={{ color: themeColors.textSecondary }}>
                                            <th className={thClass}>Quando</th>
                                            {showStore && <th className={thClass}>Loja</th>}
                                            <th className={thClass}>Produto</th>
                                            <th className={`${thClass} text-right`}>Unidades</th>
                                            <th className={thClass}>Registrado por</th>
                                            <th className="py-2 font-medium">Observação</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {report.data.perdas.map((loss, index) => (
                                            <tr
                                                key={`${loss.produtoId}-${loss.dataHora}-${index}`}
                                                className="border-t"
                                                style={{ borderColor: themeColors.border }}
                                            >
                                                <td className="py-2 pr-4 whitespace-nowrap">{formatDateTime(loss.dataHora)}</td>
                                                {showStore && <td className="py-2 pr-4">{loss.loja}</td>}
                                                <td className="py-2 pr-4">{loss.nome}</td>
                                                <td className="py-2 pr-4 text-right text-red-400">{loss.unidades}</td>
                                                <td className="py-2 pr-4">{loss.operador ?? '—'}</td>
                                                <td className="py-2">{loss.observacao ?? '—'}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                </>
            )}
        </div>
    );
}
