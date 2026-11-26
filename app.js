const SPECIES = {
  Adelie: { mean: [38.79, 18.35, 189.95, 3700.66], sd: [2.66, 1.22, 6.54, 458], color: 'orange', description: 'Bico curto e espesso; menor comprimento de nadadeira em relação à massa.', photo: 'assets/adeline.png' },
  Chinstrap: { mean: [48.83, 18.42, 195.82, 3733.09], sd: [3.34, 1.13, 7.13, 384], color: 'purple', description: 'Bico longo e profundo; faixa preta sob o queixo.', photo: 'assets/chinstrap.png' },
  Gentoo: { mean: [47.50, 14.98, 217.19, 5076.02], sd: [3.08, .98, 6.48, 504], color: 'teal', description: 'Maior massa corporal e nadadeiras mais longas em média.', photo: 'assets/gentoo.png' }
};
const PRESETS = { Adelie: [38.8, 18.3, 190, 3700], Chinstrap: [48.8, 18.4, 196, 3730], Gentoo: [47.5, 15, 217, 5075] };
const STORAGE_KEY = 'palmer-penguins-observations-v1';
const MATCH_TOLERANCE = [2, 1, 10, 750];
const SPECIES_LABELS = {
  'Adelie Penguin (Pygoscelis adeliae)': 'Adelie',
  'Chinstrap penguin (Pygoscelis antarctica)': 'Chinstrap',
  'Gentoo penguin (Pygoscelis papua)': 'Gentoo'
};
let DATASET = [];
let DATASET_COUNTS = { Adelie: 0, Chinstrap: 0, Gentoo: 0 };
let DATASET_TOTAL = 0;
const fields = ['bill-length', 'bill-depth', 'flipper', 'mass'];
const number = value => Number(value);

function nearestSpecies(values) {
  return Object.entries(SPECIES).map(([name, item]) => {
    const distance = values.reduce((sum, value, index) => sum + ((value - item.mean[index]) / item.sd[index]) ** 2, 0);
    return { name, distance, score: Math.exp(-distance / 2) };
  }).sort((a, b) => b.score - a.score);
}

function parseCSV(text) {
  const records = [];
  let row = [], cell = '', quoted = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') { cell += '"'; index++; }
      else quoted = !quoted;
    } else if (char === ',' && !quoted) {
      row.push(cell); cell = '';
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && text[index + 1] === '\n') index++;
      row.push(cell);
      if (row.some(value => value.trim() !== '')) records.push(row);
      row = []; cell = '';
    } else cell += char;
  }
  if (cell || row.length) { row.push(cell); records.push(row); }
  return records;
}

async function loadDataset() {
  const status = document.getElementById('dataset-status');
  try {
    const response = await fetch('./penguins_lter.csv');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const records = parseCSV((await response.text()).replace(/^\uFEFF/, ''));
    const headers = records.shift().map(value => value.trim());
    const column = name => headers.indexOf(name);
    const indexes = [column('Culmen Length (mm)'), column('Culmen Depth (mm)'), column('Flipper Length (mm)'), column('Body Mass (g)')];
    const speciesIndex = column('Species');
    if (indexes.some(index => index < 0) || speciesIndex < 0) throw new Error('As colunas esperadas não foram encontradas.');
    DATASET_COUNTS = { Adelie: 0, Chinstrap: 0, Gentoo: 0 };
    DATASET_TOTAL = 0;
    DATASET = [];
    records.forEach(record => {
      const species = SPECIES_LABELS[record[speciesIndex]?.trim()];
      if (!species) return;
      DATASET_COUNTS[species]++;
      DATASET_TOTAL++;
      const measures = indexes.map(index => Number.parseFloat(record[index]));
      if (measures.every(Number.isFinite)) DATASET.push({ species, measures });
    });
    renderDatasetCounts();
    status.textContent = `CSV carregado: ${DATASET_TOTAL} observações; ${DATASET.length} têm as quatro medidas preenchidas e podem entrar na comparação.`;
    renderPrediction();
  } catch (error) {
    status.textContent = 'Não foi possível carregar penguins_lter.csv. Abra o projeto por um servidor local (por exemplo, Live Server) e mantenha o CSV na mesma pasta do index.html.';
    showToast('Dataset não carregado. Verifique o servidor local e o arquivo CSV.', true);
    renderPrediction();
  }
}

function renderPrediction() {
  const values = fields.map(id => number(document.getElementById(id).value));
  const labels = ['bill-length-value', 'bill-depth-value', 'flipper-value', 'mass-value'];
  values.forEach((value, index) => document.getElementById(labels[index]).textContent = `${value}${index < 2 ? ' mm' : index === 2 ? ' mm' : ' g'}`);
  const matches = matchingPenguins(values);
  const counts = { Adelie: 0, Chinstrap: 0, Gentoo: 0 };
  matches.forEach(penguin => counts[penguin.species]++);
  const gaussianRank = nearestSpecies(values);
  const top = matches.length
    ? Object.keys(counts).map(name => ({ name, count: counts[name] })).sort((a, b) => b.count - a.count || gaussianRank.findIndex(item => item.name === a.name) - gaussianRank.findIndex(item => item.name === b.name))[0]
    : gaussianRank[0];
  const colors = { Adelie: 'text-orange-400', Chinstrap: 'text-purple-400', Gentoo: 'text-teal-300' };
  document.getElementById('prediction').className = `my-5 text-4xl font-extrabold ${colors[top.name]}`;
  document.getElementById('prediction').textContent = top.name;
  document.getElementById('result-eyebrow').textContent = matches.length ? 'Espécie mais comum entre os compatíveis' : 'Espécie mais próxima';
  document.getElementById('prediction-description').textContent = matches.length
    ? `${SPECIES[top.name].description} Esta é a espécie com mais registros compatíveis no CSV.`
    : DATASET.length ? 'Nenhum pinguim do dataset corresponde a todas as medidas dentro das tolerâncias. Esta espécie tem o perfil médio mais próximo.' : 'Aguardando o carregamento do dataset para comparar os registros.';
  const warning = document.getElementById('prediction-warning');
  const noMatches = DATASET_TOTAL > 0 && matches.length === 0;
  warning.classList.toggle('hidden', !noMatches);
  warning.textContent = noMatches
    ? 'Nenhum registro corresponde às quatro medidas dentro das tolerâncias selecionadas. Tente ajustar as medidas; a foto mostra apenas a espécie de perfil médio mais próximo.'
    : '';
  const photo = document.getElementById('species-photo');
  photo.src = SPECIES[top.name].photo;
  photo.alt = `Foto de um pinguim da espécie ${top.name}`;
  document.getElementById('species-photo-caption').textContent = `Imagem da espécie ${top.name}`;
  document.getElementById('matching-total').textContent = DATASET_TOTAL ? matches.length : 'Dataset não carregado';
  document.getElementById('species-summary').innerHTML = Object.keys(counts).map(name => {
    const percent = matches.length ? counts[name] / matches.length * 100 : 0;
    return `<div class="rounded-xl border border-slate-700 bg-slate-900/70 p-3"><div class="text-xs text-slate-400">${name} · ${counts[name]} compatíveis</div><div class="mt-1 font-bold ${colors[name]}">${percent.toFixed(1)}%</div></div>`;
  }).join('');
}

function matchingPenguins(values) {
  return DATASET.filter(penguin => penguin.measures.every((measure, index) => Math.abs(measure - values[index]) <= MATCH_TOLERANCE[index]));
}

function renderDatasetCounts() {
  const colors = { Adelie: 'bg-orange-400', Chinstrap: 'bg-purple-400', Gentoo: 'bg-teal-400' };
  document.getElementById('dataset-total').textContent = DATASET_TOTAL;
  document.getElementById('dataset-counts').innerHTML = Object.entries(DATASET_COUNTS).map(([species, count]) => {
    const percent = DATASET_TOTAL ? count / DATASET_TOTAL * 100 : 0;
    return `<article class="rounded-xl border border-slate-700 bg-slate-900/70 p-4"><div class="flex items-center justify-between gap-3"><h3 class="font-bold">${species}</h3><span class="font-mono text-sm text-slate-300">${count} pinguins</span></div><div class="mt-3 h-2 overflow-hidden rounded-full bg-slate-700"><div class="${colors[species]} h-full rounded-full" style="width:${percent.toFixed(1)}%"></div></div><p class="mt-2 text-xs text-slate-500">${percent.toFixed(1)}% das observações</p></article>`;
  }).join('');
}

function getPenguins() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); }
  catch { return []; }
}

function renderPenguins() {
  const penguins = getPenguins();
  document.getElementById('penguin-count').textContent = penguins.length;
  document.getElementById('empty-state').classList.toggle('hidden', penguins.length > 0);
  document.getElementById('penguin-list').innerHTML = penguins.map((penguin, index) => {
    const colors = { Adelie: 'bg-orange-500/10 text-orange-300', Chinstrap: 'bg-purple-500/10 text-purple-300', Gentoo: 'bg-teal-500/10 text-teal-300', Unidentified: 'bg-slate-700 text-slate-200' };
    const speciesName = penguin.species === 'Unidentified' ? 'Não identificada' : penguin.species;
    const badgeLabel = penguin.suggested ? `${speciesName} · sugestão` : speciesName;
    return `<tr><td class="font-semibold">${escapeHTML(penguin.name)}</td><td><span class="species-badge ${colors[penguin.species]}">${badgeLabel}</span></td><td>${escapeHTML(penguin.island || '—')}</td><td>${penguin.billLength} × ${penguin.billDepth} mm</td><td>${penguin.flipper} mm</td><td>${penguin.mass} g</td><td><button class="delete-penguin rounded-lg px-2 py-1 text-rose-300 hover:bg-rose-500/10" data-index="${index}" aria-label="Excluir ${escapeHTML(penguin.name)}"><i class="fa-solid fa-trash"></i></button></td></tr>`;
  }).join('');
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function toast(message, isError = false) {
  const element = document.getElementById('toast');
  element.textContent = message;
  element.classList.toggle('error', isError);
  element.classList.add('visible');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => element.classList.remove('visible'), 2600);
}

fields.forEach(id => document.getElementById(id).addEventListener('input', renderPrediction));
document.querySelectorAll('.preset').forEach(button => button.addEventListener('click', () => {
  PRESETS[button.dataset.preset].forEach((value, index) => document.getElementById(fields[index]).value = value);
  renderPrediction();
}));
document.getElementById('penguin-form').addEventListener('submit', event => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const penguin = { name: form.get('name').trim(), species: form.get('species'), island: form.get('island').trim(), billLength: number(form.get('billLength')), billDepth: number(form.get('billDepth')), flipper: number(form.get('flipper')), mass: number(form.get('mass')) };
  if (!penguin.name) return;
  if (penguin.species === 'Auto') {
    const values = [penguin.billLength, penguin.billDepth, penguin.flipper, penguin.mass];
    const matches = matchingPenguins(values);
    const counts = { Adelie: 0, Chinstrap: 0, Gentoo: 0 };
    matches.forEach(match => counts[match.species]++);
    const nearest = nearestSpecies(values);
    penguin.species = matches.length
      ? Object.keys(counts).sort((a, b) => counts[b] - counts[a] || nearest.findIndex(item => item.name === a) - nearest.findIndex(item => item.name === b))[0]
      : 'Unidentified';
    penguin.suggested = true;
  }
  const penguins = getPenguins();
  penguins.unshift(penguin);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(penguins));
    event.currentTarget.reset();
    renderPenguins();
    const result = penguin.species === 'Unidentified' ? 'medidas fora dos perfis; salvo como não identificado' : penguin.suggested ? `sugestão: ${penguin.species} (confira visualmente)` : `espécie registrada: ${penguin.species}`;
    toast(`${penguin.name}: ${result}.`);
  } catch {
    toast('Não foi possível salvar neste navegador.');
  }
});
document.getElementById('penguin-list').addEventListener('click', event => {
  const button = event.target.closest('.delete-penguin');
  if (!button) return;
  const penguins = getPenguins();
  penguins.splice(Number(button.dataset.index), 1);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(penguins));
  renderPenguins();
  toast('Registro removido do catálogo.');
});
renderDatasetCounts();
renderPenguins();
renderPrediction();
loadDataset();
