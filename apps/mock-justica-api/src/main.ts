import { createServer, IncomingMessage, ServerResponse } from 'node:http';

type IndividuoComPendencia = {
  cpf: string;
  nome: string;
  idade: number;
  pendencias: string[];
};

const dadosMockados: IndividuoComPendencia[] = [
  {
    cpf: '55601898049',
    nome: 'João da Silva',
    idade: 42,
    pendencias: ['Processo trabalhista em aberto', 'Dívida ativa municipal'],
  },
  {
    cpf: '98765432100',
    nome: 'Maria Oliveira',
    idade: 35,
    pendencias: ['Execução fiscal', 'Pendência em tribunal civil'],
  },
  {
    cpf: '11122233344',
    nome: 'Carlos Souza',
    idade: 50,
    pendencias: ['Ação judicial por inadimplência'],
  },
  {
    cpf: '74704364054',
    nome: 'João da Silva',
    idade: 42,
    pendencias: ['Processo trabalhista em aberto', 'Dívida ativa municipal'],
  },
 
];

const PORT = Number(process.env.PORT ?? 3333);

function writeJson(
  response: ServerResponse<IncomingMessage>,
  statusCode: number,
  body: unknown
): void {
  response.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
}

const server = createServer((request, response) => {
  const method = request.method ?? 'GET';
  const url = request.url ?? '/';

  if (method === 'GET' && url === '/health') {
    writeJson(response, 200, { ok: true });
    return;
  }

  if (method === 'GET' && url === '/individuos-pendencias') {
    writeJson(response, 200, dadosMockados);
    return;
  }

  writeJson(response, 404, {
    error: 'Not Found',
    availableRoutes: ['GET /health', 'GET /individuos-pendencias'],
  });
});

server.listen(PORT, () => {
  console.log(`Mock API rodando em http://localhost:${PORT}`);
});
