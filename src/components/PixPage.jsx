import { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, QrCode, RefreshCw, Star, Store } from 'lucide-react';

import { ApiError, api } from '../api';
import { navigateTo } from '../navigation';
import { useTheme } from '../theme';
import { ErrorBox } from './ErrorBox';

const STATUS = {
    PENDENTE: {
        label: 'Cadastro pendente',
        className: 'bg-yellow-600/20 border-yellow-600/50 text-yellow-400',
        hint: 'Falta concluir o cadastro na Stripe: dados da empresa, do responsável e a conta bancária que recebe.',
    },
    EM_ANALISE: {
        label: 'Em análise pela Stripe',
        className: 'bg-blue-600/20 border-blue-600/50 text-blue-400',
        hint: 'A Stripe está conferindo os dados. Quando terminar, a situação muda sozinha; você também pode clicar em Atualizar situação.',
    },
    ATIVO: {
        label: 'Recebendo Pix',
        className: 'bg-green-600/20 border-green-600/50 text-green-400',
        hint: 'Pronto: as lojas deste recebedor já geram Pix no PDV.',
    },
    INDISPONIVEL: {
        label: 'Indisponível',
        className: 'bg-red-600/20 border-red-600/50 text-red-400',
        hint: 'A Stripe não liberou o Pix para este cadastro. Abra a Stripe para ver o que falta.',
    },
};

const RETURN_NOTICE = {
    ATIVO: 'Cadastro concluído: o Pix já está liberado.',
    EM_ANALISE: 'Cadastro enviado. A Stripe está analisando os dados.',
    PENDENTE: 'O cadastro na Stripe ainda não foi concluído. Continue de onde parou quando quiser.',
    INDISPONIVEL: 'A Stripe não liberou o Pix para este cadastro. Abra a Stripe para ver o que falta.',
};

// Recebimento Pix da conta (só administrador): cadastro na Stripe, situação e quem recebe em cada loja.
// "pixReturn" vem da volta da página da Stripe (?pix=retorno|renovar&recebedor=ID) e é tratado uma vez só.
export function PixPage({ plan, stores, pixReturn, onPixReturnHandled = () => {} }) {
    const { isDarkMode } = useTheme();

    const [receivers, setReceivers] = useState(null);

    // Muda a cada alteração para recarregar a lista
    const [version, setVersion] = useState(0);

    const [form, setForm] = useState({ nome: '', email: '' });

    const [busy, setBusy] = useState(pixReturn ? 'return' : null);

    const [error, setError] = useState(null);

    const [notice, setNotice] = useState('');

    const pixIncluded = Boolean(plan?.limites?.pixIntegrado);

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

    const reload = () => setVersion((prev) => prev + 1);

    useEffect(() => {
        let active = true;

        api('/pagamentos/recebedores')
            .then((data) => active && setReceivers(data))
            .catch((err) => {
                if (!active) return;
                setReceivers([]);
                setError(err);
            });

        return () => {
            active = false;
        };
    }, [version]);

    useEffect(() => {
        if (!pixReturn) return;

        const path = `/pagamentos/recebedores/${pixReturn.recebedorId}`;

        if (pixReturn.mode === 'renovar') {
            // O link anterior venceu: gera outro e volta para a Stripe
            api(`${path}/link-cadastro`, { method: 'POST' })
                .then(({ url }) => navigateTo(url))
                .catch((err) => {
                    setError(err);
                    setBusy(null);
                    onPixReturnHandled();
                });
            return;
        }

        api(`${path}/sincronizar`, { method: 'POST' })
            .then((updated) => {
                setNotice(RETURN_NOTICE[updated.status]);
                setVersion((prev) => prev + 1);
            })
            .catch(setError)
            .finally(() => {
                setBusy(null);
                onPixReturnHandled();
            });
    }, [pixReturn, onPixReturnHandled]);

    const clearMessages = () => {
        setError(null);
        setNotice('');
    };

    // O link da Stripe vale poucos minutos: é gerado na hora do clique
    const openStripe = async (receiver) => {
        clearMessages();
        setBusy(`link-${receiver.id}`);

        try {
            const { url } = await api(`/pagamentos/recebedores/${receiver.id}/link-cadastro`, { method: 'POST' });

            navigateTo(url);
        } catch (err) {
            setError(err);
            setBusy(null);
        }
    };

    const sync = async (receiver) => {
        clearMessages();
        setBusy(`sync-${receiver.id}`);

        try {
            const updated = await api(`/pagamentos/recebedores/${receiver.id}/sincronizar`, { method: 'POST' });

            setNotice(`Situação de ${updated.nome}: ${STATUS[updated.status]?.label}.`);
            reload();
        } catch (err) {
            setError(err);
        } finally {
            setBusy(null);
        }
    };

    const create = async (e) => {
        e.preventDefault();

        clearMessages();

        if (!form.nome.trim() || !form.email.trim()) {
            setError(new ApiError('Informe o nome e o e-mail do recebedor.', 0));
            return;
        }

        setBusy('create');

        try {
            const created = await api('/pagamentos/recebedores', {
                method: 'POST',
                body: { nome: form.nome.trim(), email: form.email.trim() },
            });

            setForm({ nome: '', email: '' });
            setNotice(`Recebedor ${created.nome} criado. Agora conclua o cadastro na Stripe.`);
            reload();
        } catch (err) {
            setError(err);
        } finally {
            setBusy(null);
        }
    };

    const makeDefault = async (receiver) => {
        clearMessages();
        setBusy(`default-${receiver.id}`);

        try {
            await api(`/pagamentos/recebedores/${receiver.id}/padrao`, { method: 'PATCH' });

            setNotice(`${receiver.nome} agora é o recebedor padrão da conta.`);
            reload();
        } catch (err) {
            setError(err);
        } finally {
            setBusy(null);
        }
    };

    const ownReceiverOf = (storeId) =>
        receivers?.find((r) => r.lojas.some((l) => l.id === storeId && l.vinculoProprio))?.id ?? '';

    const linkStore = async (store, value) => {
        clearMessages();
        setBusy(`store-${store.id}`);

        try {
            await api(`/pagamentos/recebedores/lojas/${store.id}`, {
                method: 'PATCH',
                body: { recebedorId: value === '' ? null : Number(value) },
            });

            setNotice(`Recebimento de ${store.nome} atualizado.`);
            reload();
        } catch (err) {
            setError(err);
        } finally {
            setBusy(null);
        }
    };

    const defaultReceiver = receivers?.find((r) => r.padrao);

    return (
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div>
                <h2 className="text-xl font-semibold" style={{ color: themeColors.text }}>
                    Pix
                </h2>

                <p className="text-sm" style={{ color: themeColors.textSecondary }}>
                    O Pix do PDV cai direto na conta do recebedor. O cadastro e a conferência dos dados são feitos na página da Stripe.
                </p>
            </div>

            {!pixIncluded && (
                <ErrorBox
                    error={{
                        action: 'FAZER_UPGRADE',
                        message: 'Seu plano não inclui Pix integrado. Faça upgrade para receber Pix pelo PDV.',
                    }}
                />
            )}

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

            {/* NOVO RECEBEDOR */}
            {pixIncluded && (
                <form onSubmit={create} className="rounded-xl border p-5 space-y-3" style={panelStyle}>
                    <div>
                        <h3 className="font-semibold mb-1">Novo recebedor</h3>

                        <p className="text-sm" style={{ color: themeColors.textSecondary }}>
                            Use o nome da empresa que vai receber. O e-mail é o contato da Stripe com o responsável.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-end gap-3">
                        <label className="flex-1 min-w-60 flex flex-col gap-1 text-sm" style={{ color: themeColors.textSecondary }}>
                            Nome do recebedor
                            <input
                                value={form.nome}
                                maxLength={150}
                                onChange={(e) => setForm((prev) => ({ ...prev, nome: e.target.value }))}
                                placeholder="Ex.: Mercado Bom Preço Ltda"
                                className={inputClass}
                                style={inputStyle}
                            />
                        </label>

                        <label className="flex-1 min-w-60 flex flex-col gap-1 text-sm" style={{ color: themeColors.textSecondary }}>
                            E-mail do responsável
                            <input
                                type="email"
                                value={form.email}
                                maxLength={255}
                                onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                                placeholder="financeiro@empresa.com"
                                className={inputClass}
                                style={inputStyle}
                            />
                        </label>

                        <button
                            type="submit"
                            disabled={busy === 'create'}
                            className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg disabled:opacity-60"
                        >
                            {busy === 'create' ? 'Criando...' : 'Criar recebedor'}
                        </button>
                    </div>
                </form>
            )}

            {/* RECEBEDORES */}
            <section className="rounded-xl border p-5" style={panelStyle}>
                <div className="flex items-center gap-2 mb-4">
                    <QrCode className="w-5 h-5 text-blue-400" />

                    <h3 className="font-semibold">Recebedores</h3>
                </div>

                {receivers === null ? (
                    <p className="text-sm" style={{ color: themeColors.textSecondary }}>
                        Carregando...
                    </p>
                ) : receivers.length === 0 ? (
                    <p className="text-sm" style={{ color: themeColors.textSecondary }}>
                        Nenhum recebedor cadastrado. Sem recebedor, o PDV não gera Pix.
                    </p>
                ) : (
                    <ul className="space-y-3">
                        {receivers.map((receiver) => {
                            const status = STATUS[receiver.status] ?? STATUS.PENDENTE;

                            return (
                                <li key={receiver.id} className="rounded-lg border px-4 py-3 space-y-3" style={inputStyle}>
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-medium">{receiver.nome}</span>

                                            <span className={`text-xs font-medium rounded-full px-3 py-1 border ${status.className}`}>
                                                {status.label}
                                            </span>

                                            {receiver.padrao && (
                                                <span className="text-xs font-medium rounded-full px-3 py-1 border bg-blue-600/20 border-blue-600/50 text-blue-400">
                                                    Padrão da conta
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex flex-wrap gap-2">
                                            {receiver.status !== 'ATIVO' && (
                                                <button
                                                    onClick={() => openStripe(receiver)}
                                                    disabled={busy !== null}
                                                    className="flex items-center gap-2 px-3 py-2 text-sm bg-blue-600 hover:bg-blue-700 text-white rounded-lg disabled:opacity-60"
                                                >
                                                    <ExternalLink className="w-4 h-4" />
                                                    {busy === `link-${receiver.id}` ? 'Abrindo...' : 'Cadastro na Stripe'}
                                                </button>
                                            )}

                                            <button
                                                onClick={() => sync(receiver)}
                                                disabled={busy !== null}
                                                className="flex items-center gap-2 px-3 py-2 text-sm rounded-lg border disabled:opacity-60"
                                                style={{ borderColor: themeColors.border }}
                                            >
                                                <RefreshCw className="w-4 h-4" />
                                                Atualizar situação
                                            </button>

                                            {!receiver.padrao && (
                                                <button
                                                    onClick={() => makeDefault(receiver)}
                                                    disabled={busy !== null}
                                                    className="flex items-center gap-2 px-3 py-2 text-sm rounded-lg border disabled:opacity-60"
                                                    style={{ borderColor: themeColors.border }}
                                                >
                                                    <Star className="w-4 h-4" />
                                                    Tornar padrão
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    <p className="text-sm" style={{ color: themeColors.textSecondary }}>
                                        {status.hint}
                                    </p>

                                    <p className="text-sm" style={{ color: themeColors.textSecondary }}>
                                        {receiver.lojas.length === 0
                                            ? 'Nenhuma loja recebe por ele.'
                                            : `Recebe em: ${receiver.lojas.map((l) => l.nome).join(', ')}`}
                                    </p>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </section>

            {/* QUEM RECEBE EM CADA LOJA */}
            {receivers?.length > 0 && (
                <section className="rounded-xl border p-5" style={panelStyle}>
                    <div className="flex items-center gap-2 mb-1">
                        <Store className="w-5 h-5 text-blue-400" />

                        <h3 className="font-semibold">Quem recebe em cada loja</h3>
                    </div>

                    <p className="text-sm mb-4" style={{ color: themeColors.textSecondary }}>
                        Cada loja recebe pelo recebedor padrão da conta, a não ser que você escolha outro para ela.
                    </p>

                    <ul className="space-y-3">
                        {stores.map((store) => (
                            <li
                                key={store.id}
                                className="rounded-lg border px-4 py-3 flex flex-wrap items-center justify-between gap-4"
                                style={inputStyle}
                            >
                                <span className="font-medium">{store.nome}</span>

                                <select
                                    value={ownReceiverOf(store.id)}
                                    disabled={busy !== null}
                                    onChange={(e) => linkStore(store, e.target.value)}
                                    aria-label={`Recebedor de ${store.nome}`}
                                    className={inputClass}
                                    style={inputStyle}
                                >
                                    <option value="">
                                        {defaultReceiver ? `Padrão da conta (${defaultReceiver.nome})` : 'Padrão da conta'}
                                    </option>

                                    {receivers.map((r) => (
                                        <option key={r.id} value={r.id}>
                                            {r.nome}
                                        </option>
                                    ))}
                                </select>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </div>
    );
}
