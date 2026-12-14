// ===== VARIÁVEIS GLOBAIS =====
let graficoCategoria = null; // guarda o gráfico de categorias
let graficoDia = null;       // guarda o gráfico de dias da semana
let periodoAtual = "mes";    // período selecionado: "dia", "semana" ou "mes"

// Nomes bonitos para mostrar na tela
const nomesPeriodo = {
  dia: "Hoje",
  semana: "Esta semana",
  mes: "Este mês",
};

// Coloca a data de hoje no campo de data do formulário
function dataDeHoje() {
  document.getElementById("data").valueAsDate = new Date();
}
dataDeHoje();


// ===== FUNÇÕES AUXILIARES =====

// Transforma 12.5 em "R$ 12,50"
function formatarMoeda(valor) {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

// Transforma "2026-12-14" em "14/12/2026"
function formatarData(dataISO) {
  const partes = dataISO.split("-"); // ["2026", "12", "14"]
  return partes[2] + "/" + partes[1] + "/" + partes[0];
}


// ===== FUNÇÃO PRINCIPAL: busca os dados e atualiza a tela toda =====
async function carregar() {
  // Pede ao back-end os gastos e os insights do período escolhido
  const registros = await fetch("/api/registros?periodo=" + periodoAtual).then(r => r.json());
  const insights = await fetch("/api/insights?periodo=" + periodoAtual).then(r => r.json());

  // Atualiza cada parte da tela
  mostrarResumo(insights.totais);
  mostrarInsights(insights.mensagens);
  mostrarHistorico(registros);

  // Desenha os dois gráficos
  desenharGrafico("graficoCategoria", "doughnut", insights.por_categoria);
  desenharGrafico("graficoDia", "bar", insights.por_dia_semana);

  // Mostra o nome do período no título da análise
  document.getElementById("nomePeriodo").textContent = nomesPeriodo[periodoAtual];
}


// ===== MOSTRA OS TRÊS CARTÕES DE RESUMO (hoje, semana, mês) =====
function mostrarResumo(totais) {
  document.getElementById("totalDia").textContent = formatarMoeda(totais.dia);
  document.getElementById("totalSemana").textContent = formatarMoeda(totais.semana);
  document.getElementById("totalMes").textContent = formatarMoeda(totais.mes);
}


// ===== MOSTRA AS FRASES DE INSIGHT =====
function mostrarInsights(mensagens) {
  const ul = document.getElementById("insights");
  ul.innerHTML = ""; // limpa a lista antes de preencher

  mensagens.forEach(msg => {
    const li = document.createElement("li");
    li.textContent = msg;
    ul.appendChild(li);
  });
}


// ===== MOSTRA A LISTA DE GASTOS (histórico) =====
function mostrarHistorico(registros) {
  const lista = document.getElementById("lista");
  lista.innerHTML = ""; // limpa a lista antes de preencher

  // Se não tem nenhum gasto no período, mostra um aviso
  if (registros.length === 0) {
    lista.innerHTML = '<li class="list-group-item text-muted text-center">Nenhum gasto neste período.</li>';
    return;
  }

  registros.forEach(r => {
    // Cria o item da lista
    const li = document.createElement("li");
    li.className = "list-group-item item-gasto d-flex justify-content-between align-items-center";

    // Lado esquerdo: descrição + data e categoria
    const info = document.createElement("div");
    const titulo = document.createElement("div");
    titulo.className = "fw-semibold";
    titulo.textContent = r.descricao || r.categoria;
    const detalhe = document.createElement("small");
    detalhe.className = "text-muted";
    detalhe.textContent = formatarData(r.data) + " • " + r.categoria;
    info.appendChild(titulo);
    info.appendChild(detalhe);

    // Lado direito: valor + botão de apagar
    const direita = document.createElement("div");
    direita.className = "d-flex align-items-center gap-3";

    const valor = document.createElement("span");
    valor.className = "fw-bold";
    valor.textContent = formatarMoeda(r.valor);

    const btn = document.createElement("button");
    btn.className = "btn btn-sm btn-outline-danger";
    btn.innerHTML = '<i class="bi bi-trash"></i>';
    btn.onclick = () => apagar(r.id); // ao clicar, apaga este gasto

    direita.appendChild(valor);
    direita.appendChild(btn);

    li.appendChild(info);
    li.appendChild(direita);
    lista.appendChild(li);
  });
}


// ===== DESENHA UM GRÁFICO =====
// Recebe: id do canvas, tipo do gráfico ("doughnut" ou "bar") e os dados
function desenharGrafico(idCanvas, tipo, dados) {
  // Se já existe um gráfico nesse canvas, destrói antes de criar outro
  const antigo = idCanvas === "graficoCategoria" ? graficoCategoria : graficoDia;
  if (antigo) antigo.destroy();

  const novo = new Chart(document.getElementById(idCanvas), {
    type: tipo,
    data: {
      labels: Object.keys(dados),      // nomes (categorias ou dias)
      datasets: [{
        data: Object.values(dados),    // valores somados
        backgroundColor: ["#4f46e5", "#10b981", "#f59e0b", "#ef4444", "#06b6d4", "#8b5cf6", "#ec4899"],
        borderRadius: tipo === "bar" ? 8 : 0, // barras arredondadas
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        // Só o gráfico de rosca precisa de legenda
        legend: { display: tipo === "doughnut", position: "bottom" },
      },
    },
  });

  // Guarda o gráfico novo na variável certa
  if (idCanvas === "graficoCategoria") graficoCategoria = novo;
  else graficoDia = novo;
}


// ===== TROCA O PERÍODO (diário / semanal / mensal) =====
function mudarPeriodo(periodo) {
  periodoAtual = periodo;

  // Marca como "active" só o botão escolhido
  document.querySelectorAll("#botoesPeriodo button").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.periodo === periodo);
  });

  carregar(); // atualiza a tela com o novo período
}

// Liga cada botão do filtro à função mudarPeriodo
document.querySelectorAll("#botoesPeriodo button").forEach(btn => {
  btn.addEventListener("click", () => mudarPeriodo(btn.dataset.periodo));
});


// ===== ADICIONAR GASTO =====
document.getElementById("form").addEventListener("submit", async (e) => {
  e.preventDefault(); // impede a página de recarregar

  // Envia o novo gasto para o back-end
  const resposta = await fetch("/api/registros", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      data: document.getElementById("data").value,
      categoria: document.getElementById("categoria").value,
      valor: document.getElementById("valor").value,
      descricao: document.getElementById("descricao").value,
    }),
  });

  // Se o servidor deu erro, avisa e para
  if (!resposta.ok) {
    alert("Não foi possível salvar o gasto.");
    return;
  }

  e.target.reset(); // limpa o formulário
  dataDeHoje();     // coloca a data de hoje de novo
  await carregar(); // atualiza lista, cartões, insights e gráficos na hora
});


// ===== APAGAR GASTO =====
async function apagar(id) {
  await fetch("/api/registros/" + id, { method: "DELETE" });
  carregar(); // atualiza a tela sem o gasto apagado
}


// Carrega tudo quando a página abre
carregar();