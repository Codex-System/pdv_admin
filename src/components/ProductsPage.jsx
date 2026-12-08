import { useRef, useState } from 'react';
import { CheckCircle2, Minus, PackagePlus, Plus, ScanBarcode, Trash2 } from 'lucide-react';

import { api } from '../api';
import { useTheme } from '../theme';
import { formatMoney, parseDecimal } from '../labels';
import { ErrorBox } from './ErrorBox';
import { NumberInput } from './NumberInput';
import { StoreSelect } from './StoreSelect';

const EMPTY_PRODUCT = {
    nome: '',
    codigoBarras: '',
    quantidade: '0',
    valorCompra: '',
    valorVenda: '',
    vendeFardo: false,
    codigoBarrasFardo: '',
    unidadesPorFardo: '',
    valorVendaFardo: '',
};

// Código só com dígitos que não existe vira cadastro; com letras ou espaços, é busca por nome
const ONLY_DIGITS = /^\d+$/;

export function ProductsPage({ user, stores, activeStoreId, onStoreChange }) {
    const { isDarkMode } = useTheme();

    const inputRef = useRef(null);

    // entrada | ajuste
    const [mode, setMode] = useState('entrada');

    const [term, setTerm] = useState('');

    const [reading, setReading] = useState(false);

    const [entryItems, setEntryItems] = useState([]);

    const [note, setNote] = useState('');

    const [nameResults, setNameResults] = useState([]);

    const [adjust, setAdjust] = useState(null);

    const [newProduct, setNewProduct] = useState(null);

    const [saving, setSaving] = useState(false);

    const [error, setError] = useState(null);

    const [notice, setNotice] = useState('');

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

    const inputClass = 'border-2 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-600';

    const focusReader = () => inputRef.current?.focus();

    const clearMessages = () => {
        setError(null);
        setNotice('');
    };

    const changeMode = (next) => {
        setMode(next);
        setAdjust(null);
        setNameResults([]);
        clearMessages();
        focusReader();
    };

    const handleStoreChange = async (value) => {
        clearMessages();

        try {
            await onStoreChange(Number(value));

            // Produtos e estoque são da loja: o que estava em andamento era da loja anterior
            setEntryItems([]);
            setAdjust(null);
            setNameResults([]);
            setNewProduct(null);
        } catch (err) {
            setError(err);
        }
    };

    // Produto lido (pelo código ou escolhido na busca por nome)
    const applyProduct = (product, codeRead) => {
        setNameResults([]);

        if (mode === 'ajuste') {
            setAdjust({ product, counted: '', reason: '' });
            return;
        }

        const isBundle = Boolean(product.codigoBarrasFardo) && codeRead === product.codigoBarrasFardo;

        setEntryItems((prev) => {
            const existing = prev.find((item) => item.code === codeRead);

            if (existing) {
                return prev.map((item) => item.code === codeRead
                    ? { ...item, quantity: String(Number(item.quantity || 0) + 1) }
                    : item);
            }

            return [...prev, {
                code: codeRead,
                name: product.nome,
                isBundle,
                unitsPerBundle: product.unidadesPorFardo,
                stock: product.quantidade,
                quantity: '1',
            }];
        });
    };

    const handleRead = async (e) => {
        e.preventDefault();

        const value = term.trim();

        if (!value || reading) return;

        clearMessages();

        setReading(true);

        try {
            if (!/\s/.test(value)) {
                try {
                    const product = await api(`/produtos/codigo-barras/${encodeURIComponent(value)}`);

                    applyProduct(product, value);
                    setTerm('');
                    return;
                } catch (err) {
                    if (err.status !== 404) throw err;
                }

                if (ONLY_DIGITS.test(value)) {
                    setNewProduct({ ...EMPTY_PRODUCT, codigoBarras: value });
                    setTerm('');
                    return;
                }
            }

            const found = await api(`/produtos/buscar?nome=${encodeURIComponent(value)}`);

            if (!found?.length) {
                setError(new Error(`Nenhum produto encontrado para "${value}". Para cadastrar, bipe ou digite o código de barras.`));
                return;
            }

            if (found.length === 1) {
                applyProduct(found[0], found[0].codigoBarras);
                setTerm('');
                return;
            }

            setNameResults(found);
        } catch (err) {
            setError(err);
        } finally {
            setReading(false);
            focusReader();
        }
    };

    const changeQuantity = (code, value) => {
        setEntryItems((prev) => prev.map((item) => item.code === code ? { ...item, quantity: value } : item));
    };

    const stepQuantity = (code, delta) => {
        setEntryItems((prev) => prev
            .map((item) => item.code === code
                ? { ...item, quantity: String(Math.max(0, Number(item.quantity || 0) + delta)) }
                : item)
            .filter((item) => Number(item.quantity) > 0));
    };

    const removeItem = (code) => {
        setEntryItems((prev) => prev.filter((item) => item.code !== code));
    };

    const registerEntry = async () => {
        clearMessages();

        const invalid = entryItems.find((item) => !Number.isInteger(Number(item.quantity)) || Number(item.quantity) <= 0);

        if (invalid) {
            setError(new Error(`Informe uma quantidade inteira maior que zero para ${invalid.name}.`));
            return;
        }

        setSaving(true);

        try {
            const result = await api('/estoque/entradas', {
                method: 'POST',
                body: {
                    itens: entryItems.map((item) => ({ codigo: item.code, quantidade: Number(item.quantity) })),
                    observacao: note.trim() || null,
                },
            });

            setNotice(`Entrada registrada: ${result.totalUnidades} unidade(s) em ${result.itens.length} produto(s).`);
            setEntryItems([]);
            setNote('');
        } catch (err) {
            setError(err);
        } finally {
            setSaving(false);
            focusReader();
        }
    };

    const saveAdjust = async () => {
        clearMessages();

        const counted = parseDecimal(adjust.counted);

        if (adjust.counted === '' || !Number.isInteger(counted) || counted < 0) {
            setError(new Error('Informe a quantidade contada (número inteiro, pode ser zero).'));
            return;
        }

        if (!adjust.reason.trim()) {
            setError(new Error('Informe o motivo do ajuste (ex.: quebra, vencimento, contagem de inventário).'));
            return;
        }

        setSaving(true);

        try {
            const result = await api('/estoque/ajustes', {
                method: 'POST',
                body: { produtoId: adjust.product.id, quantidadeContada: counted, motivo: adjust.reason.trim() },
            });

            setNotice(`Estoque de ${result.nome} ajustado de ${result.quantidadeAnterior} para ${result.quantidadeContada}.`);
            setAdjust(null);
        } catch (err) {
            setError(err);
        } finally {
            setSaving(false);
            focusReader();
        }
    };

    const saveNewProduct = async (e) => {
        e.preventDefault();

        clearMessages();

        const p = newProduct;

        const money = (value) => parseDecimal(value);

        if (!p.nome.trim() || !p.codigoBarras.trim() || Number.isNaN(money(p.valorCompra)) || Number.isNaN(money(p.valorVenda))) {
            setError(new Error('Preencha nome, código de barras, valor de compra e valor de venda.'));
            return;
        }

        if (p.vendeFardo && (!p.codigoBarrasFardo.trim() || !(parseDecimal(p.unidadesPorFardo) > 0)
            || Number.isNaN(money(p.valorVendaFardo)))) {
            setError(new Error('Para vender em fardo, preencha o código, as unidades e o valor do fardo.'));
            return;
        }

        setSaving(true);

        try {
            const created = await api('/produtos', {
                method: 'POST',
                body: {
                    nome: p.nome.trim(),
                    codigoBarras: p.codigoBarras.trim(),
                    quantidade: parseDecimal(p.quantidade) || 0,
                    valorCompra: money(p.valorCompra),
                    valorVenda: money(p.valorVenda),
                    codigoBarrasFardo: p.vendeFardo ? p.codigoBarrasFardo.trim() : null,
                    unidadesPorFardo: p.vendeFardo ? parseDecimal(p.unidadesPorFardo) : null,
                    valorVendaFardo: p.vendeFardo ? money(p.valorVendaFardo) : null,
                },
            });

            setNotice(`Produto ${created.nome} cadastrado com ${created.quantidade} unidade(s) em estoque.`);
            setNewProduct(null);
        } catch (err) {
            setError(err);
        } finally {
            setSaving(false);
            focusReader();
        }
    };

    const setProductField = (key, value) => setNewProduct((prev) => ({ ...prev, [key]: value }));

    const field = (key, label, props = {}) => (
        <label className="flex flex-col gap-1 text-sm" style={{ color: themeColors.textSecondary }}>
            {label}
            <input
                value={newProduct[key]}
                onChange={(e) => setProductField(key, e.target.value)}
                className={inputClass}
                style={inputStyle}
                {...props}
            />
        </label>
    );

    // Valores em reais (2 casas, passo de R$ 1) ou quantidades inteiras
    const numberField = (key, label, { money = false, min = 0 } = {}) => (
        <label className="flex flex-col gap-1 text-sm" style={{ color: themeColors.textSecondary }}>
            {label}
            <NumberInput
                label={label}
                value={newProduct[key]}
                onChange={(value) => setProductField(key, value)}
                decimals={money ? 2 : 0}
                prefix={money ? 'R$' : undefined}
                min={min}
            />
        </label>
    );

    const modeButton = (id, label) => (
        <button
            onClick={() => changeMode(id)}
            className={`px-3 py-1.5 rounded-lg text-sm border-2 transition-all ${mode === id
                ? 'bg-blue-600 border-blue-600 text-white'
                : 'hover:border-blue-600'
                }`}
            style={mode === id ? undefined : inputStyle}
        >
            {label}
        </button>
    );

    const totalUnits = entryItems.reduce(
        (sum, item) => sum + Number(item.quantity || 0) * (item.isBundle ? item.unitsPerBundle ?? 1 : 1),
        0
    );

    return (
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h2 className="text-xl font-semibold" style={{ color: themeColors.text }}>
                        Produtos
                    </h2>

                    <p className="text-sm mt-1" style={{ color: themeColors.textSecondary }}>
                        Bipe o código com o leitor ou digite e tecle Enter. Código novo abre o cadastro.
                    </p>
                </div>

                <div className="flex flex-wrap items-end gap-4">
                    {user.role === 'ADMIN' && (
                        <StoreSelect stores={stores} value={activeStoreId} onChange={handleStoreChange} />
                    )}

                    <div className="flex gap-2">
                        {modeButton('entrada', 'Entrada de mercadoria')}
                        {modeButton('ajuste', 'Ajuste de inventário')}
                    </div>
                </div>
            </div>

            {/* LEITURA */}
            <form onSubmit={handleRead} className="flex gap-2">
                <div className="relative flex-1">
                    <ScanBarcode
                        className="absolute left-4 top-1/2 -translate-y-1/2 w-6 h-6"
                        style={{ color: themeColors.textSecondary }}
                    />

                    <input
                        ref={inputRef}
                        value={term}
                        onChange={(e) => setTerm(e.target.value)}
                        placeholder="Código de barras ou nome do produto"
                        aria-label="Código de barras ou nome do produto"
                        className="w-full border-2 rounded-xl pl-14 pr-4 py-3 text-lg focus:outline-none focus:border-blue-600"
                        style={inputStyle}
                        autoFocus
                    />
                </div>

                <button
                    type="submit"
                    disabled={reading}
                    className="bg-blue-600 hover:bg-blue-700 text-white px-6 rounded-xl font-semibold disabled:opacity-60"
                >
                    {reading ? 'Buscando...' : 'Buscar'}
                </button>

                <button
                    type="button"
                    onClick={() => {
                        clearMessages();
                        setNewProduct({ ...EMPTY_PRODUCT });
                    }}
                    className="flex items-center gap-2 border-2 px-4 rounded-xl hover:border-blue-600"
                    style={inputStyle}
                >
                    <PackagePlus className="w-5 h-5" />
                    Novo produto
                </button>
            </form>

            {error && <ErrorBox error={error} />}

            {notice && (
                <div
                    role="status"
                    className="flex items-center gap-2 rounded-lg border px-4 py-3 text-sm border-green-600/50 bg-green-600/10 text-green-400"
                >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />

                    <span>{notice}</span>
                </div>
            )}

            {/* RESULTADOS DA BUSCA POR NOME */}
            {nameResults.length > 0 && (
                <section className="rounded-xl border p-5" style={panelStyle}>
                    <h3 className="font-semibold mb-3" style={{ color: themeColors.text }}>
                        Escolha o produto
                    </h3>

                    <ul className="space-y-2">
                        {nameResults.map((product) => (
                            <li key={product.id}>
                                <button
                                    onClick={() => {
                                        applyProduct(product, product.codigoBarras);
                                        setTerm('');
                                        focusReader();
                                    }}
                                    className="w-full flex justify-between rounded-lg border px-4 py-2 text-left hover:border-blue-600"
                                    style={inputStyle}
                                >
                                    <span>{product.nome}</span>
                                    <span style={{ color: themeColors.textSecondary }}>
                                        {product.codigoBarras} · estoque {product.quantidade}
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            {/* CADASTRO */}
            {newProduct && (
                <section className="rounded-xl border p-5" style={panelStyle}>
                    <h3 className="font-semibold mb-4" style={{ color: themeColors.text }}>
                        Novo produto
                    </h3>

                    <form onSubmit={saveNewProduct} className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {field('nome', 'Nome', { autoFocus: true, maxLength: 150 })}
                            {field('codigoBarras', 'Código de barras', { maxLength: 50 })}
                            {numberField('valorCompra', 'Valor de compra', { money: true })}
                            {numberField('valorVenda', 'Valor de venda', { money: true })}
                            {numberField('quantidade', 'Estoque inicial (unidades)')}
                        </div>

                        <label className="flex items-center gap-2 text-sm" style={{ color: themeColors.text }}>
                            <input
                                type="checkbox"
                                checked={newProduct.vendeFardo}
                                onChange={(e) => setNewProduct((prev) => ({ ...prev, vendeFardo: e.target.checked }))}
                            />
                            Também vende em fardo
                        </label>

                        {newProduct.vendeFardo && (
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                {field('codigoBarrasFardo', 'Código do fardo', { maxLength: 50 })}
                                {numberField('unidadesPorFardo', 'Unidades por fardo', { min: 1 })}
                                {numberField('valorVendaFardo', 'Valor do fardo', { money: true })}
                            </div>
                        )}

                        <div className="flex gap-2">
                            <button
                                type="submit"
                                disabled={saving}
                                className="px-4 py-2 bg-green-600 text-white rounded-lg disabled:opacity-60"
                            >
                                {saving ? 'Salvando...' : 'Cadastrar produto'}
                            </button>

                            <button
                                type="button"
                                onClick={() => {
                                    setNewProduct(null);
                                    focusReader();
                                }}
                                className="px-4 py-2 border-2 rounded-lg"
                                style={inputStyle}
                            >
                                Cancelar
                            </button>
                        </div>
                    </form>
                </section>
            )}

            {/* AJUSTE */}
            {mode === 'ajuste' && adjust && (
                <section className="rounded-xl border p-5" style={panelStyle}>
                    <h3 className="font-semibold" style={{ color: themeColors.text }}>
                        {adjust.product.nome}
                    </h3>

                    <p className="text-sm mt-1 mb-4" style={{ color: themeColors.textSecondary }}>
                        Estoque no sistema: {adjust.product.quantidade} unidade(s) · venda {formatMoney(adjust.product.valorVenda)}
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <label className="flex flex-col gap-1 text-sm" style={{ color: themeColors.textSecondary }}>
                            Quantidade contada
                            <NumberInput
                                label="Quantidade contada"
                                value={adjust.counted}
                                onChange={(value) => setAdjust((prev) => ({ ...prev, counted: value }))}
                            />
                        </label>

                        <label className="md:col-span-2 flex flex-col gap-1 text-sm" style={{ color: themeColors.textSecondary }}>
                            Motivo
                            <input
                                value={adjust.reason}
                                maxLength={200}
                                placeholder="Ex.: garrafa quebrada, produto vencido, contagem de inventário"
                                onChange={(e) => setAdjust((prev) => ({ ...prev, reason: e.target.value }))}
                                className={inputClass}
                                style={inputStyle}
                            />
                        </label>
                    </div>

                    <button
                        onClick={saveAdjust}
                        disabled={saving}
                        className="mt-4 px-4 py-2 bg-green-600 text-white rounded-lg disabled:opacity-60"
                    >
                        {saving ? 'Salvando...' : 'Salvar ajuste'}
                    </button>
                </section>
            )}

            {/* ENTRADA */}
            {mode === 'entrada' && (
                <section className="rounded-xl border p-5" style={panelStyle}>
                    <h3 className="font-semibold mb-4" style={{ color: themeColors.text }}>
                        Entrada de mercadoria
                    </h3>

                    {entryItems.length === 0 ? (
                        <p className="text-sm" style={{ color: themeColors.textSecondary }}>
                            Bipe os produtos que chegaram. Cada leitura soma uma unidade (ou um fardo, se for o código do fardo).
                        </p>
                    ) : (
                        <>
                            <ul className="space-y-2">
                                {entryItems.map((item) => (
                                    <li
                                        key={item.code}
                                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-2"
                                        style={inputStyle}
                                    >
                                        <div>
                                            <p className="font-medium">{item.name}</p>

                                            <p className="text-xs" style={{ color: themeColors.textSecondary }}>
                                                {item.isBundle ? `Fardo com ${item.unitsPerBundle} un.` : 'Unidade'} · {item.code} · estoque atual {item.stock}
                                            </p>
                                        </div>

                                        <div className="flex items-center gap-2">
                                            <button
                                                onClick={() => stepQuantity(item.code, -1)}
                                                className="p-1 rounded hover:text-blue-400"
                                                aria-label={`Diminuir ${item.name}`}
                                            >
                                                <Minus className="w-4 h-4" />
                                            </button>

                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                value={item.quantity}
                                                aria-label={`Quantidade de ${item.name}`}
                                                onChange={(e) => /^\d*$/.test(e.target.value) && changeQuantity(item.code, e.target.value)}
                                                className="w-20 border-2 rounded-lg px-2 py-1 text-center"
                                                style={inputStyle}
                                            />

                                            <button
                                                onClick={() => stepQuantity(item.code, 1)}
                                                className="p-1 rounded hover:text-blue-400"
                                                aria-label={`Aumentar ${item.name}`}
                                            >
                                                <Plus className="w-4 h-4" />
                                            </button>

                                            <button
                                                onClick={() => removeItem(item.code)}
                                                className="p-1 rounded text-red-400 hover:text-red-300"
                                                aria-label={`Remover ${item.name}`}
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </li>
                                ))}
                            </ul>

                            <div className="flex flex-wrap items-end gap-4 mt-4">
                                <label className="flex-1 flex flex-col gap-1 text-sm" style={{ color: themeColors.textSecondary }}>
                                    Observação (opcional)
                                    <input
                                        value={note}
                                        maxLength={150}
                                        placeholder="Ex.: nota fiscal 1234"
                                        onChange={(e) => setNote(e.target.value)}
                                        className={inputClass}
                                        style={inputStyle}
                                    />
                                </label>

                                <button
                                    onClick={registerEntry}
                                    disabled={saving}
                                    className="px-4 py-2 bg-green-600 text-white rounded-lg disabled:opacity-60"
                                >
                                    {saving ? 'Registrando...' : `Registrar entrada (${totalUnits} un.)`}
                                </button>
                            </div>
                        </>
                    )}
                </section>
            )}
        </div>
    );
}
