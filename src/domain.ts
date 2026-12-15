export interface Sale {
  order: string;
  date: string;
  customer: string;
  product: string;
  quantity: number;
  unitCents: number;
}

export interface EntityMetric {
  name: string;
  revenue: number;
  units: number;
  orders: number;
  lastDate: string;
}

export interface Opportunity {
  customer: string;
  product: string;
  basis: string;
  confidence: number;
  support: number;
  basisBuyers: number;
  basisOrders: number;
  suggestedUnits: number;
  referenceCents: number;
}

export interface MonthMetric { month: string; revenue: number; }

export interface Report {
  rows: Sale[];
  revenue: number;
  units: number;
  orders: number;
  customers: EntityMetric[];
  products: EntityMetric[];
  months: MonthMetric[];
  opportunities: Opportunity[];
  potential: number;
  previousRevenue: number | null;
  previousUnits: number | null;
  previousCustomers: number | null;
  start: string;
  end: string;
  asOf: string;
}

export const money = (cents: number): string =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
export const number = (value: number): string => new Intl.NumberFormat("pt-BR").format(value);
export const revenueOf = (sale: Sale): number => sale.quantity * sale.unitCents;

function monthIndex(month: string): number {
  const [year, m] = month.split("-").map(Number);
  return (year ?? 0) * 12 + (m ?? 1) - 1;
}
function monthAt(index: number): string {
  const year = Math.floor(index / 12);
  const month = index - year * 12 + 1;
  return year + "-" + String(month).padStart(2, "0");
}
export function monthLabel(month: string, long = false): string {
  return new Intl.DateTimeFormat("pt-BR", {
    month: long ? "long" : "short", year: long ? "numeric" : "2-digit", timeZone: "UTC"
  }).format(new Date(month + "-01T00:00:00Z")).replace(".", "");
}
export function dateLabel(date: string): string {
  return date.split("-").reverse().join("/");
}

export function demoSales(): Sale[] {
  const customers = [
    "Aurora Industrial", "Vale Verde Logística", "Horizonte Energia", "Nortevia Transportes",
    "Atlas Montagens", "Cobalto Serviços", "Pontal Alimentos", "Vértice Embalagens",
    "Lume Infraestrutura", "Serra Azul Têxtil", "Orbe Distribuição", "Prisma Equipamentos"
  ];
  const products = [
    ["Sensor Industrial", 28500], ["Gateway IoT", 149900], ["Licença Monitoramento", 49000],
    ["Kit de Instalação", 37500], ["Plano de Suporte", 69000], ["Treinamento Técnico", 89000],
    ["Armazenamento Cloud", 32000], ["Integração de Dados", 129000]
  ] as const;
  const baskets = [
    [0, 1, 2], [0, 1, 3, 4], [0, 1, 2, 4], [0, 1, 3],
    [0, 2, 4, 6], [2, 4, 5, 6], [2, 4, 6], [2, 5, 6],
    [0, 1, 3, 7], [0, 1, 7], [2, 4, 5, 7], [0, 2, 7]
  ];
  const rows: Sale[] = [];
  for (let month = 1; month <= 12; month++) {
    customers.forEach((customer, c) => {
      if ((c === 7 && month > 8) || (c === 10 && month > 10)) return;
      const date = "2026-" + String(month).padStart(2, "0") + "-" + String(2 + (c * 3 + month * 2) % 13).padStart(2, "0");
      const order = "PV-" + String(month).padStart(2, "0") + "-" + String(c + 1).padStart(2, "0");
      for (const productIndex of baskets[c] ?? []) {
        const product = products[productIndex]!;
        const growth = Math.floor((month - 1) / 3);
        const quantity = 1 + ((c * 7 + month * 3 + productIndex * 5) % (productIndex === 0 ? 9 : 4)) + growth;
        const unitCents = Math.round(product[1] * (1 + ((c + month) % 3) * 0.015));
        rows.push({ order, date, customer, product: product[0], quantity, unitCents });
      }
    });
  }
  return rows;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

function groupMetrics(rows: Sale[], key: "customer" | "product"): EntityMetric[] {
  const map = new Map<string, { revenue: number; units: number; orders: Set<string>; lastDate: string }>();
  for (const row of rows) {
    const name = row[key];
    const item = map.get(name) ?? { revenue: 0, units: 0, orders: new Set<string>(), lastDate: row.date };
    item.revenue += revenueOf(row);
    item.units += row.quantity;
    item.orders.add(row.order);
    if (row.date > item.lastDate) item.lastDate = row.date;
    map.set(name, item);
  }
  return [...map].map(([name, item]) => ({ name, revenue: item.revenue, units: item.units, orders: item.orders.size, lastDate: item.lastDate }))
    .sort((a, b) => b.revenue - a.revenue || a.name.localeCompare(b.name, "pt-BR"));
}

function findOpportunities(rows: Sale[]): Opportunity[] {
  const customerProducts = new Map<string, Set<string>>();
  const productBuyers = new Map<string, Set<string>>();
  const productRows = new Map<string, Sale[]>();
  const purchaseFrequency = new Map<string, Map<string, Set<string>>>();
  for (const row of rows) {
    if (!customerProducts.has(row.customer)) customerProducts.set(row.customer, new Set());
    if (!productBuyers.has(row.product)) productBuyers.set(row.product, new Set());
    if (!productRows.has(row.product)) productRows.set(row.product, []);
    customerProducts.get(row.customer)!.add(row.product);
    productBuyers.get(row.product)!.add(row.customer);
    productRows.get(row.product)!.push(row);
    const frequencies = purchaseFrequency.get(row.customer) ?? new Map<string, Set<string>>();
    const orders = frequencies.get(row.product) ?? new Set<string>();
    orders.add(row.order);
    frequencies.set(row.product, orders);
    purchaseFrequency.set(row.customer, frequencies);
  }
  const pairs = new Map<string, Map<string, number>>();
  const references = new Map<string, { units: number; cents: number }>();
  for (const [product, lines] of productRows) {
    references.set(product, {
      units: Math.max(1, Math.round(median(lines.map(line => line.quantity)))),
      cents: Math.round(median(lines.map(line => line.unitCents)))
    });
  }
  for (const owned of customerProducts.values()) {
    for (const basis of owned) {
      const counts = pairs.get(basis) ?? new Map<string, number>();
      for (const target of owned) {
        if (target !== basis) counts.set(target, (counts.get(target) ?? 0) + 1);
      }
      pairs.set(basis, counts);
    }
  }
  const results: Opportunity[] = [];
  for (const [customer, owned] of customerProducts) {
    let best: Opportunity | null = null;
    let bestRank = 0;
    const frequencies = purchaseFrequency.get(customer)!;
    const maxFrequency = Math.max(...[...frequencies.values()].map(orders => orders.size));
    for (const target of productBuyers.keys()) {
      if (owned.has(target)) continue;
      for (const basis of owned) {
        const basisSet = productBuyers.get(basis)!;
        const support = pairs.get(basis)?.get(target) ?? 0;
        if (support < 2) continue;
        const confidence = support / basisSet.size;
        const basisOrders = frequencies.get(basis)!.size;
        const rank = confidence * Math.min(1, support / 4) * (0.6 + 0.4 * basisOrders / maxFrequency);
        if (rank <= bestRank) continue;
        const reference = references.get(target)!;
        const suggestedUnits = reference.units;
        const price = reference.cents;
        best = {
          customer, product: target, basis, confidence, support, basisBuyers: basisSet.size, basisOrders,
          suggestedUnits, referenceCents: suggestedUnits * price
        };
        bestRank = rank;
      }
    }
    if (best) results.push(best);
  }
  return results.sort((a, b) => b.referenceCents * b.confidence - a.referenceCents * a.confidence);
}

export function makeReport(all: Sale[], period: number): Report {
  if (!all.length) throw new Error("Não há vendas para analisar.");
  const asOf = all.reduce((max, row) => row.date > max ? row.date : max, all[0]!.date);
  const last = asOf.slice(0, 7);
  const endIndex = monthIndex(last);
  const startIndex = endIndex - period + 1;
  const start = monthAt(startIndex);
  const rows = all.filter(row => row.date.slice(0, 7) >= start && row.date.slice(0, 7) <= last);
  const previousStart = monthAt(startIndex - period);
  const previous = all.filter(row => row.date.slice(0, 7) >= previousStart && row.date.slice(0, 7) < start);
  const first = all.reduce((min, row) => row.date < min ? row.date : min, all[0]!.date).slice(0, 7);
  const hasPrevious = first <= previousStart && previous.length > 0;
  const customers = groupMetrics(rows, "customer");
  const products = groupMetrics(rows, "product");
  const months: MonthMetric[] = Array.from({ length: period }, (_, index) => ({
    month: monthAt(startIndex + index), revenue: 0
  }));
  const monthMap = new Map(months.map(item => [item.month, item]));
  for (const row of rows) monthMap.get(row.date.slice(0, 7))!.revenue += revenueOf(row);
  const opportunities = findOpportunities(rows);
  return {
    rows, revenue: rows.reduce((sum, row) => sum + revenueOf(row), 0),
    units: rows.reduce((sum, row) => sum + row.quantity, 0),
    orders: new Set(rows.map(row => row.order)).size,
    customers, products, months, opportunities,
    potential: opportunities.reduce((sum, item) => sum + item.referenceCents, 0),
    previousRevenue: hasPrevious ? previous.reduce((sum, row) => sum + revenueOf(row), 0) : null,
    previousUnits: hasPrevious ? previous.reduce((sum, row) => sum + row.quantity, 0) : null,
    previousCustomers: hasPrevious ? new Set(previous.map(row => row.customer)).size : null,
    start, end: last, asOf
  };
}

function delimiterOf(text: string): string {
  const counts = new Map([[",", 0], [";", 0], ["\t", 0]]);
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (char === '"') {
      if (quoted && text[i + 1] === '"') i++;
      else quoted = !quoted;
    } else if (!quoted && (char === "\r" || char === "\n")) break;
    else if (!quoted && counts.has(char)) counts.set(char, counts.get(char)! + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]![0];
}

function csvRows(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const delimiter = delimiterOf(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let closed = false;
  function endField(): void { row.push(field.trim()); field = ""; closed = false; }
  function endRow(): void {
    endField();
    if (row.some(Boolean)) rows.push(row);
    row = [];
    if (rows.length > 20001) throw new Error("O CSV excede 20.000 linhas.");
  }
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else { quoted = false; closed = true; }
      } else field += ch;
    } else if (ch === delimiter) endField();
    else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      endRow();
    } else if (closed) {
      if (ch !== " " && ch !== "\t") throw new Error("Conteúdo inválido depois de um campo entre aspas.");
    } else if (ch === '"') {
      if (field) throw new Error("Aspas inesperadas em um campo.");
      quoted = true;
    } else field += ch;
  }
  if (quoted) throw new Error("Há aspas sem fechamento no CSV.");
  if (field || row.length || closed) endRow();
  return rows;
}

export function parseSales(text: string): Sale[] {
  const records = csvRows(text);
  if (records.length < 2) throw new Error("Inclua cabeçalho e pelo menos uma venda.");
  const headers = records[0]!.map(item => item.toLowerCase().trim());
  const required = ["pedido", "data", "cliente", "produto", "quantidade", "valor_unitario"];
  if (new Set(headers).size !== headers.length || required.some(key => !headers.includes(key))) {
    throw new Error("Cabeçalhos obrigatórios ausentes ou repetidos. Consulte o modelo CSV.");
  }
  const indices = required.map(key => headers.indexOf(key));
  const orders = new Map<string, string>();
  const customers = new Set<string>();
  const products = new Set<string>();
  let total = 0;
  return records.slice(1).map((record, index) => {
    const line = index + 2;
    const values = indices.map(i => record[i] ?? "");
    const [order, date, customer, product, qtyText, priceText] = values as [string, string, string, string, string, string];
    const parsedDate = new Date(date + "T00:00:00Z");
    if (record.length !== headers.length || !order || !customer || !product
      || order.length > 120 || customer.length > 120 || product.length > 120
      || Number(date.slice(0, 4)) < 1900 || Number(date.slice(0, 4)) > 2100
      || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsedDate.getTime())
      || parsedDate.toISOString().slice(0, 10) !== date
      || !/^\d+$/.test(qtyText) || !/^\d+(?:[.,]\d{1,2})?$/.test(priceText)) {
      throw new Error("Dados inválidos na linha " + line + ". Confira data, quantidade e preço.");
    }
    const quantity = Number(qtyText);
    const unitCents = Math.round(Number(priceText.replace(",", ".")) * 100);
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100000
      || !Number.isSafeInteger(unitCents) || unitCents < 1 || unitCents > 100000000) {
      throw new Error("Quantidade ou preço fora do limite na linha " + line + ".");
    }
    const signature = customer + "\u0000" + date;
    if (orders.has(order) && orders.get(order) !== signature) {
      throw new Error("O pedido " + order + " aparece com clientes ou datas diferentes.");
    }
    orders.set(order, signature);
    customers.add(customer);
    products.add(product);
    if (customers.size > 1000 || products.size > 100) {
      throw new Error("O CSV aceita até 1.000 clientes e 100 produtos distintos.");
    }
    total += quantity * unitCents;
    if (!Number.isSafeInteger(total)) throw new Error("O valor total excede o limite numérico.");
    return { order, date, customer, product, quantity, unitCents };
  });
}

export const sampleCsv = "pedido;data;cliente;produto;quantidade;valor_unitario\n"
  + "PV-001;2026-11-04;Aurora Industrial;Sensor Industrial;4;285,00\n"
  + "PV-001;2026-11-04;Aurora Industrial;Gateway IoT;2;1499,00\n"
  + "PV-002;2026-11-06;Vale Verde Logística;Sensor Industrial;6;285,00\n"
  + "PV-002;2026-11-06;Vale Verde Logística;Gateway IoT;1;1499,00\n"
  + "PV-003;2026-11-08;Horizonte Energia;Sensor Industrial;3;285,00\n"
  + "PV-004;2026-11-10;Nortevia Transportes;Gateway IoT;2;1499,00\n";

