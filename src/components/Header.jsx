import { User, Sun, Moon, LogOut, BadgeCheck, ShoppingCart } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useTheme } from '../theme';
import { PLAN_LABELS } from '../labels';

function planBadge(plan) {
    if (!plan) return null;

    const name = PLAN_LABELS[plan.plano] ?? plan.plano;

    if (plan.situacao === 'TESTE') {
        const end = new Date(plan.testeTerminaEm).toLocaleDateString('pt-BR');

        return { text: `${name} · teste até ${end}`, tone: 'blue' };
    }

    if (plan.situacao === 'CARENCIA') {
        return { text: `${name} · assinatura vencida`, tone: 'yellow' };
    }

    if (plan.situacao === 'SOMENTE_LEITURA') {
        return { text: `${name} · somente leitura`, tone: 'red' };
    }

    return { text: `Plano ${name}`, tone: 'green' };
}

const TONES = {
    blue: 'bg-blue-600/20 border-blue-600/50 text-blue-400',
    green: 'bg-green-600/20 border-green-600/50 text-green-400',
    yellow: 'bg-yellow-600/20 border-yellow-600/50 text-yellow-400',
    red: 'bg-red-600/20 border-red-600/50 text-red-400',
};

export function Header({ userName, roleLabel, storeName, plan, onOpenPdv, onLogout }) {
    const [currentTime, setCurrentTime] = useState(new Date());

    const { isDarkMode, toggleTheme } = useTheme();

    useEffect(() => {
        const timer = setInterval(() => {
            setCurrentTime(new Date());
        }, 1000);

        return () => clearInterval(timer);
    }, []);

    const formatTime = (date) => {
        return date.toLocaleTimeString('pt-BR', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
        });
    };

    const formatDate = (date) => {
        return date.toLocaleDateString('pt-BR', {
            day: '2-digit',
            month: 'long',
            year: 'numeric',
        });
    };

    const themeColors = {
        bg: isDarkMode ? '#0F172A' : '#ffffff',
        border: isDarkMode ? '#1f2937' : '#e2e8f0',
        text: isDarkMode ? '#f3f4f6' : '#0f172a',
        textSecondary: isDarkMode ? '#9ca3af' : '#64748b',
        cardBg: isDarkMode ? '#1E293B' : '#f8fafc',
    };

    const badge = planBadge(plan);

    return (
        <div
            className="px-6 py-4"
            style={{
                backgroundColor: themeColors.bg,
                borderBottom: `1px solid ${themeColors.border}`,
            }}
        >
            <div className="flex items-center justify-between">
                <div>
                    <h1
                        className="text-2xl font-bold"
                        style={{ color: themeColors.text }}
                    >
                        Codex Admin
                    </h1>

                    <p
                        className="text-sm mt-1"
                        style={{ color: themeColors.textSecondary }}
                    >
                        {storeName ? `${storeName} · ` : ''}
                        {formatDate(currentTime)}
                    </p>
                </div>

                <div className="flex items-center gap-6">
                    {/* Theme Toggle */}
                    <button
                        onClick={toggleTheme}
                        className="flex items-center gap-2 rounded-lg px-4 py-2 border-2 transition-all hover:scale-105"
                        style={{
                            backgroundColor: themeColors.cardBg,
                            borderColor: themeColors.border,
                        }}
                    >
                        {isDarkMode ? (
                            <>
                                <Sun className="w-5 h-5 text-yellow-400" />

                                <span className="text-sm font-medium text-yellow-400">
                                    Modo Claro
                                </span>
                            </>
                        ) : (
                            <>
                                <Moon className="w-5 h-5 text-blue-600" />

                                <span className="text-sm font-medium text-blue-600">
                                    Modo Escuro
                                </span>
                            </>
                        )}
                    </button>

                    {/* Plano */}
                    {badge && (
                        <div
                            className={`flex items-center gap-2 border rounded-lg px-4 py-2 ${TONES[badge.tone]}`}
                        >
                            <BadgeCheck className="w-4 h-4" />

                            <span className="text-sm font-medium">{badge.text}</span>
                        </div>
                    )}

                    {/* Horário */}
                    <div className="text-right">
                        <p className="text-2xl font-mono font-bold text-blue-400">
                            {formatTime(currentTime)}
                        </p>
                    </div>

                    {/* Usuário */}
                    <div
                        className="flex items-center gap-3 rounded-lg px-4 py-2 border"
                        style={{
                            backgroundColor: themeColors.cardBg,
                            borderColor: themeColors.border,
                        }}
                    >
                        <div className="w-10 h-10 rounded-full bg-blue-600/20 flex items-center justify-center">
                            <User className="w-5 h-5 text-blue-400" />
                        </div>

                        <div>
                            <p
                                className="text-xs"
                                style={{ color: themeColors.textSecondary }}
                            >
                                {roleLabel}
                            </p>

                            <p
                                className="text-sm font-medium"
                                style={{ color: themeColors.text }}
                            >
                                {userName}
                            </p>
                        </div>
                    </div>

                    {/* Voltar ao PDV */}
                    <button
                        onClick={onOpenPdv}
                        className="flex items-center gap-2 rounded-lg px-4 py-2 border-2 transition-all hover:scale-105 hover:border-blue-600/50"
                        style={{
                            backgroundColor: themeColors.cardBg,
                            borderColor: themeColors.border,
                            color: themeColors.textSecondary,
                        }}
                        title="Abrir o PDV"
                    >
                        <ShoppingCart className="w-5 h-5" />

                        <span className="text-sm font-medium">PDV</span>
                    </button>

                    {/* Sair */}
                    <button
                        onClick={onLogout}
                        className="flex items-center gap-2 rounded-lg px-4 py-2 border-2 transition-all hover:scale-105 hover:border-red-600/50"
                        style={{
                            backgroundColor: themeColors.cardBg,
                            borderColor: themeColors.border,
                            color: themeColors.textSecondary,
                        }}
                        title="Sair"
                    >
                        <LogOut className="w-5 h-5" />

                        <span className="text-sm font-medium">Sair</span>
                    </button>
                </div>
            </div>
        </div>
    );
}
