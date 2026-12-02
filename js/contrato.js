/* =========================================================
   Jardim Encantado - contrato de matrícula
   Modelo do contrato (o administrador pode trocar o modelo padrão no painel),
   preenchimento com os dados da ficha do aluno e impressão.
   Os campos entre {{ }} são trocados pelos dados da ficha.
   ========================================================= */
(function () {
  const JE = window.JE = window.JE || {};
  const MES = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];
  const NUM = ['zero', 'uma', 'duas', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze'];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const brl = (n) => 'R$ ' + (Number(n) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const dmy = (iso) => { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${d} / ${m} / ${y}`; };
  const extenso = (iso) => { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${d} de ${MES[Number(m) - 1]} de ${y}`; };
  const termoData = (iso) => { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${d} / ${MES[Number(m) - 1]} / ${y}`; };
  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

  /* Valores do contrato a partir da ficha */
  function finance(s) {
    const real = Number(s.feeReal) || 0;
    const pct = Number(s.discount) || 0;
    const parcels = Number(s.parcels) || 11;
    const disc = round2(real * (1 - pct / 100));
    return { real, pct, parcels, disc, annual: round2(real * 12) };
  }

  function regimeLabel(s) {
    if (s.regime === 'integral') return `Integral - ${s.hours || '__'} h`;
    return s.regime === 'tarde' ? 'Parcial Tarde' : 'Parcial Manhã';
  }

  function fields(s) {
    const f = finance(s);
    const p = (o) => o || {};
    const out = {
      escola_nome: 'Escola de Educação Infantil “JARDIM ENCANTADO” - EIRELE-ME',
      ano: s.year || '', aluno_nome: s.name, aluno_nasc: dmy(s.birth), aluno_rg: s.rg || '-x-', aluno_cpf: s.cpf || '-x-',
      sexo_m: s.sex === 'M' ? 'X' : '&nbsp;', sexo_f: s.sex === 'F' ? 'X' : '&nbsp;',
      serie: s.serie || '', aluno_endereco: s.address || '', aluno_bairro: s.district || '',
      reg_manha: s.regime === 'manha' || !s.regime ? 'X' : '&nbsp;', reg_tarde: s.regime === 'tarde' ? 'X' : '&nbsp;',
      reg_integral: s.regime === 'integral' ? 'X' : '__', integral_horas: s.regime === 'integral' ? (s.hours || '__') : '__',
      horario: s.schedule || '', vencimento: s.dueDay || 10,
      carga_horaria: s.loadLabel || regimeLabel(s),
      anuidade: brl(f.annual), mensal_real: brl(f.real), desconto: f.pct ? String(f.pct).replace('.', ',') : '0',
      n_parcelas: f.parcels, n_parcelas_extenso: NUM[f.parcels] || String(f.parcels), parcela_desconto: brl(f.disc),
      primeiro_mes: MES[12 - f.parcels] ? MES[12 - f.parcels].toLowerCase() : 'fevereiro',
      data_contrato: termoData(s.contractDate), data_extenso: extenso(s.contractDate),
      dois_lote: '10/07/' + (s.year || '')
    };
    [['c1', s.c1], ['c2', s.c2], ['c3', s.c3]].forEach(([k, o]) => {
      o = p(o);
      out[k + '_nome'] = o.name || ''; out[k + '_parentesco'] = o.kin || ''; out[k + '_rg'] = o.rg || ''; out[k + '_cpf'] = o.cpf || '';
      out[k + '_nasc'] = dmy(o.birth); out[k + '_civil'] = o.civil || ''; out[k + '_endereco'] = o.address || ''; out[k + '_bairro'] = o.district || '';
      out[k + '_cep'] = o.cep || ''; out[k + '_cel'] = o.phone || ''; out[k + '_prof'] = o.job || ''; out[k + '_email'] = o.email || '';
    });
    return out;
  }

  function fill(html, s) {
    const f = fields(s);
    return html.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/g, (m, k) => {
      if (!(k in f)) return m;
      const v = f[k];
      // valores com &nbsp; já vêm prontos; o resto é texto da ficha
      return /^&nbsp;$/.test(String(v)) ? v : esc(v);
    });
  }

  const head = (logo) => `<div class="ct-head"><img src="${logo}" alt="Jardim Encantado"><div>Rua Ezeriel Mônico de Matos, nº 49 - Guamá<br>jardimencantadobelem@hotmail.com<br>CNPJ / MF 28.162.104/0001-11<br>(91) 99257-9446</div></div>`;
  const pessoa = (k, titulo) => `
<table class="ct-box"><tr><td colspan="3"><small>${titulo}</small><b>{{${k}_nome}}</b></td><td><small>Grau de Parentesco:</small><b>{{${k}_parentesco}}</b></td></tr>
<tr><td><small>RG:</small><b>{{${k}_rg}}</b></td><td><small>CPF:</small><b>{{${k}_cpf}}</b></td><td><small>Nascimento:</small><b>{{${k}_nasc}}</b></td><td><small>Estado Civil:</small><b>{{${k}_civil}}</b></td></tr>
<tr><td colspan="3"><small>Endereço:</small><b>{{${k}_endereco}}</b></td><td><small>Bairro:</small><b>{{${k}_bairro}}</b></td></tr>
<tr><td><small>CEP:</small><b>{{${k}_cep}}</b></td><td colspan="2"><small>Celular(es):</small><b>{{${k}_cel}}</b></td><td><small>Profissão:</small><b>{{${k}_prof}}</b></td></tr>
<tr><td colspan="4"><small>E-mail:</small><b class="lc">{{${k}_email}}</b></td></tr></table>`;
  const assinaturas = `
<div class="ct-sign"><span></span>Assinatura do 1º Contratante ({{c1_parentesco}})</div>
<div class="ct-sign"><span></span>Assinatura do 2º Contratante ({{c2_parentesco}})</div>
<div class="ct-sign"><span></span>Assinatura do 3º Contratante (Responsável Financeiro)</div>
<div class="ct-sign"><span></span>ESCOLA DE EDUCAÇÃO INFANTIL “JARDIM ENCANTADO” - EIRELE-ME<br>CNPJ Nº: 28.162.104/0001-11</div>
<p><b>TESTEMUNHAS:</b></p>
<p class="ct-wit">1. ________________________________________________ CPF: ____.____.____-____</p>
<p class="ct-wit">2. ________________________________________________ CPF: ____.____.____-____</p>`;

  function defaultTemplate() {
    const logo = new URL('img/logo.png', document.baseURI).href;
    return `${head(logo)}
<h1>CONTRATO DE PRESTAÇÃO DE SERVIÇOS EDUCACIONAIS - MATRÍCULA {{ano}}<br>EDUCAÇÃO INFANTIL (CRECHE E PRÉ-ESCOLA)</h1>
<p>Por meio do presente instrumento particular:</p>
<table class="ct-box"><tr><td colspan="3"><small>ALUNO(A) BENEFICIÁRIO(A):</small><b>{{aluno_nome}}</b></td><td><small>Nascimento:</small><b>{{aluno_nasc}}</b></td></tr>
<tr><td><small>RG:</small><b>{{aluno_rg}}</b></td><td><small>CPF:</small><b>{{aluno_cpf}}</b></td><td><small>Sexo:</small>( {{sexo_m}} ) Masculino ( {{sexo_f}} ) Feminino</td><td><small>Série:</small><b>{{serie}}</b></td></tr>
<tr><td colspan="3"><small>Endereço:</small><b>{{aluno_endereco}}</b></td><td><small>Bairro:</small><b>{{aluno_bairro}}</b></td></tr>
<tr><td colspan="3"><small>Regime:</small>( {{reg_manha}} ) Parcial Manhã &nbsp; ( {{reg_tarde}} ) Parcial Tarde &nbsp; ({{reg_integral}}) Integral - {{integral_horas}} horas. &nbsp; <b class="lc">Horário: {{horario}}</b></td><td><small>Vencimento:</small><b>{{vencimento}}</b> de cada mês</td></tr></table>
${pessoa('c1', '1º CONTRATANTE:')}
${pessoa('c2', '2º CONTRATANTE:')}
${pessoa('c3', '3º CONTRATANTE (RESPONSÁVEL FINANCEIRO):')}
<table class="ct-box"><tr><td><small>CONTRATADA:</small><b>{{escola_nome}}</b>, pessoa jurídica de direito privado, com sede em Belém do Pará, situada à Rua Ezeriel Mônico de Matos, nº 49, Bairro do Guamá, inscrita no CNPJ/MF 28.162.104/0001-11, aqui representada por seu(sua) Diretor(a) abaixo assinado.</td></tr></table>

<div class="ct-page"></div>
<h2>1. DO OBJETO:</h2>
<p><b>CLÁUSULA 1ª</b> – As partes acima qualificadas, doravante designadas CONTRATANTE e CONTRATADA, têm por objeto a Prestação de Serviços Educacionais - Educação Infantil (Creche e Pré-escola), exclusivamente para o ano letivo de {{ano}}, correspondente a(o) aluno(a) beneficiário(a) devidamente qualificado(a) no presente contrato, conforme as regras e condições abaixo descritas, cujo cumprimento se obrigam mutuamente.</p>
<p><b>Parágrafo Único</b> – Por meio de assinatura ao final desse documento, os(as) CONTRATANTES, supraidentificados e qualificados em página anterior, ADEREM às cláusulas e condições do presente contrato, aceitando TODOS os seus termos.</p>
<p><b>CLÁUSULA 2ª</b> – O presente contrato é celebrado em conformidade com os Artigos 1°, Inciso IV; 5°, Inciso II; 173, Inciso IV; 206, Incisos II e III e; 209 da Constituição Federal Brasileira; Artigos 389, 476 e 597 do Código Civil Brasileiro; com a Lei n° 8.069/90 (Estatuto da Criança e do Adolescente); com a Lei n° 8.078/90 (Código de Defesa do Consumidor); com a Lei n° 9.394/96 (Lei de Diretrizes e Bases da Educação); com a Lei n° 9.870/99 (Anuidades escolares); com a MP n° 2173-24, publicada em 24/08/2001; com a Lei n° 8.880/94 e; com o Regimento Interno da Escola e suas normas complementares.</p>
<h2>2. DA MATRÍCULA E REMATRÍCULA:</h2>
<p><b>CLÁUSULA 3ª</b> – Fica certo e ajustado entre as partes que, após a assinatura do presente contrato, ficará reservada a vaga do(a) aluno(a) beneficiário(a), impedindo que a CONTRATADA a disponibilize a outro(a) aluno(a).</p>
<p>§ 1° – A matrícula é considerada concluída quando as partes firmarem o presente contrato e o(a) CONTRATANTE quitar, pelo valor mensal real/integral, a primeira parcela da anuidade (Ver Cláusula 12), assim como entregar a documentação exigida pela Escola.</p>
<p>§ 2° – Os alunos da própria escola que não efetivarem a conclusão de sua matrícula dentro do prazo estabelecido pela Escola, perderão a preferência pelas vagas, só podendo ser matriculados se houver vagas disponíveis.</p>
<p>§ 3° – A CONTRATADA não estará obrigada a renovar a matrícula do(a) aluno(a), para o período letivo posterior, caso o(a) CONTRATANTE não tenha cumprido rigorosamente todas as cláusulas do presente contrato, bem como, estiver inadimplente.</p>
<p>§ 4° – Fica desde já acordado que, em caso de desistência expressa da matrícula, ANTES do início das aulas do período letivo de que trata o presente contrato, o(a) CONTRATANTE terá direito à devolução de 70% (setenta por cento) do valor pago referente à primeira parcela e a CONTRATADA reterá 30% (trinta por cento), para cobertura de despesas administrativas em razão dos gastos para com o processo de matrícula e admissão do(a) aluno(a).</p>
<p><b>CLÁUSULA 4ª</b> – Poderá existir, a critério da CONTRATADA, extinção de turmas, agrupamento de classes, alterações de horários e de calendário escolar, bem como, outras medidas que sejam necessárias por razões de ordem administrativas e/ou pedagógicas.</p>
<p>§ 1° – Reserva-se à CONTRATADA, até 15 (quinze) dias antes do início do período letivo, o direito de cancelar qualquer turma cujo número de alunos seja inferior a 10 (dez), proporcionando ao aluno, neste caso, o direito de ocupar uma vaga em outra turma da mesma natureza, no mesmo, ou em outro turno, desde que exista.</p>
<p>§ 2° – A CONTRATADA comunicará sobre o cancelamento de turma, conforme o parágrafo anterior, via correio, e-mail, notificação pessoal ou qualquer outro meio de comunicação que dê ciência sobre o cancelamento.</p>
<p>§ 3° – Em caso de cancelamento do funcionamento de turma pelos motivos previstos nesta cláusula, serão devolvidos pela CONTRATADA todos os valores pagos a título de reserva de vaga ou matrícula.</p>
<h2>3. DA OFERTA DE SERVIÇOS:</h2>
<p><b>CLÁUSULA 5ª</b> – Os serviços ora contratados são apenas os curriculares, obrigatoriamente prestados a toda uma classe ou turma de alunos, portanto, coletivamente e em caráter geral. Assim sendo, NÃO estão incluídos no valor do curso, quaisquer serviços especiais tais como: reforço, atendimento especializado, monitoria, transporte escolar e/ou similares, e ainda, segunda ou segundas vias de documentos escolares.</p>
<p>§ 1º - É de exclusiva competência e responsabilidade da CONTRATADA a orientação técnica e pedagógica decorrente da prestação de serviços educacionais.</p>
<p>§ 2° - Os serviços extraordinários efetivamente prestados ao aluno poderão ser cobrados à parte, segundo tabela de preços exposta na recepção da Escola, dos quais cita-se exemplificativamente: carteira de estudante, uniforme, livros, material didático, lanche, serviços opcionais ou de uso facultativo individual ou por grupo de alunos, etc.</p>
<p>§ 3° - Se, no curso do período contratual, a CONTRATADA disponibilizar quaisquer serviços que não estejam inseridos em sua grade, estes poderão ser contratados, em separado, mediante solicitação à Administração e instrumento próprio, sendo cobrados à parte, na medida e na proporção em que sejam prestados. Estão sujeitos a valores próprios, não incluídos na anuidade, por se considerarem opcionais ou de uso facultativo, serviços especiais como: inglês, capoeira, balé, passeios, festas extraclasse, lanche coletivo ou individual, livros, agendas, uniformes, entre outros, à critério da CONTRATADA.</p>
<p><b>CLÁUSULA 6ª</b> – No decorrer do ano letivo de que trata o presente Contrato, o(a) CONTRATANTE poderá solicitar à CONTRATADA o REENQUADRAMENTO DO ALUNO EM NOVA CARGA HORÁRIA/DIÁRIA, sendo certo que a alteração só será efetivada a partir de assinatura do(a) Responsável Financeiro em Aditivo Formal de Contrato e, no mês seguinte ao da solicitação.</p>
<p><b>CLÁUSULA 7ª</b> – As crianças de horário parcial ou integral poderão, eventualmente, em caso de necessidade dos pais, permanecer na escola, além do horário previamente contratado.</p>
<p>§ 1° – O tempo excedente ao contratado, para a ENTRADA ou para SAÍDA será devidamente registrado e cobrado na mensalidade do mês subsequente.</p>
<p>§ 2° – Não haverá compensação de horário em NENHUMA HIPÓTESE, ou seja, a criança que chegar mais tarde ou sair mais cedo não terá o direito de permanecer, posteriormente, além do horário contratado sem pagar hora extra.</p>
<p><b>CLÁUSULA 8ª</b> – Obriga-se o(a) CONTRATANTE a fazer com que o(a) aluno(a) cumpra o calendário escolar e horários estabelecidos pela CONTRATADA, assumindo total responsabilidade, inclusive financeiras, pelos problemas advindos da não observância destes.</p>
<p><b>Parágrafo Único</b> – Os atrasos na hora da saída do(a) aluno(a) serão somados e acrescidos, por hora, ao valor da mensalidade do mês posterior à ocorrência do fato, conforme tabela afixada na recepção da CONTRATADA.</p>
<h2>4. DA CONTRAPRESTAÇÃO E FORMAS DE PAGAMENTO:</h2>
<p><b>CLÁUSULA 9ª</b> – A CONTRATADA se obriga a ministrar ensino infantil por meio de aulas e demais atividades escolares, devendo o plano de estudos, programas, currículos e calendário estarem em conformidade com o disposto na legislação em vigor e de acordo com o seu Plano Escolar, no período de janeiro a dezembro de cada ano, sendo que, ao firmar o presente, o(a) CONTRATANTE submete-se ao Regimento Escolar e às demais obrigações constantes na legislação aplicável à área de ensino em questão e, ainda, às emanadas de outras fontes legais, desde que regulem, supletivamente a matéria, obrigando-se ainda, a efetuar o pagamento das parcelas na forma estipulada.</p>
<p><b>Parágrafo Único</b> – O(A) CONTRATANTE declara que o Regimento Escolar e a Proposta Pedagógica da CONTRATADA são de seu prévio conhecimento por estarem afixadas em local de fácil acesso e visualização para conhecimento de todos os interessados.</p>
<p><b>CLÁUSULA 10</b> – É de inteira e exclusiva responsabilidade da CONTRATADA a orientação técnica sobre a prestação dos serviços de ensino, no que se refere à indicação de professores, escolha do material didático, fixação de carga horária, marcação do calendário escolar, orientação didático pedagógica, além de outras providências que as atividades docentes exijam.</p>
<p><b>CLÁUSULA 11</b> – Pela contraprestação aos serviços educacionais a serem prestados, o(a) CONTRATANTE pagará à CONTRATADA, por aluno(a) que matricular, o valor referente às mensalidades da anuidade mencionada nas Cláusulas 12 e 13 e seus parágrafos, conforme prazo e forma ali estabelecidos.</p>
<p>§ 1° – Os pagamentos das parcelas deverão ser efetuados até a data do vencimento prevista no boleto bancário emitida pela CONTRATADA.</p>
<p>§ 2°- O pagamento efetuado após a data de vencimento acordada em cláusulas 12 e 13, será acrescido de multa no percentual de 2% (dois por cento) sobre o valor da prestação em atraso, mais correção monetária e juros moratórios de 1% (um por cento) ao mês.</p>
<p>§ 3°- A falta de pagamento das mensalidades no prazo estipulado acarretará a perda automática do desconto de pontualidade, retornando assim ao valor original do contrato.</p>
<p>§ 4°– Dentro do prazo legal o(a) CONTRATANTE poderá:<br>a) negativar o devedor em cadastro ou serviços legalmente constituídos e destinados a proteção de crédito;<br>b) promover protesto da dívida, mediante duplicata de serviços, letra de câmbio ou outro título que for legalmente admitido;<br>c) promover a cobrança através de advogados ou de empresas especializadas; acrescentando-se no total do débito a base de 20% (vinte por cento) a título de honorários;<br>d) promover a cobrança judicial através de ação monitória, de execução de contrato ou outra prevista na legislação brasileira.</p>
<p>§ 5º - O(A) CONTRATANTE será responsável pelo pagamento das despesas decorrentes da cobrança do débito.</p>
<p>§ 6º - As medidas previstas no caput desta cláusula poderão ser tomadas pela CONTRATADA, isolada, gradativa ou cumulativamente.</p>
<p>§ 7º - A mera tolerância da CONTRATADA quanto aos atrasos no pagamento não alterará ou modificará o presente contrato, nem ensejará constituição de direitos para o(a) CONTRATANTE.</p>
<p>§ 8º - O pagamento das obrigações financeiras do(a) CONTRATANTE comprovar-se-á mediante apresentação de comprovante de depósito em conta corrente específica (transferência bancária ou pix) devidamente recibado(a) pela CONTRATADA ou boleto bancário quitado.</p>
<p>§ 9° – Os valores da contraprestação pactuados satisfazem, exclusivamente, a prestação de serviços decorrentes da carga horária constante da proposta curricular da escola e de seu calendário escolar. Assim, os serviços que excederem o horário das aulas, definido no calendário e turno estabelecido pela CONTRATADA, serão cobrados conforme acordo entre as partes.</p>
<p>§ 10° – O(A) CONTRATANTE se responsabiliza, cada um, per si, individualmente, em conjunto e solidariamente, sem ordem de preferência ou sucessão, pelas obrigações decorrentes do presente instrumento.</p>
<p>§ 11° – Na hipótese do(a) aluno(a) beneficiário(a) obter financiamento das parcelas contratadas como, por exemplo, bolsas de estudo ou descontos, ficará obrigado a efetuar o pagamento dos valores que não tenham sido objeto de desconto ou bolsa, nas datas de seus respectivos vencimentos, até a cessão do gozo do benefício obtido.</p>
<p>§ 12° – O pagamento dos valores referentes às mensalidades deverá ser efetuado diretamente na CONTRATADA ou por meio de depósito em conta corrente específica, pix e boleto, mensalmente, conforme valor descrito em boleto emitido na data do pagamento e de acordo com o número de mensalidades idêntico ao estipulado no ato da matrícula.</p>
<p>§ 13° – Caso o(a) CONTRATANTE seja beneficiário(a) de alguma política de desconto da CONTRATADA e não efetue o pagamento da parcela no prazo e termos da política que o beneficia, perderá o desconto concedido.</p>
<p>§ 14° – A falta de fornecimento de quaisquer tipos de aviso de cobrança pela CONTRATADA não justifica a ausência de pagamento da parcela em seu vencimento, ficando acordado que constitui obrigação do CONTRATANTE procurar a CONTRATADA para efetuar pagamento, e que este procedimento deve ser realizado independentemente de aviso.</p>
<p>§ 15° – O pagamento das obrigações financeiras do(a) CONTRATANTE comprovar-se-á, quando necessário e solicitado, mediante apresentação do recibo que individualize a obrigação quitada.</p>
<p><b>CLÁUSULA 12</b> – A contraprestação pecuniária aos serviços educacionais a serem prestados pela CONTRATADA, presente nas cláusulas anteriores, constitui-se em anuidade a ser paga integralmente pelo (a) CONTRATANTE na seguinte forma:</p>
<p>§ 1° – Ano letivo de {{ano}}, no valor de: (ver TABELA 1), podendo ser dividido em ATÉ 12 (doze) parcelas mensais e sucessivas.</p>
<table class="ct-tab"><caption>TABELA 1 - ANO LETIVO {{ano}} (MENSALIDADES PARA PAGAMENTO ATÉ O DIA {{vencimento}} DE CADA MÊS)<br>ANUIDADE / MENSALIDADES CONFORME O TEMPO DE PERMANÊNCIA DA CRIANÇA</caption>
<tr><th>Carga Horária / Diária</th><th>Valor Anuidade (Real)</th><th>Valor Mensal Real (Matrícula)</th><th>Desconto Promocional</th><th>Valor com Desconto Promocional</th></tr>
<tr><td>{{carga_horaria}}</td><td>{{anuidade}}</td><td>{{mensal_real}}</td><td>- {{desconto}}%</td><td>+ {{n_parcelas}} Parcelas de {{parcela_desconto}}</td></tr></table>
<p>§ 2° – O valor da 1ª mensalidade deverá ser quitado, em sua integralidade, no ato da matrícula, como sinal e condição necessária para a concretização e celebração do presente contrato.</p>
<p>§ 3° – As demais {{n_parcelas}} ({{n_parcelas_extenso}}) parcelas (de {{primeiro_mes}} a dezembro de {{ano}}) terão vencimento no dia {{vencimento}} de cada mês, não sendo permitido ao CONTRATANTE o pagamento fora do prazo de vencimento estipulado pela CONTRATADA, a não ser em caso de novo prazo e valor estipulado pela Direção.</p>
<p>§ 4° – Caso o(a) CONTRATANTE opte pelo pagamento da anuidade em uma única parcela, o percentual de desconto promocional será de 50% sobre o valor real/integral total da anuidade.</p>
<p>§ 5° – Caso o(a) CONTRATANTE opte pelo pagamento da anuidade em duas parcelas, o percentual de desconto promocional será de 45% sobre o valor real/integral total da anuidade, sendo a primeira no ato da matrícula e a segunda até o dia {{dois_lote}}. Em caso de inadimplemento da 2ª parcela, serão cobradas as demais mensalidades com o valor estipulado em tabela colacionada à CLÁUSULA 12 deste contrato.</p>
<h2>5. DA INADIMPLÊNCIA:</h2>
<p><b>CLÁUSULA 13</b> – O pagamento de qualquer parcela realizado em desacordo com qualquer dos itens anteriores implicará a falta de liquidação da mesma, dando direito à cobrança pela CONTRATADA do débito total ou da diferença entre o valor mensal real/integral e o valor com desconto.</p>
<p><b>CLÁUSULA 14</b> – Quando o atraso for superior a 30 (trinta) dias, o(a) CONTRATANTE perderá o direito a qualquer desconto concedido no valor do mês vencido e não pago, permanecendo as demais parcelas futuras não vencidas com as mesmas prerrogativas concedidas.</p>
<p>§ 1° – Em caso de inadimplência de qualquer parcela, a CONTRATADA poderá executar este contrato, ficando estabelecido e acordado desde já entre as partes valer o mesmo, juntamente com o(a) CONTRATANTE, como título executivo extrajudicial, pelo valor da anuidade e acréscimos legais e contratuais, se totalmente vencida, ou pelo valor das mensalidades e acréscimos não pagos, tudo nos exatos termos do Artigo 585, II, do CPC, bem como, por outras medidas cabíveis, como proceder a inscrição do(a) CONTRATANTE em cadastros de inadimplentes e Serviços de Proteção ao Crédito (SPC / SERASA), protesto, etc.</p>
<p>§ 2° – O(A) CONTRATANTE será devidamente responsabilizado pelas custas judiciais de qualquer processo administrativo e/ou judicial, fora os honorários sucumbenciais.</p>
<p><b>CLÁUSULA 15</b> – Os critérios e valores previstos nas cláusulas anteriores poderão ser modificados caso seja permitido reajuste ou revisão, na forma da Lei, adotando-se, então, dentre os índices possíveis, aquele eleito pela CONTRATADA ou determinado pela legislação pertinente, se for o caso.</p>
<h2>6. DOS LIMITES DA RESPONSABILIDADE CIVIL DA CONTRATADA:</h2>
<p><b>CLÁUSULA 16</b> – A CONTRATADA não assume qualquer responsabilidade pela guarda e consequente indenização decorrente do extravio ou danos causados a quaisquer objetos levados ao estabelecimento, inclusive celulares, brinquedos, aparelhos eletroeletrônicos, papel moeda ou documentos pertencentes ou sob a posse do(a) aluno(a) beneficiário(a) ou do(a) CONTRATANTE ou acompanhante.</p>
<p><b>Parágrafo Único</b> – A CONTRATADA somente se responsabiliza pelo(a) aluno(a) que tenha entrado nas dependências da escola no horário devidamente descrito na primeira página do presente contrato.</p>
<h2>7. DO USO DA IMAGEM:</h2>
<p><b>CLÁUSULA 17</b> – O(A) CONTRATANTE cede, gratuitamente, o seu direito de nome, foto ou imagem, bem como de seu beneficiário(a), do qual é responsável legal, para figurar, coletivamente e (ou) individualmente, em campanhas institucionais ou publicitárias da CONTRATADA, tais como sites, TV, jornais, revistas, folder, outdoors, rádio, redes sociais, ficando autorizada a cessão de direitos de veiculação, não recebendo para tanto qualquer tipo de remuneração ou benefício.</p>
<p>§ 1° - O(A) CONTRATANTE autoriza a CONTRATADA a utilizar a sua imagem e voz, bem como de seu beneficiário(a), do qual é responsável legal, de forma presencial ou remota, de forma gratuita e sem ônus na divulgação dos trabalhos desenvolvidos pela CONTRATADA, por meio de fotos, áudios e vídeos em todos os meios de divulgação possíveis, seja em mídia impressa (livros, catálogos, revista, jornal, panfletos, folder, outdoors, entre outros), televisiva (propaganda para televisão aberta/fechada, vídeos, filmes, entre outros), radiofônica (programa de rádio, podcasts, entre outros), escrita, falada, na internet, incluindo redes sociais, materiais pedagógicos da modalidade de ensino à distância, além dos meios de comunicação internos da instituição.</p>
<p>§ 2° - O(A) CONTRATANTE declara-se ciente de que a CONTRATADA poderá reproduzir, editar, introduzir no mercado, armazenar, distribuir, executar, transmitir, criar trabalhos derivados e baseados nas imagens, voz e sons disponibilizados, o que fica desde já autorizado pelo(a) CONTRATANTE.</p>
<p class="ct-ok">Ciência do(a) Contratante: ______________________________________________________________</p>
<h2>8. DA PROTEÇÃO DE DADOS:</h2>
<p><b>CLÁUSULA 18</b> - Em conformidade com o previsto na Lei 13.709/2018 (Lei Geral de Proteção de Dados Pessoais), a CONTRATANTE registra sua manifestação livre, informada e inequívoca, pelo qual concorda com o tratamento de seus dados pessoais e do USUÁRIO/ALUNO, para finalidade determinada, pela CONTRATADA, para que esta tome decisões referentes ao tratamento dos dados, envolvendo operações como as que se referem à coleta, produção, recepção, classificação, utilização, acesso, reprodução, transmissão, distribuição, processamento, arquivamento, armazenamento, eliminação, avaliação ou controle da informação, modificação, comunicação, transferência, difusão ou extração.</p>
<p>§ 1° - A CONTRATADA fica autorizada a tomar decisões referentes ao tratamento dos seguintes dados pessoais do titular, ora CONTRATANTE, e do USUÁRIO/ALUNO: nome completo, data de nascimento, número e imagem da carteira de identidade (RG), número e imagem do cadastro de pessoas físicas (CPF), número e imagem da Carteira Nacional de Habilitação (CNH), fotografia 3x4, estado civil, certidão de casamento, nível de instrução ou escolaridade (certidão de conclusão de cursos, históricos escolares, endereço completo, números de telefone, WhatsApp, Redes Sociais e endereços de correio eletrônico (e-mail), banco, agência e número de contas bancárias, bandeira, número, validade e código de cartões de crédito, nome de usuário e senha específicos para uso dos serviços da CONTRATADA, comunicação, verbal e escrita, mantida entre o titular (CONTRATANTE) e a CONTRATADA.</p>
<p>§ 2° - O tratamento dos dados listados na cláusula anterior possui as seguintes finalidades: a) possibilitar que a CONTRATADA identifique e entre em contato com a CONTRATANTE e USUÁRIO/ALUNO, para fins de relacionamento comercial; b) possibilitar que a CONTRATADA elabore contratos comerciais e emita cobranças contra a CONTRATANTE; c) possibilitar que a CONTRATADA envie ou forneça à CONTRATANTE seus produtos e serviços, de forma remunerada ou gratuita; d) possibilitar que a CONTRATADA estruture, teste, promova e faça propaganda de produtos e serviços, personalizados ou não ao perfil da CONTRATANTE e USUÁRIO/ALUNO; e) possibilitar que a CONTRATADA utilize tais dados em pesquisas de mercado; f) possibilitar que a CONTRATADA utilize tais dados na elaboração de relatórios e emissão de produtos e serviços; g) possibilitar que a CONTRATADA utilize tais dados para suas peças de comunicação; h) possibilitar que a CONTRATADA utilize tais dados para emissão de notas fiscais e documentos financeiros correlatos; i) possibilitar que a CONTRATADA utilize tais dados para facilitar a prestação de serviços diversos além dos primariamente contratados, desde que o cliente também demonstre interesse em contratar novos serviços; j) possibilitar que a CONTRATADA utilize tais dados para manter banco de dados de profissionais do mercado para facilitar o contato em futuras parcerias.</p>
<p>§ 3° - A CONTRATADA, ora controladora dos dados, fica autorizada a compartilhar os dados pessoais da CONTRATANTE e do USUÁRIO/ALUNO, com outros agentes de tratamento de dados, inclusive órgão públicos, caso seja necessário para as finalidades listadas neste capítulo, observados os princípios e as garantias estabelecidas pela Lei 13.709/2018.</p>
<p>§ 4° - A CONTRATANTE se responsabiliza pela adoção de medidas de segurança, técnicas e administrativas aptas a proteger os dados pessoais de acessos não autorizados, e de situações acidentais ou ilícitas de destruição, perda, alteração, comunicação ou qualquer forma de tratamento inadequado ou ilícito.</p>
<p><b>Parágrafo único.</b> Atendendo o que preleciona o art. 48 da Lei de Proteção de Dados, a CONTRATADA, ora controladora dos dados, comunicará à CONTRATANTE e à Autoridade Nacional de Proteção de Dados (ANPD) a ocorrência de incidente de segurança que possa acarretar risco ou dano relevante à CONTRATANTE.</p>
<p>§ 5° - A CONTRATADA poderá manter e tratar os dados pessoais da CONTRATANTE e do USUÁRIO/ALUNO, durante todo o período em que os mesmos forem pertinentes ao alcance das finalidades listadas na cláusula décima quarta, sendo que os dados pessoais anônimos, sem possibilidade de vinculação com a CONTRATANTE e USUÁRIO/ALUNO, poderão ser mantidos por período indefinido.</p>
<p>§ 6° - O(A) CONTRATANTE poderá postular à CONTRATADA, em qualquer tempo, que sejam eliminados seus dados pessoais e do USUÁRIO/ALUNO não anônimos. Nesse cenário, a CONTRATANTE externa sua ciência de que poderá se tornar inviável a comunicação entre os contratantes, a partir do momento em que os dados pessoais forem eliminados.</p>
<p>§ 7° - O(A) CONTRATANTE tem o direito de obter da CONTRATADA, em relação aos dados por ela tratados, em qualquer momento, e mediante requisição, a confirmação da existência de tratamento, o acesso aos dados, a correção de dados incompletos, inexatos ou desatualizados, anonimização, bloqueio ou eliminação de dados desnecessários, excessivos ou tratados em desconformidade com o disposto na Lei nº. 13.709/2018, a eliminação dos dados pessoais tratados com o consentimento da(o) CONTRATANTE, exceto nas hipóteses previstas no art. 16 da Lei 13.709/2018, a informação das entidades públicas e privadas com as quais a CONTRATADA realizou o uso compartilhado dos dados, a informação sobre a possibilidade de não fornecer consentimento e sobre as consequências da negativa; a revogação do consentimento, nos termos do § 5º do art. 8º da Lei 13.709/2018.</p>
<p>§ 8° - O(A) CONTRATANTE poderá, a qualquer tempo, revogar o seu consentimento, mediante manifestação expressa, por meio de solicitação via correio eletrônico (e-mail) ou por correspondência encaminhada à CONTRATADA, ratificada os tratamentos realizados sob amparo do consentimento dado por intermédio do presente contrato, nos termos do inciso VI do caput do art. 18 da Lei 13.709/2018.</p>
<p class="ct-ok">Ciência do(a) Contratante: ______________________________________________________________</p>
<h2>9. DAS DEMAIS OBRIGAÇÕES DO CONTRATANTE:</h2>
<p><b>CLÁUSULA 19</b> – Os responsáveis cujos filhos apresentem necessidades especiais, sejam as mesmas potenciais (suspeita) ou comprovadas por laudos, devem informar a CONTRATADA já no processo de entrevista do(a) aluno(a) para a efetivação da matrícula.</p>
<p>§ 1° – A apresentação de laudos e histórico de acompanhamento profissional é obrigatório junto à equipe pedagógica e ao profissional especializado (Atendimento Educacional Especializado) da CONTRATADA.</p>
<p>§ 2° – A ausência da informação acima isentará a CONTRATADA de ter qualquer responsabilidade sobre o que de antemão não conhece, podendo, a posteriori, requerer providências da família junto ao profissional competente para as devidas providências, caso, então, se torne necessário, se for de evidência o fato a ser detectado.</p>
<p>§ 3° – A CONTRATADA poderá realizar seus préstimos de forma coletiva, já que, segundo a legislação vigente, há profissional habilitado para o atendimento e acompanhamento de alunos com necessidades especiais.</p>
<p><b>CLÁUSULA 20</b> – Em caso de dano material e/ou moral ao patrimônio da CONTRATADA, independente de dolo ou culpa, por ato do(a) aluno(a) beneficiário ou do (a) CONTRATANTE, além da sanção disciplinar aplicável, o (a) CONTRATANTE fica obrigado ao ressarcimento dos danos causados.</p>
<p><b>CLÁUSULA 21</b> – Para a saída de alunos com outra(s) pessoa(s) que não o(s) responsável(eis) legal(ais), deverá(ão) este(s) responsável(eis) entrar (em) em contato com a CONTRATADA para autorização, apresentando documento hábil e/ou autorização por escrito.</p>
<p>§ 1° - A CONTRATADA se isenta de qualquer responsabilidade quando da saída de alunos com outras pessoas autorizadas pelo(s) responsável(eis) legal(is).</p>
<p>§ 2° - OS(AS) CONTRATANTES declaram que os pais do(a) aluno(a) beneficiário(a) detêm o regime de guarda e responsabilidade conjunta do mesmo. Caso haja a existência de decisões que venham a alterar o regime de guarda do beneficiário, a CONTRATADA deverá ser imediatamente avisada, não se responsabilizando a CONTRATADA por quaisquer fatos que resultem da não observância da presente cláusula.</p>
<p><b>CLÁUSULA 22</b> – É de exclusiva responsabilidade do(a) CONTRATANTE a aquisição de uniforme escolar, livro / material didático e escolar, não configurando esta aquisição, em hipótese nenhuma, como parte integrante da anuidade aqui contratada.</p>
<h2>10. DO CANCELAMENTO DA MATRÍCULA / RESCISÃO DO CONTRATO:</h2>
<p><b>CLÁUSULA 23</b> – O presente contrato tem duração até o final do ano de {{ano}}, podendo, entretanto, ser rescindido nas seguintes hipóteses:</p>
<p><b>Item I – Pelo(a) CONTRATANTE:</b><br>a) Por desistência ou cancelamento da matrícula do(a) aluno(a), desde que informado com, pelo menos, 30 (trinta) dias de antecedência;<br>b) Por desistência ou abandono dos estudos por parte do(a) aluno(a), após 02 (dois) meses letivos de ausência consecutiva;<br>c) Por transferência do(a) aluno(a) para outro estabelecimento de ensino;<br>d) Por acordo amigável entre as partes;<br>e) Por infração contratual;<br>f) Por decisão judicial;<br>g) Por desligamento, nos termos do Regimento Interno da Escola, por descumprimento pelo(a) CONTRATANTE, das exigências previstas na Lei 9.394/96, e demais normas de ensino, por motivo disciplinar, ou outro que incompatibilize, ou possa ser desaconselhável ou prejudicial ao estudante, à Escola, colegas, ou à comunidade escolar, e a frequência do(a) aluno(a) ao estabelecimento contratado;<br>h) Por falecimento do(a) aluno(a);</p>
<p><b>Item II - Pela CONTRATADA:</b><br>a) Pelo cancelamento de turma ou curso;<br>b) Por fechamento ou encerramento das atividades do Estabelecimento mantido pela ESCOLA;<br>c) Pelas demais hipóteses previstas neste Contrato.</p>
<p>§ 1° – Para a efetivação de que trata essa cláusula, o(a) CONTRATANTE deverá fazer solicitação formal e por escrito com, no MÍNIMO, 30 dias de antecedência do afastamento do aluno, junto à CONTRATADA e, comprovar regularidade e quitação de suas obrigações financeiras até o dia da solicitação.</p>
<p>§ 2º - Em qualquer das hipóteses, fica o(a) CONTRATANTE, obrigado a pagar o valor das parcelas vencidas até o mês da rescisão, inclusive outros débitos que forem apurados, devidamente corrigidos na forma prevista na Cláusula Décima Primeira.</p>
<p>§ 3° – O prazo legal para a solicitação do cancelamento de matrículas é o dia 30/09 do ano da vigência deste Contrato.</p>
<p>§ 4º - Em caso de Rescisão Contratual descrita no “Item I” da Presente Cláusula acarretará à(o) CONTRATANTE multa compensatória no importe de 25% (vinte e cinco por cento) sob as parcelas vincendas para cumprimento do contrato.</p>
<p>§ 5º - A rescisão do presente contrato obrigará o(a) CONTRATANTE ao pagamento das parcelas vencidas e não quitadas e respectivos encargos;</p>
<p>§ 6° – Em qualquer das hipóteses, o(a) CONTRATANTE deverá fazer solicitação formal e por escrito junto à CONTRATADA, exclusivamente, do material de uso pessoal da criança que tenha sido adquirido e devidamente entregue na Escola.</p>
<p>§ 7° – Nos casos em que o(a) aluno(a) não puder frequentar as aulas por um ou mais dias, em função de problemas pessoais, viagens, doenças e demais motivos alheios à vontade da CONTRATADA, NÃO haverá redução ou compensação de valores.</p>
<p>§ 8° – Em todas as hipóteses, a CONTRATADA poderá cobrar e receber, de quem de direito, o valor integral da parcela do mês já iniciado em que a rescisão ocorrer, assim como outros débitos e encargos, eventualmente, existentes com os acréscimos legais e contratuais.</p>
<h2>11. DO ABONO DE PONTUALIDADE:</h2>
<p><b>CLÁUSULA 24</b> – É parte constante deste contrato o “Termo de Concessão de Desconto” avençado entre as partes na data da assinatura deste. Para o pagamento pontual gozará do desconto concebido no referido Termo.</p>
<p>§ 1° - Todas as parcelas deverão ser pagas somente através de boletos fornecidos por instituição financeira indicada pela CONTRATADA, ou na Secretária da Escola, contra recibo;</p>
<p>§ 2° - OS(AS) CONTRATANTES se responsabilizam individualmente, em conjunto ou, separadamente, sem ordem de preferência ou sucessão, pelas obrigações decorrentes do presente instrumento.</p>
<h2>12. DAS DISPOSIÇÕES GERAIS:</h2>
<p><b>CLÁUSULA 25</b> – A CONTRATADA poderá utilizar-se do envio de e-mails e/ou mensagens de texto (SMS), Whatsapp, ao CONTRATANTE como complemento de comunicação e relacionamento entre as partes.</p>
<p><b>CLÁUSULA 26</b> – A CONTRATADA mantém um sistema de monitoramento interno por câmeras em suas dependências, APENAS com o objetivo de zelar pela segurança e bem-estar das crianças e colaboradores.</p>
<p>§ 1° - O acesso às imagens será restrito à Direção da Instituição e poderá ser disponibilizado aos responsáveis legais mediante solicitação formal, exclusivamente para fins de esclarecimento de eventuais ocorrências DENTRO das dependências da escola;</p>
<p>§ 2° - A CONTRATADA não se responsabiliza pela impossibilidade de resgate das imagens em caso de falhas técnicas, danos ao equipamento, problemas de armazenamento ou quaisquer outros fatores que inviabilizem a recuperação dos registros. Ressalta-se que a manutenção dos equipamentos de monitoramento é de alto custo e não está inclusa no valor da mensalidade escolar, sendo realizada conforme a disponibilidade da Instituição.</p>
<p>§ 3° - Ao firmar este contrato, os(as) CONTRATANTES manifestam ciência e concordância com os termos desta cláusula.</p>
<p><b>CLÁUSULA 27</b> – Além dos casos previstos na legislação de ensino e nas normas de funcionamento de Unidades Educacionais, a CONTRATADA não aceitará ou não renovará a matrícula de aluno(a) em razão de inadimplência, de não observância do Calendário e Regimento Escolares, de indisciplina ou incompatibilidade com o regime didático pedagógico ou de desarmonia familiar prejudicial ao bom entendimento das partes.</p>
<p><b>CLÁUSULA 28</b> – As partes comprometem-se a comunicar, reciprocamente, por escrito e mediante recibo, qualquer mudança de endereço sob pena de serem consideradas válidas as correspondências enviadas aos endereços constantes do presente instrumento, inclusive, para efeitos de citação judicial.</p>
<p><b>Parágrafo Único</b> – O(A) CONTRATANTE responsabiliza-se pelas informações pessoais apresentadas à CONTRATADA.</p>
<p><b>CLÁUSULA 29</b> – Qualquer alteração neste instrumento somente poderá ser realizada por aditivo formal e escrito, de acordo com os preceitos legais.</p>
<p><b>CLÁUSULA 30</b> - OS CONTRATANTES declaram que tiveram conhecimento prévio das condições financeiras deste contrato e de suas cláusulas, conhecendo-as e aceitando-as livremente.</p>
<p><b>CLÁUSULA 31</b> – As partes elegem o foro da comarca de Belém/PA, para dirimir controvérsias oriundas do presente contrato, renunciando a qualquer outro foro por mais privilegiado que o seja.</p>
<p>E, por estarem justas e contratadas, as partes firmam o presente instrumento, por ocasião da matrícula do(a) aluno(a) beneficiário(a), através de assinatura perante 02 (duas) testemunhas, para que se produzam todos os efeitos legais.</p>
<p class="ct-date">Belém/PA, {{data_extenso}}.</p>
${assinaturas}

<div class="ct-page"></div>
${head(logo)}
<h1>TERMO DE CONCESSÃO DE DESCONTO</h1>
<p>Por meio do presente instrumento particular de Termo de Concessão de Desconto as partes:</p>
<p><b>O 1º CONTRATANTE:</b> {{c1_nome}} ({{c1_parentesco}})<br>Já qualificado no Contrato de Prestação de Serviços,</p>
<p><b>O 2º CONTRATANTE:</b> {{c2_nome}} ({{c2_parentesco}})<br>Já qualificado no Contrato de Prestação de Serviços,</p>
<p><b>O RESPONSÁVEL FINANCEIRO:</b> {{c3_nome}} ({{c3_parentesco}})<br>Já qualificado no Contrato de Prestação de Serviços,</p>
<p>Em benefício do(a) aluno(a): <b>{{aluno_nome}}</b> &nbsp;&nbsp; Nascimento: <b>{{aluno_nasc}}</b></p>
<p>CONTRATANTE(S) anteriormente qualificados no presente contrato, de um lado; e de outro lado, como CONTRATADA, a Escola de Educação Infantil “JARDIM ENCANTADO” - EIRELE-ME, pessoa jurídica de direito privado, devidamente inscrita no CNPJ n° 28.162.104/0001-11, aqui representada por seu/sua Diretor/a abaixo assinado.</p>
<p>Têm entre si justas e acordadas as seguintes cláusulas e condições, que mutuamente aceitam e se obrigam a cumprir e respeitar:</p>
<p><b>CLÁUSULA 1ª - DO OBJETO</b><br>O presente TERMO tem como objeto proceder “Abono de Pontualidade” do Contrato de Prestação de Serviços firmado em {{data_contrato}}.</p>
<p><b>CLÁUSULA 2ª – DA CONCESSÃO DO DESCONTO</b><br>Através do presente termo a instituição concede a(o) aluno(a) acima indicado(a), o desconto de {{desconto}}% por pontualidade de pagamento, conforme tabela estipulada em cláusulas 12 e 13 do contrato em anexo.</p>
<p><b>CLÁUSULA 3ª</b> - Os descontos somente valerão se o pagamento das mensalidades efetuar-se até o dia do vencimento. Após a data avençada acarretará a perda automática do desconto retornando assim ao valor original do contrato. E, ainda, aplicando todas as penalidades descritas na Cláusula 11 do Contrato de Prestação de Serviços.</p>
<p><b>CLÁUSULA 4ª</b> – Permanecem em vigor as demais cláusulas do Contrato de Prestação de Serviços, não alteradas no presente instrumento jurídico.</p>
<p>E por estarem assim ajustadas, as partes firmam o presente Termo Aditivo, em 2 (duas) vias de igual teor, na presença das testemunhas abaixo assinadas.</p>
<p class="ct-date">Belém/PA, {{data_extenso}}.</p>
${assinaturas}`;
  }

  /* Abre uma janela só com o contrato, pronta para imprimir ou salvar em PDF */
  function print(html, title) {
    window.__ctPrint = { html, title };
    const w = window.open(new URL('contrato-imprimir.html', document.baseURI).href, '_blank');
    return !!w;
  }

  JE.contract = { defaultTemplate, fill, fields, finance, print, regimeLabel };
})();
