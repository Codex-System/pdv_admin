import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import App from './App';
import { navigateTo } from './navigation';

jest.mock('./navigation', () => ({ navigateTo: jest.fn() }));

const ADMIN = { username: 'Dona Maria', role: 'ADMIN', nomeLoja: null };
const GERENTE = { username: 'Gerente Ana', role: 'GERENTE', nomeLoja: 'Loja Centro' };
const PLANO = {
    plano: 'PROFISSIONAL', situacao: 'TESTE', testeTerminaEm: '2026-12-15T12:00:00Z', assinaturaVenceEm: null,
};
const RESUMO = {
    data: '2026-12-08', lojas: [1], faturamento: 87.5, quantidadeVendas: 3, ticketMedio: 29.17,
    porFormaPagamento: [
        { formaPagamento: 'DINHEIRO', quantidade: 1, valor: 19 },
        { formaPagamento: 'PIX', quantidade: 2, valor: 68.5 },
    ],
};

function json(status, body) {
    return Promise.resolve({ ok: status < 300, status, json: () => Promise.resolve(body) });
}

// Responde pela rota, como a API e o serviço de dashboards responderiam
function servidor({ me = ADMIN, plano = PLANO, porDia = () => json(200, []) } = {}) {
    global.fetch = jest.fn((url) => {
        const { pathname } = new URL(url);
        const rotas = {
            '/auth/me': () => json(200, me),
            '/conta/plano': () => json(200, plano),
            '/lojas': () => json(200, [{ id: 1, nome: 'Centro' }, { id: 2, nome: 'Bairro' }]),
            '/dashboards/resumo': () => json(200, RESUMO),
            '/dashboards/vendas-por-hora': () => json(200, []),
            '/dashboards/vendas-por-dia': () => porDia(url),
        };
        return (rotas[pathname] ?? (() => json(404, {})))();
    });
}

beforeEach(() => {
    localStorage.setItem('admin_tokens', JSON.stringify({ access: 'a', refresh: 'r' }));
    navigateTo.mockClear();
});

afterEach(() => {
    localStorage.clear();
});

test('sem sessão volta para o login', () => {
    localStorage.clear();
    global.fetch = jest.fn();

    render(<App />);

    expect(navigateTo).toHaveBeenCalledWith('http://login.test');
    expect(fetch).not.toHaveBeenCalled();
});

test('administrador vê os indicadores do dia, o plano e o filtro de lojas', async () => {
    servidor();

    render(<App />);

    expect(await screen.findByText('Dona Maria')).toBeInTheDocument();
    expect(screen.getByText('Administrador')).toBeInTheDocument();
    expect(screen.getByText(/Profissional · teste até/)).toBeInTheDocument();
    expect(await screen.findByText('Faturamento')).toBeInTheDocument();
    expect(screen.getByText(/87,50/)).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('Pix')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Bairro' })).toBeInTheDocument();
});

test('filtrar por loja busca os indicadores só daquela loja', async () => {
    servidor();
    render(<App />);
    await screen.findByText('Faturamento');

    fireEvent.change(screen.getByRole('combobox'), { target: { value: '2' } });

    await waitFor(() => {
        const resumos = fetch.mock.calls.map(([url]) => url).filter((url) => url.includes('/dashboards/resumo'));
        expect(resumos.at(-1)).toContain('lojaId=2');
    });
});

test('gerente vê a própria loja e não tem filtro de lojas', async () => {
    servidor({ me: GERENTE });

    render(<App />);

    expect(await screen.findByText('Gerente Ana')).toBeInTheDocument();
    expect(screen.getByText(/Loja Centro/)).toBeInTheDocument();
    await screen.findByText('Faturamento');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(fetch.mock.calls.some(([url]) => url.endsWith('/lojas'))).toBe(false);
});

test('operador não acessa o painel', async () => {
    servidor({ me: { username: 'Op', role: 'OPERADOR' } });

    render(<App />);

    expect(await screen.findByText(/O painel é para administradores e gerentes/)).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(1);
});

// Período em dias de uma chamada a /vendas-por-dia (inicio e fim inclusivos)
function diasDoPeriodo(url) {
    const params = new URL(url).searchParams;
    return (new Date(params.get('fim')) - new Date(params.get('inicio'))) / 86400000 + 1;
}

test('período acima do plano mostra o convite para upgrade', async () => {
    servidor({
        // Plano Básico: até 30 dias de histórico
        porDia: (url) => diasDoPeriodo(url) > 30
            ? json(422, {
                Message: 'Seu plano mostra os últimos 30 dias. Faça upgrade para ver um histórico maior.',
                Acao: 'FAZER_UPGRADE',
            })
            : json(200, []),
    });

    render(<App />);
    await screen.findByText('Faturamento');
    fireEvent.click(screen.getByRole('button', { name: '90 dias' }));

    expect(await screen.findByText(/Faça upgrade para ver um histórico maior/)).toBeInTheDocument();
});

test('erro ao carregar a sessão permite tentar de novo', async () => {
    global.fetch = jest.fn(() => json(500, {}));

    render(<App />);

    expect(await screen.findByText('Algo deu errado. Tente novamente.')).toBeInTheDocument();
    servidor();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    expect(await screen.findByText('Dona Maria')).toBeInTheDocument();
});
