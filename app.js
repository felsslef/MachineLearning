const SPECIES = {
  Adelie: {
    mean: [38.79, 18.35, 189.95, 3700.66],
    sd: [2.66, 1.22, 6.54, 458],
    borderColor: 'border-orange-400/50',
    textColor: 'text-orange-400',
    barColor: 'bg-orange-400',
    dotColor: 'bg-orange-400',
    description: 'A espécie mais comum, encontrada nas três ilhas. Bico curto e robusto.'
  },
  Gentoo: {
    mean: [47.50, 14.98, 217.19, 5076.02],
    sd: [3.08, 0.98, 6.48, 504],
    borderColor: 'border-teal-400/50',
    textColor: 'text-teal-300',
    barColor: 'bg-teal-400',
    dotColor: 'bg-teal-400',
    description: 'A maior das três espécies, com nadadeiras longas. Habita principalmente Biscoe.'
  },
  Chinstrap: {
    mean: [48.83, 18.42, 195.82, 3733.09],
    sd: [3.34, 1.13, 7.13, 384],
    borderColor: 'border-purple-400/50',
    textColor: 'text-purple-400',
    barColor: 'bg-purple-400',
    dotColor: 'bg-purple-400',
    description: 'Reconhecida pela faixa escura sob o bico, como uma cinta. Encontrada em Dream.'
  }
};

const STORAGE_KEY = 'palmer-penguins-observations-v1';
const MATCH_TOLERANCE = [2, 1, 10, 750];
const SPECIES_LABELS = {
  'Adelie Penguin (Pygoscelis adeliae)': 'Adelie',
  'Chinstrap penguin (Pygoscelis antarctica)': 'Chinstrap',
  'Gentoo penguin (Pygoscelis papua)': 'Gentoo'
};

let CSV_RECORDS = [];
const filterState = {
  island: 'ALL',
  sex: 'ALL',
  billLength: { active: false, min: 30, max: 65, limitMin: 30, limitMax: 65, unit: 'mm' },
  billDepth: { active: false, min: 12, max: 24, limitMin: 12, limitMax: 24, unit: 'mm' },
  flipper: { active: false, min: 165, max: 240, limitMin: 165, limitMax: 240, unit: 'mm' },
  mass: { active: false, min: 2500, max: 6500, limitMin: 2500, limitMax: 6500, unit: 'g' }
};

const number = value => Number(value);

function getAllRecords() {
  const customOnlyLocal = getPenguins()
    .filter(p => !p.savedToCsv && p.species && p.species !== 'Unidentified')
    .map(p => ({
      species: p.species,
      island: p.island || 'Desconhecida',
      sex: p.sex || 'NA',
      billLength: p.billLength,
      billDepth: p.billDepth,
      flipper: p.flipper,
      mass: p.mass
    }));
  return [...CSV_RECORDS, ...customOnlyLocal];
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
    const response = await fetch(`./penguins_lter.csv?t=${Date.now()}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const records = parseCSV((await response.text()).replace(/^\uFEFF/, ''));
    const headers = records.shift().map(value => value.trim());
    const col = name => headers.indexOf(name);

    const idxSpecies = col('Species');
    const idxIsland = col('Island');
    const idxSex = col('Sex');
    const idxBL = col('Culmen Length (mm)');
    const idxBD = col('Culmen Depth (mm)');
    const idxFL = col('Flipper Length (mm)');
    const idxBM = col('Body Mass (g)');

    CSV_RECORDS = [];
    records.forEach(r => {
      if (r.length <= idxBM) return;
      const rawSpecies = r[idxSpecies]?.trim();
      if (!rawSpecies || rawSpecies === 'Unidentified') return;
      const species = SPECIES_LABELS[rawSpecies] || rawSpecies;
      const billLength = parseFloat(r[idxBL]);
      const billDepth = parseFloat(r[idxBD]);
      const flipper = parseFloat(r[idxFL]);
      const mass = parseFloat(r[idxBM]);
      if (![billLength, billDepth, flipper, mass].every(Number.isFinite)) return;
      CSV_RECORDS.push({
        species,
        island: (r[idxIsland] || '').trim(),
        sex: (r[idxSex] || 'NA').trim().toUpperCase(),
        billLength,
        billDepth,
        flipper,
        mass
      });
    });

    status.textContent = `${CSV_RECORDS.length} amostras válidas lidas de penguins_lter.csv.`;
    renderExplorer();
  } catch (error) {
    status.textContent = 'Erro ao carregar penguins_lter.csv (verifique o arquivo ao lado do aplicativo).';
    toast('Dataset não carregado. Verifique o arquivo penguins_lter.csv.', true);
    renderExplorer();
  }
}

function getFilteredRecords() {
  return getAllRecords().filter(p => {
    if (filterState.island !== 'ALL' && p.island.toLowerCase() !== filterState.island.toLowerCase()) return false;
    if (filterState.sex !== 'ALL' && p.sex !== filterState.sex) return false;
    if (filterState.billLength.active && (p.billLength < filterState.billLength.min || p.billLength > filterState.billLength.max)) return false;
    if (filterState.billDepth.active && (p.billDepth < filterState.billDepth.min || p.billDepth > filterState.billDepth.max)) return false;
    if (filterState.flipper.active && (p.flipper < filterState.flipper.min || p.flipper > filterState.flipper.max)) return false;
    if (filterState.mass.active && (p.mass < filterState.mass.min || p.mass > filterState.mass.max)) return false;
    return true;
  });
}

function renderExplorer() {
  const all = getAllRecords();
  const filtered = getFilteredRecords();
  const total = filtered.length;

  document.getElementById('filtered-total').textContent = total;

  const speciesList = Array.from(new Set(['Adelie', 'Gentoo', 'Chinstrap', ...all.map(r => r.species)]));

  const barsContainer = document.getElementById('summary-bars');
  barsContainer.innerHTML = speciesList.map(sp => {
    const count = filtered.filter(r => r.species === sp).length;
    const pct = total ? (count / total) * 100 : 0;
    const meta = SPECIES[sp] || { barColor: 'bg-cyan-400', textColor: 'text-cyan-300' };
    return `
      <div class="grid grid-cols-12 items-center gap-3">
        <span class="col-span-3 font-semibold ${meta.textColor} truncate">${escapeHTML(sp)}</span>
        <div class="col-span-7 h-2.5 overflow-hidden rounded-full bg-slate-800">
          <div class="${meta.barColor} h-full rounded-full transition-all duration-300" style="width:${pct.toFixed(1)}%"></div>
        </div>
        <span class="col-span-2 text-right font-mono text-slate-300">${pct.toFixed(1)}%</span>
      </div>`;
  }).join('');

  const gridContainer = document.getElementById('species-results-grid');
  gridContainer.innerHTML = speciesList.map(sp => {
    const items = filtered.filter(r => r.species === sp);
    const count = items.length;
    const pct = total ? ((count / total) * 100).toFixed(1) : '0.0';
    const meta = SPECIES[sp] || {
      borderColor: 'border-cyan-400/50',
      textColor: 'text-cyan-300',
      dotColor: 'bg-cyan-400',
      description: 'Espécie registrada manualmente no catálogo de campo.'
    };

    const range = key => {
      if (!count) return '—';
      const vals = items.map(i => i[key]);
      return `${Math.min(...vals)}–${Math.max(...vals)}`;
    };

    const islandCounts = {};
    items.forEach(i => { islandCounts[i.island] = (islandCounts[i.island] || 0) + 1; });
    const islandBadges = count
      ? Object.entries(islandCounts).map(([isl, c]) => `<span class="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">${escapeHTML(isl)} (${c})</span>`).join(' ')
      : '<span class="text-[11px] text-slate-500">Nenhum registro</span>';

    return `
      <article class="species-card ${meta.borderColor} flex flex-col justify-between space-y-4">
        <div>
          <div class="flex items-center gap-2">
            <span class="h-2.5 w-2.5 rounded-full ${meta.dotColor}"></span>
            <h3 class="font-bold text-base ${meta.textColor}">${escapeHTML(sp)}</h3>
          </div>
          <div class="mt-2">
            <strong class="text-3xl font-extrabold text-white">${count}</strong>
            <p class="text-xs text-slate-400">${pct}% dos resultados filtrados</p>
          </div>
          <p class="mt-3 text-xs leading-5 text-slate-400">${meta.description}</p>
        </div>

        <div class="space-y-2 border-t border-slate-800 pt-3 text-xs">
          <div class="flex justify-between"><span class="text-slate-400">Bico (comp.)</span><strong class="font-mono text-slate-200">${count ? range('billLength') + ' mm' : '—'}</strong></div>
          <div class="flex justify-between"><span class="text-slate-400">Bico (prof.)</span><strong class="font-mono text-slate-200">${count ? range('billDepth') + ' mm' : '—'}</strong></div>
          <div class="flex justify-between"><span class="text-slate-400">Nadadeira</span><strong class="font-mono text-slate-200">${count ? range('flipper') + ' mm' : '—'}</strong></div>
          <div class="flex justify-between"><span class="text-slate-400">Peso</span><strong class="font-mono text-slate-200">${count ? range('mass') + ' g' : '—'}</strong></div>
          <div class="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-1">
            <span class="text-slate-400">Ilhas</span>
            <div class="flex flex-wrap gap-1 justify-end">${islandBadges}</div>
          </div>
        </div>
      </article>`;
  }).join('');
}

function setupPills(containerId, stateKey) {
  const container = document.getElementById(containerId);
  container.addEventListener('click', e => {
    const btn = e.target.closest('.filter-pill');
    if (!btn) return;
    filterState[stateKey] = btn.dataset.value;
    container.querySelectorAll('.filter-pill').forEach(b => {
      const active = b === btn;
      b.className = active
        ? 'filter-pill rounded-full bg-cyan-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 transition'
        : 'filter-pill rounded-full border border-slate-700 bg-slate-900/70 px-3.5 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-500 transition';
    });
    renderExplorer();
  });
}

function setupBiometricFilter(key) {
  const chk = document.getElementById(`chk-${key}`);
  const wrap = document.getElementById(`wrap-${key}`);
  const minEl = document.getElementById(`min-${key}`);
  const maxEl = document.getElementById(`max-${key}`);
  const lbl = document.getElementById(`lbl-${key}`);
  const fill = document.getElementById(`fill-${key}`);
  const st = filterState[key];

  const syncVisual = () => {
    let vMin = parseFloat(minEl.value);
    let vMax = parseFloat(maxEl.value);
    if (vMin > vMax) { [vMin, vMax] = [vMax, vMin]; }
    st.min = vMin;
    st.max = vMax;

    const pctMin = ((vMin - st.limitMin) / (st.limitMax - st.limitMin)) * 100;
    const pctMax = ((vMax - st.limitMin) / (st.limitMax - st.limitMin)) * 100;
    fill.style.left = `${pctMin}%`;
    fill.style.width = `${pctMax - pctMin}%`;
    lbl.textContent = st.active ? `${vMin} – ${vMax} ${st.unit}` : '—';
  };

  chk.addEventListener('change', () => {
    st.active = chk.checked;
    wrap.classList.toggle('disabled', !st.active);
    syncVisual();
    renderExplorer();
  });

  minEl.addEventListener('input', () => { syncVisual(); renderExplorer(); });
  maxEl.addEventListener('input', () => { syncVisual(); renderExplorer(); });
  syncVisual();
}

setupPills('filter-island', 'island');
setupPills('filter-sex', 'sex');
['billLength', 'billDepth', 'flipper', 'mass'].forEach(setupBiometricFilter);

document.getElementById('btn-reset-filters').addEventListener('click', () => {
  filterState.island = 'ALL';
  filterState.sex = 'ALL';
  document.querySelectorAll('#filter-island .filter-pill, #filter-sex .filter-pill').forEach(b => {
    const active = b.dataset.value === 'ALL';
    b.className = active
      ? 'filter-pill rounded-full bg-cyan-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 transition'
      : 'filter-pill rounded-full border border-slate-700 bg-slate-900/70 px-3.5 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-500 transition';
  });

  ['billLength', 'billDepth', 'flipper', 'mass'].forEach(key => {
    const st = filterState[key];
    st.active = false;
    st.min = st.limitMin;
    st.max = st.limitMax;
    document.getElementById(`chk-${key}`).checked = false;
    document.getElementById(`min-${key}`).value = st.limitMin;
    document.getElementById(`max-${key}`).value = st.limitMax;
    document.getElementById(`wrap-${key}`).classList.add('disabled');
    document.getElementById(`lbl-${key}`).textContent = '—';
    document.getElementById(`fill-${key}`).style.left = '0%';
    document.getElementById(`fill-${key}`).style.width = '100%';
  });

  renderExplorer();
  toast('Filtros resetados.');
});

// ==========================================================
// CATÁLOGO E ADIÇÃO DE NOVOS PINGUINS / NOVAS ESPÉCIES
// ==========================================================
function nearestSpecies(values) {
  return Object.entries(SPECIES).map(([name, item]) => {
    const distance = values.reduce((sum, value, index) => sum + ((value - item.mean[index]) / item.sd[index]) ** 2, 0);
    return { name, distance, score: Math.exp(-distance / 2) };
  }).sort((a, b) => b.score - a.score);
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
    const badgeColor = colors[penguin.species] || 'bg-cyan-500/10 text-cyan-300';
    const speciesName = penguin.species === 'Unidentified' ? 'Não identificada' : escapeHTML(penguin.species);
    const badgeLabel = penguin.suggested ? `${speciesName} · sugestão` : speciesName;
    const sexLabel = penguin.sex === 'MALE' ? 'Macho' : penguin.sex === 'FEMALE' ? 'Fêmea' : '—';
    return `<tr><td class="font-semibold">${escapeHTML(penguin.name)}</td><td><span class="species-badge ${badgeColor}">${badgeLabel}</span></td><td>${escapeHTML(penguin.island || '—')}</td><td>${sexLabel}</td><td>${penguin.billLength} × ${penguin.billDepth} mm</td><td>${penguin.flipper} mm</td><td>${penguin.mass} g</td><td><button class="delete-penguin rounded-lg px-2 py-1 text-rose-300 hover:bg-rose-500/10" data-index="${index}" aria-label="Excluir ${escapeHTML(penguin.name)}"><i class="fa-solid fa-trash"></i></button></td></tr>`;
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
  toast.timer = setTimeout(() => element.classList.remove('visible'), 3000);
}

const speciesSelect = document.getElementById('form-species-select');
const customWrapper = document.getElementById('custom-species-wrapper');
const customInput = document.getElementById('custom-species-input');

speciesSelect.addEventListener('change', () => {
  const isNew = speciesSelect.value === 'NewSpecies';
  customWrapper.classList.toggle('hidden', !isNew);
  customInput.required = isNew;
  if (isNew) customInput.focus();
});

document.getElementById('penguin-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const selectedSpecies = form.get('species');
  const customName = (form.get('customSpecies') || '').trim();

  const penguin = {
    studyName: form.get('studyName').trim() || 'PAL2627',
    name: form.get('name').trim(),
    species: selectedSpecies === 'NewSpecies' ? customName : selectedSpecies,
    island: form.get('island').trim() || 'Torgersen',
    sex: form.get('sex') || 'NA',
    billLength: number(form.get('billLength')),
    billDepth: number(form.get('billDepth')),
    flipper: number(form.get('flipper')),
    mass: number(form.get('mass')),
    researcher: sessionStorage.getItem('pesquisador_nome') || '',
    savedToCsv: false
  };
  if (!penguin.name || !penguin.species) return;

  if (penguin.species === 'Auto') {
    const values = [penguin.billLength, penguin.billDepth, penguin.flipper, penguin.mass];
    const all = getAllRecords();
    const matches = all.filter(r => [r.billLength, r.billDepth, r.flipper, r.mass].every((m, idx) => Math.abs(m - values[idx]) <= MATCH_TOLERANCE[idx]));
    const counts = {};
    matches.forEach(m => counts[m.species] = (counts[m.species] || 0) + 1);
    const nearest = nearestSpecies(values);
    penguin.species = matches.length
      ? Object.keys(counts).sort((a, b) => counts[b] - counts[a] || nearest.findIndex(item => item.name === a) - nearest.findIndex(item => item.name === b))[0]
      : 'Unidentified';
    penguin.suggested = true;
  }

  try {
    const res = await fetch('/salvar-pinguim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(penguin)
    });
    if (res.ok) {
      const data = await res.json();
      penguin.savedToCsv = true;
      toast(`${penguin.name}: ${data.mensagem}`);
    } else {
      toast(`${penguin.name}: erro no servidor Python, salvo apenas no navegador.`, true);
    }
  } catch {
    toast(`${penguin.name}: servidor Python desligado, salvo apenas no navegador.`, true);
  }

  const penguins = getPenguins();
  penguins.unshift(penguin);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(penguins));

  event.currentTarget.reset();
  customWrapper.classList.add('hidden');
  customInput.required = false;

  renderPenguins();
  await loadDataset();
});

document.getElementById('penguin-list').addEventListener('click', event => {
  const button = event.target.closest('.delete-penguin');
  if (!button) return;
  const penguins = getPenguins();
  penguins.splice(Number(button.dataset.index), 1);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(penguins));
  renderPenguins();
  renderExplorer();
  toast('Registro removido do catálogo visual.');
});

// ==========================================================
// SISTEMA DE LOGIN E CADASTRO OFFLINE
// ==========================================================
const authScreen = document.getElementById('auth-screen');
const tabLogin = document.getElementById('tab-login');
const tabRegister = document.getElementById('tab-register');
const formLogin = document.getElementById('form-login');
const formRegister = document.getElementById('form-register');

function ativarSessao(nome, usuario) {
  sessionStorage.setItem('pesquisador_nome', nome);
  sessionStorage.setItem('pesquisador_user', usuario);
  document.getElementById('researcher-name-badge').textContent = nome;
  authScreen.classList.add('hidden');
}

if (sessionStorage.getItem('pesquisador_nome')) {
  ativarSessao(sessionStorage.getItem('pesquisador_nome'), sessionStorage.getItem('pesquisador_user'));
}

tabLogin.addEventListener('click', () => {
  tabLogin.className = 'rounded-lg bg-cyan-400 py-2 text-slate-950 transition';
  tabRegister.className = 'rounded-lg py-2 text-slate-400 hover:text-white transition';
  formLogin.classList.remove('hidden');
  formRegister.classList.add('hidden');
});

tabRegister.addEventListener('click', () => {
  tabRegister.className = 'rounded-lg bg-cyan-400 py-2 text-slate-950 transition';
  tabLogin.className = 'rounded-lg py-2 text-slate-400 hover:text-white transition';
  formRegister.classList.remove('hidden');
  formLogin.classList.add('hidden');
});

formLogin.addEventListener('submit', async e => {
  e.preventDefault();
  const fd = new FormData(formLogin);
  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usuario: fd.get('usuario'), senha: fd.get('senha') })
    });
    const data = await res.json();
    if (!res.ok) return toast(data.erro || 'Erro ao entrar.', true);
    ativarSessao(data.nome, data.usuario);
    formLogin.reset();
    toast(`Bem-vindo(a), ${data.nome}!`);
  } catch {
    toast('Erro de conexão com o servidor local.', true);
  }
});

formRegister.addEventListener('submit', async e => {
  e.preventDefault();
  const fd = new FormData(formRegister);
  try {
    const res = await fetch('/api/cadastrar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nome: fd.get('nome'),
        usuario: fd.get('usuario'),
        senha: fd.get('senha')
      })
    });
    const data = await res.json();
    if (!res.ok) return toast(data.erro || 'Erro ao cadastrar.', true);
    ativarSessao(data.nome, data.usuario);
    formRegister.reset();
    toast(`Conta criada! Bem-vindo(a), ${data.nome}.`);
  } catch {
    toast('Erro de conexão com o servidor local.', true);
  }
});

document.getElementById('btn-logout').addEventListener('click', () => {
  sessionStorage.clear();
  authScreen.classList.remove('hidden');
  toast('Sessão encerrada.');
});

renderPenguins();
renderExplorer();
loadDataset();