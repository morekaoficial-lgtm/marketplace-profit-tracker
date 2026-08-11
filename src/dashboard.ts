export function getDashboardHTML(): string {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ML Inventory Dashboard — Control de Stock</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet">
  <style>body{font-family:'Inter',sans-serif;background:#0f172a;color:#e2e8f0;}</style>
</head>
<body class="min-h-screen">
  <div class="max-w-7xl mx-auto px-4 py-8">

    <!-- Header -->
    <div class="mb-8">
      <div class="flex items-center justify-between">
        <div>
          <h1 class="text-3xl font-bold text-white">📦 ML Inventory Dashboard</h1>
          <p class="text-slate-400 mt-1">Control de stock y predicción de agotamiento — MercadoLibre</p>
        </div>
        <div class="flex gap-3">
          <button onclick="refreshData()" class="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-lg text-sm font-medium transition">🔄 Actualizar</button>
          <button onclick="pauseAllCritical()" class="px-4 py-2 bg-red-600 hover:bg-red-500 rounded-lg text-sm font-medium transition">⏸️ Pausar Críticos</button>
        </div>
      </div>
      <p class="text-xs text-slate-500 mt-2">Última actualización: <span id="lastUpdate">—</span></p>
    </div>

    <!-- Stats Cards -->
    <div class="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
      <div class="bg-slate-800/60 rounded-xl p-5 border border-slate-700">
        <p class="text-slate-400 text-sm">Total Productos</p>
        <p class="text-3xl font-bold text-white mt-1" id="statTotal">—</p>
      </div>
      <div class="bg-slate-800/60 rounded-xl p-5 border border-slate-700">
        <p class="text-slate-400 text-sm">Stock Crítico 🔥</p>
        <p class="text-3xl font-bold text-red-400 mt-1" id="statCritical">—</p>
      </div>
      <div class="bg-slate-800/60 rounded-xl p-5 border border-slate-700">
        <p class="text-slate-400 text-sm">Stock Bajo ⚠️</p>
        <p class="text-3xl font-bold text-yellow-400 mt-1" id="statLow">—</p>
      </div>
      <div class="bg-slate-800/60 rounded-xl p-5 border border-slate-700">
        <p class="text-slate-400 text-sm">Ventas (7 días)</p>
        <p class="text-3xl font-bold text-emerald-400 mt-1" id="statSales">—</p>
      </div>
    </div>

    <!-- Filtros -->
    <div class="flex flex-wrap gap-2 mb-4">
      <button onclick="filter('all')" class="filter-btn px-4 py-1.5 rounded-full text-sm font-medium bg-indigo-600 text-white" data-filter="all">Todos</button>
      <button onclick="filter('critical')" class="filter-btn px-4 py-1.5 rounded-full text-sm font-medium bg-slate-800 text-slate-400 hover:bg-slate-700" data-filter="critical">🔥 Críticos</button>
      <button onclick="filter('low')" class="filter-btn px-4 py-1.5 rounded-full text-sm font-medium bg-slate-800 text-slate-400 hover:bg-slate-700" data-filter="low">⚠️ Stock Bajo</button>
      <button onclick="filter('full')" class="filter-btn px-4 py-1.5 rounded-full text-sm font-medium bg-slate-800 text-slate-400 hover:bg-slate-700" data-filter="full">📦 Con FULL</button>
    </div>

    <!-- Tabla -->
    <div class="bg-slate-800/40 rounded-xl border border-slate-700 overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="bg-slate-800 text-slate-400 text-left">
            <tr>
              <th class="px-4 py-3 font-medium">Producto</th>
              <th class="px-4 py-3 font-medium">SKU</th>
              <th class="px-4 py-3 font-medium text-center">Stock</th>
              <th class="px-4 py-3 font-medium text-center">Ventas 7d</th>
              <th class="px-4 py-3 font-medium text-center">Velocidad/día</th>
              <th class="px-4 py-3 font-medium text-center">Días restantes</th>
              <th class="px-4 py-3 font-medium text-center">Estado</th>
              <th class="px-4 py-3 font-medium text-center">Acciones</th>
            </tr>
          </thead>
          <tbody id="tableBody" class="divide-y divide-slate-700/50">
            <tr><td colspan="8" class="px-4 py-8 text-center text-slate-500">Cargando...</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Toast -->
    <div id="toast" class="fixed bottom-4 right-4 px-4 py-3 rounded-lg text-sm font-medium transition opacity-0 pointer-events-none" style="background:#1e293b;border:1px solid #334155;"></div>
  </div>

<script>
let allData = [];
let currentFilter = 'all';

function showToast(msg, type='info') {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.style.opacity = '1';
  toast.style.borderColor = type === 'error' ? '#ef4444' : type === 'success' ? '#10b981' : '#334155';
  setTimeout(() => { toast.style.opacity = '0'; }, 3000);
}

async function refreshData() {
  showToast('🔄 Actualizando datos...');
  try {
    const res = await fetch('/api/inventory/refresh');
    const data = await res.json();
    if (data.success) {
      allData = data.items;
      render();
      showToast('✅ Datos actualizados', 'success');
    }
  } catch (e) {
    showToast('❌ Error: ' + e.message, 'error');
  }
}

async function pauseAllCritical() {
  if (!confirm('¿Pausar TODOS los productos críticos? Se reanudan manualmente luego.')) return;
  showToast('⏸️ Pausando críticos...');
  try {
    const res = await fetch('/api/inventory/pause-critical', { method: 'POST' });
    const data = await res.json();
    showToast(\`✅ \${data.paused.length} pausados, \${data.failed.length} fallidos\`, 'success');
    refreshData();
  } catch (e) {
    showToast('❌ Error: ' + e.message, 'error');
  }
}

async function pauseOne(itemId) {
  showToast('⏸️ Pausando...');
  try {
    const res = await fetch(\`/api/inventory/pause/\${itemId}\`, { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      showToast('✅ Pausado', 'success');
      const item = allData.find(i => i.id === itemId);
      if (item) item.status = 'paused';
      render();
    } else {
      showToast('❌ ' + data.error, 'error');
    }
  } catch (e) {
    showToast('❌ Error', 'error');
  }
}

async function activateOne(itemId) {
  showToast('▶️ Reanudando...');
  try {
    const res = await fetch(\`/api/inventory/activate/\${itemId}\`, { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      showToast('✅ Reanudado', 'success');
      const item = allData.find(i => i.id === itemId);
      if (item) item.status = 'active';
      render();
    } else {
      showToast('❌ ' + data.error, 'error');
    }
  } catch (e) {
    showToast('❌ Error', 'error');
  }
}

function filter(type) {
  currentFilter = type;
  document.querySelectorAll('.filter-btn').forEach(b => {
    b.classList.remove('bg-indigo-600', 'text-white');
    b.classList.add('bg-slate-800', 'text-slate-400');
  });
  const btn = document.querySelector(\`[data-filter="\${type}"]\`);
  btn.classList.remove('bg-slate-800', 'text-slate-400');
  btn.classList.add('bg-indigo-600', 'text-white');
  render();
}

function getFiltered() {
  if (currentFilter === 'critical') return allData.filter(i => i.isCritical);
  if (currentFilter === 'low') return allData.filter(i => i.isLowStock);
  if (currentFilter === 'full') return allData.filter(i => i.hasFull);
  return allData;
}

function render() {
  const items = getFiltered();
  const tbody = document.getElementById('tableBody');

  // Stats
  document.getElementById('statTotal').textContent = allData.length;
  document.getElementById('statCritical').textContent = allData.filter(i => i.isCritical).length;
  document.getElementById('statLow').textContent = allData.filter(i => i.isLowStock).length;
  document.getElementById('statSales').textContent = allData.reduce((a, i) => a + i.soldLast7Days, 0);
  document.getElementById('lastUpdate').textContent = new Date().toLocaleString('es-CL');

  if (items.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" class="px-4 py-8 text-center text-slate-500">No hay productos en esta categoría</td></tr>';
    return;
  }

  tbody.innerHTML = items.map(item => {
    const criticalClass = item.isCritical ? 'bg-red-500/10 border-l-2 border-red-500' : '';
    const lowClass = !item.isCritical && item.isLowStock ? 'bg-yellow-500/5 border-l-2 border-yellow-500' : '';
    const daysClass = item.daysUntilStockout < 7 ? 'text-red-400 font-bold' : item.daysUntilStockout < 14 ? 'text-yellow-400' : 'text-emerald-400';
    const stockClass = item.currentStock === 0 ? 'text-red-500 font-bold' : item.currentStock <= 5 ? 'text-yellow-400' : 'text-white';
    const statusBadge = item.status === 'active'
      ? '<span class="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 text-xs">Activo</span>'
      : '<span class="px-2 py-0.5 rounded-full bg-gray-500/20 text-gray-400 text-xs">Pausado</span>';
    const fullBadge = item.hasFull ? '<span class="ml-1 px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-400 text-[10px]">FULL</span>' : '';
    const actionBtn = item.status === 'active'
      ? \`<button onclick="pauseOne('\${item.id}')" class="px-3 py-1 rounded bg-red-600/20 hover:bg-red-600/30 text-red-400 text-xs transition">Pausar</button>\`
      : \`<button onclick="activateOne('\${item.id}')" class="px-3 py-1 rounded bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 text-xs transition">Reanudar</button>\`;

    return \`
      <tr class="hover:bg-slate-700/30 transition \${criticalClass} \${lowClass}">
        <td class="px-4 py-3">
          <div class="flex items-center gap-3">
            <img src="\${item.thumbnail || ''}" class="w-10 h-10 rounded-lg object-cover bg-slate-700" onerror="this.style.display='none'">
            <div>
              <p class="font-medium text-white text-sm">\${item.title}</p>
              <a href="\${item.permalink}" target="_blank" class="text-[10px] text-indigo-400 hover:underline">Ver en ML ↗</a>
              \${fullBadge}
            </div>
          </div>
        </td>
        <td class="px-4 py-3 text-slate-400 font-mono text-xs">\${item.sku || '—'}</td>
        <td class="px-4 py-3 text-center \${stockClass}">\${item.currentStock}</td>
        <td class="px-4 py-3 text-center text-slate-300">\${item.soldLast7Days}</td>
        <td class="px-4 py-3 text-center text-slate-400">\${item.dailySalesRate}</td>
        <td class="px-4 py-3 text-center \${daysClass}">\${item.daysUntilStockout === 999 ? '∞' : item.daysUntilStockout + ' días'}</td>
        <td class="px-4 py-3 text-center">\${statusBadge}</td>
        <td class="px-4 py-3 text-center">\${actionBtn}</td>
      </tr>
    \`;
  }).join('');
}

// Cargar al iniciar
refreshData();
</script>
</body>
</html>`;
}
