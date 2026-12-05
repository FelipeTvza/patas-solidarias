import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('.', import.meta.url));
const dados = join(raiz, 'dados');
mkdirSync(join(dados, 'fotos'), { recursive: true });
const db = new DatabaseSync(join(dados, 'patas.sqlite3'));
db.exec(readFileSync(join(raiz, 'banco.sql'), 'utf8'));

const inserir = db.prepare(`INSERT INTO animais
  (nome, especie, idade, sexo, localizacao, descricao, foto)
  VALUES (?, ?, ?, ?, ?, ?, ?)`);
if (!db.prepare('SELECT 1 FROM animais LIMIT 1').get()) {
  const exemplos = [
    ['Rex', 'Cachorro', 24, 'Macho', 'Guarulhos', 'Adora passear e descansar perto de quem faz carinho.', '/publico/imagens/rex.jpg'],
    ['Thor', 'Cachorro', 12, 'Macho', 'Guarulhos', 'Curioso e brincalhão, gosta de correr atrás da bolinha.', '/publico/imagens/thor.jpg'],
    ['Mimi', 'Gato', 6, 'Fêmea', 'Guarulhos', 'Uma gatinha tranquila que procura uma casa com janelas teladas.', '/publico/imagens/mimi.jpg']
  ];
  db.exec('BEGIN');
  try {
    for (const animal of exemplos) inserir.run(...animal);
    db.exec('COMMIT');
  } catch (erro) {
    db.exec('ROLLBACK');
    throw erro;
  }
}

class ErroFormulario extends Error {}

function texto(valor, campo, maximo) {
  if (typeof valor !== 'string' || !valor.trim() || valor.trim().length > maximo) {
    throw new ErroFormulario('Confira o campo ' + campo + '.');
  }
  return valor.trim();
}

function cadastrarAnimal(form) {
  const nome = texto(form.nome, 'nome', 100);
  const local = texto(form.localizacao, 'localização', 150);
  const descricao = texto(form.descricao, 'descrição', 1200);
  if (!['Cachorro', 'Gato', 'Outro'].includes(form.especie) ||
      !['Macho', 'Fêmea', 'Desconhecido'].includes(form.sexo)) {
    throw new ErroFormulario('Selecione a espécie e o sexo.');
  }
  if (!Number.isInteger(form.idade) || form.idade < 0 || form.idade > 600) {
    throw new ErroFormulario('Informe a idade aproximada, de 0 a 600 meses.');
  }
  const foto = Buffer.from(texto(form.foto, 'foto', 2800000), 'base64');
  const png = foto.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));
  const jpg = foto.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'));
  if ((!png && !jpg) || foto.length > 2 * 1024 * 1024) {
    throw new ErroFormulario('Escolha uma foto JPG ou PNG de até 2 MB.');
  }
  const arquivo = randomUUID() + (png ? '.png' : '.jpg');
  const destino = join(dados, 'fotos', arquivo);
  writeFileSync(destino, foto, { flag: 'wx' });
  try {
    const registro = inserir.run(nome, form.especie, form.idade, form.sexo, local, descricao, '/fotos/' + arquivo);
    return { id: Number(registro.lastInsertRowid) };
  } catch (erro) {
    rmSync(destino, { force: true });
    throw erro;
  }
}

function registrarInteresse(form) {
  const nome = texto(form.nome, 'nome', 100);
  const email = texto(form.email, 'e-mail', 254);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ErroFormulario('Confira o e-mail.');
  if (!Number.isInteger(form.animal_id) || !db.prepare('SELECT id FROM animais WHERE id = ?').get(form.animal_id)) {
    throw new ErroFormulario('Animal não encontrado.');
  }
  db.prepare(`INSERT INTO interesses (animal_id, nome, email) VALUES (?, ?, ?)
    ON CONFLICT (animal_id, email) DO NOTHING`).run(form.animal_id, nome, email);
  return { mensagem: 'Interesse registrado.' };
}

async function lerFormulario(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw new ErroFormulario('Envie JSON.');
  let tamanho = 0;
  const partes = [];
  for await (const parte of req) {
    tamanho += parte.length;
    if (tamanho > 2900000) throw new ErroFormulario('O arquivo excedeu o limite.');
    partes.push(parte);
  }
  try {
    const valor = JSON.parse(Buffer.concat(partes).toString());
    if (!valor || typeof valor !== 'object' || Array.isArray(valor)) throw new Error();
    return valor;
  } catch {
    throw new ErroFormulario('Formulário inválido.');
  }
}

const paginas = new Map([['/', 'inicio.html'], ['/cadastro', 'cadastro.html'], ['/animais', 'animais.html']]);
const tipos = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff': 'font/woff' };

function responderJSON(res, status, valor) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(valor));
}

const servidor = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    const rota = new URL(req.url, 'http://localhost').pathname;
    if (req.method === 'GET' && rota === '/api/animais') {
      const animais = db.prepare('SELECT * FROM animais ORDER BY id DESC').all();
      return responderJSON(res, 200, animais);
    }
    if (req.method === 'POST' && ['/api/animais', '/api/interesses'].includes(rota)) {
      const form = await lerFormulario(req);
      const resultado = rota === '/api/animais' ? cadastrarAnimal(form) : registrarInteresse(form);
      return responderJSON(res, 201, resultado);
    }
    let arquivo;
    if (paginas.has(rota)) arquivo = join(raiz, 'paginas', paginas.get(rota));
    else if (/^\/publico\/((imagens|fontes)\/)?[a-z0-9_-]+\.(css|js|jpg|png|woff)$/.test(rota)) arquivo = join(raiz, rota);
    else if (/^\/fotos\/[a-f0-9-]{36}\.(jpg|png)$/.test(rota)) arquivo = join(dados, rota);
    if (req.method !== 'GET' || !arquivo) return responderJSON(res, 404, { erro: 'Página não encontrada.' });
    const conteudo = readFileSync(arquivo);
    res.writeHead(200, { 'Content-Type': tipos[extname(arquivo)] });
    res.end(conteudo);
  } catch (erro) {
    if (erro instanceof ErroFormulario) return responderJSON(res, 400, { erro: erro.message });
    if (erro.code === 'ENOENT') return responderJSON(res, 404, { erro: 'Arquivo não encontrado.' });
    console.error(erro);
    responderJSON(res, 500, { erro: 'Falha no servidor. Tente novamente.' });
  }
});

const porta = Number(process.env.PORT || 8000);
servidor.listen(porta, '127.0.0.1', () => console.log('Patas Solidárias em http://127.0.0.1:' + porta));
