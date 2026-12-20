export const banner = (title) =>
`*➖ ᯓ 🔮❝ BLACK CLOVER RPG ❞🔮 ᯓ ➖*

*👒•🪎'- ${title} -'🪎•👒*`;

export const huntIntro = (event) =>
`${banner("CAÇA AO TESOURO")}

*➖ ᯓ Tema do Dia:*
_${event.theme}_

*➖ ᯓ Como participar:*
_Digite_ *!caca SuaPalavra* _para tentar descobrir a Palavra-Chave._

*➖ ᯓ Recompensa:*
_🏆 Primeiro jogador a acertar:_
*+50 🪙 Yuls*

_Quem vencer também desbloqueará um enigma bônus!_

*➖ ᯓ Horário:*
_14:00 às 21:00._

*➖ ᯓ Boa sorte, Conquistadores!_`;

export const winnerMessage = (name) =>
`${banner("TESOURO DESCOBERTO")}

*🏆❖ Temos um vencedor! ❖🏆*

_Parabéns, @${name}! Você encontrou a Palavra-Chave primeiro._

*🎁 Recompensa recebida: +50 🪙 Yuls*

*🔮• Enigma Bônus:*
_O tesouro ainda guarda um último desafio. Responda corretamente para conquistar a premiação extra!_`;

export const errorMessage = `${banner("ATENÇÃO")}
_Não foi possível realizar essa ação. Confira o comando e tente novamente._`;
