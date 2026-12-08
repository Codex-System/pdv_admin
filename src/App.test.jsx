import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import App from './App';
import { PixPage } from './components/PixPage';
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
    // Na forma de pagamento do resumo e na aba Pix da barra lateral
    expect(screen.getAllByText('Pix')).toHaveLength(2);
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

test('barra lateral mostra o ícone e o nome de cada aba', async () => {
    servidor();
    render(<App />);
    await screen.findByText('Dona Maria');

    for (const aba of ['Dashboards', 'Caixas', 'Produtos', 'Estoque', 'Relatórios']) {
        expect(screen.getByRole('button', { name: aba })).toHaveTextContent(aba);
    }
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

    function servidorDeCaixas(me, sessoes = () => [], extras = {}) {
        servidor({
            me,
            extras: {
                '/usuarios': () => json(200, { content: USUARIOS }),
                '/caixa/sessoes-abertas': () => json(200, sessoes()),
                '/caixa/sangria/pendentes': () => json(200, []),
                '/caixa/abrir': () => json(201, { id: 9 }),
                '/auth/loja-ativa': () => json(200, { accessToken: 'a-loja2', refreshToken: 'r-loja2' }),
                ...extras,
            },
        });
    }

    const CAIXA_DO_BETO = {
        id: 20, operadorId: 'o1', operadorNome: 'Op Beto', valorAbertura: 100, dataHoraAbertura: '2026-12-08T08:00:00',
    };

    function corpoDe(metodo, rota) {
        const chamada = fetch.mock.calls.find(([url, options]) => url.endsWith(rota) && options?.method === metodo);
        return chamada && JSON.parse(chamada[1].body);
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

    test('setas do valor de abertura somam e tiram R$ 1, sem ficar negativo', async () => {
        servidorDeCaixas(GERENTE_ID);
        await abrirAbaCaixas('Gerente Ana');
        const campo = await screen.findByLabelText('Valor de abertura de Op Beto');

        fireEvent.click(screen.getByRole('button', { name: 'Aumentar Valor de abertura de Op Beto' }));
        fireEvent.click(screen.getByRole('button', { name: 'Aumentar Valor de abertura de Op Beto' }));
        expect(campo).toHaveValue('2,00');

        fireEvent.change(campo, { target: { value: '0,5' } });
        fireEvent.click(screen.getByRole('button', { name: 'Diminuir Valor de abertura de Op Beto' }));
        expect(campo).toHaveValue('0,00');

        fireEvent.change(campo, { target: { value: 'abc' } });
        expect(campo).toHaveValue('0,00');
    });

    test('aprova a sangria pendente e a lista é recarregada', async () => {
        let pendentes = [{
            id: 5, sessaoCaixaId: 20, valor: 50, observacao: 'Depósito', solicitadoPor: 'Op Beto',
            dataHoraSolicitacao: '2026-12-08T10:15:00',
        }];
        servidorDeCaixas(GERENTE_ID, () => [CAIXA_DO_BETO], {
            '/caixa/sangria/pendentes': () => json(200, pendentes),
            '/caixa/sangria/5/decisao': () => {
                pendentes = [];
                return json(200, { id: 5, status: 'APROVADO' });
            },
        });
        await abrirAbaCaixas('Gerente Ana');

        expect(await screen.findByText(/50,00 · Depósito/)).toBeInTheDocument();
        expect(screen.getByText(/Pedido por Op Beto no caixa de Op Beto · 08\/12\/2026 10:15/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Aprovar sangria de Op Beto' }));

        expect(await screen.findByText(/Sangria de .* de Op Beto aprovada\./)).toBeInTheDocument();
        expect(corpoDe('PATCH', '/caixa/sangria/5/decisao')).toEqual({ aprovar: true });
        await waitFor(() => expect(screen.queryByText('Sangrias aguardando aprovação')).not.toBeInTheDocument());
    });

    test('registra suprimento no caixa aberto de um operador', async () => {
        servidorDeCaixas(GERENTE_ID, () => [CAIXA_DO_BETO], {
            '/caixa/sessao/20/suprimento': () => json(201, { id: 6 }),
        });
        await abrirAbaCaixas('Gerente Ana');

        const linha = (await screen.findByText(/Caixa aberto desde 08:00/)).closest('li');
        fireEvent.click(within(linha).getByRole('button', { name: 'Suprimento' }));
        fireEvent.change(screen.getByLabelText('Valor do suprimento de Op Beto'), { target: { value: '20' } });
        fireEvent.change(screen.getByLabelText('Motivo do suprimento de Op Beto'), { target: { value: 'Troco' } });
        fireEvent.click(screen.getByRole('button', { name: 'Registrar suprimento' }));

        expect(await screen.findByText(/Suprimento de .* registrado no caixa de Op Beto\./)).toBeInTheDocument();
        expect(corpoDe('POST', '/caixa/sessao/20/suprimento')).toEqual({ valor: 20, observacao: 'Troco' });
    });

    test('gerente fecha o caixa de um operador e vê a conferência', async () => {
        servidorDeCaixas(GERENTE_ID, () => [CAIXA_DO_BETO], {
            '/caixa/sessao/20/fechar': () => json(200, {
                ...CAIXA_DO_BETO, status: 'FECHADO', valorFechamentoInformado: 140,
                conferencia: {
                    totalVendasDinheiro: 40, totalVendasCartaoCredito: 0, totalVendasCartaoDebito: 0, totalVendasPix: 12,
                    totalSangrias: 0, totalSuprimentos: 0, valorEsperadoDinheiro: 140, diferencaDinheiro: 0, observacao: null,
                },
            }),
        });
        await abrirAbaCaixas('Gerente Ana');

        const linha = (await screen.findByText(/Caixa aberto desde 08:00/)).closest('li');
        fireEvent.click(within(linha).getByRole('button', { name: 'Fechar caixa' }));
        fireEvent.change(screen.getByLabelText('Dinheiro contado no caixa de Op Beto'), { target: { value: '140' } });
        fireEvent.click(screen.getByRole('button', { name: 'Confirmar fechamento' }));

        expect(await screen.findByText('Caixa de Op Beto fechado')).toBeInTheDocument();
        expect(screen.getByText('Esperado na gaveta')).toBeInTheDocument();
        expect(corpoDe('POST', '/caixa/sessao/20/fechar')).toEqual({ valorFechamentoInformado: 140, observacao: null });
    });

    test('caixa aberto pelo administrador também aparece para o gerente fechar', async () => {
        servidorDeCaixas(GERENTE_ID, () => [{ ...CAIXA_DO_BETO, id: 21, operadorId: 'a1', operadorNome: 'Dona Maria' }]);
        await abrirAbaCaixas('Gerente Ana');

        const linha = (await screen.findByText(/Caixa aberto desde 08:00/)).closest('li');
        expect(within(linha).getByText('Dona Maria')).toBeInTheDocument();
        expect(within(linha).getByRole('button', { name: 'Fechar caixa' })).toBeInTheDocument();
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

describe('produtos', () => {
    const GERENTE_ID = { ...GERENTE, id: 'g1', lojaId: 1 };

    const REFRI = {
        id: 7, nome: 'Refrigerante', codigoBarras: '789001', codigoBarrasFardo: '1789001',
        unidadesPorFardo: 6, quantidade: 30, valorVenda: 10,
    };

    function servidorDeProdutos(me = GERENTE_ID, extras = {}) {
        servidor({
            me,
            extras: {
                '/produtos/codigo-barras/789001': () => json(200, REFRI),
                '/produtos/codigo-barras/1789001': () => json(200, REFRI),
                ...extras,
            },
        });
    }

    async function abrirAbaProdutos(nome = 'Gerente Ana') {
        render(<App />);
        await screen.findByText(nome);
        fireEvent.click(screen.getByRole('button', { name: 'Produtos' }));
    }

    async function ler(codigo) {
        const leitor = screen.getByLabelText('Código de barras ou nome do produto');
        fireEvent.change(leitor, { target: { value: codigo } });
        fireEvent.submit(leitor.closest('form'));
        await waitFor(() => expect(leitor).toHaveValue(''));
    }

    function corpoDe(rota) {
        const chamada = fetch.mock.calls.find(([url, options]) => url.endsWith(rota) && options?.method === 'POST');
        return chamada && JSON.parse(chamada[1].body);
    }

    test('código novo abre o cadastro com o código preenchido e cadastra o produto', async () => {
        servidorDeProdutos(GERENTE_ID, {
            '/produtos': () => json(201, { nome: 'Café 500g', quantidade: 12 }),
        });
        await abrirAbaProdutos();

        await ler('7891234');

        expect(await screen.findByLabelText('Código de barras')).toHaveValue('7891234');
        fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Café 500g' } });
        fireEvent.change(screen.getByLabelText('Valor de compra'), { target: { value: '9,50' } });
        fireEvent.change(screen.getByLabelText('Valor de venda'), { target: { value: '15' } });
        fireEvent.change(screen.getByLabelText('Estoque inicial (unidades)'), { target: { value: '12' } });
        fireEvent.click(screen.getByRole('button', { name: 'Cadastrar produto' }));

        expect(await screen.findByText('Produto Café 500g cadastrado com 12 unidade(s) em estoque.')).toBeInTheDocument();
        expect(corpoDe('/produtos')).toEqual({
            nome: 'Café 500g', codigoBarras: '7891234', quantidade: 12, valorCompra: 9.5, valorVenda: 15,
            codigoBarrasFardo: null, unidadesPorFardo: null, valorVendaFardo: null,
        });
    });

    test('cada leitura soma na entrada, o código do fardo conta como fardo e a entrada é registrada', async () => {
        servidorDeProdutos(GERENTE_ID, {
            '/estoque/entradas': () => json(200, { totalUnidades: 8, itens: [{}, {}] }),
        });
        await abrirAbaProdutos();

        await ler('789001');
        await ler('789001');
        await ler('1789001');

        const quantidades = screen.getAllByLabelText('Quantidade de Refrigerante');
        expect(quantidades.map((campo) => campo.value)).toEqual(['2', '1']);
        expect(screen.getByText(/Fardo com 6 un\./)).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Registrar entrada (8 un.)' }));

        expect(await screen.findByText('Entrada registrada: 8 unidade(s) em 2 produto(s).')).toBeInTheDocument();
        expect(corpoDe('/estoque/entradas')).toEqual({
            itens: [{ codigo: '789001', quantidade: 2 }, { codigo: '1789001', quantidade: 1 }],
            observacao: null,
        });
    });

    test('ajuste de inventário mostra o estoque atual e exige o motivo', async () => {
        servidorDeProdutos(GERENTE_ID, {
            '/estoque/ajustes': () => json(200, { nome: 'Refrigerante', quantidadeAnterior: 30, quantidadeContada: 27 }),
        });
        await abrirAbaProdutos();
        fireEvent.click(screen.getByRole('button', { name: 'Ajuste de inventário' }));

        await ler('789001');

        expect(screen.getByText(/Estoque no sistema: 30 unidade\(s\)/)).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText('Quantidade contada'), { target: { value: '27' } });
        fireEvent.click(screen.getByRole('button', { name: 'Salvar ajuste' }));
        expect(screen.getByText(/Informe o motivo do ajuste/)).toBeInTheDocument();
        expect(corpoDe('/estoque/ajustes')).toBeUndefined();

        fireEvent.change(screen.getByLabelText('Motivo'), { target: { value: 'Garrafas quebradas' } });
        fireEvent.click(screen.getByRole('button', { name: 'Salvar ajuste' }));

        expect(await screen.findByText('Estoque de Refrigerante ajustado de 30 para 27.')).toBeInTheDocument();
        expect(corpoDe('/estoque/ajustes')).toEqual({ produtoId: 7, quantidadeContada: 27, motivo: 'Garrafas quebradas' });
    });

    test('texto com letras busca pelo nome e deixa escolher o produto', async () => {
        servidorDeProdutos(GERENTE_ID, {
            '/produtos/buscar': () => json(200, [REFRI, { ...REFRI, id: 8, nome: 'Refrigerante Zero', codigoBarras: '789009' }]),
        });
        await abrirAbaProdutos();

        // Com vários resultados, o texto fica no campo até escolher
        const leitor = screen.getByLabelText('Código de barras ou nome do produto');
        fireEvent.change(leitor, { target: { value: 'refri' } });
        fireEvent.submit(leitor.closest('form'));
        fireEvent.click(await screen.findByRole('button', { name: /Refrigerante Zero/ }));

        expect(screen.getByLabelText('Quantidade de Refrigerante Zero')).toHaveValue('1');
    });

    test('gerente não escolhe loja; administrador troca e a aba Caixas acompanha', async () => {
        servidorDeProdutos({ ...ADMIN, id: 'a1', lojaId: 1 }, {
            '/auth/loja-ativa': () => json(200, { accessToken: 'a-loja2', refreshToken: 'r-loja2' }),
            '/usuarios': () => json(200, { content: [] }),
            '/caixa/sessoes-abertas': () => json(200, []),
            '/caixa/sangria/pendentes': () => json(200, []),
        });
        await abrirAbaProdutos('Dona Maria');

        fireEvent.change(screen.getByRole('combobox'), { target: { value: '2' } });
        await waitFor(() => {
            expect(JSON.parse(localStorage.getItem('admin_tokens'))).toEqual({ access: 'a-loja2', refresh: 'r-loja2' });
        });
        fireEvent.click(screen.getByRole('button', { name: 'Caixas' }));

        await waitFor(() => expect(screen.getByRole('combobox')).toHaveValue('2'));
    });
});

describe('estoque', () => {
    const POSICAO = {
        lojas: [1, 2],
        estoqueBaixoAte: 5,
        totais: { produtos: 3, unidades: 43, valorEmEstoque: 203, valorDeVenda: 407.5, comEstoqueBaixo: 1, semEstoque: 1 },
        totalEncontrados: 3,
        itens: [
            { produtoId: 2, lojaId: 1, loja: 'Centro', nome: 'Água', codigoBarras: '789002', estoqueUnidades: 3,
                unidadesPorFardo: null, valorCompra: 1, valorVenda: 2.5, valorEmEstoque: 3, estoqueBaixo: true },
            { produtoId: 1, lojaId: 1, loja: 'Centro', nome: 'Refrigerante', codigoBarras: '789001', estoqueUnidades: 30,
                unidadesPorFardo: 6, valorCompra: 5, valorVenda: 10, valorEmEstoque: 150, estoqueBaixo: false },
        ],
    };

    function chamadasDaPosicao() {
        return fetch.mock.calls.map(([url]) => url).filter((url) => url.includes('/estoque/posicao'));
    }

    test('administrador vê os totais e os produtos de todas as lojas e filtra', async () => {
        servidor({ extras: { '/estoque/posicao': () => json(200, POSICAO) } });
        render(<App />);
        await screen.findByText('Dona Maria');
        fireEvent.click(screen.getByRole('button', { name: 'Estoque' }));

        expect(await screen.findByText(/203,00/)).toBeInTheDocument();
        expect(screen.getByText('5 fardo(s) de 6')).toBeInTheDocument();
        expect(screen.getByText('3 un.')).toHaveClass('text-yellow-400');
        expect(chamadasDaPosicao().at(-1)).not.toContain('lojaId');

        fireEvent.change(screen.getByRole('combobox'), { target: { value: '2' } });
        fireEvent.click(screen.getByLabelText('Só estoque baixo'));

        await waitFor(() => {
            const ultima = new URL(chamadasDaPosicao().at(-1)).searchParams;
            expect(ultima.get('lojaId')).toBe('2');
            expect(ultima.get('apenasBaixo')).toBe('true');
        });
    });

    test('gerente vê o estoque da própria loja, sem escolher loja', async () => {
        servidor({ me: GERENTE, extras: { '/estoque/posicao': () => json(200, POSICAO) } });
        render(<App />);
        await screen.findByText('Gerente Ana');
        fireEvent.click(screen.getByRole('button', { name: 'Estoque' }));

        expect(await screen.findByText('Refrigerante')).toBeInTheDocument();
        expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    });
});

describe('relatórios', () => {
    const SAIDAS = {
        inicio: '2026-12-02', fim: '2026-12-08', lojas: [1],
        totais: { vendidas: 10, perdas: 7, estornadas: 1, saidaLiquida: 16, custoEstimado: 60 },
        totalProdutos: 1,
        porProduto: [{ produtoId: 1, lojaId: 1, loja: 'Centro', nome: 'Refrigerante', codigoBarras: '789001',
            vendidas: 10, perdas: 2, estornadas: 1, saidaLiquida: 11, custoEstimado: 55 }],
        perdas: [{ dataHora: '2026-12-08T13:05:00', lojaId: 1, loja: 'Centro', produtoId: 1, nome: 'Refrigerante',
            unidades: 2, operador: 'Gerente Ana', observacao: 'Garrafa quebrada' }],
    };

    async function abrirRelatorios(porSaidas) {
        servidor({ extras: { '/estoque/saidas': porSaidas } });
        render(<App />);
        await screen.findByText('Dona Maria');
        fireEvent.click(screen.getByRole('button', { name: 'Relatórios' }));
    }

    test('mostra os totais, as saídas por produto e as perdas com a observação', async () => {
        await abrirRelatorios(() => json(200, SAIDAS));

        expect(await screen.findByText('Garrafa quebrada')).toBeInTheDocument();
        expect(screen.getByText('08/12/2026 13:05')).toBeInTheDocument();
        expect(screen.getByRole('columnheader', { name: 'Saída líquida' })).toBeInTheDocument();
        expect(screen.getByText('16')).toBeInTheDocument();
    });

    test('período acima do plano mostra o convite para upgrade', async () => {
        await abrirRelatorios((url) => diasDoPeriodo(url) > 30
            ? json(422, {
                Message: 'Seu plano mostra os últimos 30 dias. Faça upgrade para ver um histórico maior.',
                Acao: 'FAZER_UPGRADE',
            })
            : json(200, SAIDAS));
        await screen.findByText('Garrafa quebrada');

        fireEvent.click(screen.getByRole('button', { name: '90 dias' }));

        expect(await screen.findByText(/Faça upgrade para ver um histórico maior/)).toBeInTheDocument();
    });
});

describe('usuários e lojas', () => {
    const ADMIN_LOJA = { ...ADMIN, id: 'a1', lojaId: 1 };

    const PLANO_CHEIO = {
        ...PLANO, plano: 'BASICO',
        limites: { lojas: 1, usuariosAtivos: 3, caixasAbertos: 1 },
        uso: { lojas: 1, usuariosAtivos: 3, caixasAbertos: 0 },
    };

    function corpoDe(metodo, rota) {
        const chamada = fetch.mock.calls.find(([url, options]) => url.endsWith(rota) && options?.method === metodo);
        return chamada && JSON.parse(chamada[1].body);
    }

    async function abrirAba(nome) {
        render(<App />);
        await screen.findByText('Dona Maria');
        fireEvent.click(screen.getByRole('button', { name: nome }));
    }

    test('gerente não vê as abas de usuários e lojas', async () => {
        servidor({ me: GERENTE });
        render(<App />);
        await screen.findByText('Gerente Ana');

        expect(screen.queryByRole('button', { name: 'Usuários' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Lojas' })).not.toBeInTheDocument();
    });

    test('administrador cria um gerente na loja ativa', async () => {
        servidor({
            me: ADMIN_LOJA,
            extras: {
                '/usuarios': (url, options) => options.method === 'POST'
                    ? json(201, { id: 'g9', username: 'Ana Paula', role: 'GERENTE', ativo: true })
                    : json(200, { content: [{ id: 'o1', username: 'Op Beto', email: 'beto@loja.com', role: 'OPERADOR', ativo: true }] }),
            },
        });
        await abrirAba('Usuários');

        expect(await screen.findByText('Op Beto')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Novo usuário' }));
        fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Ana Paula' } });
        fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ana@loja.com' } });
        fireEvent.change(screen.getByLabelText('Senha inicial (mínimo 8 caracteres)'), { target: { value: 'curta' } });
        fireEvent.change(screen.getByLabelText('Papel'), { target: { value: 'GERENTE' } });
        fireEvent.click(screen.getByRole('button', { name: 'Criar usuário' }));

        expect(screen.getByText('A senha inicial precisa ter pelo menos 8 caracteres.')).toBeInTheDocument();
        expect(corpoDe('POST', '/usuarios')).toBeUndefined();

        fireEvent.change(screen.getByLabelText('Senha inicial (mínimo 8 caracteres)'), { target: { value: 'senha-forte' } });
        fireEvent.click(screen.getByRole('button', { name: 'Criar usuário' }));

        expect(await screen.findByText(/Gerente Ana Paula criado em Centro/)).toBeInTheDocument();
        expect(corpoDe('POST', '/usuarios')).toEqual({
            username: 'Ana Paula', email: 'ana@loja.com', password: 'senha-forte', role: 'GERENTE', lojaId: 1,
        });
    });

    test('limite de usuários do plano aparece como convite para upgrade', async () => {
        servidor({
            me: ADMIN_LOJA,
            plano: PLANO_CHEIO,
            extras: {
                '/usuarios': (url, options) => options.method === 'POST'
                    ? json(422, {
                        Message: 'Seu plano permite 3 usuários ativos. Faça upgrade para ter mais usuários.',
                        Acao: 'FAZER_UPGRADE',
                    })
                    : json(200, { content: [] }),
            },
        });
        await abrirAba('Usuários');

        expect(await screen.findByText(/3 de 3 usuários ativos no plano — limite atingido/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Novo usuário' }));
        fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Novo' } });
        fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'novo@loja.com' } });
        fireEvent.change(screen.getByLabelText('Senha inicial (mínimo 8 caracteres)'), { target: { value: 'senha-forte' } });
        fireEvent.click(screen.getByRole('button', { name: 'Criar usuário' }));

        const aviso = await screen.findByText(/Faça upgrade para ter mais usuários/);
        expect(aviso.closest('div')).toHaveClass('text-blue-400');
    });

    test('desativar usuário com caixa aberto mostra a orientação da API', async () => {
        servidor({
            me: ADMIN_LOJA,
            extras: {
                '/usuarios': () => json(200, { content: [{ id: 'o1', username: 'Op Beto', email: 'b@l.com', role: 'OPERADOR', ativo: true }] }),
                '/usuarios/o1/desativar': () => json(422, { Message: 'Feche o caixa do usuário antes de desativá-lo.' }),
            },
        });
        await abrirAba('Usuários');

        fireEvent.click(await screen.findByRole('button', { name: 'Desativar Op Beto' }));

        expect(await screen.findByText('Feche o caixa do usuário antes de desativá-lo.')).toBeInTheDocument();
        expect(fetch.mock.calls.some(([url, options]) => url.endsWith('/usuarios/o1/desativar') && options.method === 'PATCH')).toBe(true);
    });

    test('administrador cria loja e liga o compartilhamento; a loja nova entra na lista', async () => {
        let lojas = [{ id: 1, nome: 'Centro', compartilhamentoHabilitado: false }];
        servidor({
            me: ADMIN_LOJA,
            extras: {
                '/lojas': (url, options) => {
                    if (options.method === 'POST') {
                        const nova = { id: 3, nome: JSON.parse(options.body).nome, compartilhamentoHabilitado: false };
                        lojas = [...lojas, nova];
                        return json(201, nova);
                    }
                    return json(200, lojas);
                },
                '/lojas/1/compartilhamento': (url, options) => {
                    lojas = lojas.map((l) => (l.id === 1 ? { ...l, compartilhamentoHabilitado: JSON.parse(options.body).habilitado } : l));
                    return json(200, lojas[0]);
                },
            },
        });
        await abrirAba('Lojas');

        fireEvent.change(screen.getByLabelText('Nome da nova loja'), { target: { value: 'Loja Praia' } });
        fireEvent.click(screen.getByRole('button', { name: 'Criar loja' }));

        expect(await screen.findByText(/Loja Loja Praia criada/)).toBeInTheDocument();
        expect(await screen.findByText('Loja Praia')).toBeInTheDocument();

        fireEvent.click(screen.getByLabelText('Compartilhamento de Centro'));

        expect(await screen.findByText('Compartilhamento ligado em Centro.')).toBeInTheDocument();
        expect(corpoDe('PATCH', '/lojas/1/compartilhamento')).toEqual({ habilitado: true });
    });
});

describe('pix', () => {
    const PLANO_COM_PIX = { ...PLANO, limites: { pixIntegrado: true }, uso: {} };

    const PENDENTE = { id: 7, nome: 'Mercado Bom Preço', status: 'PENDENTE', padrao: true, lojas: [{ id: 1, nome: 'Centro', vinculoProprio: false }, { id: 2, nome: 'Bairro', vinculoProprio: false }] };

    function chamada(metodo, rota) {
        return fetch.mock.calls.find(([url, options]) => url.endsWith(rota) && options?.method === metodo);
    }

    async function abrirPix() {
        render(<App />);
        await screen.findByText('Dona Maria');
        fireEvent.click(screen.getByRole('button', { name: 'Pix' }));
    }

    test('gerente não vê a aba Pix', async () => {
        servidor({ me: GERENTE });
        render(<App />);
        await screen.findByText('Gerente Ana');

        expect(screen.queryByRole('button', { name: 'Pix' })).not.toBeInTheDocument();
    });

    test('plano sem Pix mostra o convite para upgrade e não deixa cadastrar', async () => {
        servidor({ plano: { ...PLANO, limites: { pixIntegrado: false } }, extras: { '/pagamentos/recebedores': () => json(200, []) } });
        await abrirPix();

        expect(await screen.findByText(/Seu plano não inclui Pix integrado/)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Criar recebedor' })).not.toBeInTheDocument();
    });

    test('cria o recebedor e abre o cadastro na Stripe com um link novo', async () => {
        let recebedores = [];
        servidor({
            plano: PLANO_COM_PIX,
            extras: {
                '/pagamentos/recebedores': (url, options) => {
                    if (options.method === 'POST') {
                        recebedores = [PENDENTE];
                        return json(201, PENDENTE);
                    }
                    return json(200, recebedores);
                },
                '/pagamentos/recebedores/7/link-cadastro': () => json(200, { url: 'https://connect.stripe.com/setup/x' }),
            },
        });
        await abrirPix();
        expect(await screen.findByText(/Nenhum recebedor cadastrado/)).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText('Nome do recebedor'), { target: { value: ' Mercado Bom Preço ' } });
        fireEvent.change(screen.getByLabelText('E-mail do responsável'), { target: { value: 'fin@loja.com' } });
        fireEvent.click(screen.getByRole('button', { name: 'Criar recebedor' }));

        expect(await screen.findByText(/Recebedor Mercado Bom Preço criado/)).toBeInTheDocument();
        expect(JSON.parse(chamada('POST', '/pagamentos/recebedores')[1].body)).toEqual({ nome: 'Mercado Bom Preço', email: 'fin@loja.com' });
        expect(await screen.findByText('Cadastro pendente')).toBeInTheDocument();
        expect(screen.getByText('Padrão da conta')).toBeInTheDocument();
        expect(screen.getByText('Recebe em: Centro, Bairro')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Cadastro na Stripe' }));

        await waitFor(() => expect(navigateTo).toHaveBeenCalledWith('https://connect.stripe.com/setup/x'));
    });

    test('loja escolhe um recebedor próprio e o outro vira padrão', async () => {
        const ativo = { ...PENDENTE, status: 'ATIVO' };
        const outro = { id: 8, nome: 'Filial Ltda', status: 'ATIVO', padrao: false, lojas: [] };
        servidor({
            plano: PLANO_COM_PIX,
            extras: {
                '/pagamentos/recebedores': () => json(200, [ativo, outro]),
                '/pagamentos/recebedores/lojas/2': () => json(204, null),
                '/pagamentos/recebedores/8/padrao': () => json(200, { ...outro, padrao: true }),
            },
        });
        await abrirPix();
        expect(await screen.findByRole('button', { name: 'Tornar padrão' })).toBeInTheDocument();
        expect(screen.getAllByText('Recebendo Pix')).toHaveLength(2);
        expect(screen.queryByRole('button', { name: 'Cadastro na Stripe' })).not.toBeInTheDocument();

        fireEvent.change(screen.getByLabelText('Recebedor de Bairro'), { target: { value: '8' } });
        expect(await screen.findByText('Recebimento de Bairro atualizado.')).toBeInTheDocument();
        expect(JSON.parse(chamada('PATCH', '/pagamentos/recebedores/lojas/2')[1].body)).toEqual({ recebedorId: 8 });

        fireEvent.change(screen.getByLabelText('Recebedor de Bairro'), { target: { value: '' } });
        await waitFor(() => {
            const corpos = fetch.mock.calls
                .filter(([url, options]) => url.endsWith('/lojas/2') && options?.method === 'PATCH')
                .map(([, options]) => JSON.parse(options.body));
            expect(corpos.at(-1)).toEqual({ recebedorId: null });
        });

        await waitFor(() => expect(screen.getByRole('button', { name: 'Tornar padrão' })).toBeEnabled());
        fireEvent.click(screen.getByRole('button', { name: 'Tornar padrão' }));
        expect(await screen.findByText('Filial Ltda agora é o recebedor padrão da conta.')).toBeInTheDocument();
    });

    test('falha ao falar com a Stripe mostra a orientação da API', async () => {
        servidor({
            plano: PLANO_COM_PIX,
            extras: {
                '/pagamentos/recebedores': () => json(200, [PENDENTE]),
                '/pagamentos/recebedores/7/link-cadastro': () => json(502, {
                    Message: 'Não foi possível falar com a Stripe agora. Tente novamente em instantes.',
                }),
            },
        });
        await abrirPix();
        fireEvent.click(await screen.findByRole('button', { name: 'Cadastro na Stripe' }));

        expect(await screen.findByText(/Não foi possível falar com a Stripe agora/)).toBeInTheDocument();
        expect(navigateTo).not.toHaveBeenCalled();
    });
});

describe('volta da página da Stripe', () => {
    const PLANO_COM_PIX = { ...PLANO, limites: { pixIntegrado: true }, uso: {} };
    const STORES = [{ id: 1, nome: 'Centro' }];

    test('na volta do cadastro atualiza a situação e avisa o resultado', async () => {
        servidor({
            extras: {
                '/pagamentos/recebedores/7/sincronizar': () => json(200, { id: 7, nome: 'Mercado', status: 'EM_ANALISE' }),
                '/pagamentos/recebedores': () => json(200, [{ id: 7, nome: 'Mercado', status: 'EM_ANALISE', padrao: true, lojas: [] }]),
            },
        });

        const tratada = jest.fn();
        render(<PixPage plan={PLANO_COM_PIX} stores={STORES} pixReturn={{ mode: 'retorno', recebedorId: 7 }} onPixReturnHandled={tratada} />);

        expect(await screen.findByText('Cadastro enviado. A Stripe está analisando os dados.')).toBeInTheDocument();
        expect(await screen.findByText('Em análise pela Stripe')).toBeInTheDocument();
        expect(tratada).toHaveBeenCalled();
    });

    test('link vencido gera outro e volta para a Stripe', async () => {
        servidor({
            extras: { '/pagamentos/recebedores/7/link-cadastro': () => json(200, { url: 'https://connect.stripe.com/setup/novo' }) },
        });

        render(<PixPage plan={PLANO_COM_PIX} stores={STORES} pixReturn={{ mode: 'renovar', recebedorId: 7 }} />);

        await waitFor(() => expect(navigateTo).toHaveBeenCalledWith('https://connect.stripe.com/setup/novo'));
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
