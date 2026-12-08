import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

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
function servidor({ me = ADMIN, plano = PLANO, porDia = () => json(200, []), extras = {} } = {}) {
    global.fetch = jest.fn((url, options = {}) => {
        const { pathname } = new URL(url);
        const rotas = {
            '/auth/me': () => json(200, me),
            '/conta/plano': () => json(200, plano),
            '/lojas': () => json(200, [{ id: 1, nome: 'Centro' }, { id: 2, nome: 'Bairro' }]),
            '/dashboards/resumo': () => json(200, RESUMO),
            '/dashboards/vendas-por-hora': () => json(200, []),
            '/dashboards/vendas-por-dia': () => porDia(url),
            ...Object.fromEntries(
                Object.entries(extras).map(([rota, responder]) => [rota, () => responder(url, options)])
            ),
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

test('botão PDV volta ao PDV levando a sessão no fragmento', async () => {
    servidor();
    render(<App />);
    await screen.findByText('Dona Maria');

    fireEvent.click(screen.getByRole('button', { name: 'PDV' }));

    expect(navigateTo).toHaveBeenCalledWith('http://pdv.test#access=a&refresh=r');
});

describe('caixas', () => {
    const GERENTE_ID = { ...GERENTE, id: 'g1', lojaId: 1 };

    const USUARIOS = [
        { id: 'g1', username: 'Gerente Ana', role: 'GERENTE', ativo: true },
        { id: 'g2', username: 'Outro Gerente', role: 'GERENTE', ativo: true },
        { id: 'o1', username: 'Op Beto', role: 'OPERADOR', ativo: true },
        { id: 'o2', username: 'Op Inativo', role: 'OPERADOR', ativo: false },
        { id: 'a1', username: 'Dona Maria', role: 'ADMIN', ativo: true },
    ];

    function servidorDeCaixas(me, sessoes = () => []) {
        servidor({
            me,
            extras: {
                '/usuarios': () => json(200, { content: USUARIOS }),
                '/caixa/sessoes-abertas': () => json(200, sessoes()),
                '/caixa/abrir': () => json(201, { id: 9 }),
                '/auth/loja-ativa': () => json(200, { accessToken: 'a-loja2', refreshToken: 'r-loja2' }),
            },
        });
    }

    async function abrirAbaCaixas(nome) {
        render(<App />);
        await screen.findByText(nome);
        fireEvent.click(screen.getByRole('button', { name: 'Caixas' }));
    }

    test('gerente vê só o próprio caixa e o dos operadores ativos', async () => {
        servidorDeCaixas(GERENTE_ID);

        await abrirAbaCaixas('Gerente Ana');

        expect(await screen.findByText('Op Beto')).toBeInTheDocument();
        expect(screen.getByLabelText('Valor de abertura de Gerente Ana')).toBeInTheDocument();
        expect(screen.queryByText('Outro Gerente')).not.toBeInTheDocument();
        expect(screen.queryByText('Op Inativo')).not.toBeInTheDocument();
        expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    });

    test('gerente libera o caixa do operador com o valor de abertura', async () => {
        let aberto = false;
        servidorDeCaixas(GERENTE_ID, () => aberto
            ? [{ operadorId: 'o1', valorAbertura: 50, dataHoraAbertura: '2026-12-08T09:30:00' }]
            : []);
        await abrirAbaCaixas('Gerente Ana');

        const campo = await screen.findByLabelText('Valor de abertura de Op Beto');
        fireEvent.change(campo, { target: { value: '50' } });
        aberto = true;
        fireEvent.click(within(campo.closest('li')).getByRole('button', { name: 'Liberar caixa' }));

        expect(await screen.findByText('Caixa de Op Beto liberado.')).toBeInTheDocument();
        const abertura = fetch.mock.calls.find(([url]) => url.endsWith('/caixa/abrir'));
        expect(abertura[1].method).toBe('POST');
        expect(JSON.parse(abertura[1].body)).toEqual({ operadorId: 'o1', valorAbertura: 50 });
        expect(await screen.findByText(/Caixa aberto desde 09:30/)).toBeInTheDocument();
    });

    test('pede o valor de abertura antes de liberar', async () => {
        servidorDeCaixas(GERENTE_ID);
        await abrirAbaCaixas('Gerente Ana');

        const campo = await screen.findByLabelText('Valor de abertura de Op Beto');
        fireEvent.click(within(campo.closest('li')).getByRole('button', { name: 'Liberar caixa' }));

        expect(screen.getByText('Informe o valor de abertura (pode ser zero).')).toBeInTheDocument();
        expect(fetch.mock.calls.some(([url]) => url.endsWith('/caixa/abrir'))).toBe(false);
    });

    test('administrador libera gerentes e operadores e troca de loja', async () => {
        servidorDeCaixas({ ...ADMIN, id: 'a1', lojaId: 1 });
        await abrirAbaCaixas('Dona Maria');

        expect(await screen.findByText('Outro Gerente')).toBeInTheDocument();
        expect(screen.getByText('Op Beto')).toBeInTheDocument();
        expect(screen.queryByLabelText('Valor de abertura de Dona Maria')).not.toBeInTheDocument();

        fireEvent.change(screen.getByRole('combobox'), { target: { value: '2' } });

        await waitFor(() => {
            expect(JSON.parse(localStorage.getItem('admin_tokens'))).toEqual({ access: 'a-loja2', refresh: 'r-loja2' });
        });
        const troca = fetch.mock.calls.find(([url]) => url.endsWith('/auth/loja-ativa'));
        expect(JSON.parse(troca[1].body)).toEqual({ lojaId: 2 });
        await waitFor(() => {
            expect(fetch.mock.calls.filter(([url]) => url.includes('/usuarios'))).toHaveLength(2);
        });
    });
});

test('erro ao carregar a sessão permite tentar de novo', async () => {
    global.fetch = jest.fn(() => json(500, {}));

    render(<App />);

    expect(await screen.findByText('Algo deu errado. Tente novamente.')).toBeInTheDocument();
    servidor();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    expect(await screen.findByText('Dona Maria')).toBeInTheDocument();
});
