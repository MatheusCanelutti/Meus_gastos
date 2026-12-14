# request (lê o que o front envia) e jsonify (devolve dados em formato JSON)
from flask import Flask, render_template, request, jsonify
import sqlite3
from datetime import datetime, date, timedelta

# Cria a aplicação Flask
app = Flask(__name__)
# Nome do arquivo do banco de dados (criado sozinho)
DB = "financas.db"


# Abre uma conexão com o banco
def conectar():
    conn = sqlite3.connect(DB)
    # Permite acessar as colunas pelo nome (ex: linha["valor"])
    conn.row_factory = sqlite3.Row
    return conn


# Cria a tabela onde os gastos ficam guardados
def criar_tabela():
    with conectar() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS registros (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                data TEXT NOT NULL,
                categoria TEXT NOT NULL,
                valor REAL NOT NULL,
                descricao TEXT
            )
        """)


# Devolve só os gastos que pertencem ao período escolhido
# periodo pode ser: "dia" (hoje), "semana" (segunda a domingo atual) ou "mes" (mês atual)
def filtrar_por_periodo(linhas, periodo):
    hoje = date.today()
    # Segunda-feira desta semana (weekday(): segunda=0 ... domingo=6)
    inicio_semana = hoje - timedelta(days=hoje.weekday())
    fim_semana = inicio_semana + timedelta(days=6)

    resultado = []
    for l in linhas:
        # Converte o texto "2026-12-14" em data
        d = datetime.strptime(l["data"], "%Y-%m-%d").date()

        if periodo == "dia" and d == hoje:
            resultado.append(l)
        elif periodo == "semana" and inicio_semana <= d <= fim_semana:
            resultado.append(l)
        elif periodo == "mes" and d.year == hoje.year and d.month == hoje.month:
            resultado.append(l)

    return resultado


# Lê todos os gastos do banco como lista de dicionários
def buscar_todos():
    with conectar() as conn:
        return [dict(l) for l in conn.execute(
            "SELECT * FROM registros ORDER BY data DESC, id DESC"
        ).fetchall()]


# Página inicial
@app.route("/")
def home():
    return render_template("index.html")


# LISTA os gastos. Aceita ?periodo=dia|semana|mes
@app.route("/api/registros", methods=["GET"])
def listar():
    periodo = request.args.get("periodo", "mes")
    linhas = filtrar_por_periodo(buscar_todos(), periodo)
    return jsonify(linhas)


# ADICIONA um gasto
@app.route("/api/registros", methods=["POST"])
def adicionar():
    dados = request.get_json()
    with conectar() as conn:
        conn.execute(
            # Os "?" são preenchidos com valores seguros (evita ataques)
            "INSERT INTO registros (data, categoria, valor, descricao) VALUES (?, ?, ?, ?)",
            (dados["data"], dados["categoria"], float(dados["valor"]), dados.get("descricao", "")),
        )
    return jsonify({"ok": True}), 201


# APAGA um gasto pelo id
@app.route("/api/registros/<int:id>", methods=["DELETE"])
def apagar(id):
    with conectar() as conn:
        conn.execute("DELETE FROM registros WHERE id = ?", (id,))
    return jsonify({"ok": True})


# Calcula os INSIGHTS do período escolhido
@app.route("/api/insights")
def insights():
    periodo = request.args.get("periodo", "mes")
    todos = buscar_todos()

    # Totais fixos para os cartões de resumo (sempre mostram hoje, semana e mês)
    totais = {
        "dia": sum(l["valor"] for l in filtrar_por_periodo(todos, "dia")),
        "semana": sum(l["valor"] for l in filtrar_por_periodo(todos, "semana")),
        "mes": sum(l["valor"] for l in filtrar_por_periodo(todos, "mes")),
    }

    # Gastos só do período escolhido (usados nos gráficos e frases)
    linhas = filtrar_por_periodo(todos, periodo)

    dias = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"]
    por_categoria = {}
    por_dia = {d: 0 for d in dias}

    for l in linhas:
        # Soma o valor na categoria
        por_categoria[l["categoria"]] = por_categoria.get(l["categoria"], 0) + l["valor"]
        # Soma o valor no dia da semana correspondente
        indice = datetime.strptime(l["data"], "%Y-%m-%d").weekday()
        por_dia[dias[indice]] += l["valor"]

    total = sum(por_categoria.values())
    mensagens = []

    if total > 0:
        cat_top = max(por_categoria, key=por_categoria.get)
        dia_top = max(por_dia, key=por_dia.get)
        pct = por_categoria[cat_top] / total * 100
        media = total / len(linhas)

        mensagens.append(f"Você gastou R$ {total:.2f} em {len(linhas)} lançamento(s) neste período.")
        mensagens.append(f"Sua maior categoria é {cat_top} ({pct:.0f}% do total).")
        mensagens.append(f"Média por lançamento: R$ {media:.2f}.")
        # No período "dia" só existe um dia, então essa frase não faz sentido
        if periodo != "dia":
            mensagens.append(f"O dia da semana em que você mais gasta é {dia_top}.")
    else:
        mensagens.append("Nenhum gasto neste período. Adicione um gasto para ver seus insights.")

    return jsonify({
        "por_categoria": por_categoria,
        "por_dia_semana": por_dia,
        "mensagens": mensagens,
        "totais": totais,
    })


# Só roda se você executar este arquivo diretamente (python app.py)
if __name__ == "__main__":
    criar_tabela()
    app.run(debug=True)