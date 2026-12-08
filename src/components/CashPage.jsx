import { useEffect, useState } from 'react';
import { ArrowUpFromLine, Check, CheckCircle2, Circle, User, X } from 'lucide-react';

import { api } from '../api';
import { useTheme } from '../theme';
import { ROLE_LABELS, formatDateTime, formatMoney, parseDecimal } from '../labels';
import { ErrorBox } from './ErrorBox';
import { NumberInput } from './NumberInput';
import { StoreSelect } from './StoreSelect';

// Usuários, caixas abertos e sangrias pendentes da loja ativa.
// A chave muda quando a loja muda ou quando algo é registrado (liberação, decisão, fechamento).
function useStoreCash(key) {
    const [state, setState] = useState({ key: null, data: null, error: null });

    useEffect(() => {
        let active = true;

        Promise.all([api('/usuarios?size=200'), api('/caixa/sessoes-abertas'), api('/caixa/sangria/pendentes')])
            .then(([users, sessions, pending]) => active && setState({
                key,
                data: { users: users?.content ?? [], sessions: sessions ?? [], pending: pending ?? [] },
                error: null,
            }))
            .catch((error) => active && setState({ key, data: null, error }));

        return () => {
            active = false;
        };
    }, [key]);

    const loading = state.key !== key;

    return { loading, data: loading ? null : state.data, error: loading ? null : state.error };
}

// O administrador libera o caixa de gerentes e operadores; o gerente, o próprio e o dos operadores
function canRelease(user, target) {
    if (!target.ativo) return false;

    if (user.role === 'ADMIN') return target.role !== 'ADMIN';

    return target.role === 'OPERADOR' || target.id === user.id;
}

// Conferência devolvida pela API ao fechar um caixa
function ClosingResult({ session, themeColors, onDismiss }) {
    const c = session.conferencia ?? {};

    const difference = Number(c.diferencaDinheiro ?? 0);

    const item = (label, value, className = '') => (
        <div className="flex justify-between gap-4">
            <span style={{ color: themeColors.textSecondary }}>{label}</span>
            <span className={`font-mono ${className}`}>{value}</span>
        </div>
    );

    return (
        <section
            className="rounded-xl border p-5"
            style={{ backgroundColor: themeColors.surface, borderColor: themeColors.border, color: themeColors.text }}
        >
            <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold">Caixa de {session.operadorNome} fechado</h3>

                <button
                    onClick={onDismiss}
                    className="p-1 rounded hover:text-blue-400"
                    style={{ color: themeColors.textSecondary }}
                    aria-label="Fechar conferência"
                >
                    <X className="w-5 h-5" />
                </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-1 text-sm">
                {item('Abertura', formatMoney(session.valorAbertura))}
                {item('Crédito', formatMoney(c.totalVendasCartaoCredito))}
                {item('Vendas em dinheiro', formatMoney(c.totalVendasDinheiro))}
                {item('Débito', formatMoney(c.totalVendasCartaoDebito))}
                {item('Sangrias', `- ${formatMoney(c.totalSangrias)}`)}
                {item('Pix', formatMoney(c.totalVendasPix))}
                {item('Suprimentos', formatMoney(c.totalSuprimentos))}
                <span />
                {item('Esperado na gaveta', formatMoney(c.valorEsperadoDinheiro), 'font-semibold')}
                <span />
                {item('Contado', formatMoney(session.valorFechamentoInformado), 'font-semibold')}
                <span />
                {item('Diferença', formatMoney(difference), `font-semibold ${difference === 0 ? 'text-green-400' : 'text-red-400'}`)}
            </div>

            {c.observacao && (
                <p className="text-sm mt-3" style={{ color: themeColors.textSecondary }}>
                    Observação: {c.observacao}
                </p>
            )}
        </section>
    );
}

export function CashPage({ user, stores, activeStoreId, onStoreChange }) {
    const { isDarkMode } = useTheme();

    const [version, setVersion] = useState(0);

    const [amounts, setAmounts] = useState({});

    const [releasing, setReleasing] = useState(null);

    const [rowError, setRowError] = useState({ id: null, error: null });

    const [storeError, setStoreError] = useState(null);

    const [notice, setNotice] = useState('');

    // Ação aberta numa linha de caixa aberto: { id, action: 'suprimento' | 'fechar' }
    const [expanded, setExpanded] = useState(null);

    const [actionForm, setActionForm] = useState({ amount: '', text: '' });

    const [saving, setSaving] = useState(false);

    const [deciding, setDeciding] = useState(null);

    const [pendingError, setPendingError] = useState(null);

    const [closed, setClosed] = useState(null);

    const cash = useStoreCash(JSON.stringify([activeStoreId, version]));

    const themeColors = {
        surface: isDarkMode ? '#0F172A' : '#ffffff',
        card: isDarkMode ? '#1E293B' : '#f8fafc',
        border: isDarkMode ? '#1f2937' : '#e2e8f0',
        text: isDarkMode ? '#f3f4f6' : '#0f172a',
        textSecondary: isDarkMode ? '#9ca3af' : '#64748b',
    };

    const inputStyle = {
        backgroundColor: themeColors.card,
        borderColor: themeColors.border,
        color: themeColors.text,
    };

    const clearMessages = () => {
        setNotice('');
        setRowError({ id: null, error: null });
        setPendingError(null);
    };

    const reload = () => setVersion((prev) => prev + 1);

    const handleStoreChange = async (value) => {
        setStoreError(null);

        clearMessages();

        setExpanded(null);

        setClosed(null);

        try {
            await onStoreChange(Number(value));
        } catch (error) {
            setStoreError(error);
        }
    };

    const handleRelease = async (target) => {
        const amount = parseDecimal(amounts[target.id]);

        clearMessages();

        if (Number.isNaN(amount) || amount < 0) {
            setRowError({ id: target.id, error: new Error('Informe o valor de abertura (pode ser zero).') });

            return;
        }

        setReleasing(target.id);

        try {
            await api('/caixa/abrir', {
                method: 'POST',
                body: { operadorId: target.id, valorAbertura: amount },
            });

            setNotice(`Caixa de ${target.username} liberado.`);

            setAmounts((prev) => ({ ...prev, [target.id]: '' }));

            reload();
        } catch (error) {
            setRowError({ id: target.id, error });
        } finally {
            setReleasing(null);
        }
    };

    const handleDecision = async (withdrawal, approve) => {
        clearMessages();

        setDeciding(withdrawal.id);

        try {
            await api(`/caixa/sangria/${withdrawal.id}/decisao`, { method: 'PATCH', body: { aprovar: approve } });

            setNotice(`Sangria de ${formatMoney(withdrawal.valor)} de ${withdrawal.solicitadoPor} ${approve ? 'aprovada' : 'rejeitada'}.`);

            reload();
        } catch (error) {
            setPendingError(error);
        } finally {
            setDeciding(null);
        }
    };

    const toggleAction = (targetId, action) => {
        clearMessages();

        setActionForm({ amount: '', text: '' });

        setExpanded((prev) => (prev?.id === targetId && prev.action === action ? null : { id: targetId, action }));
    };

    const submitAction = async (target, session) => {
        clearMessages();

        const amount = parseDecimal(actionForm.amount);

        const isSupply = expanded.action === 'suprimento';

        if (Number.isNaN(amount) || (isSupply ? amount <= 0 : amount < 0)) {
            setRowError({
                id: target.id,
                error: new Error(isSupply ? 'Informe um valor maior que zero.' : 'Informe o dinheiro contado na gaveta (pode ser zero).'),
            });
            return;
        }

        if (isSupply && !actionForm.text.trim()) {
            setRowError({ id: target.id, error: new Error('Informe o motivo do suprimento.') });
            return;
        }

        setSaving(true);

        try {
            if (isSupply) {
                await api(`/caixa/sessao/${session.id}/suprimento`, {
                    method: 'POST',
                    body: { valor: amount, observacao: actionForm.text.trim() },
                });

                setNotice(`Suprimento de ${formatMoney(amount)} registrado no caixa de ${target.username}.`);
            } else {
                const result = await api(`/caixa/sessao/${session.id}/fechar`, {
                    method: 'POST',
                    body: { valorFechamentoInformado: amount, observacao: actionForm.text.trim() || null },
                });

                setClosed({ ...result, operadorNome: result.operadorNome ?? target.username });
            }

            setExpanded(null);

            reload();
        } catch (error) {
            setRowError({ id: target.id, error });
        } finally {
            setSaving(false);
        }
    };

    const sessions = cash.data?.sessions ?? [];

    const sessionsByUser = new Map(sessions.map((s) => [s.operadorId, s]));

    const sessionsById = new Map(sessions.map((s) => [s.id, s]));

    const users = cash.data?.users ?? [];

    // Quem pode ter o caixa liberado e todo caixa aberto da loja (inclusive de quem não está na lista)
    const knownIds = new Set(users.map((u) => u.id));

    const rows = [
        ...users.filter((target) => canRelease(user, target) || sessionsByUser.has(target.id)),
        ...sessions
            .filter((s) => !knownIds.has(s.operadorId))
            .map((s) => ({ id: s.operadorId, username: s.operadorNome, role: null, ativo: true })),
    ].sort((a, b) => a.username.localeCompare(b.username, 'pt-BR'));

    const pending = cash.data?.pending ?? [];

    const actionButton = (target, action, label) => {
        const active = expanded?.id === target.id && expanded.action === action;

        return (
            <button
                onClick={() => toggleAction(target.id, action)}
                className={`px-3 py-2 rounded-lg text-sm border-2 transition-all ${active
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : 'hover:border-blue-600'
                    }`}
                style={active ? undefined : inputStyle}
            >
                {label}
            </button>
        );
    };

    return (
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h2 className="text-xl font-semibold" style={{ color: themeColors.text }}>
                        Caixas
                    </h2>

                    <p className="text-sm mt-1" style={{ color: themeColors.textSecondary }}>
                        Libere o caixa de quem vai vender hoje, aprove sangrias e feche caixas. O operador só vende depois de liberado.
                    </p>
                </div>

                {user.role === 'ADMIN' && (
                    <StoreSelect stores={stores} value={activeStoreId} onChange={handleStoreChange} />
                )}
            </div>

            {storeError && <ErrorBox error={storeError} />}

            {notice && (
                <div
                    role="status"
                    className="flex items-center gap-2 rounded-lg border px-4 py-3 text-sm border-green-600/50 bg-green-600/10 text-green-400"
                >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />

                    <span>{notice}</span>
                </div>
            )}

            {closed && <ClosingResult session={closed} themeColors={themeColors} onDismiss={() => setClosed(null)} />}

            {cash.error && <ErrorBox error={cash.error} />}

            {cash.loading && (
                <p className="text-sm" style={{ color: themeColors.textSecondary }}>
                    Carregando...
                </p>
            )}

            {/* SANGRIAS PENDENTES */}
            {pending.length > 0 && (
                <section
                    className="rounded-xl border p-5"
                    style={{ backgroundColor: themeColors.surface, borderColor: themeColors.border, color: themeColors.text }}
                >
                    <div className="flex items-center gap-2 mb-1">
                        <ArrowUpFromLine className="w-5 h-5 text-yellow-400" />

                        <h3 className="font-semibold">Sangrias aguardando aprovação</h3>
                    </div>

                    <p className="text-sm mb-4" style={{ color: themeColors.textSecondary }}>
                        O caixa só fecha depois que todas as sangrias dele forem aprovadas ou rejeitadas.
                    </p>

                    {pendingError && (
                        <div className="mb-3">
                            <ErrorBox error={pendingError} />
                        </div>
                    )}

                    <ul className="space-y-2">
                        {pending.map((withdrawal) => (
                            <li
                                key={withdrawal.id}
                                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3"
                                style={inputStyle}
                            >
                                <div>
                                    <p className="font-medium">
                                        {formatMoney(withdrawal.valor)} · {withdrawal.observacao}
                                    </p>

                                    <p className="text-xs" style={{ color: themeColors.textSecondary }}>
                                        Pedido por {withdrawal.solicitadoPor}
                                        {sessionsById.get(withdrawal.sessaoCaixaId)
                                            ? ` no caixa de ${sessionsById.get(withdrawal.sessaoCaixaId).operadorNome}`
                                            : ''}
                                        {withdrawal.dataHoraSolicitacao ? ` · ${formatDateTime(withdrawal.dataHoraSolicitacao)}` : ''}
                                    </p>
                                </div>

                                <div className="flex gap-2">
                                    <button
                                        onClick={() => handleDecision(withdrawal, true)}
                                        disabled={deciding === withdrawal.id}
                                        className="flex items-center gap-1 px-3 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm disabled:opacity-60"
                                        aria-label={`Aprovar sangria de ${withdrawal.solicitadoPor}`}
                                    >
                                        <Check className="w-4 h-4" />
                                        Aprovar
                                    </button>

                                    <button
                                        onClick={() => handleDecision(withdrawal, false)}
                                        disabled={deciding === withdrawal.id}
                                        className="flex items-center gap-1 px-3 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm disabled:opacity-60"
                                        aria-label={`Rejeitar sangria de ${withdrawal.solicitadoPor}`}
                                    >
                                        <X className="w-4 h-4" />
                                        Rejeitar
                                    </button>
                                </div>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            {cash.data && rows.length === 0 && (
                <p className="text-sm" style={{ color: themeColors.textSecondary }}>
                    Nenhum operador ativo nesta loja.
                </p>
            )}

            <ul className="space-y-3">
                {rows.map((target) => {
                    const session = sessionsByUser.get(target.id);

                    const open = expanded?.id === target.id ? expanded.action : null;

                    return (
                        <li
                            key={target.id}
                            className="rounded-xl border p-4"
                            style={{ backgroundColor: themeColors.surface, borderColor: themeColors.border }}
                        >
                            <div className="flex flex-wrap items-center justify-between gap-4">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-full bg-blue-600/20 flex items-center justify-center">
                                        <User className="w-5 h-5 text-blue-400" />
                                    </div>

                                    <div>
                                        <p className="font-medium" style={{ color: themeColors.text }}>
                                            {target.username}
                                        </p>

                                        <p className="text-xs" style={{ color: themeColors.textSecondary }}>
                                            {ROLE_LABELS[target.role] ?? ''}
                                        </p>
                                    </div>
                                </div>

                                {session ? (
                                    <div className="flex flex-wrap items-center gap-2">
                                        <div className="flex items-center gap-2 bg-green-600/20 border border-green-600/50 rounded-lg px-4 py-2">
                                            <Circle className="w-3 h-3 fill-green-400 text-green-400" />

                                            <span className="text-sm font-medium text-green-400">
                                                Caixa aberto desde {session.dataHoraAbertura?.slice(11, 16)} ·
                                                abertura {formatMoney(session.valorAbertura)}
                                            </span>
                                        </div>

                                        {actionButton(target, 'suprimento', 'Suprimento')}
                                        {actionButton(target, 'fechar', 'Fechar caixa')}
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-2">
                                        <NumberInput
                                            label={`Valor de abertura de ${target.username}`}
                                            value={amounts[target.id] ?? ''}
                                            onChange={(value) => setAmounts((prev) => ({ ...prev, [target.id]: value }))}
                                            decimals={2}
                                            prefix="R$"
                                            placeholder="Abertura"
                                            className="w-44"
                                        />

                                        <button
                                            onClick={() => handleRelease(target)}
                                            disabled={releasing === target.id}
                                            className="px-4 py-2 bg-green-600 text-white rounded-lg disabled:opacity-60"
                                        >
                                            {releasing === target.id ? 'Liberando...' : 'Liberar caixa'}
                                        </button>
                                    </div>
                                )}
                            </div>

                            {/* SUPRIMENTO OU FECHAMENTO */}
                            {session && open && (
                                <div className="mt-4 flex flex-wrap items-end gap-3">
                                    <label className="flex flex-col gap-1 text-sm" style={{ color: themeColors.textSecondary }}>
                                        {open === 'suprimento' ? 'Valor do suprimento' : 'Dinheiro contado na gaveta'}
                                        <NumberInput
                                            label={open === 'suprimento'
                                                ? `Valor do suprimento de ${target.username}`
                                                : `Dinheiro contado no caixa de ${target.username}`}
                                            value={actionForm.amount}
                                            onChange={(value) => setActionForm((prev) => ({ ...prev, amount: value }))}
                                            decimals={2}
                                            prefix="R$"
                                            placeholder="0,00"
                                            step={10}
                                            className="w-44"
                                            autoFocus
                                        />
                                    </label>

                                    <label className="flex-1 min-w-60 flex flex-col gap-1 text-sm" style={{ color: themeColors.textSecondary }}>
                                        {open === 'suprimento' ? 'Motivo' : 'Observação (obrigatória se houver diferença)'}
                                        <input
                                            value={actionForm.text}
                                            maxLength={open === 'suprimento' ? 255 : 500}
                                            aria-label={open === 'suprimento'
                                                ? `Motivo do suprimento de ${target.username}`
                                                : `Observação do fechamento de ${target.username}`}
                                            onChange={(e) => setActionForm((prev) => ({ ...prev, text: e.target.value }))}
                                            className="border-2 rounded-lg px-3 py-2 focus:outline-none"
                                            style={inputStyle}
                                        />
                                    </label>

                                    <button
                                        onClick={() => submitAction(target, session)}
                                        disabled={saving}
                                        className={`px-4 py-2 text-white rounded-lg disabled:opacity-60 ${open === 'suprimento'
                                            ? 'bg-blue-600 hover:bg-blue-700'
                                            : 'bg-red-600 hover:bg-red-700'
                                            }`}
                                    >
                                        {saving ? 'Enviando...' : open === 'suprimento' ? 'Registrar suprimento' : 'Confirmar fechamento'}
                                    </button>
                                </div>
                            )}

                            {rowError.id === target.id && (
                                <div className="mt-3">
                                    <ErrorBox error={rowError.error} />
                                </div>
                            )}
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
