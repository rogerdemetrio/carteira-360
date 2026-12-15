# Carteira 360

Dashboard de faturamento e inteligência comercial para explorar vendas e apoiar a gestão de carteira. A aplicação usa dados fictícios na abertura e permite importar um CSV próprio no navegador.

## Recursos

- Indicadores de faturamento bruto, unidades vendidas, clientes atendidos e potencial de venda
- Evolução mensal e participação dos produtos no faturamento
- Carteira com busca, última compra e faixas de recência
- Detalhes de clientes e produtos, com receita, unidades e pedidos
- Sugestões de venda cruzada com evidências de associação e valor de referência
- Marcação de sugestões como analisadas durante a sessão e exportação em CSV
- Ajuda integrada com instruções, fórmulas e limites

## Executar localmente

Instale Node.js e execute na pasta do projeto

    npm ci
    npm run build

Para servir a versão compilada com Python

    python -m http.server 8000 --directory docs

Abra http://localhost:8000 no navegador.

## Importar vendas

Use o botão Importar CSV e, se necessário, baixe o modelo. O arquivo deve estar em UTF-8 e conter as colunas

    pedido;data;cliente;produto;quantidade;valor_unitario

Cada linha representa um produto de um pedido. O identificador do pedido deve ser único por cliente e data. Use datas no formato AAAA-MM-DD, quantidades inteiras positivas e preços sem separador de milhar, com ponto ou vírgula decimal. Vírgula, ponto e vírgula e tabulação são aceitos como delimitadores.

O limite é 5 MB, 20.000 linhas, 1.000 clientes e 100 produtos. O processamento ocorre na memória do navegador. Recarregar a página restaura os dados fictícios.

## Cálculos

O faturamento bruto soma quantidade multiplicada pelo valor unitário. Clientes atendidos são clientes distintos com vendas no período. Pedidos são identificadores distintos. A comparação usa o período anterior de mesma duração quando o histórico disponível cobre seu início.

A recência mede os dias entre a última compra do cliente e a data mais recente do arquivo. As faixas são até 30 dias, de 31 a 60 e acima de 60 dias. A classificação considera os clientes com compras no período selecionado.

Para sugerir venda cruzada, o sistema procura produtos ainda não comprados pelo cliente no período. A afinidade é a proporção de compradores do produto base que também compraram o produto sugerido. São exigidos pelo menos dois clientes em comum. A escolha considera afinidade, tamanho da amostra e frequência de pedidos do produto base pelo cliente. O valor de referência multiplica as medianas de quantidade e preço das linhas do produto. O potencial soma uma sugestão por cliente pendente.

As sugestões servem para orientar análise comercial. O modelo não considera custos, descontos separados, impostos, devoluções ou disponibilidade de estoque. Os valores não garantem vendas futuras.

## Estrutura

- src/domain.ts contém os tipos, a leitura do CSV, as agregações e as associações
- src/main.ts controla a interface, os filtros, os gráficos e as janelas de detalhes
- docs/ contém a versão estática para publicação
- docs/assets/ recebe o JavaScript compilado pelo TypeScript

## Publicação no GitHub Pages

Após alterar src/, execute npm run build e inclua os arquivos gerados em docs/assets/ no commit. Configure Pages para publicar a branch main na pasta /docs.

## Tecnologias

TypeScript com modo estrito, HTML, CSS e SVG. A interface funciona sem bibliotecas externas em tempo de execução.

