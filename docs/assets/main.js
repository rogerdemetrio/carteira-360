import { dateLabel, demoSales, makeReport, money, monthLabel, number, parseSales, revenueOf, sampleCsv } from "./domain.js";
const labels = {
    overview: "Visão geral", customers: "Clientes", products: "Produtos", opportunities: "Oportunidades"
};
const colors = ["#087c70", "#3cae9b", "#70c8b5", "#9bdaca", "#526d9a", "#a4b5d0"];
const modal = get("modal");
const body = get("modal-body");
const main = get("main-content");
const periodInput = get("period");
let sales = demoSales();
let report = makeReport(sales, 6);
let view = "overview";
let source = "Demonstração local";
let query = "";
let healthFilter = "all";
const reviewed = new Set();
let modalFocus = null;
let toastTimer;
function get(id) {
    const el = document.getElementById(id);
    if (!el)
        throw new Error("Elemento ausente: " + id);
    return el;
}
function escapeHtml(value) {
    const entities = {
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    };
    return String(value).replace(/[&<>"']/g, ch => entities[ch] ?? ch);
}
const icon = (name) => '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
const compactMoney = (cents) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", notation: "compact", maximumFractionDigits: 2 }).format(cents / 100);
const keyOf = (o) => JSON.stringify([o.customer, o.product]);
const normalized = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const range = () => monthLabel(report.start, true) + " a " + monthLabel(report.end, true);
const percent = (v) => Math.round(v * 100) + "%";
function recency(lastDate) {
    const days = Math.max(0, Math.round((Date.parse(report.asOf) - Date.parse(lastDate)) / 86400000));
    if (days <= 30)
        return { days, label: "Recente", tone: "recent" };
    if (days <= 60)
        return { days, label: "Atenção", tone: "attention" };
    return { days, label: "Sem compra recente", tone: "stale" };
}
function toast(message) {
    const el = get("toast");
    el.textContent = message;
    if (toastTimer)
        clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.textContent = ""; }, 3500);
}
function heading(title, description) {
    return '<div class="page-heading"><div><p class="eyebrow">Inteligência comercial</p><h1>'
        + title + '</h1><p class="lead">' + description + '</p></div><span class="range-tag">'
        + escapeHtml(range()) + '</span></div>';
}
function delta(current, previous) {
    if (previous === null || previous === 0)
        return '<span>Sem base anterior</span>';
    const change = 100 * (current - previous) / previous;
    const sign = change > 0 ? "+" : "";
    const value = change.toFixed(1).replace(".", ",");
    return '<span class="delta' + (change < 0 ? ' down' : '') + '">' + sign + value + '%</span><span>vs. período anterior</span>';
}
function kpi(label, value, symbol, tone, note) {
    return '<article class="kpi"><div class="kpi-top"><span class="kpi-label">' + label
        + '</span><span class="kpi-icon ' + tone + '">' + icon(symbol) + '</span></div>'
        + '<strong class="kpi-value">' + value + '</strong><div class="kpi-note">' + note + '</div></article>';
}
function niceMax(value) {
    if (value <= 0)
        return 1;
    const magnitude = 10 ** Math.floor(Math.log10(value));
    const scaled = value / magnitude;
    return (scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10) * magnitude;
}
function revenueChart(data) {
    const w = 640, h = 220, left = 64, right = 16, top = 16, bottom = 32;
    const plotW = w - left - right, plotH = h - top - bottom;
    const max = niceMax(Math.max(...data.months.map(m => m.revenue)));
    const points = data.months.map((m, i) => ({
        x: left + (data.months.length === 1 ? plotW / 2 : i * plotW / (data.months.length - 1)),
        y: top + plotH * (1 - m.revenue / max),
        month: m.month, value: m.revenue
    }));
    let line = "M " + points[0].x + " " + points[0].y;
    for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i], mid = (a.x + b.x) / 2;
        line += " C " + mid + " " + a.y + ", " + mid + " " + b.y + ", " + b.x + " " + b.y;
    }
    const baseY = top + plotH;
    const area = line + " L " + points[points.length - 1].x + " " + baseY + " L " + points[0].x + " " + baseY + " Z";
    const grid = Array.from({ length: 5 }, (_, i) => {
        const y = top + plotH * i / 4;
        const value = Math.round(max * (1 - i / 4));
        const label = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(value / 100);
        return '<line x1="' + left + '" y1="' + y + '" x2="' + (w - right) + '" y2="' + y
            + '" stroke="#ffffff" stroke-opacity=".15" stroke-dasharray="3 4"/>'
            + '<text x="' + (left - 8) + '" y="' + (y + 4) + '" text-anchor="end" fill="#b7cbd6" font-size="11">'
            + escapeHtml(label) + '</text>';
    }).join("");
    const marks = points.map((p, i) => {
        const showLabel = points.length <= 6 || i % 2 === 0 || i === points.length - 1;
        return '<circle cx="' + p.x + '" cy="' + p.y + '" r="4.3" fill="#75e5ce" stroke="#17334a" stroke-width="2">'
            + '<title>' + escapeHtml(monthLabel(p.month, true) + ": " + money(p.value)) + '</title></circle>'
            + (showLabel ? '<text x="' + p.x + '" y="' + (h - 8) + '" text-anchor="middle" fill="#b7cbd6" font-size="11">'
                + escapeHtml(monthLabel(p.month)) + '</text>' : '');
    }).join("");
    return '<div class="chart-wrap"><svg viewBox="0 0 ' + w + ' ' + h
        + '" role="img" aria-label="Gráfico de faturamento mensal"><defs><linearGradient id="revenue-fill" x1="0" x2="0" y1="0" y2="1">'
        + '<stop offset="0%" stop-color="#75e5ce" stop-opacity=".42"/><stop offset="100%" stop-color="#75e5ce" stop-opacity=".02"/>'
        + '</linearGradient></defs>' + grid + '<path d="' + area + '" fill="url(#revenue-fill)"/>'
        + '<path d="' + line + '" fill="none" stroke="#75e5ce" stroke-width="3.5" stroke-linecap="round"/>' + marks + '</svg></div>';
}
function opportunityCard(o, index) {
    const done = reviewed.has(keyOf(o));
    return '<article class="opp-item"><div class="opp-top"><strong class="opp-customer">' + escapeHtml(o.customer)
        + '</strong><span class="confidence">' + (done ? "Analisada" : percent(o.confidence) + " afinidade")
        + '</span></div><div class="opp-product">' + icon("spark") + ' ' + escapeHtml(o.product)
        + '</div><div class="opp-foot"><span class="opp-value">' + money(o.referenceCents)
        + '</span><button class="link-button" data-action="opportunity" data-index="' + index + '">Detalhes '
        + icon("arrow") + '</button></div></article>';
}
function mixPanel() {
    const top = report.products.slice(0, 5).map((p, i) => ({ ...p, color: colors[i] }));
    const rest = report.products.slice(5).reduce((sum, p) => sum + p.revenue, 0);
    const slices = top;
    if (rest)
        slices.push({ name: "Outros", revenue: rest, color: colors[5] });
    let cursor = 0;
    const stops = slices.map(p => {
        const start = cursor;
        cursor += report.revenue ? 100 * p.revenue / report.revenue : 0;
        return p.color + " " + start + "% " + cursor + "%";
    }).join(",");
    const legend = slices.map(p => '<div class="mix-row"><i style="background:' + p.color + '"></i><span title="'
        + escapeHtml(p.name) + '">' + escapeHtml(p.name) + '</span><strong>'
        + percent(report.revenue ? p.revenue / report.revenue : 0) + '</strong></div>').join("");
    return '<article class="panel"><div class="panel-heading"><div><h2>Mix de produtos</h2><p class="sub">Participação no faturamento</p></div>'
        + '<button class="link-button" data-action="go" data-view="products">Ver todos ' + icon("arrow") + '</button></div>'
        + '<div class="donut-layout"><div class="donut" role="img" aria-label="Distribuição do faturamento por produto" style="background:conic-gradient('
        + (stops || "#dce4e9 0% 100%") + ')"><div class="donut-hole"><strong>' + number(report.products.length)
        + '</strong><small>produtos</small></div></div><div class="mix-legend">' + legend + '</div></div></article>';
}
function entityTable(items, kind, limit) {
    const list = limit ? items.slice(0, limit) : items;
    if (!list.length)
        return '<p class="empty-state">Nenhum registro para este período ou filtro.</p>';
    const showRecency = kind === "customers" && !limit;
    const rows = list.map(item => '<tr><td><button class="row-button" data-action="entity" data-kind="' + kind
        + '" data-name="' + escapeHtml(item.name) + '">' + escapeHtml(item.name) + '</button></td><td class="num">'
        + number(item.units) + '</td><td class="num">' + number(item.orders) + '</td>'
        + (showRecency ? '<td><span class="recency ' + recency(item.lastDate).tone + '">'
            + recency(item.lastDate).label + '</span><small class="last-date">' + dateLabel(item.lastDate) + '</small></td>' : '')
        + '<td class="num table-name">'
        + money(item.revenue) + '</td></tr>').join("");
    return '<div class="table-wrap"><table><thead><tr><th>' + (kind === "customers" ? "Cliente" : "Produto")
        + '</th><th class="num">Unidades</th><th class="num">Pedidos</th>' + (showRecency ? '<th>Última compra</th>' : '')
        + '<th class="num">Faturamento</th></tr></thead><tbody>'
        + rows + '</tbody></table></div>';
}
function overview() {
    const open = report.opportunities.filter(o => !reviewed.has(keyOf(o)));
    const potential = open.reduce((sum, o) => sum + o.referenceCents, 0);
    const top = open.slice(0, 3).map(o => opportunityCard(o, report.opportunities.indexOf(o))).join("");
    return heading("Painel de faturamento", "Acompanhe a receita e encontre oportunidades na carteira de clientes.")
        + '<section class="kpis" aria-label="Indicadores principais">'
        + kpi("Faturamento bruto", compactMoney(report.revenue), "money", "", delta(report.revenue, report.previousRevenue))
        + kpi("Produtos vendidos", number(report.units), "box", "violet", delta(report.units, report.previousUnits))
        + kpi("Clientes atendidos", number(report.customers.length), "users", "blue", delta(report.customers.length, report.previousCustomers))
        + kpi("Potencial de venda", compactMoney(potential), "target", "gold", '<span>' + open.length + ' oportunidade(s) para avaliar</span>')
        + '</section><section class="dashboard-grid">'
        + '<article class="panel revenue-panel"><div class="panel-heading"><div><h2>Evolução do faturamento</h2>'
        + '<p class="sub">Receita bruta por mês</p><div class="chart-total">' + money(report.revenue) + '</div></div></div>'
        + revenueChart(report) + '<div class="chart-legend"><i></i> Faturamento mensal em R$</div></article>'
        + '<article class="panel"><div class="panel-heading"><div><h2>Oportunidades</h2><p class="sub">Sugestões por afinidade de compra</p></div>'
        + icon("spark") + '</div><div class="opportunity-list">' + (top || '<p class="empty-state">Nenhuma oportunidade pendente neste período.</p>')
        + '</div><button class="link-button" style="margin-top:12px" data-action="go" data-view="opportunities">Ver oportunidades '
        + icon("arrow") + '</button></article></section>'
        + '<section class="lower-grid">' + mixPanel()
        + '<article class="panel"><div class="panel-heading"><div><h2>Clientes por faturamento</h2><p class="sub">Maiores contas no período</p></div>'
        + '<button class="link-button" data-action="go" data-view="customers">Ver todos ' + icon("arrow") + '</button></div>'
        + entityTable(report.customers, "customers", 5) + '</article></section>';
}
function listView(kind) {
    const isCustomers = kind === "customers";
    const summary = isCustomers ? '<div class="health-summary">'
        + ["recent", "attention", "stale"].map((tone, i) => {
            const count = report.customers.filter(c => recency(c.lastDate).tone === tone).length;
            return '<div class="health-stat"><span class="recency ' + tone + '">'
                + ["Recente", "Atenção", "Sem compra recente"][i] + '</span><strong>' + number(count) + '</strong></div>';
        }).join("") + '</div><p class="sub">Recência calculada até ' + dateLabel(report.asOf)
        + ' em relação à última venda do arquivo. Faixas de até 30, 60 e mais de 60 dias.</p>' : '';
    return heading(isCustomers ? "Carteira de clientes" : "Desempenho de produtos", isCustomers ? "Consulte faturamento, pedidos e histórico de cada conta." : "Veja volume vendido e receita por produto.")
        + summary + '<section class="panel"><div class="panel-heading"><h2>' + (isCustomers ? "Clientes atendidos" : "Produtos vendidos")
        + '</h2><label class="search-box">' + icon("search") + '<span class="sr-only">Buscar</span>'
        + '<input id="list-search" placeholder="Buscar pelo nome" value="' + escapeHtml(query) + '"></label></div>'
        + (isCustomers ? '<label class="filter-label">Filtrar recência <select id="health-filter">'
            + [["all", "Todas"], ["recent", "Recente"], ["attention", "Atenção"], ["stale", "Sem compra recente"]]
                .map(([value, label]) => '<option value="' + value + '"' + (healthFilter === value ? ' selected' : '') + '>' + label + '</option>').join("")
            + '</select></label>' : '')
        + '<div id="list-table"></div></section>';
}
function opportunityView() {
    return heading("Oportunidades da carteira", "Sugestões baseadas em produtos comprados por clientes semelhantes.")
        + '<section class="panel"><div class="panel-heading"><div><h2>Recomendações</h2>'
        + '<p class="sub">Um produto sugerido por cliente. Valores são referências de lote.</p></div>'
        + '<button class="button" data-action="export-opps">' + icon("download") + ' Exportar CSV</button></div>'
        + '<div class="opportunity-list">' + (report.opportunities.map(opportunityCard).join("")
        || '<p class="empty-state">Não há associações suficientes neste período.</p>') + '</div></section>';
}
function renderList() {
    if (view !== "customers" && view !== "products")
        return;
    const items = view === "customers" ? report.customers : report.products;
    get("list-table").innerHTML = entityTable(items.filter(item => normalized(item.name).includes(normalized(query))
        && (view !== "customers" || healthFilter === "all" || recency(item.lastDate).tone === healthFilter)), view);
}
function render() {
    get("crumb-current").textContent = labels[view];
    get("source-label").textContent = source;
    document.querySelectorAll(".nav-button[data-view]").forEach(button => {
        const active = button.dataset.view === view;
        button.classList.toggle("active", active);
        if (active)
            button.setAttribute("aria-current", "page");
        else
            button.removeAttribute("aria-current");
    });
    main.innerHTML = view === "overview" ? overview()
        : view === "opportunities" ? opportunityView() : listView(view);
    if (view === "customers" || view === "products") {
        renderList();
        get("list-search").addEventListener("input", event => {
            query = event.currentTarget.value;
            renderList();
        });
        if (view === "customers")
            get("health-filter").addEventListener("change", event => {
                healthFilter = event.currentTarget.value;
                renderList();
            });
    }
}
function navigate(next) {
    view = next;
    query = "";
    healthFilter = "all";
    render();
    window.scrollTo({ top: 0, behavior: "auto" });
}
function openModal(title, content) {
    modalFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    get("modal-title").textContent = title;
    body.innerHTML = content;
    if (!modal.open)
        modal.showModal();
}
get("modal-close").addEventListener("click", () => modal.close());
modal.addEventListener("click", event => { if (event.target === modal)
    modal.close(); });
modal.addEventListener("close", () => {
    if (modalFocus?.isConnected)
        modalFocus.focus();
    else
        get("main-content").focus();
});
function stat(label, value) {
    return '<div class="detail-stat"><small>' + escapeHtml(label) + '</small><strong>' + escapeHtml(value) + '</strong></div>';
}
function entityDetail(kind, name) {
    const items = kind === "customers" ? report.customers : report.products;
    const item = items.find(i => i.name === name);
    if (!item)
        return;
    const key = kind === "customers" ? "product" : "customer";
    const groups = new Map();
    for (const row of report.rows) {
        if ((kind === "customers" ? row.customer : row.product) !== name)
            continue;
        groups.set(row[key], (groups.get(row[key]) ?? 0) + revenueOf(row));
    }
    const details = [...groups].sort((a, b) => b[1] - a[1]).slice(0, 10)
        .map(([label, value]) => '<tr><td>' + escapeHtml(label) + '</td><td class="num">' + money(value) + '</td></tr>').join("");
    openModal(name, '<p class="sub">' + escapeHtml(range()) + '</p><div class="detail-grid">'
        + stat("Faturamento bruto", money(item.revenue)) + stat("Unidades", number(item.units))
        + stat("Pedidos", number(item.orders)) + stat(kind === "customers" ? "Ticket médio" : "Clientes relacionados", kind === "customers" ? money(Math.round(item.revenue / item.orders)) : number(groups.size))
        + stat("Última compra", dateLabel(item.lastDate))
        + '</div><h3>' + (kind === "customers" ? "Produtos comprados" : "Clientes por faturamento")
        + '</h3><div class="table-wrap"><table><thead><tr><th>Nome</th><th class="num">Faturamento</th></tr></thead><tbody>'
        + details + '</tbody></table></div>');
}
function opportunityDetail(index) {
    const o = report.opportunities[index];
    if (!o)
        return;
    openModal("Detalhe da oportunidade", '<p class="sub">' + escapeHtml(o.customer) + '</p><h3>'
        + escapeHtml(o.product) + '</h3><div class="detail-grid">'
        + stat("Afinidade observada", percent(o.confidence)) + stat("Lote de referência", money(o.referenceCents))
        + stat("Quantidade de referência", number(o.suggestedUnits)) + stat("Clientes da associação", o.support + " de " + o.basisBuyers)
        + '</div><h3>Por que esta sugestão?</h3><p>O cliente comprou <strong>' + escapeHtml(o.basis)
        + '</strong> em ' + o.basisOrders + ' pedido(s). Entre os clientes que compraram esse produto no período, ' + o.support + ' de ' + o.basisBuyers
        + ' também compraram <strong>' + escapeHtml(o.product)
        + '</strong>. O cliente ainda não comprou o produto sugerido neste período.</p>'
        + '<p class="sub">A referência usa a mediana de quantidade e preço das linhas do produto. Avalie a necessidade antes de abordar o cliente.</p>'
        + '<div class="modal-actions"><button class="button primary" data-action="review" data-index="' + index + '">'
        + (reviewed.has(keyOf(o)) ? "Marcar como pendente" : "Marcar como analisada") + '</button>'
        + '<button class="button" data-action="customer-detail" data-index="' + index + '">Ver cliente</button></div>');
}
function download(filename, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function csvCell(value) {
    let text = String(value);
    if (/^[\s]*[=+\-@]/.test(text))
        text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
}
function exportOpportunities() {
    const rows = [["cliente", "produto_sugerido", "produto_base", "afinidade_percentual", "valor_referencia_brl", "status"]];
    for (const o of report.opportunities) {
        rows.push([o.customer, o.product, o.basis, Math.round(o.confidence * 100),
            (o.referenceCents / 100).toFixed(2).replace(".", ","), reviewed.has(keyOf(o)) ? "analisada" : "pendente"]);
    }
    download("oportunidades.csv", "\uFEFF" + rows.map(row => row.map(csvCell).join(";")).join("\r\n"), "text/csv;charset=utf-8");
    toast("Oportunidades exportadas.");
}
function importModal() {
    openModal("Importar vendas", '<p>Selecione um CSV em UTF-8 com uma linha por produto do pedido.</p>'
        + '<p>Colunas obrigatórias <code>pedido</code>, <code>data</code>, <code>cliente</code>, <code>produto</code>, '
        + '<code>quantidade</code> e <code>valor_unitario</code>. Use data AAAA-MM-DD e preço sem separador de milhar.</p>'
        + '<label for="sales-file">Arquivo CSV</label><input class="file-input" id="sales-file" type="file" accept=".csv,text/csv">'
        + '<p id="import-error" class="error" role="alert"></p><p class="sub">Até 5 MB, 20.000 linhas, 1.000 clientes e 100 produtos. Os dados permanecem nesta sessão do navegador.</p>'
        + '<div class="modal-actions"><button class="button" data-action="sample">Baixar modelo CSV</button>'
        + '<button class="button" data-action="reset">Restaurar demonstração</button></div>');
    get("sales-file").addEventListener("change", async (event) => {
        const input = event.currentTarget;
        const file = input.files?.[0];
        if (!file)
            return;
        const error = get("import-error");
        error.textContent = "";
        if (file.size > 5 * 1024 * 1024) {
            error.textContent = "O arquivo excede 5 MB.";
            return;
        }
        try {
            const text = await file.text();
            if (!modal.open || !input.isConnected)
                return;
            const parsed = parseSales(text);
            const next = makeReport(parsed, Number(periodInput.value));
            sales = parsed;
            report = next;
            source = file.name;
            reviewed.clear();
            modal.close();
            navigate("overview");
            toast("CSV importado com sucesso.");
        }
        catch (err) {
            error.textContent = err instanceof Error ? err.message : "Não foi possível ler o arquivo.";
        }
        finally {
            input.value = "";
        }
    });
}
function helpModal() {
    openModal("Ajuda do Carteira 360", '<h3>Como usar</h3><ol>'
        + '<li>Escolha o período de 3, 6 ou 12 meses, contado a partir do último mês com vendas.</li>'
        + '<li>Explore os indicadores e a evolução mensal. Use a navegação para consultar clientes e produtos.</li>'
        + '<li>Abra uma oportunidade para ver a associação de compra e marque-a como analisada durante a sessão.</li>'
        + '<li>Use Importar CSV para analisar seus dados ou baixar o modelo.</li></ol>'
        + '<h3>Como os números são calculados</h3><p>O faturamento bruto soma quantidade × valor unitário. Clientes atendidos são clientes distintos com vendas. '
        + 'Pedidos são contados por identificador. A comparação usa o período anterior de igual duração quando há histórico suficiente.</p>'
        + '<h3>Recência da carteira</h3><p>Na seção Clientes, a última compra é comparada à data mais recente do arquivo. '
        + 'As faixas são até 30 dias, de 31 a 60 dias e acima de 60 dias. O indicador inclui clientes com compras no período selecionado.</p>'
        + '<h3>Como surgem as oportunidades</h3><p>Para cada cliente, o sistema procura um produto ainda não comprado no período. '
        + 'A afinidade é a proporção de compradores de um produto base que também compraram o sugerido. '
        + 'A associação exige pelo menos dois clientes em comum. A escolha considera a afinidade, o tamanho da amostra e a frequência de compra do produto base pelo cliente.</p>'
        + '<p>O valor de referência usa as medianas de quantidade e preço das linhas do produto sugerido. '
        + 'O potencial soma uma sugestão por cliente pendente. É uma referência comercial, sem garantia de venda.</p>'
        + '<h3>Como foi feito</h3><p>TypeScript organiza e agrega as vendas e calcula as associações. HTML e CSS formam a interface. '
        + 'Os gráficos usam SVG e CSS. O código compilado roda no navegador, sem servidor de dados.</p>'
        + '<h3>Privacidade e limites</h3><p>O CSV é processado na memória desta página. Recarregar a página restaura os dados fictícios. '
        + 'O painel não considera impostos, descontos separados, devoluções ou custos. Confira o escopo dos dados antes de usar os valores.</p>');
}
document.addEventListener("click", event => {
    const target = event.target;
    if (!(target instanceof Element))
        return;
    const nav = target.closest(".nav-button[data-view]");
    if (nav) {
        navigate(nav.dataset.view);
        return;
    }
    const brand = target.closest(".brand");
    if (brand) {
        event.preventDefault();
        navigate("overview");
        return;
    }
    const action = target.closest("[data-action]");
    if (!action)
        return;
    const index = Number(action.dataset.index);
    switch (action.dataset.action) {
        case "go":
            navigate(action.dataset.view);
            break;
        case "entity":
            entityDetail(action.dataset.kind, action.dataset.name ?? "");
            break;
        case "opportunity":
            opportunityDetail(index);
            break;
        case "customer-detail": {
            const o = report.opportunities[index];
            if (o)
                entityDetail("customers", o.customer);
            break;
        }
        case "review": {
            const o = report.opportunities[index];
            if (!o)
                break;
            const key = keyOf(o);
            if (reviewed.has(key))
                reviewed.delete(key);
            else
                reviewed.add(key);
            modal.close();
            render();
            toast(reviewed.has(key) ? "Oportunidade marcada como analisada." : "Oportunidade marcada como pendente.");
            break;
        }
        case "sample":
            download("modelo-vendas.csv", "\uFEFF" + sampleCsv, "text/csv;charset=utf-8");
            break;
        case "reset":
            sales = demoSales();
            report = makeReport(sales, Number(periodInput.value));
            source = "Demonstração local";
            reviewed.clear();
            modal.close();
            navigate("overview");
            toast("Demonstração restaurada.");
            break;
        case "export-opps":
            exportOpportunities();
            break;
    }
});
periodInput.addEventListener("change", () => {
    report = makeReport(sales, Number(periodInput.value));
    reviewed.clear();
    render();
});
get("import-open").addEventListener("click", importModal);
get("help-open").addEventListener("click", helpModal);
render();
