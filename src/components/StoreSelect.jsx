import { useTheme } from '../theme';

// Seletor de loja do administrador. Com "allowAll", a primeira opção é "Todas as lojas" (valor vazio).
export function StoreSelect({ stores, value, onChange, allowAll = false }) {
    const { isDarkMode } = useTheme();

    const themeColors = {
        card: isDarkMode ? '#1E293B' : '#f8fafc',
        border: isDarkMode ? '#1f2937' : '#e2e8f0',
        text: isDarkMode ? '#f3f4f6' : '#0f172a',
        textSecondary: isDarkMode ? '#9ca3af' : '#64748b',
    };

    return (
        <label className="flex flex-col gap-1 text-sm" style={{ color: themeColors.textSecondary }}>
            Loja
            <select
                value={value ?? ''}
                onChange={(e) => onChange(e.target.value)}
                className="border-2 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-600"
                style={{
                    backgroundColor: themeColors.card,
                    borderColor: themeColors.border,
                    color: themeColors.text,
                }}
            >
                {allowAll && <option value="">Todas as lojas</option>}

                {stores.map((store) => (
                    <option key={store.id} value={store.id}>
                        {store.nome}
                    </option>
                ))}
            </select>
        </label>
    );
}
