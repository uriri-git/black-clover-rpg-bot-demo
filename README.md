# 🔮 Black Clover RPG Bot

Primeira versão do bot com conexão WhatsApp, banco SQLite e módulo Caça ao Tesouro.

## Requisitos
- Node.js 20 ou superior
- Um número WhatsApp dedicado/recomendado para o bot
- Acesso ao terminal para ler o QR Code na primeira conexão

## Instalação
1. Instale o Node.js 20+.
2. Extraia o projeto.
3. Abra o terminal nesta pasta e execute:
   ```bash
   npm install
   ```
4. Copie `.env.example` para `.env` e configure `ADMIN_NUMBERS`.
5. Execute `npm start` e leia o QR Code pelo WhatsApp em **Aparelhos conectados**.

## Configuração do grupo
Na primeira execução, o terminal lista os grupos. Copie o ID do grupo desejado para `ALLOWED_GROUP_ID` no `.env` e reinicie o bot.

## Comandos administrativos
- `!caca criar | Tema | Palavra | Dica inicial | Pergunta bônus | Resposta bônus`
- `!caca dica | Texto da dica`
- `!caca premio | yuls=100 | dracmas=50 | exp=10 | carta=Nome da carta`
- `!caca encerrar`
- `!caca status`

Exemplo:
`!caca criar | Reino dos Trevos | Grimório | É um objeto usado por magos | Qual é o nome do livro mágico dos Cavaleiros Mágicos? | Grimório`

## Comandos dos jogadores
- `!caca`
- `!caca Palavra`
- `!saldo`
- `!ranking`

A palavra-chave precisa começar com letra maiúscula e corresponder exatamente à resposta cadastrada. O bot aplica intervalo individual de 30 minutos. O primeiro acerto recebe 50 Yuls e pode responder ao enigma bônus.

## Importante sobre WhatsApp
Este projeto usa Baileys, uma biblioteca comunitária não oficial que se conecta pelo WhatsApp Web. Não é uma API oficial da Meta; mudanças no WhatsApp podem interromper a conexão e o uso pode gerar restrições na conta. Não há garantia de disponibilidade. Considere usar um número separado e não compartilhe o QR Code ou a pasta `auth/`.

A API oficial do WhatsApp Business tem limitações próprias para grupos existentes. Esta implementação é um protótipo técnico para testar no grupo, não uma garantia de compatibilidade permanente.

## Próximas melhorias
- Painel administrativo
- Configuração dos prêmios de fim de semana
- Compensação dos organizadores e controle de faltas
- Migração para PostgreSQL quando o projeto for hospedado
- Testes automatizados e proteção contra mensagens duplicadas
