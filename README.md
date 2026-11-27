# Acerto

Sistema web para controle de fiados em pequenos comércios, como padarias, lanchonetes e mercadinhos. Permite cadastrar clientes, registrar compras fiadas, acompanhar vencimentos, receber pagamentos e gerar relatórios.

## Funcionalidades

- **Cadastro de conta e login:** só entra quem tem conta cadastrada, com senha protegida.
- **Cadastrar Cliente:** nome, WhatsApp, CPF, idade e endereço. Ao digitar o CEP, o endereço é preenchido automaticamente pela API ViaCEP.
- **Registrar Fiado:** compra fiada de um cliente já cadastrado, com descrição, valor, data e vencimento.
- **Valores a Receber:** lista de quem está devendo, do maior valor para o menor.
- **Próximos Vencimentos:** fiados que vencem primeiro.
- **Histórico de Compras e Pagamentos:** compras e pagamentos em uma só lista, com filtro e busca.
- **Pagamentos:** cada pagamento abate primeiro as compras mais antigas.
- **Cobrança pelo WhatsApp:** mensagem pronta para o cliente.
- **Extrato de Clientes:** compras, pagamentos e saldo em um período, com exportação em PDF e Excel e envio pelo WhatsApp.
- **Fechamento Mensal:** resumo do mês com exportação em PDF e Excel.
- **Visão Geral (dashboard):** total em caixa, total a receber, fiados em aberto, próximos vencimentos e últimos registros.
- **Meu Perfil:** edição de nome, usuário e e-mail, e escolha do tema claro ou escuro.
- **Acessibilidade:** aumentar ou diminuir o texto e usar tema escuro.
- **Planos:** página de assinatura com PIX, cartão e boleto (interface pronta).

## Como executar

Não precisa instalar nada. Baixe ou clone o repositório e abra o arquivo `index.html` em um navegador.

## Estrutura

```
index.html   → página principal (landing e sistema)
ativos/      → imagens e logos
CSS/         → estilos
js/          → scripts do sistema
favicon.ico  → ícone do site
```

## Onde os dados ficam

Os dados são salvos no próprio navegador (localStorage), separados por conta. Eles continuam salvos ao atualizar a página ou fechar o navegador, mas não são sincronizados entre aparelhos.

## Limitações

- Não há servidor nem banco de dados. Toda a lógica roda no navegador.
- O checkout de planos mostra a interface, mas ainda não cobra pagamentos reais.
- A recuperação de senha ainda não está disponível.

## Tecnologias

- HTML, CSS e JavaScript puros
- Web Crypto API (PBKDF2) para proteger senhas
- Ícones Lucide
- API ViaCEP para busca de endereço

## Autores

Grupo 7: Vinicius, Emanuel, Thyago 
