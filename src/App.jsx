import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Lock } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { DashboardPage } from './components/DashboardPage';
import { CashPage } from './components/CashPage';
import { ProductsPage } from './components/ProductsPage';
import { StockPage } from './components/StockPage';
import { ReportsPage } from './components/ReportsPage';
import { UsersPage } from './components/UsersPage';
import { StoresPage } from './components/StoresPage';
import { PixPage } from './components/PixPage';

import { ThemeContext } from './theme';
import { GENERIC_ERROR, api, capturePixReturnFromUrl, captureTokensFromUrl, fetchSession, getTokens, goToPdv, logout, switchStore } from './api';
import { ROLE_LABELS } from './labels';

captureTokensFromUrl();

const pixReturn = capturePixReturnFromUrl();

export default function App() {
    const [isDarkMode, setIsDarkMode] = useState(true);

    // Quem volta da página da Stripe cai direto na aba Pix
    const [activeTab, setActiveTab] = useState(pixReturn ? 'pix' : 'dashboards');

    // Tratada uma vez: voltar à aba Pix depois não repete a ida à Stripe
    const [pendingPixReturn, setPendingPixReturn] = useState(pixReturn);

    const clearPixReturn = useCallback(() => setPendingPixReturn(null), []);

    // loading | ready | forbidden | error
    const [sessionStatus, setSessionStatus] = useState('loading');

    const [session, setSession] = useState(null);

    // Loja do token: caixas e produtos valem para ela. O administrador troca pedindo tokens novos.
    const [activeStoreId, setActiveStoreId] = useState(null);

    const [feedback, setFeedback] = useState('');

    const toggleTheme = () => {
        setIsDarkMode((prev) => !prev);
    };

    const themeColors = {
        bg: isDarkMode ? '#020617' : '#f8fafc',
        surface: isDarkMode ? '#0F172A' : '#ffffff',
        card: isDarkMode ? '#1E293B' : '#e5e7eb',
        border: isDarkMode ? '#1f2937' : '#e2e8f0',
        text: isDarkMode ? '#f3f4f6' : '#0f172a',
        textSecondary: isDarkMode ? '#9ca3af' : '#64748b',
    };

    const loadSession = () =>
        fetchSession()
            .then((data) => {
                setSession(data);

                setActiveStoreId(data.me.lojaId);

                setSessionStatus(data.plan ? 'ready' : 'forbidden');
            })
            .catch((err) => {
                if (err.status === 401) return;

                setFeedback(err.message);

                setSessionStatus('error');
            });

    // Loja criada ou alterada: todos os seletores de loja passam a mostrar a lista nova
    const refreshStores = async () => {
        const stores = await api('/lojas');

        setSession((prev) => ({ ...prev, stores }));
    };

    const changeActiveStore = async (lojaId) => {
        await switchStore(lojaId);

        setActiveStoreId(lojaId);
    };

    const reloadSession = () => {
        setSessionStatus('loading');

        setFeedback('');

        loadSession();
    };

    useEffect(() => {
        // Sem tokens não há sessão: volta para o login
        if (!getTokens()) {
            logout();

            return;
        }

        loadSession();
    }, []);

    if (sessionStatus !== 'ready') {
        return (
            <div
                className="h-screen flex items-center justify-center p-4"
                style={{
                    backgroundColor: themeColors.bg,
                    color: themeColors.text,
                }}
            >
                {sessionStatus === 'loading' ? (
                    <p className="text-lg" style={{ color: themeColors.textSecondary }}>
                        Carregando...
                    </p>
                ) : (
                    <div
                        className="w-full max-w-md rounded-2xl border-2 p-6 text-center shadow-2xl"
                        style={{ backgroundColor: themeColors.surface, borderColor: themeColors.border }}
                    >
                        {sessionStatus === 'forbidden' ? (
                            <>
                                <Lock className="w-10 h-10 mx-auto mb-3 text-yellow-400" />

                                <p className="mb-4">
                                    O painel é para administradores e gerentes. Use o PDV para registrar vendas.
                                </p>
                            </>
                        ) : (
                            <>
                                <AlertCircle className="w-10 h-10 mx-auto mb-3 text-red-400" />

                                <p className="mb-4">{feedback || GENERIC_ERROR}</p>

                                <button
                                    onClick={reloadSession}
                                    className="w-full p-3 rounded-lg mb-2 font-semibold text-white bg-blue-600 hover:bg-blue-700 transition-colors"
                                >
                                    Tentar novamente
                                </button>
                            </>
                        )}

                        <button
                            onClick={logout}
                            className="w-full p-3 rounded-lg font-semibold transition-colors"
                            style={{ backgroundColor: themeColors.card, color: themeColors.text }}
                        >
                            Sair
                        </button>
                    </div>
                )}
            </div>
        );
    }

    const { me, plan, stores } = session;

    return (
        <ThemeContext.Provider
            value={{
                isDarkMode,
                toggleTheme,
            }}
        >
            <div
                className="h-screen flex flex-col overflow-hidden"
                style={{
                    backgroundColor: themeColors.bg,
                }}
            >
                <Header
                    userName={me.username}
                    roleLabel={ROLE_LABELS[me.role]}
                    storeName={me.role === 'GERENTE' ? me.nomeLoja : null}
                    plan={plan}
                    onOpenPdv={goToPdv}
                    onLogout={logout}
                />

                <div className="flex-1 flex overflow-hidden">
                    <Sidebar activeTab={activeTab} onTabChange={setActiveTab} role={me.role} />

                    {activeTab === 'dashboards' && <DashboardPage user={me} stores={stores} />}

                    {activeTab === 'caixas' && (
                        <CashPage
                            user={me}
                            stores={stores}
                            activeStoreId={activeStoreId}
                            onStoreChange={changeActiveStore}
                        />
                    )}

                    {activeTab === 'produtos' && (
                        <ProductsPage
                            user={me}
                            stores={stores}
                            activeStoreId={activeStoreId}
                            onStoreChange={changeActiveStore}
                        />
                    )}

                    {activeTab === 'estoque' && <StockPage user={me} stores={stores} />}

                    {activeTab === 'relatorios' && <ReportsPage user={me} stores={stores} />}

                    {activeTab === 'usuarios' && me.role === 'ADMIN' && (
                        <UsersPage stores={stores} activeStoreId={activeStoreId} onStoreChange={changeActiveStore} />
                    )}

                    {activeTab === 'lojas' && me.role === 'ADMIN' && (
                        <StoresPage stores={stores} onStoresChanged={refreshStores} />
                    )}

                    {activeTab === 'pix' && me.role === 'ADMIN' && (
                        <PixPage plan={plan} stores={stores} pixReturn={pendingPixReturn} onPixReturnHandled={clearPixReturn} />
                    )}
                </div>
            </div>
        </ThemeContext.Provider>
    );
}
