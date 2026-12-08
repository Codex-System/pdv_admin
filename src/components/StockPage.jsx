import { useState } from 'react';
import { AlertTriangle, Boxes, DollarSign, Package, PackageX, Search, Tag } from 'lucide-react';

import { useDash } from '../hooks';
import { useTheme } from '../theme';
import { formatMoney } from '../labels';
import { ErrorBox } from './ErrorBox';
import { StoreSelect } from './StoreSelect';

export function StockPage({ user, stores }) {
    const { isDarkMode } = useTheme();

    const [storeId, setStoreId] = useState('');

    const [searchInput, setSearchInput] = useState('');

    const [search, setSearch] = useState('');

    const [onlyLow, setOnlyLow] = useState(false);

    const [lowLimit, setLowLimit] = useState(5);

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

    const position = useDash('/estoque/posicao', {
        lojaId: storeId || null,
        busca: search || null,
        apenasBaixo: onlyLow,
        estoqueBaixoAte: lowLimit,
    });

    const totals = position.data?.totais;

    const cards = totals
        ? [
            { label: 'Produtos', value: totals.produtos, icon: Package },
            { label: 'Unidades em estoque', value: totals.unidades, icon: Boxes },
            { label: 'Valor em estoque (custo)', value: formatMoney(totals.valorEmEstoque), icon: DollarSign },
            { label: 'Valor de venda', value: formatMoney(totals.valorDeVenda), icon: Tag },
            { label: 'Estoque baixo', value: totals.comEstoqueBaixo, icon: AlertTriangle },
            { label: 'Sem estoque', value: totals.semEstoque, icon: PackageX },
        ]
        : [];

    const showStore = user.role === 'ADMIN';

    return (
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="flex flex-wrap items-end gap-4">
                <h2 className="text-xl font-semibold mr-auto" style={{ color: themeColors.text }}>
                    Estoque
                </h2>

                {user.role === 'ADMIN' && (
                    <StoreSelect stores={stores} value={storeId} onChange={setStoreId} allowAll />
                )}

                <label className="flex flex-col gap-1 text-sm" style={{ color: themeColors.textSecondary }}>
                    Estoque baixo até
                    <input
                        type="number"
                        min="0"
                        step="1"
                        value={lowLimit}
                        onChange={(e) => e.target.value !== '' && setLowLimit(Math.max(0, Number(e.target.value)))}
                        className="w-28 border-2 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-600"
                        style={inputStyle}
                    />
                </label>

                <label className="flex items-center gap-2 text-sm pb-2" style={{ color: themeColors.text }}>
                    <input type="checkbox" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} />
                    Só estoque baixo
                </label>
            </div>

            {/* TOTAIS */}
            {position.error ? (
                <ErrorBox error={position.error} />
            ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
                    {(position.loading ? Array.from({ length: 6 }, () => ({})) : cards).map((card, index) => {
                        const Icon = card.icon ?? Package;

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
            )}

            {/* PRODUTOS */}
            <section className="rounded-xl border p-5" style={panelStyle}>
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        setSearch(searchInput.trim());
                    }}
                    className="flex gap-2 mb-4"
                >
                    <div className="relative flex-1">
                        <Search
                            className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4"
                            style={{ color: themeColors.textSecondary }}
                        />

                        <input
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                            placeholder="Buscar por nome ou código"
                            aria-label="Buscar por nome ou código"
                            className="w-full border-2 rounded-lg pl-9 pr-3 py-2 focus:outline-none focus:border-blue-600"
                            style={inputStyle}
                        />
                    </div>

                    <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded-lg">
                        Buscar
                    </button>
                </form>

                {position.data && position.data.itens.length === 0 && (
                    <p className="text-sm" style={{ color: themeColors.textSecondary }}>
                        Nenhum produto encontrado.
                    </p>
                )}

                {position.data && position.data.itens.length > 0 && (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm" style={{ color: themeColors.text }}>
                            <thead>
                                <tr className="text-left" style={{ color: themeColors.textSecondary }}>
                                    <th className="py-2 pr-4 font-medium">Produto</th>
                                    {showStore && <th className="py-2 pr-4 font-medium">Loja</th>}
                                    <th className="py-2 pr-4 font-medium text-right">Estoque</th>
                                    <th className="py-2 pr-4 font-medium text-right">Custo</th>
                                    <th className="py-2 pr-4 font-medium text-right">Venda</th>
                                    <th className="py-2 font-medium text-right">Valor em estoque</th>
                                </tr>
                            </thead>

                            <tbody>
                                {position.data.itens.map((item) => (
                                    <tr
                                        key={`${item.lojaId}-${item.produtoId}`}
                                        className="border-t"
                                        style={{ borderColor: themeColors.border }}
                                    >
                                        <td className="py-2 pr-4">
                                            <p>{item.nome}</p>
                                            <p className="text-xs" style={{ color: themeColors.textSecondary }}>
                                                {item.codigoBarras}
                                            </p>
                                        </td>

                                        {showStore && <td className="py-2 pr-4">{item.loja}</td>}

                                        <td className="py-2 pr-4 text-right">
                                            <span
                                                className={item.estoqueUnidades <= 0
                                                    ? 'text-red-400 font-semibold'
                                                    : item.estoqueBaixo ? 'text-yellow-400 font-semibold' : ''}
                                            >
                                                {item.estoqueUnidades} un.
                                            </span>

                                            {item.unidadesPorFardo > 0 && item.estoqueUnidades > 0 && (
                                                <p className="text-xs" style={{ color: themeColors.textSecondary }}>
                                                    {Math.floor(item.estoqueUnidades / item.unidadesPorFardo)} fardo(s) de {item.unidadesPorFardo}
                                                </p>
                                            )}
                                        </td>

                                        <td className="py-2 pr-4 text-right">{formatMoney(item.valorCompra)}</td>
                                        <td className="py-2 pr-4 text-right">{formatMoney(item.valorVenda)}</td>
                                        <td className="py-2 text-right">{formatMoney(item.valorEmEstoque)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>

                        {position.data.totalEncontrados > position.data.itens.length && (
                            <p className="text-xs mt-3" style={{ color: themeColors.textSecondary }}>
                                Mostrando {position.data.itens.length} de {position.data.totalEncontrados} produtos. Use a busca para encontrar os demais.
                            </p>
                        )}
                    </div>
                )}
            </section>
        </div>
    );
}
