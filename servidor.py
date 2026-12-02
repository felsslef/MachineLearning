import csv
import json
import os
import sys
import threading
from datetime import datetime
from flask import Flask, request, jsonify, send_from_directory
from werkzeug.security import generate_password_hash, check_password_hash
import webview

if getattr(sys, 'frozen', False):
    BUNDLE_DIR = sys._MEIPASS
    APP_DIR = os.path.dirname(sys.executable)
else:
    BUNDLE_DIR = os.path.dirname(os.path.abspath(__file__))
    APP_DIR = BUNDLE_DIR

ARQUIVO_CSV = os.path.join(APP_DIR, 'penguins_lter.csv')
ARQUIVO_USUARIOS = os.path.join(APP_DIR, 'usuarios.json')

app = Flask(__name__, static_folder=BUNDLE_DIR, static_url_path='')

SPECIES_TO_CSV = {
    'Adelie': 'Adelie Penguin (Pygoscelis adeliae)',
    'Chinstrap': 'Chinstrap penguin (Pygoscelis antarctica)',
    'Gentoo': 'Gentoo penguin (Pygoscelis papua)'
}

# ==========================================================
# AUTENTICAÇÃO LOCAL (usuarios.json)
# ==========================================================
def carregar_usuarios():
    if not os.path.exists(ARQUIVO_USUARIOS):
        return {}
    with open(ARQUIVO_USUARIOS, mode='r', encoding='utf-8') as f:
        try:
            return json.load(f)
        except json.JSONDecodeError:
            return {}

def salvar_usuarios(usuarios):
    with open(ARQUIVO_USUARIOS, mode='w', encoding='utf-8') as f:
        json.dump(usuarios, f, indent=2, ensure_ascii=False)

@app.route('/api/cadastrar', methods=['POST'])
def cadastrar_usuario():
    dados = request.json
    usuario = dados.get('usuario', '').strip().lower()
    nome = dados.get('nome', '').strip()
    senha = dados.get('senha', '')

    if not usuario or not nome or len(senha) < 4:
        return jsonify({'erro': 'Preencha todos os campos (senha mínimo 4 caracteres).'}), 400

    usuarios = carregar_usuarios()
    if usuario in usuarios:
        return jsonify({'erro': 'Este ID de pesquisador já está cadastrado.'}), 409

    usuarios[usuario] = {
        'nome': nome,
        'senha_hash': generate_password_hash(senha),
        'criado_em': datetime.now().strftime('%Y-%m-%d %H:%M')
    }
    salvar_usuarios(usuarios)
    return jsonify({'status': 'ok', 'nome': nome, 'usuario': usuario})

@app.route('/api/login', methods=['POST'])
def login_usuario():
    dados = request.json
    usuario = dados.get('usuario', '').strip().lower()
    senha = dados.get('senha', '')

    usuarios = carregar_usuarios()
    registro = usuarios.get(usuario)

    if not registro or not check_password_hash(registro['senha_hash'], senha):
        return jsonify({'erro': 'ID de pesquisador ou senha incorretos.'}), 401

    return jsonify({'status': 'ok', 'nome': registro['nome'], 'usuario': usuario})

# ==========================================================
# ROTAS DO EXPLORADOR E DATASET
# ==========================================================
@app.route('/')
def index():
    return send_from_directory(BUNDLE_DIR, 'index.html')

@app.route('/penguins_lter.csv')
def servir_csv():
    return send_from_directory(APP_DIR, 'penguins_lter.csv')

@app.route('/salvar-pinguim', methods=['POST'])
def salvar_pinguim():
    dados = request.json
    especie_bruta = dados.get('species', '').strip()
    especie_csv = SPECIES_TO_CSV.get(especie_bruta, especie_bruta)

    with open(ARQUIVO_CSV, mode='r', encoding='utf-8-sig', newline='') as f:
        conteudo_bruto = f.read()

    precisa_quebra_linha = len(conteudo_bruto) > 0 and not conteudo_bruto.endswith(('\n', '\r'))
    linhas = list(csv.reader(conteudo_bruto.splitlines()))
    cabecalho = [c.strip() for c in linhas[0]]

    ultimo_sample = 0
    if 'Sample Number' in cabecalho:
        idx_sample = cabecalho.index('Sample Number')
        for linha in reversed(linhas[1:]):
            if len(linha) > idx_sample and linha[idx_sample].strip().isdigit():
                ultimo_sample = int(linha[idx_sample].strip())
                break

    novo_sample = ultimo_sample + 1
    data_hoje = datetime.now().strftime('%m/%d/%y')
    pesquisador = dados.get('researcher', '').strip()

    mapeamento = {
        'studyName': dados.get('studyName', 'PAL2627').strip() or 'PAL2627',
        'Sample Number': str(novo_sample),
        'Species': especie_csv,
        'Region': 'Anvers',
        'Island': dados.get('island', '').strip(),
        'Stage': 'Adult, 1 Egg Stage',
        'Individual ID': dados.get('name', '').strip(),
        'Clutch Completion': 'Yes',
        'Date Egg': data_hoje,
        'Culmen Length (mm)': str(dados.get('billLength', '')),
        'Culmen Depth (mm)': str(dados.get('billDepth', '')),
        'Flipper Length (mm)': str(dados.get('flipper', '')),
        'Body Mass (g)': str(dados.get('mass', '')),
        'Sex': dados.get('sex', 'NA').upper(),
        'Delta 15 N (o/oo)': '',
        'Delta 13 C (o/oo)': '',
        'Comments': f'Registrado por {pesquisador}' if pesquisador else 'Registrado via App Desktop'
    }

    nova_linha = [mapeamento.get(col, '') for col in cabecalho]

    with open(ARQUIVO_CSV, mode='a', encoding='utf-8', newline='') as f:
        if precisa_quebra_linha:
            f.write('\n')
        escritor = csv.writer(f)
        escritor.writerow(nova_linha)

    return jsonify({
        'status': 'ok',
        'sampleNumber': novo_sample,
        'mensagem': f'Salvo no padrão Palmer Penguins (Sample #{novo_sample})!'
    })

def iniciar_servidor():
    app.run(host='127.0.0.1', port=5000, debug=False, use_reloader=False)

if __name__ == '__main__':
    t = threading.Thread(target=iniciar_servidor, daemon=True)
    t.start()
    webview.create_window('Palmer Penguins | Explorador', 'http://127.0.0.1:5000', width=1280, height=820)
    webview.start()