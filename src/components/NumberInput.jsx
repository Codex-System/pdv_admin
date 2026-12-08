import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

import { useTheme } from '../theme';
import { formatDecimal, parseDecimal } from '../labels';

// Campo numérico com setas no estilo do painel, no lugar das setas nativas do navegador.
// Aceita vírgula ou ponto; com casas decimais, mostra no formato brasileiro (ex.: 10,50).
export function NumberInput({
    value,
    onChange,
    label,
    step = 1,
    min = 0,
    max,
    decimals = 0,
    prefix,
    placeholder,
    autoFocus,
    className = '',
}) {
    const { isDarkMode } = useTheme();

    const [focused, setFocused] = useState(false);

    const themeColors = {
        card: isDarkMode ? '#1E293B' : '#f8fafc',
        border: isDarkMode ? '#1f2937' : '#e2e8f0',
        text: isDarkMode ? '#f3f4f6' : '#0f172a',
        textSecondary: isDarkMode ? '#9ca3af' : '#64748b',
    };

    const allowed = decimals > 0 ? /^[\d.,]*$/ : /^\d*$/;

    const apply = (number) => {
        let next = Math.max(min, number);

        if (max != null) next = Math.min(max, next);

        onChange(formatDecimal(next, decimals));
    };

    const stepBy = (delta) => {
        const current = parseDecimal(value);

        apply((Number.isNaN(current) ? 0 : current) + delta);
    };

    const handleBlur = () => {
        setFocused(false);

        const number = parseDecimal(value);

        if (value !== '' && !Number.isNaN(number)) apply(number);
    };

    const handleKeyDown = (e) => {
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            stepBy(e.key === 'ArrowUp' ? step : -step);
        }
    };

    const arrowClass = 'flex-1 flex items-center justify-center px-2 transition-colors hover:bg-blue-600/20 hover:text-blue-400';

    return (
        <div
            className={`flex items-stretch border-2 rounded-lg overflow-hidden transition-colors ${className}`}
            style={{
                backgroundColor: themeColors.card,
                borderColor: focused ? '#2563eb' : themeColors.border,
            }}
        >
            {prefix && (
                <span className="flex items-center pl-3 text-sm" style={{ color: themeColors.textSecondary }}>
                    {prefix}
                </span>
            )}

            <input
                type="text"
                inputMode={decimals > 0 ? 'decimal' : 'numeric'}
                value={value}
                onChange={(e) => allowed.test(e.target.value) && onChange(e.target.value)}
                onFocus={() => setFocused(true)}
                onBlur={handleBlur}
                onKeyDown={handleKeyDown}
                aria-label={label}
                placeholder={placeholder}
                autoFocus={autoFocus}
                className="w-full min-w-0 bg-transparent px-3 py-2 focus:outline-none"
                style={{ color: themeColors.text }}
            />

            <div className="flex flex-col border-l" style={{ borderColor: themeColors.border }}>
                <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => stepBy(step)}
                    aria-label={`Aumentar ${label}`}
                    className={arrowClass}
                    style={{ color: themeColors.textSecondary }}
                >
                    <ChevronUp className="w-3.5 h-3.5" />
                </button>

                <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => stepBy(-step)}
                    aria-label={`Diminuir ${label}`}
                    className={`${arrowClass} border-t`}
                    style={{ color: themeColors.textSecondary, borderColor: themeColors.border }}
                >
                    <ChevronDown className="w-3.5 h-3.5" />
                </button>
            </div>
        </div>
    );
}
