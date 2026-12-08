import { useState } from 'react';
import { CheckCircle2, Share2, Store } from 'lucide-react';

import { api } from '../api';
import { useTheme } from '../theme';
import { ErrorBox } from './ErrorBox';
import { PlanUsage } from './PlanUsage';

export function StoresPage({ stores, onStoresChanged }) {
    const { isDarkMode } = useTheme();

    const [version, setVersion] = useState(0);

    const [name, setName] = useState('');

    const [creating, setCreating] = useState(false);

    const [changing, setChanging] = useState(null);

    const [error, setError] = useState(null);

    const [notice, setNotice] = useState('');

    const themeColors = {
        surface: isDarkMode ? '#0F172A' : '#ffffff',
        card: isDarkMode ? '#1E293B' : '#f8fafc',
        border: isDarkMode ? '#1f2937' : '#e2e8f0',
        text: isDarkMode ? '#f3f4f6' : '#0f172a',
        textSecondary: isDarkMode ? '#9ca3af' : '#64748b',
    };

    const panelStyle = { backgroundColor: themeColors.surface, borderColor: themeColors.border, color: themeColors.text };

    const inputStyle = { backgroundColor: themeColors.card, borderColor: themeColors.border, color: themeColors.text };

    const clearMessages = () => {
        setError(null);
        setNotice('');
    };

    const createStore = async (e) => {
        e.preventDefault();

        clearMessages();

        if (!name.trim()) {
            setError(new Error('Informe o nome da loja.'));
            return;
        }

        setCreating(true);

        try {
            const created = await api('/lojas', { method: 'POST', body: { nome: name.trim() } });

            setNotice(`Loja ${created.nome} criada. Escolha-a no seletor de loja para cadastrar produtos e usuários nela.`);
            setName('');
            setVersion((prev) => prev + 1);
            await onStoresChanged();
        } catch (err) {
            setError(err);
        } finally {
            setCreating(false);
        }
    };

    const toggleSharing = async (store) => {
        clearMessages();

        setChanging(store.id);

        try {
            const updated = await api(`/lojas/${store.id}/compartilhamento`, {
                method: 'PATCH',
                body: { habilitado: !store.compartilhamentoHabilitado },
            });

            setNotice(`Compartilhamento ${updated.compartilhamentoHabilitado ? 'ligado' : 'desligado'} em ${updated.nome}.`);
            await onStoresChanged();
        } catch (err) {
            setError(err);
        } finally {
            setChanging(null);
        }
    };

    return (
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div>
                <h2 className="text-xl font-semibold" style={{ color: themeColors.text }}>
                    Lojas
                </h2>

                <PlanUsage limitKey="lojas" usageKey="lojas" singular="loja" plural="lojas" version={version} />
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

            {/* NOVA LOJA */}
            <form onSubmit={createStore} className="rounded-xl border p-5 flex flex-wrap items-end gap-3" style={panelStyle}>
                <label className="flex-1 min-w-60 flex flex-col gap-1 text-sm" style={{ color: themeColors.textSecondary }}>
                    Nome da nova loja
                    <input
                        value={name}
                        maxLength={255}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ex.: Loja Bairro"
                        className="border-2 rounded-lg px-3 py-2 focus:outline-none"
                        style={inputStyle}
                    />
                </label>

                <button
                    type="submit"
                    disabled={creating}
                    className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg disabled:opacity-60"
                >
                    {creating ? 'Criando...' : 'Criar loja'}
                </button>
            </form>

            {/* LOJAS */}
            <section className="rounded-xl border p-5" style={panelStyle}>
                <div className="flex items-center gap-2 mb-1">
                    <Share2 className="w-5 h-5 text-blue-400" />

                    <h3 className="font-semibold">Compartilhamento entre lojas</h3>
                </div>

                <p className="text-sm mb-4" style={{ color: themeColors.textSecondary }}>
                    Com o compartilhamento ligado nas duas lojas, o administrador consulta o estoque de uma na outra e copia cadastros de produtos, sem recadastrar. O estoque de cada loja continua separado.
                </p>

                <ul className="space-y-3">
                    {stores.map((store) => (
                        <li
                            key={store.id}
                            className="rounded-lg border px-4 py-3 flex flex-wrap items-center justify-between gap-4"
                            style={inputStyle}
                        >
                            <div className="flex items-center gap-3">
                                <Store className="w-5 h-5 text-blue-400" />

                                <span className="font-medium">{store.nome}</span>
                            </div>

                            <label className="flex items-center gap-2 text-sm cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={Boolean(store.compartilhamentoHabilitado)}
                                    disabled={changing === store.id}
                                    onChange={() => toggleSharing(store)}
                                    aria-label={`Compartilhamento de ${store.nome}`}
                                />
                                {store.compartilhamentoHabilitado ? 'Compartilhamento ligado' : 'Compartilhamento desligado'}
                            </label>
                        </li>
                    ))}
                </ul>
            </section>
        </div>
    );
}
