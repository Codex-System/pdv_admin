import { useEffect, useState } from 'react';
import { CheckCircle2, User, UserPlus } from 'lucide-react';

import { api } from '../api';
import { useTheme } from '../theme';
import { ROLE_LABELS } from '../labels';
import { ErrorBox } from './ErrorBox';
import { PlanUsage } from './PlanUsage';
import { StoreSelect } from './StoreSelect';

const EMPTY_USER = { username: '', email: '', password: '', role: 'OPERADOR' };

// Usuários da loja ativa. A chave muda quando a loja muda ou quando um usuário é criado, ativado ou desativado.
function useStoreUsers(key) {
    const [state, setState] = useState({ key: null, data: null, error: null });

    useEffect(() => {
        let active = true;

        api('/usuarios?size=200&sort=username')
            .then((page) => active && setState({ key, data: page?.content ?? [], error: null }))
            .catch((error) => active && setState({ key, data: null, error }));

        return () => {
            active = false;
        };
    }, [key]);

    const loading = state.key !== key;

    return { loading, data: loading ? null : state.data, error: loading ? null : state.error };
}

export function UsersPage({ stores, activeStoreId, onStoreChange }) {
    const { isDarkMode } = useTheme();

    const [version, setVersion] = useState(0);

    const [form, setForm] = useState(null);

    const [saving, setSaving] = useState(false);

    const [changing, setChanging] = useState(null);

    const [error, setError] = useState(null);

    const [notice, setNotice] = useState('');

    const users = useStoreUsers(JSON.stringify([activeStoreId, version]));

    const themeColors = {
        surface: isDarkMode ? '#0F172A' : '#ffffff',
        card: isDarkMode ? '#1E293B' : '#f8fafc',
        border: isDarkMode ? '#1f2937' : '#e2e8f0',
        text: isDarkMode ? '#f3f4f6' : '#0f172a',
        textSecondary: isDarkMode ? '#9ca3af' : '#64748b',
    };

    const panelStyle = { backgroundColor: themeColors.surface, borderColor: themeColors.border, color: themeColors.text };

    const inputStyle = { backgroundColor: themeColors.card, borderColor: themeColors.border, color: themeColors.text };

    const inputClass = 'border-2 rounded-lg px-3 py-2 focus:outline-none';

    const storeName = stores.find((store) => store.id === activeStoreId)?.nome ?? 'loja atual';

    const clearMessages = () => {
        setError(null);
        setNotice('');
    };

    const handleStoreChange = async (value) => {
        clearMessages();

        try {
            await onStoreChange(Number(value));
        } catch (err) {
            setError(err);
        }
    };

    const createUser = async (e) => {
        e.preventDefault();

        clearMessages();

        if (!form.username.trim() || !form.email.trim()) {
            setError(new Error('Preencha o nome e o email.'));
            return;
        }

        if (form.password.length < 8) {
            setError(new Error('A senha inicial precisa ter pelo menos 8 caracteres.'));
            return;
        }

        setSaving(true);

        try {
            const created = await api('/usuarios', {
                method: 'POST',
                body: {
                    username: form.username.trim(),
                    email: form.email.trim(),
                    password: form.password,
                    role: form.role,
                    lojaId: activeStoreId,
                },
            });

            setNotice(`${ROLE_LABELS[created.role]} ${created.username} criado em ${storeName}. Passe o email e a senha inicial para a pessoa entrar.`);
            setForm(null);
            setVersion((prev) => prev + 1);
        } catch (err) {
            setError(err);
        } finally {
            setSaving(false);
        }
    };

    const toggleActive = async (target) => {
        clearMessages();

        setChanging(target.id);

        try {
            await api(`/usuarios/${target.id}/${target.ativo ? 'desativar' : 'ativar'}`, { method: 'PATCH' });

            setNotice(`${target.username} ${target.ativo ? 'desativado. Não consegue mais entrar.' : 'ativado.'}`);
            setVersion((prev) => prev + 1);
        } catch (err) {
            setError(err);
        } finally {
            setChanging(null);
        }
    };

    const field = (key, label, props = {}) => (
        <label className="flex flex-col gap-1 text-sm" style={{ color: themeColors.textSecondary }}>
            {label}
            <input
                value={form[key]}
                onChange={(e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))}
                className={inputClass}
                style={inputStyle}
                {...props}
            />
        </label>
    );

    return (
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h2 className="text-xl font-semibold" style={{ color: themeColors.text }}>
                        Usuários
                    </h2>

                    <PlanUsage
                        limitKey="usuariosAtivos"
                        usageKey="usuariosAtivos"
                        singular="usuário ativo"
                        plural="usuários ativos"
                        version={version}
                    />
                </div>

                <div className="flex flex-wrap items-end gap-4">
                    <StoreSelect stores={stores} value={activeStoreId} onChange={handleStoreChange} />

                    <button
                        onClick={() => {
                            clearMessages();
                            setForm({ ...EMPTY_USER });
                        }}
                        className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg"
                    >
                        <UserPlus className="w-5 h-5" />
                        Novo usuário
                    </button>
                </div>
            </div>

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

            {/* NOVO USUÁRIO */}
            {form && (
                <section className="rounded-xl border p-5" style={panelStyle}>
                    <h3 className="font-semibold mb-1">Novo usuário em {storeName}</h3>

                    <p className="text-sm mb-4" style={{ color: themeColors.textSecondary }}>
                        O gerente vende, libera caixas e vê o painel da loja. O operador só vende, depois de ter o caixa liberado.
                    </p>

                    <form onSubmit={createUser} className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {field('username', 'Nome', { autoFocus: true, maxLength: 255 })}
                            {field('email', 'Email', { type: 'email', maxLength: 255 })}
                            {field('password', 'Senha inicial (mínimo 8 caracteres)', { type: 'password', maxLength: 72, autoComplete: 'new-password' })}

                            <label className="flex flex-col gap-1 text-sm" style={{ color: themeColors.textSecondary }}>
                                Papel
                                <select
                                    value={form.role}
                                    onChange={(e) => setForm((prev) => ({ ...prev, role: e.target.value }))}
                                    className={inputClass}
                                    style={inputStyle}
                                >
                                    <option value="OPERADOR">Operador</option>
                                    <option value="GERENTE">Gerente</option>
                                </select>
                            </label>
                        </div>

                        <div className="flex gap-2">
                            <button
                                type="submit"
                                disabled={saving}
                                className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg disabled:opacity-60"
                            >
                                {saving ? 'Criando...' : 'Criar usuário'}
                            </button>

                            <button
                                type="button"
                                onClick={() => setForm(null)}
                                className="px-4 py-2 border-2 rounded-lg"
                                style={inputStyle}
                            >
                                Cancelar
                            </button>
                        </div>
                    </form>
                </section>
            )}

            {users.error && <ErrorBox error={users.error} />}

            {users.loading && (
                <p className="text-sm" style={{ color: themeColors.textSecondary }}>
                    Carregando...
                </p>
            )}

            {users.data && users.data.length === 0 && (
                <p className="text-sm" style={{ color: themeColors.textSecondary }}>
                    Nenhum usuário nesta loja ainda.
                </p>
            )}

            <ul className="space-y-3">
                {(users.data ?? []).map((target) => (
                    <li
                        key={target.id}
                        className="rounded-xl border p-4 flex flex-wrap items-center justify-between gap-4"
                        style={panelStyle}
                    >
                        <div className="flex items-center gap-3">
                            <div className={`w-10 h-10 rounded-full flex items-center justify-center ${target.ativo ? 'bg-blue-600/20' : 'bg-gray-600/20'}`}>
                                <User className={`w-5 h-5 ${target.ativo ? 'text-blue-400' : 'text-gray-400'}`} />
                            </div>

                            <div>
                                <p className={`font-medium ${target.ativo ? '' : 'line-through opacity-60'}`}>
                                    {target.username}
                                </p>

                                <p className="text-xs" style={{ color: themeColors.textSecondary }}>
                                    {ROLE_LABELS[target.role] ?? target.role} · {target.email}
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-3">
                            <span
                                className={`text-xs font-medium rounded-full px-3 py-1 border ${target.ativo
                                    ? 'bg-green-600/20 border-green-600/50 text-green-400'
                                    : 'bg-gray-600/20 border-gray-600/50 text-gray-400'
                                    }`}
                            >
                                {target.ativo ? 'Ativo' : 'Desativado'}
                            </span>

                            <button
                                onClick={() => toggleActive(target)}
                                disabled={changing === target.id}
                                className={`px-3 py-2 rounded-lg text-sm border-2 transition-all disabled:opacity-60 ${target.ativo
                                    ? 'hover:border-red-600/50'
                                    : 'hover:border-green-600/50'
                                    }`}
                                style={inputStyle}
                                aria-label={`${target.ativo ? 'Desativar' : 'Ativar'} ${target.username}`}
                            >
                                {target.ativo ? 'Desativar' : 'Ativar'}
                            </button>
                        </div>
                    </li>
                ))}
            </ul>
        </div>
    );
}
