async function enviar(url, dados) {
  const resposta = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(dados)
  });
  const resultado = await resposta.json();
  if (!resposta.ok) throw new Error(resultado.erro || 'Falha ao salvar.');
  return resultado;
}

function lerFoto(arquivo) {
  if (!arquivo || !arquivo.size || arquivo.size > 2 * 1024 * 1024) {
    throw new Error('Selecione uma foto de até 2 MB.');
  }
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(leitor.result.split(',')[1]);
    leitor.onerror = () => reject(new Error('Não foi possível abrir a foto.'));
    leitor.readAsDataURL(arquivo);
  });
}

const cadastro = document.querySelector('#cadastro');
if (cadastro) {
  cadastro.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const botao = cadastro.querySelector('button');
    const aviso = cadastro.querySelector('.msg');
    botao.disabled = true;
    aviso.textContent = 'Salvando cadastro…';
    try {
      const dados = Object.fromEntries(new FormData(cadastro));
      dados.idade = Number(dados.idade);
      dados.foto = await lerFoto(dados.foto);
      await enviar('/api/animais', dados);
      location.assign('/animais?cadastro=ok');
    } catch (erro) {
      aviso.textContent = erro.message;
      botao.disabled = false;
    }
  });
}

function mostrarIdade(meses) {
  if (meses < 12) return meses + (meses === 1 ? ' mês' : ' meses');
  const anos = Math.floor(meses / 12);
  const resto = meses % 12;
  return anos + (anos === 1 ? ' ano' : ' anos') + (resto ? ' e ' + mostrarIdade(resto) : '');
}

async function carregarAnimais() {
  const resposta = await fetch('/api/animais');
  if (!resposta.ok) throw new Error('Não foi possível carregar os animais.');
  return resposta.json();
}

async function mostrarRecentes(conteiner) {
  try {
    const animais = await carregarAnimais();
    for (const animal of animais.slice(0, 3)) {
      const link = document.createElement('a');
      link.href = '/animais#animal-' + animal.id;
      const foto = document.createElement('img');
      foto.src = animal.foto;
      foto.alt = '';
      const nome = document.createElement('strong');
      nome.textContent = animal.nome;
      const idade = document.createElement('small');
      idade.textContent = mostrarIdade(animal.idade);
      link.append(foto, nome, idade);
      conteiner.append(link);
    }
    if (!animais.length) conteiner.textContent = 'Ainda não há animais cadastrados.';
  } catch (erro) {
    conteiner.textContent = 'Não foi possível carregar os perfis. Atualize a página para tentar novamente.';
  }
}

function normalizarBusca(texto) {
  return texto.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

async function iniciarLista() {
  const lista = document.querySelector('#lista');
  const aviso = document.querySelector('#aviso');
  const filtro = document.querySelector('#filtro');
  const dialogo = document.querySelector('#dialogo');
  const interesse = document.querySelector('#interesse');
  const msg = interesse.querySelector('.msg');
  const botao = interesse.querySelector('.btn');
  let selecionado;
  function abrir(animal) {
    selecionado = animal.id;
    interesse.reset();
    msg.textContent = '';
    botao.disabled = false;
    dialogo.querySelector('h2').textContent = 'Interesse em ' + animal.nome;
    dialogo.showModal();
  }
  document.querySelector('#fechar').onclick = () => dialogo.close();
  interesse.onsubmit = async (evento) => {
    evento.preventDefault();
    const alvo = selecionado;
    const dados = Object.fromEntries(new FormData(interesse));
    botao.disabled = true;
    try {
      await enviar('/api/interesses', { ...dados, animal_id: alvo });
      if (alvo === selecionado) msg.textContent = 'Interesse registrado. Obrigado pelo contato!';
    } catch (erro) {
      if (alvo === selecionado) {
        msg.textContent = erro.message;
        botao.disabled = false;
      }
    }
  };
  try {
    const animais = await carregarAnimais();
    const termo = (new URLSearchParams(location.search).get('q') || '').trim();
    document.querySelector('.search input').value = termo;
    const resumo = document.querySelector('#resumo-busca');
    resumo.hidden = !termo;
    resumo.querySelector('strong').textContent = termo;
    const palavras = normalizarBusca(termo).split(/\s+/).filter(Boolean);
    function desenhar() {
      lista.replaceChildren();
      const resultados = animais.filter(animal => {
        const perfil = normalizarBusca([animal.nome, animal.especie, animal.localizacao].join(' '));
        return (!filtro.value || animal.especie === filtro.value) &&
          palavras.every(palavra => perfil.includes(palavra));
      });
      document.querySelector('#total').textContent = resultados.length === 1
        ? '1 animal encontrado' : resultados.length + ' animais encontrados';
      for (const animal of resultados) {
        const card = document.querySelector('#modelo').content.cloneNode(true);
        card.querySelector('.card').id = 'animal-' + animal.id;
        const foto = card.querySelector('img');
        foto.src = animal.foto;
        foto.alt = 'Foto de ' + animal.nome;
        card.querySelector('h3').textContent = animal.nome;
        card.querySelector('.animal-tipo').textContent = animal.especie + ' · ' + animal.sexo;
        card.querySelector('.meta').textContent = mostrarIdade(animal.idade) + ' · ' + animal.localizacao;
        card.querySelector('.bio').textContent = animal.descricao;
        const acao = card.querySelector('button');
        acao.setAttribute('aria-label', 'Tenho interesse em ' + animal.nome);
        acao.onclick = () => abrir(animal);
        lista.append(card);
      }
      if (!lista.children.length) lista.textContent = 'Tente outro nome, cidade ou espécie.';
    }
    filtro.onchange = desenhar;
    desenhar();
    if (/^#animal-\d+$/.test(location.hash)) {
      document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'center' });
    }
    if (new URLSearchParams(location.search).get('cadastro') === 'ok') {
      aviso.textContent = 'Animal cadastrado! O novo perfil já está disponível.';
      history.replaceState(null, '', '/animais');
    }
  } catch {
    aviso.textContent = 'Não foi possível carregar os animais. Atualize a página para tentar novamente.';
  }
}
if (document.querySelector('#lista')) iniciarLista();

const recentes = document.querySelector('#recentes');
if (recentes) mostrarRecentes(recentes);
