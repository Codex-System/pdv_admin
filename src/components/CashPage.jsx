import { useEffect, useState } from 'react';
import { CheckCircle2, Circle, User } from 'lucide-react';

import { api, switchStore } from '../api';
import { useTheme } from '../theme';
import { ROLE_LABELS, formatMoney } from '../labels';
import { ErrorBox } from './ErrorBox';

// Usuários e caixas abertos da loja ativa. A chave muda quando a loja muda ou quando um caixa é liberado.
function useStoreCash(key) {
    const [state, setState] = useState({ key: null, data: null, error: null });

    useEffect(() => {
        let active = true;

        Promise.all([api('/usuarios?size=200'), api('/caixa/sessoes-abertas')])
            .then(([users, sessions]) => active && setState({
                key,
                data: { users: users?.content ?? [], sessions: sessions ?? [] },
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

export function CashPage({ user, stores }) {
    const { isDarkMode } = useTheme();

    const [storeId, setStoreId] = useState(user.lojaId);

    const [version, setVersion] = useState(0);

    const [amounts, setAmounts] = useState({});

    const [releasing, setReleasing] = useState(null);

    const [rowError, setRowError] = useState({ id: null, error: null });

    const [storeError, setStoreError] = useState(null);

    const [notice, setNotice] = useState('');

    const cash = useStoreCash(JSON.stringify([storeId, version]));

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

    const handleStoreChange = async (value) => {
        setStoreError(null);

        setNotice('');

        try {
            await switchStore(Number(value));

            setStoreId(Number(value));
        } catch (error) {
            setStoreError(error);
        }
    };

    const handleRelease = async (target) => {
        const amount = amounts[target.id];

        setNotice('');

        setRowError({ id: null, error: null });

        if (amount === undefined || amount === '' || Number(amount) < 0) {
            setRowError({ id: target.id, error: new Error('Informe o valor de abertura (pode ser zero).') });

            return;
        }

        setReleasing(target.id);

        try {
            await api('/caixa/abrir', {
                method: 'POST',
                body: { operadorId: target.id, valorAbertura: Number(amount) },
            });

            setNotice(`Caixa de ${target.username} liberado.`);

            setAmounts((prev) => ({ ...prev, [target.id]: '' }));

            setVersion((prev) => prev + 1);
        } catch (error) {
            setRowError({ id: target.id, error });
        } finally {
            setReleasing(null);
        }
    };

    const sessionsByUser = new Map((cash.data?.sessions ?? []).map((s) => [s.operadorId, s]));

    const rows = (cash.data?.users ?? [])
        .filter((target) => canRelease(user, target))
        .sort((a, b) => a.username.localeCompare(b.username, 'pt-BR'));

    return (
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h2 className="text-xl font-semibold" style={{ color: themeColors.text }}>
                        Caixas
                    </h2>

                    <p className="text-sm mt-1" style={{ color: themeColors.textSecondary }}>
                        Libere o caixa de quem vai vender hoje. O operador só vende depois de liberado.
                    </p>
                </div>

                {user.role === 'ADMIN' && (
                    <label className="flex flex-col gap-1 text-sm" style={{ color: themeColors.textSecondary }}>
                        Loja
                        <select
                            value={storeId ?? ''}
                            onChange={(e) => handleStoreChange(e.target.value)}
                            className="border-2 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-600"
                            style={inputStyle}
                        >
                            {stores.map((store) => (
                                <option key={store.id} value={store.id}>
                                    {store.nome}
                                </option>
                            ))}
                        </select>
                    </label>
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

            {cash.error && <ErrorBox error={cash.error} />}

            {cash.loading && (
                <p className="text-sm" style={{ color: themeColors.textSecondary }}>
                    Carregando...
                </p>
            )}

            {cash.data && rows.length === 0 && (
                <p className="text-sm" style={{ color: themeColors.textSecondary }}>
                    Nenhum operador ativo nesta loja.
                </p>
            )}

            <ul className="space-y-3">
                {rows.map((target) => {
                    const session = sessionsByUser.get(target.id);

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
                                            {ROLE_LABELS[target.role] ?? target.role}
                                        </p>
                                    </div>
                                </div>

                                {session ? (
                                    <div className="flex items-center gap-2 bg-green-600/20 border border-green-600/50 rounded-lg px-4 py-2">
                                        <Circle className="w-3 h-3 fill-green-400 text-green-400" />

                                        <span className="text-sm font-medium text-green-400">
                                            Caixa aberto desde {session.dataHoraAbertura?.slice(11, 16)} ·
                                            abertura {formatMoney(session.valorAbertura)}
                                        </span>
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            placeholder="Abertura (R$)"
                                            aria-label={`Valor de abertura de ${target.username}`}
                                            value={amounts[target.id] ?? ''}
                                            onChange={(e) => setAmounts((prev) => ({ ...prev, [target.id]: e.target.value }))}
                                            className="w-40 border-2 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-600"
                                            style={inputStyle}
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
