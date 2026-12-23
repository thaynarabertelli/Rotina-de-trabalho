// ===== 1. Dados (textos no localStorage, arquivos no IndexedDB) =====
const CHAVE = 'rotinaDeTrabalho';
const dadosVazios = () => ({ entregas: [], diario: [], metas: [], focos: {}, top3: {}, salarios: {}, portfolio: [], feedbacks: [], config: {}, horas: [], cronometro: null });
let dados = dadosVazios();
try { Object.assign(dados, JSON.parse(localStorage.getItem(CHAVE))); } catch (erro) { console.warn(erro); }

function salvar() {
  try { localStorage.setItem(CHAVE, JSON.stringify(dados)); }
  catch (erro) { alert('Não foi possível salvar no navegador.'); }
}

let banco;
function abrirBanco() {
  return banco ||= new Promise((ok, falha) => {
    const pedido = indexedDB.open(CHAVE, 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore('anexos');
    pedido.onsuccess = () => ok(pedido.result);
    pedido.onerror = () => falha(pedido.error);
  });
}
async function usarAnexos(modo, operacao) {
  const db = await abrirBanco();
  return new Promise((ok, falha) => {
    const transacao = db.transaction('anexos', modo);
    const pedido = operacao(transacao.objectStore('anexos'));
    transacao.oncomplete = () => ok(pedido.result);
    transacao.onerror = transacao.onabort = () => falha(transacao.error);
  });
}

// ===== 2. Ajudantes =====
const $ = seletor => document.querySelector(seletor);
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const paraTexto = data => `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`;
const paraData = texto => new Date(texto + 'T12:00');
const somarDias = (texto, dias) => { const data = paraData(texto); data.setDate(data.getDate() + dias); return paraTexto(data); };
const hoje = () => paraTexto(new Date());
const inicioDaSemana = () => somarDias(hoje(), -((new Date().getDay() + 6) % 7));
const formatar = (texto, opcoes = { day: '2-digit', month: '2-digit' }) => paraData(texto).toLocaleDateString('pt-BR', opcoes);
const emReais = valor => Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const limpar = texto => String(texto ?? '').replace(/[&<>"']/g, letra => `&#${letra.charCodeAt(0)};`);
const botao = (acao, texto, id = '', classe = '') => `<button type="button" class="${classe}" data-acao="${acao}" data-id="${id}">${texto}</button>`;
const vazio = frase => `<p class="suave">${frase}</p>`;
const barra = porcento => `<div class="barra"><i style="width:${porcento}%"></i></div>`;
const progresso = marcos => marcos.length ? Math.round(marcos.filter(m => m.feito).length / marcos.length * 100) : 0;
const progressoGeral = () => dados.metas.length ? Math.round(dados.metas.reduce((soma, meta) => soma + progresso(meta.marcos), 0) / dados.metas.length) : 0;

function aviso(entrega) {
  if (entrega.coluna === 2) return '';
  const dias = Math.round((paraData(entrega.prazo) - paraData(hoje())) / 86400000);
  const texto = dias < 0 ? `Atrasada ${-dias}d` : dias === 0 ? 'Hoje' : dias === 1 ? 'Amanhã' : dias <= 3 ? `Em ${dias} dias` : '';
  return texto && `<span class="etiqueta alerta">${texto}</span>`;
}

// ===== 3. Estado da tela e menu =====
const telas = {
  hoje: ['Hoje', '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>'],
  entregas: ['Entregas', '<path d="M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z"/>'],
  diario: ['Diário', '<path d="M5 3h14v18H5zM9 3v18M12 8h4"/>'],
  planejamento: ['Planejar', '<path d="M4 5h16v15H4zM4 10h16M8 3v4M16 3v4"/>'],
  metas: ['Metas', '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>']
};
let telaAtual = 'hoje', aba = 'semana', projetoFiltrado = '', soConquistas = false;
let mesVisto = hoje().slice(0, 7);
let arquivosNovos = [];

// ===== 4. Telas =====
function telaHoje() {
  const hora = new Date().getHours();
  const saudacao = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
  const inicio = inicioDaSemana(), fim = somarDias(inicio, 6);
  const daSemana = dados.entregas.filter(e => e.prazo >= inicio && e.prazo <= fim);
  const abertas = dados.entregas.filter(e => e.coluna < 2).sort((a, b) => a.prazo.localeCompare(b.prazo));
  const proxima = abertas.find(e => e.prazo >= hoje());
  const diasComRegistro = new Set(dados.diario.map(r => r.data));
  let dia = diasComRegistro.has(hoje()) ? hoje() : somarDias(hoje(), -1), sequencia = 0;
  while (diasComRegistro.has(dia)) { sequencia++; dia = somarDias(dia, -1); }
  const conquistas = dados.diario.filter(r => r.conquista && r.data.startsWith(hoje().slice(0, 7))).length;
  const top3 = dados.top3[hoje()] || [];
  const numeros = [
    ['Entregas da semana', `${daSemana.filter(e => e.coluna === 2).length}/${daSemana.length}`],
    ['Próximo prazo', proxima ? formatar(proxima.prazo) : '—', proxima?.titulo],
    ['Sequência no diário', `${sequencia} dia(s)`],
    ['Conquistas do mês', conquistas]
  ];
  const alertas = abertas.filter(aviso).map(e => `<p>${aviso(e)} ${limpar(e.titulo)}</p>`).join('');

  return `<h1>${saudacao}, ${limpar(config().nome)}</h1>
  <div class="grade">${numeros.map(([nome, valor, detalhe]) => `<div class="cartao">${nome}<div class="numero">${valor}</div><span class="suave">${limpar(detalhe)}</span></div>`).join('')}</div>
  <div class="grade">
    <div class="cartao"><h3>Top 3 de hoje</h3>${[0, 1, 2].map(i => `<div class="linha" style="flex-wrap:nowrap">
      <input type="checkbox" data-top="${i}" data-campo="feito" ${top3[i]?.feito ? 'checked' : ''} aria-label="Concluída">
      <input data-top="${i}" data-campo="texto" value="${limpar(top3[i]?.texto)}" placeholder="Prioridade ${i + 1}"></div>`).join('')}</div>
    <div class="cartao"><h3>Alertas</h3>${alertas || vazio('Nenhum prazo apertado. Bom momento para adiantar algo.')}</div>
    <div class="cartao"><h3>Registro rápido</h3><textarea id="rapido" rows="3" placeholder="O que você fez hoje?"></textarea>${botao('registroRapido', 'Salvar no diário', '', 'principal')}</div>
    <div class="cartao"><h3>Metas</h3>${dados.metas.map(m => `${limpar(m.titulo)} (${progresso(m.marcos)}%)${barra(progresso(m.marcos))}`).join('') || vazio('Crie sua primeira meta na tela Metas.')}</div>
  </div>`;
}

function telaEntregas() {
  const projetos = [...new Set(dados.entregas.map(e => e.projeto))].sort();
  if (!projetos.includes(projetoFiltrado)) projetoFiltrado = '';
  const colunas = config().colunas.map((nome, numero) => {
    const cartoes = dados.entregas.filter(e => e.coluna === numero && (!projetoFiltrado || e.projeto === projetoFiltrado))
      .sort((a, b) => a.prazo.localeCompare(b.prazo))
      .map(e => `<div class="cartao"><h3>${limpar(e.titulo)}</h3>
        <div class="linha"><span class="etiqueta ${e.prioridade}">${{ alta: 'Alta', media: 'Média', baixa: 'Baixa' }[e.prioridade]}</span>${aviso(e)}</div>
        ${metaDaEntrega(e)}
        <p class="suave">${limpar(e.projeto)} | ${formatar(e.prazo)}<br>${limpar(e.notas)}</p>
        <div class="linha">${numero > 0 ? botao('voltar', 'Voltar', e.id) : ''}${numero < 2 ? botao('avancar', 'Avançar', e.id) : ''}${botao('editarEntrega', 'Editar', e.id)}${botao('excluirEntrega', 'Excluir', e.id)}</div></div>`).join('');
    return `<section><h3>${limpar(nome)}</h3>${cartoes || vazio('Nada por aqui.')}</section>`;
  }).join('');
  return `<h1>Entregas</h1><div class="linha entre">
    <select id="filtro" style="width:auto"><option value="">Todos os projetos</option>${projetos.map(p => `<option ${p === projetoFiltrado ? 'selected' : ''}>${limpar(p)}</option>`).join('')}</select>
    ${botao('editarEntrega', 'Nova entrega', '', 'principal')}</div><div class="grade">${colunas}</div>`;
}

function telaDiario() {
  const registros = dados.diario.filter(r => r.data.startsWith(mesVisto) && (!soConquistas || r.conquista))
    .sort((a, b) => b.data.localeCompare(a.data));
  const cartoes = registros.map(r => {
    const entrega = dados.entregas.find(e => e.id === r.entregaId);
    return `<article class="cartao"><div class="linha entre"><b>${formatar(r.data)} ${r.conquista ? '🏆 Conquista' : ''}</b><span>${botao('editarRegistro', 'Editar', r.id)} ${botao('excluirRegistro', 'Excluir', r.id)}</span></div>
      <p style="white-space:pre-wrap">${limpar(r.texto)}</p>
      ${entrega ? `<span class="etiqueta">${limpar(entrega.titulo)}</span>` : ''}
      ${r.mensagem ? `<blockquote>${limpar(r.mensagem)}</blockquote>` : ''}
      ${/^https?:\/\//i.test(r.link) ? `<p><a href="${limpar(r.link)}" target="_blank" rel="noopener">${limpar(r.link)}</a></p>` : ''}
      <div class="linha anexos">${(r.anexos || []).map(a => `<a data-anexo="${a.id}" data-tipo="${limpar(a.tipo)}" download="${limpar(a.nome)}">${limpar(a.nome)}</a>`).join('')}</div></article>`;
  }).join('');
  return `<h1>Diário de trabalho</h1><div class="linha entre">
    <input type="month" id="mes" value="${mesVisto}" style="width:auto">
    <label class="linha"><input type="checkbox" id="conquistas" ${soConquistas ? 'checked' : ''}> Só conquistas</label>
    <span>${botao('exportar', 'Exportar relatório')} ${botao('editarRegistro', 'Novo registro', '', 'principal')}</span></div>
    ${cartoes || vazio('Nenhum registro neste filtro. Que tal anotar o que você fez hoje?')}`;
}

function resumoDoDia(data) {
  return dados.entregas.filter(e => e.prazo === data).map(e => `<span class="etiqueta ${e.prioridade}">${limpar(e.titulo)}</span>`).join('')
    + dados.diario.filter(r => r.data === data).map(r => `<span>${r.conquista ? '🏆 ' : ''}${limpar(r.texto.slice(0, 40))}</span>`).join('');
}
const celula = (data, titulo) => `<div class="dia ${data === hoje() ? 'hoje' : ''}"><b>${titulo}</b>${resumoDoDia(data)}</div>`;

function telaPlanejamento() {
  const ano = mesVisto.slice(0, 4);
  const chave = { semana: inicioDaSemana(), mes: mesVisto, ano }[aba];
  let corpo = '';
  if (aba === 'semana') {
    corpo = [0, 1, 2, 3, 4, 5, 6].map(i => somarDias(inicioDaSemana(), i)).map(d => celula(d, formatar(d, { weekday: 'short', day: 'numeric' }))).join('');
    corpo = `<div class="rolagem"><div class="sete">${corpo}</div></div>`;
  } else if (aba === 'mes') {
    const primeiro = mesVisto + '-01';
    const espacos = '<div></div>'.repeat((paraData(primeiro).getDay() + 6) % 7);
    const totalDias = new Date(ano, mesVisto.slice(5), 0).getDate();
    const dias = Array.from({ length: totalDias }, (_, i) => celula(somarDias(primeiro, i), i + 1)).join('');
    corpo = `<input type="month" id="mes" value="${mesVisto}" style="width:auto"><div class="rolagem"><p class="suave">Seg a dom</p><div class="sete">${espacos}${dias}</div></div>`;
  } else {
    const meses = Array.from({ length: 12 }, (_, i) => {
      const mes = `${ano}-${String(i + 1).padStart(2, '0')}`;
      const registros = dados.diario.filter(r => r.data.startsWith(mes));
      return `<div class="cartao"><h3>${formatar(mes + '-01', { month: 'long' })}</h3>
        <p>Entregas: ${dados.entregas.filter(e => e.prazo.startsWith(mes)).length}<br>Registros: ${registros.length}<br>Conquistas: ${registros.filter(r => r.conquista).length}<br>Salário: ${emReais(dados.salarios[mes])}</p>
        <input type="number" min="0" step="0.01" data-salario="${mes}" value="${dados.salarios[mes] ?? ''}" placeholder="Salário em R$" aria-label="Salário"></div>`;
    }).join('');
    corpo = `<div class="linha">${botao('anoAnterior', 'Ano anterior')}<b>${ano}</b>${botao('anoSeguinte', 'Próximo ano')}</div><div class="grade">${meses}</div>
      <div class="cartao"><h3>Metas com prazo em ${ano}</h3>${dados.metas.filter(m => m.prazo.startsWith(ano)).map(m => `<p>${limpar(m.titulo)}: ${progresso(m.marcos)}%</p>`).join('') || vazio('Nenhuma meta para este ano.')}</div>`;
  }
  const nomes = { semana: 'Semana', mes: 'Mês', ano: 'Ano' };
  return `<h1>Planejamento</h1><div class="linha">${Object.keys(nomes).map(n => botao('trocarAba', nomes[n], n, n === aba ? 'principal' : '')).join('')}</div>
    <label class="cartao">Foco ${aba === 'semana' ? 'da semana' : aba === 'mes' ? 'do mês' : 'do ano'}<textarea data-foco="${aba}:${chave}" rows="2">${limpar(dados.focos[`${aba}:${chave}`])}</textarea></label>${corpo}`;
}

function telaMetas() {
  const cartoes = dados.metas.map(m => `<div class="cartao"><span class="etiqueta">${limpar(m.categoria)}</span><h3>${limpar(m.titulo)}</h3>
    <p class="suave">Prazo: ${formatar(m.prazo, {})} | ${progresso(m.marcos)}%</p>${barra(progresso(m.marcos))}
    ${m.marcos.map((marco, i) => `<label><input type="checkbox" data-meta="${m.id}" data-marco="${i}" ${marco.feito ? 'checked' : ''}> ${limpar(marco.texto)}</label>`).join('')}
    ${entregasDaMeta(m.id)}
    <div class="linha">${botao('editarMeta', 'Editar', m.id)}${botao('excluirMeta', 'Excluir', m.id)}</div></div>`).join('');
  return `<h1>Metas de ${limpar(config().anoMetas)}</h1><div class="cartao">Progresso geral: ${progressoGeral()}%${barra(progressoGeral())}${botao('editarMeta', 'Nova meta', '', 'principal')}</div>
    <div class="grade">${cartoes || vazio('Ainda não há metas. Comece por uma de carreira.')}</div>`;
}

function desenhar() {
  document.documentElement.style.setProperty('--berinjela', config().corMenu);
  document.documentElement.style.setProperty('--violeta', config().corDestaque);
  $('#navegacao').innerHTML = Object.entries(telas).filter(([id]) => !config().ocultas.includes(id)).sort(([a], [b]) => ['backup', 'config'].indexOf(a) - ['backup', 'config'].indexOf(b)).map(([id, [nome, icone]]) =>
    botao('navegar', `<svg viewBox="0 0 24 24">${icone}</svg>${nome}`, id, id === telaAtual ? 'ativo' : '')).join('');
  $('#conteudo').innerHTML = { hoje: telaHoje, entregas: telaEntregas, diario: telaDiario, planejamento: telaPlanejamento, metas: telaMetas, portfolio: telaPortfolio, competencias: telaCompetencias, backup: telaBackup, config: telaConfig, horas: telaHoras }[telaAtual]();
  mostrarAnexos();
}

async function mostrarAnexos() {
  for (const link of document.querySelectorAll('[data-anexo]')) {
    const arquivo = await usarAnexos('readonly', loja => loja.get(link.dataset.anexo));
    if (!arquivo) continue;
    link.href = URL.createObjectURL(arquivo);
    if (/^image\/(png|jpe?g|gif|webp)$/.test(link.dataset.tipo)) link.innerHTML = `<img src="${link.href}" alt="${limpar(link.download)}">`;
  }
}

// ===== 5. Formulários =====
const campo = (rotulo, nome, valor = '', tipo = 'text', extra = '') => `<label>${rotulo}<input name="${nome}" type="${tipo}" value="${limpar(valor)}" ${extra}></label>`;
const area = (rotulo, nome, valor = '', extra = '') => `<label>${rotulo}<textarea name="${nome}" rows="3" ${extra}>${limpar(valor)}</textarea></label>`;
const lista = (rotulo, nome, opcoes, atual) => `<label>${rotulo}<select name="${nome}">${opcoes.map(([valor, texto]) => `<option value="${limpar(valor)}" ${valor === atual ? 'selected' : ''}>${limpar(texto)}</option>`).join('')}</select></label>`;

function abrirFormulario(titulo, campos, aoSalvar) {
  $('#formulario').innerHTML = `<h2>${titulo}</h2>${campos}<div class="linha"><button class="principal">Salvar</button>${botao('fechar', 'Cancelar')}</div>`;
  $('#formulario').onsubmit = async evento => {
    evento.preventDefault();
    try {
      await aoSalvar(Object.fromEntries(new FormData(evento.target)));
      salvar(); $('#janela').close(); desenhar();
    } catch (erro) { alert('Não foi possível salvar. Tente novamente.'); console.error(erro); }
  };
  $('#janela').showModal();
}

// Cria o item novo ou atualiza o existente
function guardar(colecao, item) {
  const posicao = dados[colecao].findIndex(x => x.id === item.id);
  if (posicao < 0) dados[colecao].push(item); else dados[colecao][posicao] = item;
}

function excluir(colecao, id) {
  if (!confirm('Excluir este item?')) return false;
  dados[colecao] = dados[colecao].filter(x => x.id !== id);
  return true;
}

function listarNovos() { $('#novos').textContent = arquivosNovos.map(a => a.name).join(', '); }

// ===== 6. Ações dos botões =====
const acoes = {
  navegar: id => { telaAtual = id; mesVisto = hoje().slice(0, 7); },
  trocarAba: id => { aba = id; },
  anoAnterior: () => { mesVisto = (Number(mesVisto.slice(0, 4)) - 1) + mesVisto.slice(4); },
  anoSeguinte: () => { mesVisto = (Number(mesVisto.slice(0, 4)) + 1) + mesVisto.slice(4); },
  fechar: () => $('#janela').close(),
  voltar: id => { const e = dados.entregas.find(x => x.id === id); e.coluna--; e.entregueEm = ''; },
  avancar: id => { const e = dados.entregas.find(x => x.id === id); e.coluna++; if (e.coluna === 2) e.entregueEm = hoje(); },
  excluirEntrega: id => excluir('entregas', id),
  excluirMeta: id => excluir('metas', id),
  excluirRegistro: async id => {
    const registro = dados.diario.find(r => r.id === id);
    if (!excluir('diario', id)) return;
    for (const anexo of registro.anexos || []) await usarAnexos('readwrite', loja => loja.delete(anexo.id));
  },
  editarEntrega: id => {
    const e = dados.entregas.find(x => x.id === id) || { id: novoId(), coluna: 0, prazo: hoje(), prioridade: 'media' };
    abrirFormulario('Entrega', campo('Título', 'titulo', e.titulo, 'text', 'required') + campo('Projeto', 'projeto', e.projeto, 'text', 'required')
      + campo('Prazo', 'prazo', e.prazo, 'date', 'required') + lista('Prioridade', 'prioridade', [['alta', 'Alta'], ['media', 'Média'], ['baixa', 'Baixa']], e.prioridade)
      + lista('Meta ligada', 'metaId', [['', 'Nenhuma'], ...dados.metas.map(m => [m.id, m.titulo])], e.metaId)
      + area('Notas', 'notas', e.notas), valores => guardar('entregas', { ...e, ...valores }));
  },
  editarRegistro: id => {
    const r = dados.diario.find(x => x.id === id) || { id: novoId(), data: hoje(), anexos: [] };
    arquivosNovos = [];
    abrirFormulario('Registro do diário', campo('Data', 'data', r.data, 'date', 'required') + area('O que eu fiz', 'texto', r.texto, 'required')
      + area('Mensagem recebida (ex.: elogio)', 'mensagem', r.mensagem) + campo('Link', 'link', r.link, 'url')
      + lista('Entrega ligada', 'entregaId', [['', 'Nenhuma'], ...dados.entregas.map(e => [e.id, e.titulo])], r.entregaId)
      + `<label>Prints e documentos (ou cole com Ctrl+V)<input type="file" id="arquivos" multiple></label><p id="novos" class="suave"></p>
         <label><input type="checkbox" name="conquista" ${r.conquista ? 'checked' : ''}> 🏆 Conquista</label>`,
      async valores => {
        const anexos = [...(r.anexos || [])];
        for (const arquivo of arquivosNovos) {
          const anexo = { id: novoId(), nome: arquivo.name, tipo: arquivo.type };
          await usarAnexos('readwrite', loja => loja.put(arquivo, anexo.id));
          anexos.push(anexo);
        }
        guardar('diario', { ...r, ...valores, conquista: !!valores.conquista, anexos });
      });
  },
  editarMeta: id => {
    const m = dados.metas.find(x => x.id === id) || { id: novoId(), prazo: `${config().anoMetas}-12-31`, marcos: [] };
    abrirFormulario('Meta', campo('Título', 'titulo', m.titulo, 'text', 'required')
      + lista('Categoria', 'categoria', [...new Set([...config().categorias, m.categoria].filter(Boolean))].map(c => [c, c]), m.categoria)
      + campo('Prazo', 'prazo', m.prazo, 'date', 'required') + area('Marcos (um por linha)', 'marcos', m.marcos.map(x => x.texto).join('\n')),
      valores => guardar('metas', { ...m, ...valores, marcos: valores.marcos.split('\n').map(t => t.trim()).filter(Boolean)
        .map(texto => ({ texto, feito: m.marcos.some(x => x.texto === texto && x.feito) })) }));
  },
  registroRapido: () => {
    const texto = $('#rapido').value.trim();
    if (texto) dados.diario.push({ id: novoId(), data: hoje(), texto, anexos: [] });
  },
  exportar: () => {
    const doMes = dados.diario.filter(r => r.data.startsWith(mesVisto)).sort((a, b) => a.data.localeCompare(b.data));
    const linha = r => `- ${formatar(r.data)}: ${r.texto}`
      + (r.mensagem ? `\n  - Mensagem: ${r.mensagem}` : '') + (r.link ? `\n  - Link: ${r.link}` : '')
      + (r.anexos?.length ? `\n  - Anexos: ${r.anexos.map(a => a.nome).join(', ')}` : '');
    const secao = (titulo, itens) => `## ${titulo}\n\n${itens.join('\n') || 'Nada registrado.'}\n\n`;
    const relatorio = `# Relatório de ${mesVisto}\n\n`
      + secao('Conquistas', doMes.filter(r => r.conquista).map(linha))
      + secao('Entregas concluídas', dados.entregas.filter(e => e.entregueEm?.startsWith(mesVisto)).map(e => `- ${e.titulo} (${e.projeto})`))
      + secao('Diário', doMes.map(linha));
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([relatorio], { type: 'text/markdown' }));
    link.download = `relatorio-${mesVisto}.md`;
    link.click();
  },
  carregarExemplo: () => {
    if (!confirm('Adicionar dados de exemplo aos seus dados?')) return;
    const entrega = (titulo, dias, coluna, prioridade) => ({ id: novoId(), titulo, projeto: 'Residencial Exemplo', prazo: somarDias(hoje(), dias), coluna, prioridade, notas: '', entregueEm: coluna === 2 ? hoje() : '' });
    dados.entregas.push(entrega('Relatório de clashes', -2, 1, 'alta'), entrega('Conferir pranchas de furação', 1, 0, 'media'), entrega('Atualizar checklist', 0, 2, 'baixa'));
    dados.diario.push(
      { id: novoId(), data: hoje(), texto: 'Rodei os clashes e alinhei pendências.', conquista: true, mensagem: 'Ótimo trabalho na reunião!', anexos: [] },
      { id: novoId(), data: somarDias(hoje(), -1), texto: 'Revisei o checklist de conferência.', anexos: [] });
    dados.metas.push({ id: novoId(), titulo: 'Liderar a revisão de projetos', categoria: 'Carreira', prazo: '2027-06-30', marcos: [{ texto: 'Mapear o processo atual', feito: true }, { texto: 'Propor melhorias', feito: false }] });
    dados.salarios[hoje().slice(0, 7)] = 5000;
  }
};

// ===== 7. Eventos =====
document.addEventListener('click', async evento => {
  const alvo = evento.target.closest('[data-acao]');
  if (!alvo) return;
  await acoes[alvo.dataset.acao](alvo.dataset.id);
  if (!$('#janela').open && alvo.dataset.acao !== 'fechar') { salvar(); desenhar(); }
});

// Salva enquanto digita, sem redesenhar (para não perder o cursor)
document.addEventListener('input', ({ target }) => {
  const { top, campo: nomeCampo, foco, salario } = target.dataset;
  if (top) {
    const lista = dados.top3[hoje()] ||= [{}, {}, {}];
    lista[top] ||= {};
    lista[top][nomeCampo] = target.type === 'checkbox' ? target.checked : target.value;
  } else if (foco) dados.focos[foco] = target.value;
  else if (salario) dados.salarios[salario] = target.value;
  else return;
  salvar();
});

document.addEventListener('change', ({ target }) => {
  if (target.id === 'arquivos') { arquivosNovos.push(...target.files); return listarNovos(); }
  if (target.id === 'filtro') projetoFiltrado = target.value;
  else if (target.id === 'mes' && target.value) mesVisto = target.value;
  else if (target.id === 'conquistas') soConquistas = target.checked;
  else if (target.dataset.meta) { dados.metas.find(m => m.id === target.dataset.meta).marcos[target.dataset.marco].feito = target.checked; salvar(); }
  else if (!target.dataset.salario) return;
  desenhar();
});

document.addEventListener('paste', evento => {
  if (!$('#janela').open || !$('#arquivos')) return;
  const colados = [...evento.clipboardData.files];
  if (!colados.length) return; // texto colado segue normalmente
  evento.preventDefault();
  arquivosNovos.push(...colados);
  listarNovos();
});

// ===== 8. Portfólio, competências e backup =====
telas.portfolio = ['Portfólio', '<path d="M3 8h18v12H3zM9 8V4h6v4M3 13h18"/>'];
telas.competencias = ['Evolução', '<path d="M4 19l5-6 4 3 7-9M15 7h5v5"/>'];
telas.backup = ['Backup', '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>'];

function telaPortfolio() {
  const somar = nome => dados.portfolio.reduce((total, caso) => total + Number(caso[nome] || 0), 0);
  const cartoes = [...dados.portfolio].sort((a, b) => b.data.localeCompare(a.data)).map(c => `<div class="cartao">
    <h3>${limpar(c.titulo)}</h3><p class="suave">${limpar(c.projeto)} | ${formatar(c.data, {})}</p>
    <p><b>Problema:</b> ${limpar(c.problema)}</p><p><b>Ação:</b> ${limpar(c.acao)}</p><p><b>Impacto:</b> ${limpar(c.impacto)}</p>
    <p class="suave">Interferências resolvidas: ${Number(c.interferencias || 0)} | Custo evitado: ${emReais(c.custoEvitado)}</p>
    <div class="linha">${botao('editarCaso', 'Editar', c.id)}${botao('excluirCaso', 'Excluir', c.id)}</div></div>`).join('');
  return `<h1>Portfólio de resultados</h1><div class="grade">
    <div class="cartao">Interferências resolvidas<div class="numero">${somar('interferencias')}</div></div>
    <div class="cartao">Custo evitado<div class="numero">${emReais(somar('custoEvitado'))}</div></div></div>
    <p>${botao('editarCaso', 'Novo resultado', '', 'principal')}</p>
    <div class="grade">${cartoes || vazio('Registre seu primeiro resultado: qual problema você encontrou e o que mudou?')}</div>`;
}

function telaCompetencias() {
  const cartoes = dados.feedbacks.map(f => `<div class="cartao"><span class="etiqueta">${limpar(f.situacao)}</span>
    <h3>${limpar(f.competencia)}</h3><p class="suave">${limpar(f.de)} | ${formatar(f.data, {})}</p>
    <blockquote>${limpar(f.pedido)}</blockquote><p style="white-space:pre-wrap"><b>Evidências:</b><br>${limpar(f.evidencias) || 'Nenhuma ainda.'}</p>
    <div class="linha">${botao('editarFeedback', 'Editar', f.id)}${botao('excluirFeedback', 'Excluir', f.id)}</div></div>`).join('');
  return `<h1>Feedbacks e competências</h1><p>${botao('editarFeedback', 'Novo feedback', '', 'principal')}</p>
    <div class="grade">${cartoes || vazio('Anote o que a liderança pediu para desenvolver e acompanhe sua evolução.')}</div>`;
}

function telaBackup() {
  return `<h1>Backup</h1><div class="cartao"><h3>Guardar uma cópia</h3><p>Baixa um arquivo com todos os seus dados e anexos.</p>${botao('fazerBackup', 'Baixar backup', '', 'principal')}</div>
    <div class="cartao"><h3>Restaurar</h3><p>Substitui os dados deste navegador pelos do arquivo escolhido.</p><input type="file" id="restaurar" accept=".json"></div>`;
}

acoes.excluirCaso = id => excluir('portfolio', id);
acoes.excluirFeedback = id => excluir('feedbacks', id);
acoes.editarCaso = id => {
  const c = dados.portfolio.find(x => x.id === id) || { id: novoId(), data: hoje() };
  abrirFormulario('Resultado', campo('Título', 'titulo', c.titulo, 'text', 'required') + campo('Projeto', 'projeto', c.projeto)
    + campo('Data', 'data', c.data, 'date', 'required') + area('Problema', 'problema', c.problema, 'required')
    + area('Ação', 'acao', c.acao) + area('Impacto', 'impacto', c.impacto)
    + campo('Interferências resolvidas', 'interferencias', c.interferencias, 'number', 'min="0"')
    + campo('Custo evitado (R$)', 'custoEvitado', c.custoEvitado, 'number', 'min="0" step="0.01"'),
    valores => guardar('portfolio', { ...c, ...valores }));
};
acoes.editarFeedback = id => {
  const f = dados.feedbacks.find(x => x.id === id) || { id: novoId(), data: hoje() };
  abrirFormulario('Feedback', campo('Competência', 'competencia', f.competencia, 'text', 'required') + campo('Quem deu o feedback', 'de', f.de)
    + campo('Data', 'data', f.data, 'date', 'required') + area('O que foi pedido', 'pedido', f.pedido)
    + area('Evidências da evolução (uma por linha)', 'evidencias', f.evidencias)
    + lista('Situação', 'situacao', [...new Set([...config().situacoes, f.situacao].filter(Boolean))].map(s => [s, s]), f.situacao),
    valores => guardar('feedbacks', { ...f, ...valores }));
};

const emDataURL = arquivo => new Promise((ok, falha) => {
  const leitor = new FileReader();
  leitor.onload = () => ok(leitor.result);
  leitor.onerror = () => falha(leitor.error);
  leitor.readAsDataURL(arquivo);
});

acoes.fazerBackup = async () => {
  try {
    const anexos = [];
    for (const { id } of dados.diario.flatMap(r => r.anexos || [])) {
      const arquivo = await usarAnexos('readonly', loja => loja.get(id));
      if (arquivo) anexos.push({ id, conteudo: await emDataURL(arquivo) });
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify({ app: CHAVE, dados, anexos })], { type: 'application/json' }));
    link.download = `backup-rotina-${hoje()}.json`;
    link.click();
  } catch (erro) { alert('Não foi possível gerar o backup.'); console.error(erro); }
};

document.addEventListener('change', async ({ target }) => {
  if (target.id !== 'restaurar' || !target.files[0]) return;
  try {
    const copia = JSON.parse(await target.files[0].text());
    if (copia.app !== CHAVE || !Array.isArray(copia.dados?.diario)) throw new Error('Arquivo inválido');
    if (!confirm('Substituir os dados atuais pelos do backup?')) return;
    for (const anexo of copia.anexos) {
      const arquivo = await (await fetch(anexo.conteudo)).blob();
      await usarAnexos('readwrite', loja => loja.put(arquivo, anexo.id));
    }
    dados = Object.assign(dadosVazios(), copia.dados);
    salvar(); desenhar(); alert('Backup restaurado.');
  } catch (erro) { alert('Não foi possível restaurar. Escolha um backup deste app.'); console.error(erro); }
});

// ===== 9. Configurações =====
const configPadrao = {
  nome: 'Thaynara', anoMetas: '2027', corMenu: '#2e1a36', corDestaque: '#7b5ea7',
  categorias: ['Carreira', 'Aprendizado', 'Networking'],
  colunas: ['A fazer', 'Em andamento', 'Entregue'],
  situacoes: ['A desenvolver', 'Em evolução', 'Concluído'],
  ocultas: []
};
function config() { return { ...configPadrao, ...dados.config }; }
telas.config = ['Ajustes', '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>'];

function telaConfig() {
  const c = config();
  const entrada = (rotulo, id, valor, tipo = 'text') => `<label>${rotulo}<input id="${id}" type="${tipo}" value="${limpar(valor)}"></label>`;
  const linhas = (rotulo, id, itens) => `<label>${rotulo}<textarea id="${id}" rows="4">${limpar(itens.join('\n'))}</textarea></label>`;
  const opcionais = Object.entries(telas).filter(([id]) => !['hoje', 'config', 'backup'].includes(id));
  return `<h1>Configurações</h1><div class="cartao">
    ${entrada('Seu nome na saudação', 'cfgNome', c.nome)}
    ${entrada('Ano das metas', 'cfgAno', c.anoMetas, 'number')}
    ${entrada('Cor do menu (prefira escura)', 'cfgCorMenu', c.corMenu, 'color')}
    ${entrada('Cor de destaque', 'cfgCorDestaque', c.corDestaque, 'color')}
    ${linhas('Categorias de metas (uma por linha)', 'cfgCategorias', c.categorias)}
    ${linhas('Nomes das 3 colunas de entregas (uma por linha)', 'cfgColunas', c.colunas)}
    ${linhas('Situações da Evolução (uma por linha)', 'cfgSituacoes', c.situacoes)}
    <h3>Telas no menu</h3>
    ${opcionais.map(([id, [nome]]) => `<label><input type="checkbox" data-tela="${id}" ${c.ocultas.includes(id) ? '' : 'checked'}> ${nome}</label>`).join('')}
    <div class="linha">${botao('salvarConfig', 'Salvar', '', 'principal')}${botao('restaurarConfig', 'Voltar ao padrão')}</div></div>`;
}

acoes.salvarConfig = () => {
  const lerLinhas = id => $(id).value.split('\n').map(t => t.trim()).filter(Boolean);
  const categorias = lerLinhas('#cfgCategorias'), colunas = lerLinhas('#cfgColunas'), situacoes = lerLinhas('#cfgSituacoes');
  dados.config = {
    nome: $('#cfgNome').value.trim() || configPadrao.nome,
    anoMetas: $('#cfgAno').value || configPadrao.anoMetas,
    corMenu: $('#cfgCorMenu').value,
    corDestaque: $('#cfgCorDestaque').value,
    categorias: categorias.length ? categorias : configPadrao.categorias,
    colunas: configPadrao.colunas.map((padrao, i) => colunas[i] || padrao),
    situacoes: situacoes.length ? situacoes : configPadrao.situacoes,
    ocultas: [...document.querySelectorAll('[data-tela]')].filter(caixa => !caixa.checked).map(caixa => caixa.dataset.tela)
  };
  alert('Configurações salvas.');
};
acoes.restaurarConfig = () => { if (confirm('Voltar às configurações originais?')) dados.config = {}; };

// ===== 10. Controle de horas =====
telas.horas = ['Horas', '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>'];

const duracao = registro => Math.max(0, Math.floor((registro.fim - registro.inicio) / 1000));
const relogio = segundos => [segundos / 3600, segundos / 60 % 60, segundos % 60].map(n => String(Math.floor(n)).padStart(2, '0')).join(':');
const horaDe = momento => new Date(momento).toTimeString().slice(0, 5);
const totalDe = registros => registros.reduce((soma, r) => soma + duracao(r), 0);

function telaHoras() {
  const atual = dados.cronometro;
  const projetos = [...new Set([...dados.entregas, ...dados.horas].map(x => x.projeto).filter(Boolean))];
  const daSemana = dados.horas.filter(r => r.data >= inicioDaSemana() && r.data <= somarDias(inicioDaSemana(), 6));
  const porProjeto = [...new Set(daSemana.map(r => r.projeto))].map(projeto => {
    const total = totalDe(daSemana.filter(r => r.projeto === projeto));
    return `${limpar(projeto || 'Sem projeto')}: ${relogio(total)}${barra(Math.round(total / totalDe(daSemana) * 100) || 0)}`;
  }).join('');
  const doMes = dados.horas.filter(r => r.data.startsWith(mesVisto)).sort((a, b) => b.inicio - a.inicio);
  const dias = [...new Set(doMes.map(r => r.data))].map(data => {
    const registros = doMes.filter(r => r.data === data);
    return `<div class="cartao"><div class="linha entre"><h3>${formatar(data, { weekday: 'long', day: '2-digit', month: '2-digit' })}</h3><b>${relogio(totalDe(registros))}</b></div>
      ${registros.map(r => `<div class="linha entre"><span>${limpar(r.descricao || 'Sem descrição')} <span class="etiqueta">${limpar(r.projeto || 'Sem projeto')}</span></span>
        <span class="suave">${horaDe(r.inicio)} às ${horaDe(r.fim)} | <b>${relogio(duracao(r))}</b> ${botao('retomar', 'Retomar', r.id)} ${botao('editarHora', 'Editar', r.id)} ${botao('excluirHora', 'Excluir', r.id)}</span></div>`).join('')}</div>`;
  }).join('');

  return `<h1>Controle de horas</h1><div class="cartao">
    <label>No que você está trabalhando?<input id="horaDescricao" value="${limpar(atual?.descricao)}" ${atual ? 'disabled' : ''}></label>
    <label>Projeto<input id="horaProjeto" list="listaProjetos" value="${limpar(atual?.projeto)}" ${atual ? 'disabled' : ''}></label>
    <datalist id="listaProjetos">${projetos.map(p => `<option value="${limpar(p)}">`).join('')}</datalist>
    <div class="linha entre"><span class="numero" id="relogio">${relogio(atual ? duracao({ ...atual, fim: Date.now() }) : 0)}</span>
      <span>${botao('editarHora', 'Lançar manualmente')} ${atual ? botao('pararTempo', 'Parar', '', 'principal') : botao('iniciarTempo', 'Iniciar', '', 'principal')}</span></div></div>
    <div class="cartao"><h3>Semana atual: ${relogio(totalDe(daSemana))}</h3>${porProjeto || vazio('Nenhum tempo registrado nesta semana.')}</div>
    <div class="linha entre"><input type="month" id="mes" value="${mesVisto}" style="width:auto"><b>Total do mês: ${relogio(totalDe(doMes))}</b>${botao('exportarHoras', 'Exportar CSV')}</div>
    ${dias || vazio('Sem registros neste mês. Clique em Iniciar ou lance manualmente.')}`;
}

function iniciar(descricao, projeto) {
  if (dados.cronometro) return alert('Pare o cronômetro atual antes de iniciar outro.');
  dados.cronometro = { descricao, projeto, inicio: Date.now() };
}
acoes.iniciarTempo = () => iniciar($('#horaDescricao').value.trim(), $('#horaProjeto').value.trim());
acoes.retomar = id => { const r = dados.horas.find(x => x.id === id); iniciar(r.descricao, r.projeto); };
acoes.pararTempo = () => {
  const { inicio } = dados.cronometro;
  dados.horas.push({ ...dados.cronometro, id: novoId(), data: paraTexto(new Date(inicio)), fim: Date.now() });
  dados.cronometro = null;
};
acoes.excluirHora = id => excluir('horas', id);
acoes.editarHora = id => {
  const r = dados.horas.find(x => x.id === id) || { id: novoId(), data: hoje() };
  abrirFormulario('Lançamento de horas', campo('Descrição', 'descricao', r.descricao, 'text', 'required') + campo('Projeto', 'projeto', r.projeto)
    + campo('Data', 'data', r.data, 'date', 'required')
    + campo('Início', 'horaInicio', r.inicio ? horaDe(r.inicio) : '', 'time', 'required')
    + campo('Fim', 'horaFim', r.fim ? horaDe(r.fim) : '', 'time', 'required'),
    ({ horaInicio, horaFim, ...valores }) => {
      const inicio = new Date(`${valores.data}T${horaInicio}`).getTime();
      let fim = new Date(`${valores.data}T${horaFim}`).getTime();
      if (fim < inicio) fim += 86400000; // passou da meia-noite
      guardar('horas', { ...r, ...valores, inicio, fim });
    });
};
acoes.exportarHoras = () => {
  // O apóstrofo impede que o Excel leia o texto como fórmula
  const celulaCsv = valor => `"${String(valor ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const linhas = dados.horas.filter(r => r.data.startsWith(mesVisto)).sort((a, b) => a.inicio - b.inicio)
    .map(r => [formatar(r.data, {}), r.projeto, r.descricao, horaDe(r.inicio), horaDe(r.fim), (duracao(r) / 3600).toFixed(2).replace('.', ',')]);
  const csv = [['Data', 'Projeto', 'Descrição', 'Início', 'Fim', 'Horas'], ...linhas].map(l => l.map(celulaCsv).join(';')).join('\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
  link.download = `horas-${mesVisto}.csv`;
  link.click();
};

setInterval(() => {
  if (dados.cronometro && $('#relogio')) $('#relogio').textContent = relogio(duracao({ ...dados.cronometro, fim: Date.now() }));
}, 1000);

// ===== 11. Vínculo entre entregas e metas =====
function metaDaEntrega(entrega) {
  const meta = dados.metas.find(m => m.id === entrega.metaId);
  return meta ? `<p class="suave">Meta: ${limpar(meta.titulo)}</p>` : '';
}

function entregasDaMeta(metaId) {
  const ligadas = dados.entregas.filter(e => e.metaId === metaId);
  if (!ligadas.length) return vazio('Nenhuma entrega ligada.');
  const concluidas = ligadas.filter(e => e.coluna === 2).length;
  return `<p><b>Entregas: ${concluidas}/${ligadas.length} concluídas</b></p>
    <ul>${ligadas.map(e => `<li>${limpar(e.titulo)} <span class="suave">(${limpar(config().colunas[e.coluna])})</span></li>`).join('')}</ul>`;
}

desenhar();
